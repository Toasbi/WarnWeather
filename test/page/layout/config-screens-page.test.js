'use strict';
// test/page/layout/config-screens-page.test.js — the Watchface tab's screens (page/layout/screens-page.js):
// the Screens card (a row per screen, a ✕ with Undo on each flick, "+ Add screen"), the
// screen editor (its picture, the rows top to bottom, a row's dropdowns and their pickers, its
// moves by drag and by key, ✕ and the Add chips, Delete screen, the radar-off row), Setup's Rain
// radar picker (Off keeps the source) and the modes Save works out from the screens. The module
// first, then the REAL generated page (test/helpers/page-harness.js), whose fake DOM carries the
// editor's overlay.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');   // registers screens-page.js' resolvers too
const SP = require('../../../src/pkjs/page/layout/screens-page.js');
const M = require('../../../src/pkjs/layout/domain/screens.js');
const P = require('../../../src/pkjs/page/layout/screen-presets.js');
const VC = require('../../../src/pkjs/layout/domain/view-cycle.js');
const GD = require('../../../src/pkjs/forecast-graphs/domain/graph-display.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const ui = require('../../../src/pkjs/config-ui/lib/ui.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { blankBar, slotsOf } = require('../../helpers/status-slots.js');
const { editorRows, editorAddChips, editorAddGroups, editorRow, sheetTitle, sheetOptions } = require('../../helpers/page-rows.js');

const PC = global.PConf;
const BASALT = platform.computeEnv({ platform: 'basalt' });
const APLITE = platform.computeEnv({ platform: 'aplite' });
const b = (k, o) => Object.assign({ k }, o || {});
// An upgraded install's three screens (compactCal, health all, radar graph, swap on): a new
// install starts on the Default screen alone.
const THREE = { provider: 'dwd', radarMode: 'graph', healthMode: 'all' };
// And its Bold values off, as an upgraded install keeps it: on, each screen's Daily summary is bold
// too, which counts more room (the bold tests below).
const THREE_REGULAR = Object.assign({ statusBoldAll: false }, THREE);
// The three screens as lists.
const DEFAULT_SCREENS = [
  [b('strip'), b('cal', { rows: '2' }), b('clock'), b('fcbar'), b('fc', { size: 'fill' })],
  [b('strip'), b('clock'), b('healthbar'), b('health', { size: 'fill' })],
  [b('strip'), b('clock'), b('radarbar'), b('radar', { size: 'fill' })]];

/**
 * A preset install's settings: today's three-screen cycle unless overridden.
 * @param {Object} [over] Keys to set.
 * @returns {Object}
 */
function preset(over) {
  return Object.assign({ layoutPreset: 'compactCal', radarMode: 'graph', healthMode: 'all', swapClockStatus: true,
    radarEnabled: true, radarProvider: 'rainbow', viewCount: '1' }, over || {});
}

/**
 * The CLAY_VIEW words a settings blob compiles to.
 * @param {Object} S Settings.
 * @returns {number[]}
 */
function words(S) {
  return VC.resolveViewCycle(S, BASALT).map((v) => VC.packWire(v || null));
}

/**
 * The Screens card's rows as the page draws them: [name, what it shows, has a ✕].
 * @param {string} html The Watchface tab's markup.
 * @returns {Array<Array>}
 */
function cardRows(html) {
  const out = [];
  const re = /<div class="ui-row scr-row" data-scr-row="\d+">[\s\S]*?<span class="ui-n">([^<]*)<\/span><span class="ui-d">([^<]*)<\/span>[\s\S]*?(<button type="button" class="scr-x"|<span class="scr-xpad")/g;
  let m;
  while ((m = re.exec(html))) { out.push([m[1], m[2], m[3].indexOf('scr-x"') !== -1]); }
  return out;
}

/**
 * The open overlay's body, header and title (the title's text: the screen's name, or Add a
 * screen; the header is a dialog's, ui.js header).
 * @param {Object} page bootGeneratedPage handle.
 * @returns {{title: string, body: string, head: string}}
 */
function editorOf(page) {
  const ed = page.editor();
  assert.ok(ed, 'the screen editor is open');
  const head = ed.querySelector('[data-se-head]').innerHTML;
  const m = /id="seTitle">([^<]*)<\/span>/.exec(head);
  return { title: m ? m[1] : '', head, body: ed.querySelector('[data-se-body]').innerHTML };
}

// --- the module ----------------------------------------------------------------------

test('a first edit turns a preset custom through its own keys: the other screens keep what they draw', () => {
  const S = preset();
  const before = words(S);
  assert.deepEqual(M.screensOf(S, BASALT), DEFAULT_SCREENS, 'premise: the preset\'s screens');
  SP.writeScreen(S, 2, M.remove(DEFAULT_SCREENS[2], 2), BASALT);   // the Radar bar off Flick 2
  assert.equal(S.layoutPreset, 'custom');
  assert.equal(S.customLayoutSeeded, true);
  const after = words(S);
  assert.deepEqual(after.slice(0, 2), before.slice(0, 2), 'Default and Flick 1 byte for byte');
  assert.notDeepEqual(after[2], before[2], 'Flick 2 changed');
  assert.deepEqual(M.screensOf(S, BASALT)[2], [b('strip'), b('clock'), b('radar', { size: 'fill' })]);
  assert.deepEqual([S.radarMode, S.healthMode], ['graph', 'all'], 'the modes the screens need');
});

// Bars never set up (helpers/status-slots.js blankBar).
const BLANK_HEALTH = blankBar('health');
const BLANK_RADAR = blankBar('radar');
const BLANK_FORECAST = blankBar('forecast');
// No flick screens: the Default screen alone.
const ONE = { radarMode: 'off', healthMode: 'off' };

test('a bar an edit brings onto the screens with nothing to show takes its default slots', () => {
  const S = preset(Object.assign({}, ONE, BLANK_HEALTH, BLANK_RADAR));
  SP.writeScreen(S, SP.addChosen(S, BASALT, 'blank'), M.add(M.add(P.BLANK, 'healthbar'), 'radarbar'), BASALT);
  assert.deepEqual(slotsOf(S, 'health'), ['steps', 'empty', 'sleep'], 'a new install\'s, no heart rate on a basalt');
  assert.deepEqual(slotsOf(S, 'radar'), ['uv', 'wind', 'gust']);
  // The modes follow what the shown bars hold (3.0.0): the Health bar's steps and sleep need
  // health; the Radar bar's UV, wind and gusts need no radar (the rain alert on the Watch
  // bar does).
  assert.deepEqual([S.radarMode, S.healthMode], ['countdown', 'slot'], 'the modes follow what the bars hold');
  // The watch's own defaults: emery's heart rate.
  const EMERY = platform.computeEnv({ platform: 'emery' });
  const E = preset(Object.assign({}, ONE, BLANK_HEALTH));
  SP.writeScreen(E, SP.addChosen(E, EMERY, 'blank'), M.add(P.BLANK, 'healthbar'), EMERY);
  assert.deepEqual(slotsOf(E, 'health'), ['steps', 'sleep', 'hr']);
  // An item this watch cannot show is nothing to show either: heart rate on a basalt.
  const hr = preset(Object.assign({}, ONE, BLANK_HEALTH, { statusHealthRight: 'hr' }));
  SP.writeScreen(hr, SP.addChosen(hr, BASALT, 'blank'), M.add(P.BLANK, 'healthbar'), BASALT);
  assert.deepEqual(slotsOf(hr, 'health'), ['steps', 'empty', 'sleep']);
});

test('a bar with a reading of its own, or one a screen shows already, keeps its slots', () => {
  const own = preset(Object.assign({}, ONE, BLANK_HEALTH, { statusHealthMid: 'distance' }));
  SP.writeScreen(own, SP.addChosen(own, BASALT, 'blank'), M.add(P.BLANK, 'healthbar'), BASALT);
  assert.deepEqual(slotsOf(own, 'health'), ['empty', 'distance', 'empty']);
  // The Default screen shows the Forecast bar Empty: a second screen with it changes nothing there.
  const shown = preset(Object.assign({}, ONE, BLANK_FORECAST));
  assert.ok(M.idxOf(M.screensOf(shown, BASALT)[0], 'fcbar') >= 0, 'premise: the Default screen shows the bar');
  SP.writeScreen(shown, SP.addChosen(shown, BASALT, 'blank'), M.add(P.BLANK, 'fcbar'), BASALT);
  assert.deepEqual(slotsOf(shown, 'forecast'), ['empty', 'empty', 'empty']);
  // A move or an option on a screen already showing the bar fills nothing either.
  const three = preset(BLANK_HEALTH);
  SP.writeScreen(three, 1, M.move(DEFAULT_SCREENS[1], 2, 1), BASALT);
  assert.deepEqual(slotsOf(three, 'health'), ['empty', 'empty', 'empty']);
});

test('a screen put in where a deleted one\'s keys still lie fills the bar it brings', () => {
  // Flick 2 (the Rain radar screen) deleted: its keys stay in the slot past the last screen.
  const S = preset(BLANK_RADAR);
  assert.equal(SP.deleteScreen(S, 2, BASALT), true);
  assert.equal(S.viewLower2, 'radar', 'premise: the deleted screen\'s Radar bar still in its keys');
  assert.equal(SP.insertScreen(S, 2, M.copy(DEFAULT_SCREENS[2]), BASALT), true);
  assert.deepEqual(slotsOf(S, 'radar'), ['uv', 'wind', 'gust']);
});

test('Delete a flick screen: the ones after it move up, and Undo puts every key back', () => {
  const S = preset();
  SP.ensureCustom(S, BASALT);
  const snap = SP.snapshot(S);
  const kept = JSON.stringify(S);
  assert.equal(SP.deleteScreen(S, 0, BASALT), false, 'the Default screen stays');
  assert.equal(SP.deleteScreen(S, 3, BASALT), false, 'no such screen');
  assert.equal(SP.deleteScreen(S, 1, BASALT), true);
  assert.equal(S.viewCount, '2');
  assert.deepEqual(M.screensOf(S, BASALT), [DEFAULT_SCREENS[0], DEFAULT_SCREENS[2]], 'the radar screen is Flick 1 now');
  assert.equal(S.healthMode, 'off', 'no screen shows health any more');
  SP.restore(S, snap, BASALT);
  assert.equal(JSON.stringify(S), kept, 'Undo: every key and both modes as they were');
});

test('Rain radar Off keeps the source, and the radar\'s screen with it', () => {
  // A preset install (the migration could not move it: its watch did not say what it is).
  const S = preset();
  SP.radarSourcePicked(S, 'rainbow', 'off', BASALT);
  assert.equal(S.radarEnabled, false);
  assert.equal(S.radarProvider, 'rainbow', 'Off keeps the source');
  assert.equal(S.radarMode, 'off', 'no radar fetch');
  assert.equal(S.layoutPreset, 'custom', 'turned custom first: a preset\'s screens follow its modes');
  assert.deepEqual(M.screensOf(S, BASALT), DEFAULT_SCREENS, 'the Rain radar screen stays, drawn without radar');
  assert.equal(SP.radarSourceValue(S), 'off');
  SP.radarSourcePicked(S, 'off', 'dwd', BASALT);
  assert.equal(S.radarEnabled, true);
  assert.equal(S.radarProvider, 'dwd');
  assert.equal(S.radarMode, 'graph', 'its screen shows the radar graph again');
  assert.equal(SP.radarSourceValue(S), 'dwd');
});

test('a watch that did not say what it is keeps its preset while only the modes move; a screen edit makes it custom', () => {
  const UNKNOWN = platform.computeEnv({});
  const S = preset({ layoutPreset: 'fullCal' });
  SP.radarSourcePicked(S, 'rainbow', 'off', UNKNOWN);
  assert.equal(S.layoutPreset, 'fullCal', 'it might be an aplite, which folds a custom layout to Compact calendar');
  assert.equal(S.radarMode, 'off', 'no radar fetch all the same');
  SP.radarSourcePicked(S, 'off', 'rainbow', UNKNOWN);
  assert.equal(S.layoutPreset, 'fullCal');
  // A screen edit is one the user asked for.
  SP.writeScreen(S, 0, M.screensOf(S, UNKNOWN)[0], UNKNOWN);
  assert.equal(S.layoutPreset, 'custom');
});

/**
 * The Default screen alone as a custom layout, the rain alert ticked nowhere unless asked.
 * @param {Object} [over] Keys to set.
 * @returns {Object}
 */
function defaultOnly(over) {
  return Object.assign(preset({ statusTopOnDemandLeftItems: 'bt,qt,snooze' }),
    { layoutPreset: 'custom', viewCount: '1' }, M.compileKeys(DEFAULT_SCREENS[0], 0), over || {});
}

test('the radar key is asked for only while a radar call is made: the radar mode Save stores', () => {
  const attention = PC.attentionResolvers.get('radarKeyAttention');
  const S = defaultOnly({ radarProvider: 'rainbowkey', rainbowApiKey: '' });
  assert.equal(SP.radarModeToSave(S, BASALT), 'off', 'on, but no screen and no rain alert needs it');
  assert.equal(attention(S, BASALT), null);
  S.statusTopOnDemandLeftItems = 'bt,qt,snooze,rain';
  assert.equal(SP.radarModeToSave(S, BASALT), 'countdown', 'the rain alert on the Watch bar needs it');
  assert.notEqual(attention(S, BASALT), null);
  assert.equal(S.radarMode, 'graph', 'the stored mode lags until Save; the check does not');
  assert.equal(attention(Object.assign({}, S, { radarEnabled: false }), BASALT), null, 'the radar off');
});

test('the call budgets count the radar calls Save will make, not a stored mode that lags', () => {
  const block = PC.blocks.get('rainbowBudget');
  const S = defaultOnly({ radarProvider: 'rainbowkey', rainbowApiKey: 'key', radarMode: 'countdown' });
  assert.equal(block(S, BASALT), '', 'nothing needs the radar: no call billed');
  Object.assign(S, { statusTopOnDemandLeftItems: 'bt,qt,snooze,rain', radarMode: 'off' });
  assert.match(block(S, BASALT), /calls\/month/, 'the rain alert needs it: billed');
  assert.deepEqual(PC.optionsResolvers.get('fetchIntervalBudget')(S, BASALT),
    PC.optionsResolvers.get('fetchIntervalBudget')(Object.assign({}, S, { radarMode: 'countdown' }), BASALT),
    'the interval choice reads it too');
});

test('a screen in a line, for its row on the Screens card: the Watch bar left out', () => {
  assert.equal(SP.contents(DEFAULT_SCREENS[0], {}), 'Calendar · Clock · Forecast bar · Forecast graph');
  assert.equal(SP.contents(DEFAULT_SCREENS[2], {}), 'Clock · Radar bar · Rain radar');
  assert.equal(SP.contents(DEFAULT_SCREENS[2], { radarEnabled: false }), 'Clock · Radar bar · Rain radar (off)');
  assert.equal(SP.contents([b('strip')], {}), 'Nothing yet');
});

test('aplite has no screens: no card, and its layout and modes stay its own', () => {
  assert.equal(SP.hasScreens(APLITE), false);
  assert.equal(SP.screensCard(preset(), APLITE), '');
  const S = preset({ layoutPreset: 'fullCal', radarMode: 'off', healthMode: 'off' });
  SP.applyModes(S, APLITE);
  assert.deepEqual([S.layoutPreset, S.radarMode, S.healthMode], ['fullCal', 'off', 'off']);
  assert.deepEqual(PC.optionsResolvers.get('apliteLayouts')(S, APLITE), SP.APLITE_LAYOUTS);
  assert.equal(PC.whenResolvers.get('manyScreens')(preset(), APLITE), false, 'no Screen switching card');
  assert.equal(PC.whenResolvers.get('manyScreens')(preset(), BASALT), true);
  assert.equal(PC.whenResolvers.get('manyScreens')(preset({ radarMode: 'off', healthMode: 'off' }), BASALT), false);
});

test('the Update interval says when the Battery saver pauses the updates', () => {
  const hint = PC.hintResolvers.get('batterySaverPauseHint');
  const own = 'Updates only send what actually changed.';
  assert.equal(hint({ sleepNightEnabled: true, sleepStartHour: '0', sleepEndHour: '7' }, BASALT, { staticHint: own }),
    own + ' Paused 0:00–7:00 by the Battery saver.');
  assert.equal(hint({ sleepNightEnabled: true, sleepStartHour: '22', sleepEndHour: '6' }, BASALT, {}),
    'Paused 22:00–6:00 by the Battery saver.');
  assert.equal(hint({ sleepNightEnabled: false }, BASALT, { staticHint: own }), own, 'the saver off: nothing paused');
});

// --- the page --------------------------------------------------------------------------

test('the Watchface tab: the screens pinned on top, the Screens card, then Screen switching', () => {
  const page = bootGeneratedPage(THREE);
  const html = page.scroll.innerHTML;
  assert.deepEqual(cardRows(html), [
    ['Default', 'Calendar · Clock · Forecast bar · Forecast graph', false],
    ['Flick 1', 'Clock · Health bar · Health graph', true],
    ['Flick 2', 'Clock · Radar bar · Rain radar', true]
  ], 'a row per screen, no pictures, a ✕ on each flick');
  assert.equal(html.indexOf('data-action="addScreen"'), -1, 'three screens: none to add');
  assert.ok(html.indexOf('<span class="ttl">Screen switching</span>') > html.indexOf('<span class="ttl">Screens</span>'));
  assert.ok(html.indexOf('>Double flick to switch<') !== -1);
  assert.ok(html.indexOf('>Back to Default after<') !== -1);
  assert.equal(html.indexOf('data-k="layoutPreset"'), -1, 'no Layout card off aplite');
  // A tap on a pinned screen or a card row opens its editor.
  page.tapAction('openScreen', 1);
  assert.equal(editorOf(page).title, 'Flick 1');
  page.tapEditor({ se: 'close' });
  assert.equal(page.editor(), null, 'closed');
});

test('a ✕ deletes a flick screen at once, and Undo puts it back', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage(THREE);
  page.tapAction('deleteScreen', 1);
  assert.deepEqual(cardRows(page.scroll.innerHTML).map((r) => r.slice(0, 2)), [
    ['Default', 'Calendar · Clock · Forecast bar · Forecast graph'],
    ['Flick 1', 'Clock · Radar bar · Rain radar']
  ]);
  // The page's one Undo (ui.js undoToast), as after a Delete status bar or a deleted graph.
  assert.match(page.scroll.innerHTML, /<div class="ui-toast" role="status"><span>Flick 1 deleted\.<\/span><button type="button" class="ui-undo" data-action="undoDeleteScreen">Undo<\/button><\/div>/);
  assert.ok(page.scroll.innerHTML.indexOf('<button type="button" class="ui-row ui-new" data-action="addScreen"><svg class="ui-ic"')
    !== -1 && page.scroll.innerHTML.indexOf('<span class="ui-n">Add screen</span></button>') !== -1,
  'room for one more: the New row, as New status bar and New graph');
  page.tapAction('undoDeleteScreen');
  assert.equal(cardRows(page.scroll.innerHTML).length, 3, 'Undo: all three again');
  assert.equal(page.scroll.innerHTML.indexOf('ui-toast'), -1, 'and the toast goes');
  // Unanswered, the toast goes by itself.
  page.tapAction('deleteScreen', 2);
  assert.ok(page.scroll.innerHTML.indexOf('Flick 2 deleted.') !== -1);
  t.mock.timers.tick(5000);
  assert.equal(page.scroll.innerHTML.indexOf('ui-toast'), -1, 'gone after five seconds');
});

test('Revert takes a deleted screen\'s Undo with it: a tap on Undo then brings back nothing Revert put back', () => {
  const page = bootGeneratedPage(THREE, 'basalt', { dialog: true });
  const opened = page.stored();
  page.tapAction('deleteScreen', 1);
  assert.ok(page.scroll.innerHTML.indexOf('data-action="undoDeleteScreen"') !== -1, 'the Undo shows');
  page.revert();
  assert.deepEqual(page.stored(), opened, 'every setting back');
  assert.equal(cardRows(page.scroll.innerHTML).length, 3, 'all three screens');
  assert.equal(page.scroll.innerHTML.indexOf('ui-toast'), -1, 'the Undo goes with the change it undid');
  page.tapAction('undoDeleteScreen');
  assert.deepEqual(page.stored(), opened, 'an Undo tapped anyway changes nothing');
});

test('a new install: the Default screen alone; + Add screen adds a screen and opens its editor', () => {
  const page = bootGeneratedPage({ provider: 'dwd' });   // the shipped defaults
  assert.deepEqual(cardRows(page.scroll.innerHTML).map((r) => r[0]), ['Default']);
  assert.equal(page.scroll.innerHTML.indexOf('Screen switching'), -1, 'one screen: nothing to switch');
  page.tapAction('addScreen');
  assert.equal(editorOf(page).title, 'Add a screen');
  page.tapEditor({ se: 'pick', id: 'health' });
  page.tapEditor({ se: 'acal', v: '' });
  assert.equal(page.S.viewCount, '1', 'nothing added until Add screen');
  page.tapEditor({ se: 'addnow' });
  assert.equal(page.S.viewCount, '2');
  assert.equal(page.S.layoutPreset, 'custom');
  let ed = editorOf(page);
  assert.equal(ed.title, 'Flick 1', 'called by its place');
  assert.deepEqual(editorRows(ed.body), ['Watch bar', 'Clock', 'Health bar', 'Health graph · Fill']);
  // Its rows taken off one by one: the Watch bar and the Clock left.
  page.tapEditor({ se: 'rm', j: 3 });
  page.tapEditor({ se: 'rm', j: 2 });
  ed = editorOf(page);
  assert.deepEqual(editorRows(ed.body), ['Watch bar', 'Clock']);
  assert.ok(editorRow(ed.body, 0).indexOf('<span class="se-grip off" aria-hidden="true"></span><div class="se-mid">'
    + '<span class="se-name">Watch bar</span><span class="se-ctl">' + ui.editButton('Edit', { 'data-se': 'edit',
      'data-j': 0, 'aria-haspopup': 'dialog', 'aria-label': 'Edit Watch bar' }) + '</span></div>') !== -1,
  'the Watch bar has no handle; its Edit opens its dialog');
  assert.ok(ed.body.indexOf('aria-label="Remove Clock"') !== -1, 'a flick screen may drop its Clock');
  assert.deepEqual(editorAddGroups(ed.body), [
    ['Add a status bar', 'Forecast bar', 'Radar bar', 'Health bar'],
    ['Add a graph', 'Forecast graph', 'Rain radar', 'Health graph'],
    ['Add the calendar', 'Calendar']], 'a chip each, grouped by what it adds');
  assert.equal(ed.body.indexOf('se-hint'), -1, 'one row that moves: nothing to reorder');
  assert.ok(ed.body.endsWith('</div><button type="button" class="ui-del" data-se="delscreen">Delete screen</button>'),
    'Delete screen: the page\'s one Delete, last, under the card');
  page.tapEditor({ se: 'close' });
  assert.ok(page.scroll.innerHTML.indexOf('<span class="ttl">Screen switching</span>') !== -1, 'two screens now');
});

test('the editor says how to reorder while two rows can move, and its calendar and clock group names what it adds', () => {
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 1);
  let body = editorOf(page).body;
  // Flick 1: the Watch bar (it stays on top), the Clock, the Health bar and graph.
  const hint = '<div class="ui-foot se-hint">' + SP.ROWS_HINT + '</div>';
  // How to reorder alone: that the watch shows the rows top to bottom goes without saying (the
  // owner's, 2026-11-09).
  assert.equal(SP.ROWS_HINT, 'Drag\u00a0≡ to change the order.', '"Drag ≡" on one line');
  assert.ok(body.indexOf(hint) !== -1, 'how to reorder, as the Screens card says it');
  assert.ok(body.indexOf(hint) > body.indexOf('id="seList"') && body.indexOf(hint) < body.indexOf('<div class="se-adds">'),
    'under the rows, over the Add groups');
  // ✕ the Clock: the calendar and the clock, under one caption that names both.
  page.tapEditor({ se: 'rm', j: 1 });
  body = editorOf(page).body;
  assert.deepEqual(editorAddGroups(body).pop(), ['Add the calendar or the clock', 'Calendar', 'Clock']);
  assert.ok(body.indexOf('<div class="se-add" role="group" aria-labelledby="seAdd-rows"><span class="ui-cap" id="seAdd-rows">'
    + 'Add the calendar or the clock</span>') !== -1, 'the group named by its caption');
  assert.ok(body.indexOf(hint) !== -1, 'the bar and the graph still move');
  // ✕ the Health bar: one row left that moves, so nothing to reorder.
  page.tapEditor({ se: 'rm', j: 1 });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Health graph · Fill']);
  assert.equal(editorOf(page).body.indexOf('se-hint'), -1);
  // The Watch bar is a status bar: ✕ it, and its chip comes back in that group.
  page.tapEditor({ se: 'rm', j: 0 });
  assert.deepEqual(editorAddGroups(editorOf(page).body)[0], ['Add a status bar', 'Watch bar', 'Forecast bar', 'Radar bar',
    'Health bar']);
});

test('+ Health bar on a new screen draws the bar\'s default readings, not an empty row', () => {
  const page = bootGeneratedPage(Object.assign({ provider: 'dwd' }, BLANK_HEALTH));
  page.tapAction('addScreen');
  page.tapEditor({ se: 'pick', id: 'radar' });
  page.tapEditor({ se: 'addnow' });
  page.tapEditor({ se: 'add', k: 'healthbar' });
  const pic = /<span class="se-pic-card"[\s\S]*?<\/span><\/div>/.exec(editorOf(page).body)[0];
  assert.match(pic, />6\.2k</, 'steps');
  assert.match(pic, />7h12</, 'sleep');
  assert.deepEqual(slotsOf(page.S, 'health'), ['steps', 'empty', 'sleep']);
});

test('the editor: a row\'s dropdown opens its picker; a pick, a move, a ✕ and + Add, each stored at once', () => {
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 0);
  let ed = editorOf(page);
  assert.equal(ed.title, 'Default');
  assert.deepEqual(editorRows(ed.body), ['Watch bar', 'Calendar · 2 rows', 'Clock', 'Forecast bar', 'Forecast graph · Fill']);
  assert.equal(ed.body.indexOf('aria-label="Remove Clock"'), -1, 'the Default screen keeps its Clock');
  assert.equal(ed.body.indexOf('Delete screen'), -1, 'nor can the Default screen go');
  // The forecast graph's Size: its picker over the editor, titled by the row; never 2 rows (the
  // high and low would overlap), each greyed-out size saying why, Fill said in words.
  page.tapEditor({ se: 'size', j: 4 });
  assert.ok(page.editor(), 'the editor stays under the picker');
  assert.equal(sheetTitle(page, 'screenRowSize'), 'Forecast graph size');
  assert.deepEqual(sheetOptions(page), ['2 rows (off: Too small for the high and low temperatures)', '3 rows', '4 rows',
    'Fill ✓ (All the room the other rows leave)']);
  page.pickOption('screenRowSize', '3');
  assert.deepEqual(M.screensOf(page.S, page.S.env)[0][4], b('fc', { size: '3' }));
  assert.equal(page.S.layoutPreset, 'custom', 'the first edit turned the preset custom');
  assert.deepEqual(editorRows(editorOf(page).body)[4], 'Forecast graph · 3 rows', 'the editor repaints as the picker closes');
  // A greyed-out size is never taken, whatever asks for it: not even into the stored key, which
  // reads back as 3 rows (the watch clamps the forecast to 3).
  assert.equal(page.S.viewBodySize0, '3', 'premise: the key the size is stored in');
  page.tapEditor({ se: 'size', j: 4 });
  page.pickOption('screenRowSize', '2');
  assert.equal(page.S.viewBodySize0, '3');
  // The calendar's rows.
  page.tapEditor({ se: 'size', j: 1 });
  assert.equal(sheetTitle(page, 'screenRowSize'), 'Calendar rows');
  assert.deepEqual(sheetOptions(page), ['2 rows ✓', '3 rows']);
  page.pickOption('screenRowSize', '3');
  assert.deepEqual(editorRows(editorOf(page).body)[1], 'Calendar · 3 rows');
  // Under the calendar's 3 rows, 4 rows of graph would not fit the watch: greyed out, saying why.
  page.tapEditor({ se: 'size', j: 4 });
  assert.deepEqual(sheetOptions(page), ['2 rows (off: Too small for the high and low temperatures)', '3 rows ✓',
    '4 rows (off: Too tall for the watch)', 'Fill (All the room the other rows leave)']);
  page.pickOption('screenRowSize', '3');
  // Move the Forecast bar above the Clock (its ≡ and the arrow keys), then remove it, then add it back.
  page.docDispatch('keydown', { key: 'ArrowUp', target: grip(3), preventDefault() {} });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Calendar · 3 rows', 'Forecast bar', 'Clock',
    'Forecast graph · 3 rows']);
  page.tapEditor({ se: 'rm', j: 2 });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Calendar · 3 rows', 'Clock', 'Forecast graph · 3 rows']);
  page.tapEditor({ se: 'add', k: 'fcbar' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Calendar · 3 rows', 'Clock', 'Forecast bar',
    'Forecast graph · 3 rows'], 'at its natural place: above the bottom graph');
  // Each edit is on the page at once: the Screens card under the editor follows.
  assert.equal(cardRows(page.scroll.innerHTML)[0][1], 'Calendar · Clock · Forecast bar · Forecast graph');
});

/**
 * An editor row's ≡ as the browser hands it to the listeners.
 * @param {number} j The row.
 * @returns {Object}
 */
function grip(j) {
  const g = { getAttribute: (n) => (n === 'data-grip' ? String(j) : null), setPointerCapture() {} };
  g.closest = (sel) => (sel === '[data-grip]' ? g : null);
  return g;
}

/**
 * Daily summary's editor's page-only rows and the screen's keys they land on.
 * @param {Object} page A bootGeneratedPage handle.
 * @returns {Array} [viewDaily0, viewDailyDays0, viewDailyIcons0, viewDailyWeekdays0]
 */
function dailyKeys(page) {
  return [page.S.viewDaily0, page.S.viewDailyDays0, page.S.viewDailyIcons0, page.S.viewDailyWeekdays0];
}

/**
 * A toggle in the open dialog: [on, greyed out, the line under its label].
 * @param {Object} page A bootGeneratedPage handle.
 * @param {string} key The toggle's key.
 * @returns {Array}
 */
function dialogToggle(page, key) {
  const m = new RegExp('<div class="row( dis)?"><div class="lft"><div class="lbl">[^<]*</div>(?:<div class="hint" '
    + 'data-hint-for="' + key + '">((?:[^<]|</?b>)*)</div>)?</div><div class="rgt">(<fieldset class="off" disabled>)?'
    + '<button class="sw( on)?" data-k="' + key + '"').exec(page.modal.innerHTML);
  assert.ok(m, key + ' is in the open dialog');
  assert.equal(Boolean(m[3]), Boolean(m[1]), key + ': greyed out, it is off for the keyboard too');
  return [Boolean(m[4]), Boolean(m[1]), m[2] || ''];
}

test('the editor\'s window opens with its header alone, which takes the focus; its body comes after, its header stays', () => {
  const page = bootGeneratedPage(THREE, 'emery', { dialog: true });
  const doc = page.window.document, make = doc.createElement, heads = [], shown = [];
  doc.createElement = (tag) => {
    const node = make(tag);
    if (tag !== 'dialog') { return node; }
    let html = '';
    Object.defineProperty(node.querySelector('[data-se-head]'), 'innerHTML', { get: () => html, set: (v) => { html = v; heads.push(v); } });
    const show = node.showModal;
    node.showModal = () => { shown.push([heads.length, node.querySelector('[data-se-body]').innerHTML]); show(); };
    return node;
  };
  page.tapAction('openScreen', 0);
  assert.deepEqual(shown, [[1, '']], 'the browser lays the body out once');
  page.tapEditor({ se: 'add', k: 'cal' });
  assert.ok(editorRows(editorOf(page).body).some((r) => /^Calendar/.test(r)), 'premise: the editor was drawn again');
  assert.equal(heads.length, 1, 'a header that reads the same is not: its button keeps the focus');
  page.tapEditor({ se: 'close' });
  page.tapAction('openScreen', 0);
  assert.deepEqual([shown.length, heads.length], [2, 2], 'opened again, it is drawn again');
});

test('the editor on a Pebble Time 2: Daily summary\'s chip takes the days of the screen\'s 3-day or 5-day graph', () => {
  // The owner, 12 Dec: "when adding a daily summary to a screen, it should match the existing graph
  // lengths.. so if its 5 days, then the summary should be 5 days too and for 3 days the same".
  [['72', '3'], ['120', '5']].forEach(([len, days]) => {
    const page = bootGeneratedPage(THREE, 'emery');
    page.tapAction('openScreen', 0);
    page.tapEditor({ se: 'len', j: 4 });
    page.pickOption('screenRowSize', len);
    assert.equal(page.S.viewLength0, len, 'premise: the screen\'s graph at ' + days + ' days');
    page.tapEditor({ se: 'add', k: 'daily' });
    assert.equal(page.S.viewDailyDays0, days, len + ' hours: ' + days + ' days');
    assert.equal(page.S.viewLength0, len, 'the graph keeps its length');
  });
  // Beside a 24-hour graph it starts at 5 days, as before.
  const page = bootGeneratedPage(THREE_REGULAR, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'add', k: 'daily' });
  assert.equal(page.S.viewDailyDays0, '5');
});

test('the editor on a Pebble Time 2: Daily summary\'s chip takes the Calendar\'s place where it fits only without it, and says so', () => {
  assert.equal(SP.DAILY_FOR_CAL, 'Adding Daily summary removes the Calendar to make room.');
  const hint = '<span class="ui-d">' + SP.DAILY_FOR_CAL + '</span>';
  let page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  // Under the calendar, the clock, the Forecast bar and a forecast graph not even 3 days fit:
  // the chip shows anyway (the owner's pick, 2026-12-07), what a tap does under it.
  let body = editorOf(page).body;
  assert.deepEqual(editorAddGroups(body).pop(), ['Add the daily summary', 'Daily summary']);
  assert.ok(body.indexOf(hint) > body.indexOf('data-k="daily"'), 'under its chip');
  page.tapEditor({ se: 'add', k: 'daily' });
  body = editorOf(page).body;
  assert.deepEqual(editorRows(body), ['Watch bar', 'Clock', 'Forecast bar', 'Daily summary · 5 days', 'Forecast graph · 66 h · Fill'],
    'the Calendar made room, for 5 days');
  assert.deepEqual([page.S.viewTop0].concat(dailyKeys(page)), ['none', '2', '5', true, true]);
  assert.equal(body.indexOf(hint), -1, 'no Calendar, nothing more to say');
  assert.equal(editorAddChips(body).indexOf('Calendar'), -1, 'and the Calendar\'s own chip only adds');
  // 3 days would fit beside the Calendar with the forecast graph 2 rows tall, as the user may pick
  // them; the chip keeps the graph its full 3 rows, as it always has (docs/adr/0015, its 2026-12-12
  // amendment).
  const kept = [b('strip'), b('cal', { rows: '2' }), b('clock'), b('fcbar'), b('daily', { days: '3' }), b('fc', { size: 'fill' })];
  assert.ok(M.fits(kept, 0, 'emery') && !M.fits(kept, 0, 'emery', null, true), 'premise');
  // With a second bar only 3 days fit without the Calendar.
  page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'add', k: 'radarbar' });
  assert.ok(editorOf(page).body.indexOf(hint) !== -1);
  page.tapEditor({ se: 'add', k: 'daily' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Radar bar', 'Daily summary · 3 days',
    'Forecast graph · 66 h · Fill']);
  assert.deepEqual([page.S.viewTop0].concat(dailyKeys(page)), ['none', '3', '3', true, true]);
  // Where even 3 days don't fit without the Calendar, no chip: no screen that fits is like that,
  // only one too tall already (3 calendar rows, two bars and a 4-row graph).
  const tall = [b('strip'), b('cal', { rows: '3' }), b('clock'), b('fcbar'), b('radarbar'), b('fc', { size: '4' })];
  page = bootGeneratedPage(Object.assign({}, THREE, { layoutPreset: 'custom', viewCount: '1' }, M.compileKeys(tall, 0)),
    'emery');
  page.tapAction('openScreen', 0);
  body = editorOf(page).body;
  assert.deepEqual(editorRows(body), ['Watch bar', 'Calendar · 3 rows', 'Clock', 'Forecast bar', 'Radar bar',
    'Forecast graph · 66 h · 4 rows']);
  assert.equal(editorAddChips(body).indexOf('Daily summary'), -1);
  assert.equal(body.indexOf(hint), -1);
});

test('the editor on a Pebble Time 2: Daily summary\'s row, its Edit, its ≡ anywhere and its ✕, each stored at once', () => {
  const page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'rm', j: 1 });
  page.tapEditor({ se: 'add', k: 'daily' });
  // Its chip puts it right over the bottom graph, a row of its own: its ≡, its name, its Days
  // dropdown (the owner, 2026-12-07: "keep its drop down for the days"), its Edit and its ✕.
  let ed = editorOf(page);
  assert.deepEqual(editorRows(ed.body), ['Watch bar', 'Clock', 'Forecast bar', 'Daily summary · 5 days', 'Forecast graph · 66 h · Fill']);
  assert.deepEqual(dailyKeys(page), ['2', '5', true, true], 'the 2 rows above it, the Watch bar aside');
  const row = editorRow(ed.body, 3);
  assert.ok(row.indexOf('<div class="se-mid"><span class="se-name">Daily summary</span><span class="se-ctl">'
    + ui.dropdown('5 days', { 'data-se': 'size', 'data-j': 3, 'aria-haspopup': 'dialog', 'aria-label': 'Days: 5 days' })
    + ui.editButton('Edit', { 'data-se': 'edit', 'data-j': 3, 'aria-haspopup': 'dialog',
      'aria-label': 'Edit Daily summary' }) + '</span></div>') !== -1, row);
  assert.notEqual(row.indexOf('data-grip="3"'), -1, 'it moves by its ≡');
  assert.notEqual(row.indexOf('aria-label="Remove Daily summary"'), -1);
  // Its Days dropdown, as the forecast graph's row has its length: 3 days from the row itself.
  assert.notEqual(row.indexOf('aria-label="Days: 5 days"'), -1, 'its days dropdown');
  page.tapEditor({ se: 'size', j: 3 });
  assert.equal(sheetTitle(page, 'screenRowSize'), 'Daily summary days');
  assert.deepEqual(sheetOptions(page), ['5 days ✓', '3 days']);
  page.pickOption('screenRowSize', '3');
  assert.deepEqual(editorRows(editorOf(page).body)[3], 'Daily summary · 3 days');
  assert.deepEqual(dailyKeys(page), ['2', '3', true, true], 'stored at once');
  page.tapEditor({ se: 'size', j: 3 });
  page.pickOption('screenRowSize', '5');
  assert.deepEqual(dailyKeys(page), ['2', '5', true, true]);
  page.tapEditor({ se: 'edit', j: 3 });
  page.openModalSelect('dailyEditDays');
  page.pickOption('dailyEditDays', '3');
  page.doneDialog();
  page.tapEditor({ se: 'rm', j: 2 });
  page.tapEditor({ se: 'add', k: 'fcbar' });
  // Its ≡ takes it anywhere under the Watch bar: between the clock and the Forecast bar, over
  // the clock, under the graph.
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Daily summary · 3 days',
    'Forecast graph · 66 h · Fill'], 'a bar goes over the bottom graph and Daily summary right over it');
  page.docDispatch('keydown', { key: 'ArrowUp', target: grip(3), preventDefault() {} });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Daily summary · 3 days', 'Forecast bar',
    'Forecast graph · 66 h · Fill']);
  assert.equal(page.S.viewDaily0, '1');
  page.docDispatch('keydown', { key: 'ArrowUp', target: grip(2), preventDefault() {} });
  assert.deepEqual(editorRows(editorOf(page).body).slice(0, 3), ['Watch bar', 'Daily summary · 3 days', 'Clock']);
  assert.deepEqual([page.S.viewDaily0, page.S.viewTop0], ['0', 'none']);
  page.docDispatch('keydown', { key: 'ArrowUp', target: grip(1), preventDefault() {} });
  assert.equal(editorRows(editorOf(page).body)[0], 'Watch bar', 'never over the Watch bar');
  for (let j = 1; j < 4; j++) {
    page.docDispatch('keydown', { key: 'ArrowDown', target: grip(j), preventDefault() {} });
  }
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Forecast graph · 66 h · Fill',
    'Daily summary · 3 days']);
  assert.deepEqual(dailyKeys(page), ['3', '3', true, true], 'under the graph, its days along');
  assert.equal(cardRows(page.scroll.innerHTML)[0][1], 'Clock · Forecast bar · Forecast graph · Daily summary');
  // The graph's ✕ leaves it.
  page.tapEditor({ se: 'rm', j: 3 });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Daily summary · 3 days']);
  assert.equal(page.S.viewDaily0, '2');
  // Beside the calendar: over it or under it.
  page.tapEditor({ se: 'add', k: 'cal' });
  page.docDispatch('keydown', { key: 'ArrowUp', target: grip(4), preventDefault() {} });
  page.docDispatch('keydown', { key: 'ArrowUp', target: grip(3), preventDefault() {} });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Calendar · 2 rows', 'Daily summary · 3 days', 'Clock',
    'Forecast bar']);
  page.docDispatch('keydown', { key: 'ArrowUp', target: grip(2), preventDefault() {} });
  assert.deepEqual(editorRows(editorOf(page).body).slice(0, 3), ['Watch bar', 'Daily summary · 3 days', 'Calendar · 2 rows']);
  assert.deepEqual([page.S.viewDaily0, page.S.viewTop0], ['0', 'cal'], 'the calendar stays');
  // Its own ✕ takes it off.
  page.tapEditor({ se: 'rm', j: 1 });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Calendar · 2 rows', 'Clock', 'Forecast bar']);
  assert.equal(page.S.viewDaily0, 'none');
});

test('Daily summary\'s Edit opens its editor over the editor: its screen\'s picture, Days, Weather icons and Weekdays, '
  + 'each stored at once, put back by ×', () => {
  const page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'add', k: 'daily' });
  page.tapEditor({ se: 'edit', j: 3 });
  let dlg = page.modal.innerHTML;
  assert.ok(dlg.indexOf('id="esheet-ttl-' + SP.DAILY_SHEET + '">Daily summary</span>') !== -1, 'its dialog');
  assert.ok(dlg.indexOf('<span class="dlg-kick">Default</span>') !== -1, 'opened from the screen');
  // On top, the screen as the watch draws it, at the watch's own size, and nothing too tall.
  assert.ok(dlg.indexOf('<div class="ds-pin"><span class="se-pic-card" role="img" aria-label="Default: Clock · '
    + 'Forecast bar · Daily summary · Forecast graph"><svg class="wpv-scr"') !== -1);
  assert.equal(dlg.indexOf('ui-note'), -1);
  const picture = () => {
    const at = page.modal.innerHTML.indexOf('<div class="ds-pin">');
    return page.modal.innerHTML.slice(at, page.modal.innerHTML.indexOf('</span>', at));
  };
  const before = picture();
  // Its rows, in its order: Days, Weather icons, Weekdays.
  const order = ['data-select="dailyEditDays"', 'data-k="dailyEditIcons"', 'data-k="dailyEditWeekdays"'].map((s) => dlg.indexOf(s));
  assert.ok(order[0] > dlg.indexOf('ds-pin') && order[0] < order[1] && order[1] < order[2], String(order));
  assert.ok(dlg.indexOf('aria-label="Days: 5 days"') !== -1);
  assert.deepEqual(dialogToggle(page, 'dailyEditIcons'), [true, false, '']);
  assert.deepEqual(dialogToggle(page, 'dailyEditWeekdays'), [true, false, '']);
  // Days: both fit under the Forecast bar.
  page.openModalSelect('dailyEditDays');
  assert.deepEqual(sheetOptions(page), ['5 days ✓', '3 days']);
  page.pickOption('dailyEditDays', '3');
  assert.deepEqual(dailyKeys(page), ['2', '3', true, true], 'stored at once');
  assert.notEqual(picture(), before, 'and drawn');
  page.clickModalToggle('dailyEditIcons');
  assert.deepEqual(dailyKeys(page), ['2', '3', false, true]);
  page.clickModalToggle('dailyEditWeekdays');
  assert.deepEqual(dailyKeys(page), ['2', '3', false, false]);
  // × puts back what it changed.
  page.cancelDialog();
  assert.equal(page.modal.innerHTML, '', 'the dialog closed');
  assert.ok(page.editor(), 'back in the editor');
  assert.deepEqual(dailyKeys(page), ['2', '5', true, true]);
  // Done keeps it, the editor repainted.
  page.tapEditor({ se: 'edit', j: 3 });
  page.clickModalToggle('dailyEditWeekdays');
  page.doneDialog();
  assert.deepEqual(dailyKeys(page), ['2', '5', true, false]);
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Daily summary · 5 days',
    'Forecast graph · 66 h · Fill']);
  // Opened again, it reads the screen's row.
  page.tapEditor({ se: 'edit', j: 3 });
  dlg = page.modal.innerHTML;
  assert.ok(dlg.indexOf('aria-label="Days: 5 days"') !== -1);
  assert.deepEqual(dialogToggle(page, 'dailyEditWeekdays'), [false, false, '']);
  page.doneDialog();
});

test('Daily summary\'s editor greys out what the watch has no room for, each saying why, and never takes it', () => {
  const page = bootGeneratedPage(THREE_REGULAR, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'add', k: 'daily' });
  page.tapEditor({ se: 'edit', j: 3 });
  page.openModalSelect('dailyEditDays');
  page.pickOption('dailyEditDays', '3');
  page.clickModalToggle('dailyEditWeekdays');
  page.doneDialog();
  // 3 days without their weekdays fit beside the calendar: its chip is back.
  page.tapEditor({ se: 'add', k: 'cal' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Calendar · 2 rows', 'Clock', 'Forecast bar',
    'Daily summary · 3 days', 'Forecast graph · 66 h · Fill']);
  // Beside its 2 rows, with the forecast graph 2 rows tall, the screen leaves 41 px: 5 days fit (38).
  page.tapEditor({ se: 'edit', j: 4 });
  page.openModalSelect('dailyEditDays');
  assert.deepEqual(sheetOptions(page), ['5 days', '3 days ✓']);
  page.pickOption('dailyEditDays', '3');
  page.doneDialog();
  // Beside its 3 rows, 28 px.
  page.tapEditor({ se: 'size', j: 1 });
  page.pickOption('screenRowSize', '3');
  assert.deepEqual(editorRows(editorOf(page).body)[1], 'Calendar · 3 rows');
  page.tapEditor({ se: 'edit', j: 4 });
  page.openModalSelect('dailyEditDays');
  assert.deepEqual(sheetOptions(page), ['5 days (off: Too tall for the watch)', '3 days ✓']);
  page.pickOption('dailyEditDays', '5');
  assert.deepEqual(dailyKeys(page), ['3', '3', true, false], 'a greyed-out count is never taken');
  assert.deepEqual(dialogToggle(page, 'dailyEditWeekdays'), [false, true, 'Too tall for the watch']);
  page.clickModalToggle('dailyEditWeekdays');
  assert.deepEqual(dailyKeys(page), ['3', '3', true, false], 'nor a greyed-out row');
  // Off always fits; Weather icons on fit again.
  assert.deepEqual(dialogToggle(page, 'dailyEditIcons'), [true, false, '']);
  page.clickModalToggle('dailyEditIcons');
  assert.deepEqual(dailyKeys(page), ['3', '3', false, false]);
  assert.deepEqual(dialogToggle(page, 'dailyEditIcons'), [false, false, '']);
  page.clickModalToggle('dailyEditIcons');
  assert.deepEqual(dailyKeys(page), ['3', '3', true, false]);
  page.doneDialog();
});

test('Daily summary\'s editor on a screen too tall already: the screen editor\'s note under its picture', () => {
  // Too tall even with the forecast graph 2 rows: 3 calendar rows, the clock, a bar and 5 days.
  const tall = [b('strip'), b('cal', { rows: '3' }), b('clock'), b('fcbar'), b('daily', { days: '5', icons: true, wd: true }),
    b('fc', { size: 'fill' })];
  const page = bootGeneratedPage(Object.assign({}, THREE_REGULAR, { layoutPreset: 'custom', viewCount: '1' },
    M.compileKeys(tall, 0)), 'emery');
  page.tapAction('openScreen', 0);
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Calendar · 3 rows', 'Clock', 'Forecast bar',
    'Daily summary · 5 days', 'Forecast graph · 66 h · Fill']);
  page.tapEditor({ se: 'edit', j: 4 });
  assert.ok(page.modal.innerHTML.indexOf(ui.note(SP.TOO_TALL)) > page.modal.innerHTML.indexOf('ds-pin'));
  // What makes it shorter is never greyed out, though the screen stays too tall: it is how to
  // make room.
  page.openModalSelect('dailyEditDays');
  assert.deepEqual(sheetOptions(page), ['5 days ✓', '3 days']);
  page.pickOption('dailyEditDays', '3');
  assert.deepEqual(dailyKeys(page), ['3', '3', true, true]);
  assert.notEqual(page.modal.innerHTML.indexOf(ui.note(SP.TOO_TALL)), -1, 'still too tall');
  assert.deepEqual(dialogToggle(page, 'dailyEditIcons'), [true, false, '']);
  assert.deepEqual(dialogToggle(page, 'dailyEditWeekdays'), [true, false, '']);
  page.clickModalToggle('dailyEditWeekdays');
  assert.deepEqual(dailyKeys(page), ['3', '3', true, false]);
  assert.equal(page.modal.innerHTML.indexOf('ui-note'), -1, 'it fits now');
  page.doneDialog();
});

test('Daily summary\'s Bold values are each screen\'s own: the page\'s first visit stores the Bold values switch for '
  + 'each screen, as the phone reads it until then, with nothing to save (ADR 0015)', () => {
  const bolds = (S) => [0, 1, 2].map((i) => S['viewDailyBold' + i]);
  let page = bootGeneratedPage(Object.assign({ statusBoldAll: true, viewDailyBold1: false }, THREE), 'emery');
  assert.deepEqual(bolds(page.S), [true, false, true], 'a screen\'s own kept');
  assert.deepEqual(bolds(page.stored()), [true, false, true], 'and Save stores them');
  page.tapAction('openScreen', 0);
  assert.equal(page.window.document.getElementById('revert').hidden, true, 'no change to save');
  page = bootGeneratedPage(THREE_REGULAR, 'emery');
  assert.deepEqual(bolds(page.S), [false, false, false], 'the switch off');
  page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  assert.deepEqual(bolds(page.S), [true, true, true], 'a new install\'s switch, on');
  // A watch without Daily summary stores none.
  page = bootGeneratedPage(Object.assign({ statusBoldAll: true }, THREE), 'basalt');
  assert.deepEqual(bolds(page.S), [undefined, undefined, undefined]);
});

test('Daily summary\'s editor: Bold values as the screen has it, stored at once, put back by ×; 5 days bold fit under '
  + 'the Forecast bar, and 3 days, counted with each high over its low beside the icon (ADR 0015)', () => {
  const page = bootGeneratedPage(Object.assign({ statusBoldAll: true }, THREE), 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'add', k: 'daily' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Daily summary · 5 days',
    'Forecast graph · 66 h · Fill']);
  assert.deepEqual(dailyKeys(page).concat(page.S.viewDailyBold0), ['2', '5', true, true, true], 'bold, as stored');
  page.tapEditor({ se: 'edit', j: 3 });
  const dlg = page.modal.innerHTML;
  assert.ok(dlg.indexOf('data-k="dailyEditWeekdays"') < dlg.indexOf('data-k="dailyEditBold"'), 'its last row');
  assert.ok(dlg.indexOf('<div class="lbl">Bold values</div>') !== -1);
  assert.deepEqual(dialogToggle(page, 'dailyEditBold'), [true, false, '']);
  page.openModalSelect('dailyEditDays');
  assert.deepEqual(sheetOptions(page), ['5 days ✓', '3 days']);
  page.pickOption('dailyEditDays', '3');
  assert.deepEqual(dailyKeys(page).concat(page.S.viewDailyBold0), ['2', '3', true, true, true]);
  page.clickModalToggle('dailyEditBold');
  assert.equal(page.S.viewDailyBold0, false, 'stored at once');
  assert.equal(page.S.statusBoldAll, true, 'the graph\'s own Bold values stays');
  page.cancelDialog();
  assert.deepEqual(dailyKeys(page).concat(page.S.viewDailyBold0), ['2', '5', true, true, true], '× puts both back');
});

test('Daily summary\'s editor greys out Bold values where the icon beside each high over its low has no room, and '
  + 'never Bold values off', () => {
  const page = bootGeneratedPage(THREE_REGULAR, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'add', k: 'daily' });
  page.tapEditor({ se: 'edit', j: 3 });
  page.openModalSelect('dailyEditDays');
  page.pickOption('dailyEditDays', '3');
  page.clickModalToggle('dailyEditWeekdays');
  page.doneDialog();
  page.tapEditor({ se: 'add', k: 'cal' });
  page.tapEditor({ se: 'size', j: 1 });
  page.pickOption('screenRowSize', '3');
  // Beside the 3-row calendar 3 days without their weekdays have 28 px, the forecast graph 2 rows
  // tall; bold, with the icons, they count 35.
  page.tapEditor({ se: 'edit', j: 4 });
  assert.deepEqual(dialogToggle(page, 'dailyEditBold'), [false, true, 'Too tall for the watch']);
  page.clickModalToggle('dailyEditBold');
  assert.deepEqual(dailyKeys(page).concat(page.S.viewDailyBold0), ['3', '3', true, false, false], 'never taken');
  // Without the icons a bold high|low is as tall as a regular one.
  page.clickModalToggle('dailyEditIcons');
  assert.deepEqual(dialogToggle(page, 'dailyEditBold'), [false, false, '']);
  page.clickModalToggle('dailyEditBold');
  assert.deepEqual(dailyKeys(page).concat(page.S.viewDailyBold0), ['3', '3', false, false, true]);
  // Bold, the icons have no room now; Bold values off always fits.
  assert.deepEqual(dialogToggle(page, 'dailyEditIcons'), [false, true, 'Too tall for the watch']);
  assert.deepEqual(dialogToggle(page, 'dailyEditBold'), [true, false, '']);
  page.clickModalToggle('dailyEditBold');
  assert.equal(page.S.viewDailyBold0, false);
  page.doneDialog();
});

test('Daily summary\'s editor: Stack high and low, off until the screen turns it on, stored at once, put back by ×; '
  + 'room for it at 5 days (55 px, as without), greyed out where there is none, and never Stack high and low off',
() => {
  const page = bootGeneratedPage(THREE_REGULAR, 'emery');
  const HINT = 'Shows each day\'s high above its low instead of <b>21|14</b>.';
  page.tapAction('openScreen', 0);
  // The Calendar makes room for 5 days (55 px of the 60 the screen leaves with the forecast graph's
  // full 3 rows: Daily summary's chip keeps them).
  page.tapEditor({ se: 'add', k: 'daily' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Daily summary · 5 days',
    'Forecast graph · 66 h · Fill']);
  assert.equal(page.S.viewDailyStack0, undefined, 'a new screen\'s Daily summary stores none: off');
  page.tapEditor({ se: 'edit', j: 3 });
  let dlg = page.modal.innerHTML;
  assert.ok(dlg.indexOf('data-k="dailyEditBold"') < dlg.indexOf('data-k="dailyEditStack"'), 'its last row');
  assert.ok(dlg.indexOf('<div class="lbl">Stack high and low</div>') !== -1);
  const picture = () => {
    const at = page.modal.innerHTML.indexOf('<div class="ds-pin">');
    return page.modal.innerHTML.slice(at, page.modal.innerHTML.indexOf('</span>', at));
  };
  // 5 days with their weekdays stacked count 55 px, as without: the icon beside each high over its
  // low, as Bold values draws them (the owner, 19 Dec).
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [false, false, HINT]);
  let before = picture();
  page.clickModalToggle('dailyEditStack');
  assert.equal(page.S.viewDailyStack0, true, 'stored at once');
  assert.notEqual(picture(), before, 'and drawn');
  assert.equal(page.modal.innerHTML.indexOf('ui-note'), -1, 'nothing too tall');
  page.cancelDialog();
  assert.equal(page.S.viewDailyStack0, undefined, '× puts it back');
  // With the Radar bar too the screen leaves 67 px, the forecast graph 2 rows tall.
  page.tapEditor({ se: 'add', k: 'radarbar' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Radar bar',
    'Daily summary · 5 days', 'Forecast graph · 66 h · Fill']);
  page.tapEditor({ se: 'edit', j: 4 });
  // 5 days with their weekdays stacked (55 px): room for them, stored at once and drawn.
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [false, false, HINT]);
  before = picture();
  page.clickModalToggle('dailyEditStack');
  assert.equal(page.S.viewDailyStack0, true, 'stored at once');
  assert.notEqual(picture(), before, 'and drawn');
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, false, HINT]);
  // Stacked, the weekdays are free either way (55 and 38 px); 3 days stacked fit with them (52 px).
  assert.deepEqual(dialogToggle(page, 'dailyEditWeekdays'), [true, false, '']);
  page.clickModalToggle('dailyEditWeekdays');
  assert.deepEqual(dialogToggle(page, 'dailyEditWeekdays'), [false, false, '']);
  page.openModalSelect('dailyEditDays');
  assert.deepEqual(sheetOptions(page), ['5 days ✓', '3 days']);
  page.pickOption('dailyEditDays', '3');
  page.clickModalToggle('dailyEditWeekdays');
  assert.deepEqual(dailyKeys(page).concat(page.S.viewDailyStack0), ['3', '3', true, true, true], 'under both bars');
  page.openModalSelect('dailyEditDays');
  assert.deepEqual(sheetOptions(page), ['5 days', '3 days ✓']);
  page.pickOption('dailyEditDays', '3');
  page.clickModalToggle('dailyEditStack');
  assert.equal(page.S.viewDailyStack0, false);
  page.clickModalToggle('dailyEditStack');
  assert.equal(page.S.viewDailyStack0, true);
  page.doneDialog();
  // Opened again, it reads the screen's row; × puts back what it changed.
  page.tapEditor({ se: 'edit', j: 4 });
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, false, HINT]);
  page.clickModalToggle('dailyEditStack');
  assert.equal(page.S.viewDailyStack0, false);
  page.cancelDialog();
  assert.equal(page.S.viewDailyStack0, true, '× puts it back');
  // Save stores it, the screen's own.
  assert.equal(page.stored().viewDailyStack0, true);
  // Under a 3-row Calendar and the clock 3 days fit over the graph (38 px), not stacked (52): greyed
  // out, saying why, and never taken.
  const calList = [b('strip'), b('cal'), b('clock'), b('daily', { days: '3', icons: true, wd: true }),
    b('fc', { size: 'fill' })];
  const cal = bootGeneratedPage(Object.assign({}, THREE_REGULAR, { layoutPreset: 'custom', viewCount: '1' },
    M.compileKeys(calList, 0)), 'emery');
  cal.tapAction('openScreen', 0);
  cal.tapEditor({ se: 'edit', j: 3 });
  assert.equal(cal.modal.innerHTML.indexOf('ui-note'), -1, 'premise: the screen fits');
  assert.deepEqual(dialogToggle(cal, 'dailyEditStack'), [false, true, 'Too tall for the watch']);
  cal.clickModalToggle('dailyEditStack');
  assert.notEqual(cal.S.viewDailyStack0, true, 'never taken');
});

test('Daily summary\'s editor: Stack high and low reads on and greyed out with Bold values and Weather icons, at 3 days '
  + 'and at 5, where the watch stacks them anyway, and follows Days, Bold values and Weather icons as they change', () => {
  const page = bootGeneratedPage(Object.assign({ viewLength0: '72' }, THREE), 'emery');
  const HINT = 'Shows each day\'s high above its low instead of <b>21|14</b>.';
  const ANYWAY = 'Always on with Bold values and Weather icons.';
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'add', k: 'daily' });
  page.tapEditor({ se: 'edit', j: 3 });
  page.openModalSelect('dailyEditDays');
  page.pickOption('dailyEditDays', '3');
  assert.deepEqual(dailyKeys(page).concat(page.S.viewDailyBold0), ['2', '3', true, true, true]);
  // The watch draws each high over its low beside the icon: the switch says so, and stores nothing.
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, true, ANYWAY]);
  page.clickModalToggle('dailyEditStack');
  assert.equal(page.S.viewDailyStack0, false, 'the screen\'s own kept: off');
  // Bold values off, the screen's own again: off, and on stores it.
  page.clickModalToggle('dailyEditBold');
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [false, false, HINT]);
  page.clickModalToggle('dailyEditStack');
  assert.equal(page.S.viewDailyStack0, true);
  // Bold values on again: on and greyed out, the screen's own kept.
  page.clickModalToggle('dailyEditBold');
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, true, ANYWAY]);
  assert.equal(page.S.viewDailyStack0, true);
  page.clickModalToggle('dailyEditStack');
  // Weather icons off: the watch stacks them as the screen says, on here.
  page.clickModalToggle('dailyEditIcons');
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, false, HINT]);
  page.clickModalToggle('dailyEditStack');
  assert.equal(page.S.viewDailyStack0, false);
  // Icons on again, then 5 days: bold, each high over its low beside the icon there too (the owner,
  // 12 Dec: "lock stack on with bold at 5 days too").
  page.clickModalToggle('dailyEditIcons');
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, true, ANYWAY]);
  page.openModalSelect('dailyEditDays');
  page.pickOption('dailyEditDays', '5');
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, true, ANYWAY]);
  // Bold values off at 5 days: the screen's own, off, and room for it stacked beside the icon, as
  // with Bold values (55 px: docs/adr/0015, its 2026-12-19 amendment).
  page.clickModalToggle('dailyEditBold');
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [false, false, HINT]);
  page.doneDialog();
  assert.equal(page.stored().viewDailyStack0, false);
});

test('Daily summary\'s editor: Bold values off at 5 days with the icons and the screen\'s own Stack high and low '
  + 'keeps each high over its low beside its icon, no taller beside two bars (the owner, 19 Dec)', () => {
  // Two bars leave 67 px, the forecast graph 2 rows tall: 5 days bold fit, each high over its low
  // beside its icon (55 px). Without Bold values the screen's own Stack high and low draws them
  // there too (the icon went over the high, 72 px, and Bold values off was greyed out).
  const list = [b('strip'), b('clock'), b('fcbar'), b('radarbar'),
    b('daily', { days: '5', icons: true, wd: true, bold: true, stack: true }), b('fc', { size: 'fill' })];
  const page = bootGeneratedPage(Object.assign({}, THREE_REGULAR, { layoutPreset: 'custom', viewCount: '1' },
    M.compileKeys(list, 0)), 'emery');
  const ANYWAY = 'Always on with Bold values and Weather icons.';
  const HINT = 'Shows each day\'s high above its low instead of <b>21|14</b>.';
  page.tapAction('openScreen', 0);
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Radar bar',
    'Daily summary · 5 days', 'Forecast graph · 66 h · Fill']);
  page.tapEditor({ se: 'edit', j: 4 });
  assert.equal(page.modal.innerHTML.indexOf('ui-note'), -1, 'premise: the screen fits');
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, true, ANYWAY]);
  assert.deepEqual(dialogToggle(page, 'dailyEditBold'), [true, false, '']);
  page.clickModalToggle('dailyEditBold');
  assert.equal(page.S.viewDailyBold0, false, 'taken');
  assert.equal(page.modal.innerHTML.indexOf('ui-note'), -1, 'the screen still fits');
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, false, HINT]);
  // The weekdays stay free, on and off, and Bold values on again.
  assert.deepEqual(dialogToggle(page, 'dailyEditWeekdays'), [true, false, '']);
  assert.deepEqual(dialogToggle(page, 'dailyEditBold'), [false, false, '']);
  page.clickModalToggle('dailyEditWeekdays');
  assert.equal(page.S.viewDailyWeekdays0, false);
  assert.deepEqual(dialogToggle(page, 'dailyEditWeekdays'), [false, false, '']);
  page.doneDialog();
  assert.equal(page.stored().viewDailyBold0, false);
  assert.equal(page.stored().viewDailyStack0, true);
});

test('Daily summary\'s chip on a screen that stacks its numbers: 3 days, then Bold values off, then Stack high and low '
  + 'off where only that fits, before the Calendar goes', () => {
  // Under the calendar and the clock, 3 days fit over the graph (38 px), not stacked (52).
  let page = bootGeneratedPage(Object.assign({ viewDailyStack0: true }, THREE_REGULAR), 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'rm', j: 3 });
  page.tapEditor({ se: 'add', k: 'daily' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Calendar · 2 rows', 'Clock', 'Daily summary · 3 days',
    'Forecast graph · 66 h · Fill']);
  assert.deepEqual(dailyKeys(page).concat(page.S.viewDailyStack0), ['2', '3', true, true, false], 'stacked off');
  // Without the calendar 5 days stacked fit, as tall as without (55 px: the icon beside each high
  // over its low, the owner, 19 Dec): it keeps the screen's own.
  page = bootGeneratedPage(Object.assign({ viewDailyStack0: true }, THREE_REGULAR), 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'add', k: 'daily' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Daily summary · 5 days',
    'Forecast graph · 66 h · Fill']);
  assert.deepEqual([page.S.viewTop0].concat(dailyKeys(page), page.S.viewDailyStack0), ['none', '2', '5', true, true,
    true]);
  // Its editor opens on the screen's own Stack high and low: on.
  page.tapEditor({ se: 'edit', j: 3 });
  assert.deepEqual(dialogToggle(page, 'dailyEditStack'), [true, false,
    'Shows each day\'s high above its low instead of <b>21|14</b>.']);
  page.doneDialog();
});

test('Daily summary\'s chip on a bold screen: 3 days, then Bold values off where only that fits, before the Calendar '
  + 'goes', () => {
  let page = bootGeneratedPage(Object.assign({ statusBoldAll: true }, THREE), 'emery');
  page.tapAction('openScreen', 0);
  // Under the calendar and the clock, 3 days fit over the graph, but not bold.
  page.tapEditor({ se: 'rm', j: 3 });
  let body = editorOf(page).body;
  assert.deepEqual(editorRows(body), ['Watch bar', 'Calendar · 2 rows', 'Clock', 'Forecast graph · 66 h · Fill']);
  assert.equal(body.indexOf(SP.DAILY_FOR_CAL), -1, 'the Calendar stays');
  page.tapEditor({ se: 'add', k: 'daily' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Calendar · 2 rows', 'Clock', 'Daily summary · 3 days',
    'Forecast graph · 66 h · Fill']);
  assert.deepEqual(dailyKeys(page).concat(page.S.viewDailyBold0), ['2', '3', true, true, false]);
  // With a second bar, without the Calendar too.
  page = bootGeneratedPage(Object.assign({ statusBoldAll: true }, THREE), 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'add', k: 'radarbar' });
  page.tapEditor({ se: 'add', k: 'daily' });
  assert.deepEqual(editorRows(editorOf(page).body), ['Watch bar', 'Clock', 'Forecast bar', 'Radar bar', 'Daily summary · 3 days',
    'Forecast graph · 66 h · Fill']);
  assert.deepEqual([page.S.viewTop0].concat(dailyKeys(page), page.S.viewDailyBold0), ['none', '3', '3', true, true,
    false]);
});

test('the editor on a Pebble Time 2: the forecast graph\'s Forecast length, before its size, a pick the screen\'s own at once (docs/adr/0016)', () => {
  const page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  // No length of its own yet (stored before the length was the screen's): it draws the one its
  // graph stores, the long span, 66 hours with DWD's full feed.
  assert.equal(page.S.viewLength0, undefined, 'premise: none of its own');
  const row = editorRow(editorOf(page).body, 4);
  assert.ok(row.indexOf('<span class="se-ctl">' + ui.dropdown('66 h', { 'data-se': 'len', 'data-j': 4, 'aria-haspopup': 'dialog',
    'aria-label': 'Forecast length: 66 h' }) + ui.dropdown('Fill', { 'data-se': 'size', 'data-j': 4, 'aria-haspopup': 'dialog',
    'aria-label': 'Size: Fill' })) !== -1, row);
  // Its picker over the editor, titled by what it sets, each length saying what it shows.
  page.tapEditor({ se: 'len', j: 4 });
  assert.ok(page.editor(), 'the editor stays under the picker');
  assert.equal(sheetTitle(page, 'screenRowSize'), 'Forecast length');
  const desc = (v) => require('../../../src/pkjs/config-ui/lib/html.js').esc(SP.LENGTH_DESC[v]);
  assert.deepEqual(sheetOptions(page), ['12 h (The next 12 hours, in wider columns.)', '24 h (The next 24 hours.)',
    '66 h ✓ (' + desc('48') + ')', '3 days (' + desc('72') + ')', '5 days (' + desc('120') + ')'],
    'a length changes no height, so none is greyed out');
  // The length it draws already is no pick: nothing is stored.
  page.pickOption('screenRowSize', '48');
  assert.equal(page.S.viewLength0, undefined);
  assert.equal(page.S.layoutPreset !== 'custom', true, 'not even an edit');
  page.tapEditor({ se: 'len', j: 4 });
  page.pickOption('screenRowSize', '120');
  assert.equal(page.S.viewLength0, '120', 'the screen\'s own from then on');
  assert.equal(page.S.forecastHours, '48', 'its graph keeps the length it stores');
  assert.equal(editorRows(editorOf(page).body)[4], 'Forecast graph · 5 days · Fill', 'the editor repaints as the picker closes');
  // The size picker still sets the size alone.
  page.tapEditor({ se: 'size', j: 4 });
  assert.equal(sheetTitle(page, 'screenRowSize'), 'Forecast graph size');
  page.pickOption('screenRowSize', '3');
  assert.equal(editorRows(editorOf(page).body)[4], 'Forecast graph · 5 days · 3 rows');
  assert.equal(page.S.viewLength0, '120', 'the size leaves the length');
  // Every other watch keeps 24 hours: no length to pick.
  const basalt = bootGeneratedPage(THREE);
  basalt.tapAction('openScreen', 0);
  assert.equal(editorOf(basalt).body.indexOf('data-se="len"'), -1);
});

test('the editor on a Pebble Time 2: on a screen too tall already every Forecast length can be picked, none making it taller', () => {
  // 3 calendar rows, two bars and a 4-row graph: too tall for the watch (docs/adr/0015).
  const tall = { provider: 'dwd', layoutPreset: 'custom', radarMode: 'graph', healthMode: 'off', viewCount: '1',
    viewTop0: 'cal3', viewBody0: 'forecast', viewBodySize0: '4', viewUpper0: 'weather', viewLower0: 'radar',
    viewStyle0: '1', viewOrder0: 'TCAB' };
  const page = bootGeneratedPage(tall, 'emery');
  page.tapAction('openScreen', 0);
  assert.ok(editorOf(page).body.indexOf('Too tall for the watch. Remove a row or make a graph smaller.') !== -1,
    'premise: the screen is too tall');
  const rows = editorRows(editorOf(page).body), j = rows.findIndex((r) => /^Forecast graph/.test(r));
  // A size that keeps it too tall is greyed out, as before.
  page.tapEditor({ se: 'size', j: j });
  assert.ok(sheetOptions(page).some((o) => /Too tall for the watch/.test(o)), 'the size picker greys');
  page.pickOption('screenRowSize', '4');
  // A length never does: none is greyed, and a pick is taken.
  page.tapEditor({ se: 'len', j: j });
  assert.deepEqual(sheetOptions(page).filter((o) => /\(off: /.test(o)), [], 'no length greyed out');
  page.pickOption('screenRowSize', '120');
  assert.equal(page.S.viewLength0, '120');
});

/**
 * A row of the open dialog by its key: its options as [label, value, picked] (none for a toggle),
 * whether a toggle is on (null for none), whether the row is greyed out, and the line under it.
 * @param {Object} page A bootGeneratedPage handle.
 * @param {string} key The row's key.
 * @returns {{options: Array<Array>, on: ?boolean, muted: boolean, hint: string}}
 */
function sheetRow(page, key) {
  const html = page.modal.innerHTML;
  const at = html.indexOf('data-k="' + key + '"');
  assert.ok(at !== -1, key + ' is in the open dialog');
  const from = html.lastIndexOf('<div class="row', at);
  const end = ['<div class="row', '<button type="button" class="row', '</div></div><div class="card']
    .map((s) => html.indexOf(s, at)).filter((n) => n !== -1).reduce((a, n) => Math.min(a, n), html.length);
  const row = html.slice(from, end);
  const options = [...row.matchAll(new RegExp('<button aria-pressed="(?:true|false)" class="(on)?" data-k="' + key + '" data-v="([^"]*)">([^<]*)</button>', 'g'))]
    .map((m) => [m[3], m[2], m[1] === 'on']);
  const sw = new RegExp('<button class="sw( on)?" data-k="' + key + '"').exec(row);
  const hint = /<div class="hint"[^>]*>([^<]*)<\/div>/.exec(row);
  return { options, on: sw ? Boolean(sw[1]) : null, muted: /^<div class="row[^"]*\bdis\b/.test(row), hint: hint ? hint[1] : '' };
}

/**
 * Screen i's own graph display as stored: viewHighLow, viewGridLines, viewGridValues, viewShading.
 * @param {Object} page A bootGeneratedPage handle.
 * @param {number} i The screen.
 * @returns {Array}
 */
function displayKeys(page, i) {
  return GD.viewKeys(i).map((k) => page.S[k]);
}

/**
 * The picture pinned atop the open dialog (a sheet over the screen editor).
 * @param {Object} page A bootGeneratedPage handle.
 * @returns {string}
 */
function pinned(page) {
  const html = page.modal.innerHTML, at = html.indexOf('<div class="ds-pin">');
  assert.ok(at !== -1, 'a picture pinned');
  return html.slice(at, html.indexOf('</div></div></div>', at));
}

test('the editor on a Pebble Time 2: the forecast graph\'s Edit opens its sheet over the editor: its screen\'s picture, '
  + 'High and low, Grid lines, Grid line values and Day / night shading, each the screen\'s own at once, put back by ×', () => {
  const page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  assert.deepEqual(displayKeys(page, 0), [undefined, undefined, undefined, undefined], 'premise: none of its own');
  page.tapEditor({ se: 'edit', j: 4 });
  let dlg = page.modal.innerHTML;
  assert.ok(dlg.indexOf('id="esheet-ttl-' + SP.GRAPH_SHEET + '">Forecast graph</span>') !== -1, 'its sheet');
  assert.ok(dlg.indexOf('<span class="dlg-kick">Default</span>') !== -1, 'opened from the screen');
  assert.ok(page.editor(), 'the editor under it');
  // On top, the screen as the watch draws it, at the watch's own size.
  assert.ok(dlg.indexOf('<div class="ds-pin"><span class="se-pic-card" role="img" aria-label="Default: Calendar · Clock · '
    + 'Forecast bar · Forecast graph"><svg class="wpv-scr"') !== -1);
  // Its rows in order, then Edit graph. Without a feels-like or dew point line there is no scale
  // to show, so no More options.
  const order = ['data-k="screenGraphHighLow"', 'data-k="screenGraphGridLines"', 'data-k="screenGraphGridValues"',
    'data-k="screenGraphShading"', 'data-action="screenGraphEditGraph"'].map((t) => dlg.indexOf(t));
  assert.ok(order.every((n, x) => n > dlg.indexOf('ds-pin') && (x === 0 || n > order[x - 1])), String(order));
  assert.equal(dlg.indexOf('More options'), -1);
  // What the screen shows, its graph's as stored: On graph, no grid lines, the shading.
  assert.deepEqual(sheetRow(page, 'screenGraphHighLow').options, [['On axis', 'axis', false], ['On graph', 'graph', true],
    ['Off', 'off', false]], 'at 66 h, the three');
  assert.equal(sheetRow(page, 'screenGraphHighLow').hint, 'Shows the temperature\'s high and low on the graph, without an axis.');
  assert.deepEqual([sheetRow(page, 'screenGraphGridLines').on, sheetRow(page, 'screenGraphShading').on], [false, true]);
  assert.equal(sheetRow(page, 'screenGraphGridValues').muted, true);
  // Each change is the screen's own at once, and drawn; the graph keeps its own.
  let before = pinned(page);
  page.tapSegment('screenGraphHighLow', 'axis', 'modal');
  assert.deepEqual(displayKeys(page, 0), ['axis', '', 'right', ''],
    'High and low its own, Grid line values Right with it in place of its graph\'s Auto, the rest its graph\'s');
  assert.equal(sheetRow(page, 'screenGraphHighLow').hint, 'Shows the temperature\'s high and low on an axis at the graph\'s left.');
  assert.notEqual(pinned(page), before, 'and drawn');
  before = pinned(page);
  page.clickModalToggle('screenGraphGridLines');
  assert.deepEqual(displayKeys(page, 0), ['axis', true, 'right', '']);
  assert.notEqual(pinned(page), before);
  page.tapSegment('screenGraphGridValues', 'off', 'modal');
  page.clickModalToggle('screenGraphShading');
  assert.deepEqual(displayKeys(page, 0), ['axis', true, 'off', false]);
  assert.deepEqual([page.S.forecastAxisNumbers, page.S.gridLines, page.S.gridValues, page.S.dayNightShading],
    ['graph', false, 'auto', true], 'the graph\'s own as stored');
  // × puts back what it changed: the screen as it was, its preset too.
  page.cancelDialog();
  assert.equal(page.modal.innerHTML, '', 'the sheet closed');
  assert.ok(page.editor(), 'back in the editor');
  assert.deepEqual(displayKeys(page, 0), [undefined, undefined, undefined, undefined]);
  assert.equal(page.S.layoutPreset, 'compactCal');
  // Done keeps it, the editor repainted: On axis gives the long span fewer hours (its axis strip).
  assert.equal(editorRows(editorOf(page).body)[4], 'Forecast graph · 66 h · Fill');
  page.tapEditor({ se: 'edit', j: 4 });
  page.tapSegment('screenGraphHighLow', 'axis', 'modal');
  page.clickModalToggle('screenGraphGridLines');
  page.doneDialog();
  assert.equal(page.modal.innerHTML, '', 'Done closes it');
  assert.deepEqual(displayKeys(page, 0), ['axis', true, 'right', '']);
  assert.equal(editorRows(editorOf(page).body)[4], 'Forecast graph · 58 h · Fill');
  // Opened again, it reads the screen's own.
  page.tapEditor({ se: 'edit', j: 4 });
  assert.deepEqual(sheetRow(page, 'screenGraphHighLow').options.filter((o) => o[2]).map((o) => o[1]), ['axis']);
  assert.deepEqual([sheetRow(page, 'screenGraphGridLines').on, sheetRow(page, 'screenGraphGridValues').muted], [true, false]);
  page.doneDialog();
});

test('the forecast graph\'s sheet: High and low\'s options follow the screen\'s own length, no On axis at 3 or 5 days, where '
  + 'a stored On axis stays stored and shows as On graph (ADR 0014)', () => {
  const page = bootGeneratedPage(Object.assign({}, THREE, { forecastAxisNumbers: 'axis' }), 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'edit', j: 4 });
  assert.deepEqual(sheetRow(page, 'screenGraphHighLow').options.map((o) => o[0]), ['On axis', 'On graph', 'Off']);
  page.doneDialog();
  // At 5 days: On graph and Off, the graph's On axis shown as On graph, which the watch draws.
  page.tapEditor({ se: 'len', j: 4 });
  page.pickOption('screenRowSize', '120');
  page.tapEditor({ se: 'edit', j: 4 });
  let row = sheetRow(page, 'screenGraphHighLow');
  assert.deepEqual(row.options, [['On graph', 'graph', true], ['Off', 'off', false]]);
  assert.equal(row.hint, 'Shows the temperature\'s high and low on the graph, without an axis.');
  // Grid line values' Auto stands on both sides, as on every 3- and 5-day graph (the owner, 19 Dec).
  page.clickModalToggle('screenGraphGridLines');
  assert.deepEqual(sheetRow(page, 'screenGraphGridValues').options.filter((o) => o[2]).map((o) => o[1]), ['both']);
  page.cancelDialog();
  assert.deepEqual([page.S.viewHighLow0, page.S.forecastAxisNumbers], ['', 'axis'], 'On axis stays stored, the graph\'s');
  // Off is the screen's own; back at 24 hours the three again, Off picked.
  page.tapEditor({ se: 'edit', j: 4 });
  page.tapSegment('screenGraphHighLow', 'off', 'modal');
  page.doneDialog();
  assert.equal(page.S.viewHighLow0, 'off');
  page.tapEditor({ se: 'len', j: 4 });
  page.pickOption('screenRowSize', '24');
  page.tapEditor({ se: 'edit', j: 4 });
  assert.deepEqual(sheetRow(page, 'screenGraphHighLow').options, [['On axis', 'axis', false], ['On graph', 'graph', false],
    ['Off', 'off', true]]);
  page.doneDialog();
  // A screen's own On axis at 3 days: shown as On graph, kept stored as long as nothing else is picked.
  const days = { provider: 'dwd', layoutPreset: 'custom', radarMode: 'off', healthMode: 'off', viewCount: '1', viewTop0: 'cal',
    viewBody0: 'forecast', viewStyle0: '1', viewLength0: '72', viewHighLow0: 'axis' };
  const d = bootGeneratedPage(days, 'emery');
  d.tapAction('openScreen', 0);
  const j = M.idxOf(M.screensOf(d.S, platform.computeEnv({ platform: 'emery' }))[0], 'fc');
  d.tapEditor({ se: 'edit', j: j });
  assert.deepEqual(sheetRow(d, 'screenGraphHighLow').options, [['On graph', 'graph', true], ['Off', 'off', false]]);
  d.clickModalToggle('screenGraphShading');
  d.doneDialog();
  assert.deepEqual(displayKeys(d, 0), ['axis', '', '', false], 'its On axis kept');
});

test('the forecast graph\'s sheet: Grid line values greyed out until Grid lines is on, Auto showing the side High and low '
  + 'leaves free; the grid\'s steps in the watch\'s unit', () => {
  const page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'edit', j: 4 });
  const side = () => sheetRow(page, 'screenGraphGridValues').options.filter((o) => o[2]).map((o) => o[1]);
  let values = sheetRow(page, 'screenGraphGridValues');
  assert.deepEqual([values.muted, values.hint], [true, 'To show values here, turn on Grid lines.']);
  assert.deepEqual(side(), ['right'], 'Auto shows Right beside High and low On graph');
  assert.equal(sheetRow(page, 'screenGraphGridLines').hint, 'Draws a dotted line every 5°, and a dashed one at 0° and every 20°.');
  page.clickModalToggle('screenGraphGridLines');
  values = sheetRow(page, 'screenGraphGridValues');
  assert.deepEqual([values.muted, values.hint], [false, 'Where the lines\' values stand. Off draws the lines alone.']);
  assert.equal(page.S.viewGridValues0, '', 'turning the lines on picks no side');
  // High and low Off: Auto follows to Left. A tap on the side Auto shows stores it.
  page.tapSegment('screenGraphHighLow', 'off', 'modal');
  assert.deepEqual(side(), ['left']);
  assert.equal(page.S.viewGridValues0, '', 'Auto still');
  page.tapSegment('screenGraphGridValues', 'left', 'modal');
  assert.equal(page.S.viewGridValues0, 'left');
  page.tapSegment('screenGraphHighLow', 'graph', 'modal');
  assert.deepEqual(side(), ['left'], 'a stored side stays put');
  page.doneDialog();
  // °F: the steps double.
  const f = bootGeneratedPage(Object.assign({}, THREE, { temperatureUnits: 'f' }), 'emery');
  f.tapAction('openScreen', 0);
  f.tapEditor({ se: 'edit', j: 4 });
  assert.equal(sheetRow(f, 'screenGraphGridLines').hint, 'Draws a dotted line every 10°, and a dashed one at 0° and every 40°.');
});

// The owner, 11 Dec: "so when the high low is shown on the axis, then the gridline values should
// only [offer] none or right, because it would clash with the values on the graph on the left side".
test('the forecast graph\'s sheet: beside High and low On axis Grid line values offers Right and Off alone, says why, '
  + 'and picking On axis stores Right in place of Left, Both or Auto', () => {
  const ON_AXIS_HINT = 'With High and low set to On axis, values show on the right.';
  const page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'edit', j: 4 });
  const values = () => sheetRow(page, 'screenGraphGridValues');
  page.clickModalToggle('screenGraphGridLines');
  page.tapSegment('screenGraphGridValues', 'left', 'modal');
  assert.deepEqual(values().options, [['Left', 'left', true], ['Right', 'right', false], ['Both', 'both', false],
    ['Off', 'off', false]], 'premise: On graph, all four, Left picked');
  // On axis: Left gives way to Right, stored as the screen's own, the sheet's row with it.
  page.tapSegment('screenGraphHighLow', 'axis', 'modal');
  assert.deepEqual(displayKeys(page, 0), ['axis', true, 'right', '']);
  assert.deepEqual(values().options, [['Right', 'right', true], ['Off', 'off', false]], 'Right and Off alone');
  assert.equal(values().hint, ON_AXIS_HINT);
  assert.equal(page.S.screenGraphGridValues, 'right', 'the row follows what is stored');
  // Back On graph, Right stays, and all four are offered again; Both, then On axis: Right again.
  page.tapSegment('screenGraphHighLow', 'graph', 'modal');
  assert.deepEqual(displayKeys(page, 0), ['graph', true, 'right', '']);
  assert.deepEqual(values().options.map((o) => o[1]), ['left', 'right', 'both', 'off']);
  assert.deepEqual(values().options.filter((o) => o[2]).map((o) => o[1]), ['right']);
  assert.equal(values().hint, 'Where the lines\' values stand. Off draws the lines alone.');
  page.tapSegment('screenGraphGridValues', 'both', 'modal');
  page.tapSegment('screenGraphHighLow', 'off', 'modal');
  assert.deepEqual(displayKeys(page, 0), ['off', true, 'both', ''], 'High and low Off leaves Both where it is');
  page.tapSegment('screenGraphHighLow', 'axis', 'modal');
  assert.deepEqual(displayKeys(page, 0), ['axis', true, 'right', '']);
  // Off stays Off beside the axis, and On axis picked again leaves it.
  page.tapSegment('screenGraphGridValues', 'off', 'modal');
  page.tapSegment('screenGraphHighLow', 'graph', 'modal');
  page.tapSegment('screenGraphHighLow', 'axis', 'modal');
  assert.deepEqual(displayKeys(page, 0), ['axis', true, 'off', '']);
  assert.deepEqual(values().options, [['Right', 'right', false], ['Off', 'off', true]]);
  // Grid lines off: the row greyed out, how to show the values, Right and Off still.
  page.clickModalToggle('screenGraphGridLines');
  assert.deepEqual([values().muted, values().hint], [true, 'To show values here, turn on Grid lines.']);
  assert.deepEqual(values().options.map((o) => o[1]), ['right', 'off']);
  page.doneDialog();

  // Stored before, a screen's own Left beside its own On axis, and its graph's Both beside its
  // graph's On axis: each shows as Right, Right and Off offered, and opening stores nothing.
  const env = platform.computeEnv({ platform: 'emery' });
  const custom = { provider: 'dwd', layoutPreset: 'custom', radarMode: 'off', healthMode: 'off', viewCount: '1',
    viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1', viewLength0: '24', viewGridLines0: true };
  const opened = (saved) => {
    const p = bootGeneratedPage(saved, 'emery');
    p.tapAction('openScreen', 0);
    p.tapEditor({ se: 'edit', j: M.idxOf(M.screensOf(p.S, env)[0], 'fc') });
    return p;
  };
  [Object.assign({ viewHighLow0: 'axis', viewGridValues0: 'left' }, custom),
    Object.assign({ forecastAxisNumbers: 'axis', gridValues: 'both' }, custom)].forEach((saved) => {
    const p = opened(saved);
    const row = sheetRow(p, 'screenGraphGridValues');
    assert.deepEqual([row.options, row.hint], [[['Right', 'right', true], ['Off', 'off', false]], ON_AXIS_HINT],
      JSON.stringify(saved));
    assert.deepEqual(GD.ofScreen(p.S, 0), GD.ofScreen(saved, 0), 'opening the sheet stores nothing');
    assert.equal(p.S.screenGraphGridValues, saved.viewGridValues0 || saved.gridValues,
      'the row keeps the side stored, dormant beside the axis, as High and low keeps an On axis at 3 or 5 days');
    p.doneDialog();
  });
  // The picture draws what the watch draws: the values on the right, as a screen storing Right.
  const picture = (side) => {
    const p = opened(Object.assign({ viewHighLow0: 'axis', viewGridValues0: side }, custom));
    const svg = pinned(p);
    p.doneDialog();
    return svg;
  };
  assert.equal(picture('left'), picture('right'), 'Left drawn as Right');
  assert.equal(picture('both'), picture('right'), 'Both drawn as Right');
  assert.notEqual(picture('off'), picture('right'), 'premise: the picture shows where the values stand');
  // A days graph draws a stored On axis On graph (ADR 0014): all four, Left kept at the left.
  const days = opened(Object.assign({}, custom, { forecastAxisNumbers: 'axis', viewLength0: '120', viewGridValues0: 'left' }));
  const row = sheetRow(days, 'screenGraphGridValues');
  assert.deepEqual(row.options.map((o) => o[1]), ['left', 'right', 'both', 'off']);
  assert.deepEqual(row.options.filter((o) => o[2]).map((o) => o[1]), ['left']);
  assert.equal(row.hint, 'Where the lines\' values stand. Off draws the lines alone.');
  days.doneDialog();
});

test('the forecast graph\'s sheet: each screen its own display, saved on the screen; the graph keeps its own (docs/adr/0017)', async () => {
  const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
  // Long on both screens.
  const two = { provider: 'dwd', layoutPreset: 'custom', radarMode: 'off', healthMode: 'off', forecastHours: '24',
    viewCount: '2', viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '2', viewTop1: 'none', viewBody1: 'forecast',
    viewStyle1: '2', graphStyles: GS.withName({ graphStyles: GS.withStyle({}, 1, { forecastHours: '48' }) }, 1, 'Long') };
  const page = bootGeneratedPage(two, 'emery');
  const opened = GS.parse(page.S).styles[1];
  page.tapAction('openScreen', 1);
  const j = M.idxOf(M.screensOf(page.S, platform.computeEnv({ platform: 'emery' }))[1], 'fc');
  page.tapEditor({ se: 'edit', j: j });
  page.clickModalToggle('screenGraphGridLines');
  page.tapSegment('screenGraphGridValues', 'both', 'modal');
  page.doneDialog();
  page.tapEditor({ se: 'close' });
  const blob = await page.save();
  assert.deepEqual([blob.viewGridLines1, blob.viewGridValues1, blob.viewHighLow1, blob.viewShading1], [true, 'both', '', '']);
  assert.equal(GD.ofScreen(blob, 0), null, 'the Default screen draws Long\'s');
  assert.deepEqual(GS.parse(blob).styles[1], opened, 'Long stores none of it');
  assert.equal(blob.gridLines, false, 'nor the first graph');
  // The phone sends each screen's graph at its display: two records, one per look (graph-styles.js graphsIn).
  const env = platform.computeEnv({ platform: 'emery' });
  const shown = GS.graphsShown(blob, env);
  assert.equal(shown.length, 2, 'Long twice: grid lines on Flick 1 only');
});

test('the forecast graph\'s sheet: opened on each screen, its rows show what that screen shows, its own or its graph\'s', () => {
  const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
  // Long on both screens, storing High and low On axis and grid lines; Flick 1 has High and low Off
  // and no shading of its own.
  const long = GS.withStyle({}, 1, { forecastHours: '24', forecastAxisNumbers: 'axis', gridLines: true, gridValues: 'both' });
  const two = { provider: 'dwd', layoutPreset: 'custom', radarMode: 'off', healthMode: 'off', forecastHours: '24',
    viewCount: '2', viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '2', viewTop1: 'none', viewBody1: 'forecast',
    viewStyle1: '2', viewHighLow1: 'off', viewShading1: false, graphStyles: GS.withName({ graphStyles: long }, 1, 'Long') };
  const env = platform.computeEnv({ platform: 'emery' });
  const page = bootGeneratedPage(two, 'emery');
  const picked = (key) => sheetRow(page, key).options.filter((o) => o[2]).map((o) => o[1]);
  const open = (i) => {
    page.tapAction('openScreen', i);
    page.tapEditor({ se: 'edit', j: M.idxOf(M.screensOf(page.S, env)[i], 'fc') });
  };
  open(1);
  assert.deepEqual([picked('screenGraphHighLow'), sheetRow(page, 'screenGraphGridLines').on, picked('screenGraphGridValues'),
    sheetRow(page, 'screenGraphShading').on], [['off'], true, ['both'], false], 'Flick 1: its own, else Long\'s');
  page.doneDialog();
  page.tapEditor({ se: 'close' });
  open(0);
  assert.deepEqual([picked('screenGraphHighLow'), sheetRow(page, 'screenGraphGridLines').on, picked('screenGraphGridValues'),
    sheetRow(page, 'screenGraphShading').on], [['axis'], true, ['right'], true],
  'the Default: Long\'s, its Both shown as the Right it draws beside High and low On axis, nothing of Flick 1\'s');
  page.doneDialog();
  assert.deepEqual([GD.ofScreen(page.S, 0), GD.ofScreen(page.S, 1)],
    [null, { forecastAxisNumbers: 'off', dayNightShading: false }], 'opening a sheet stores nothing');
});

test('the forecast graph\'s sheet: Change layout keeps what the screen showed of its own, as it keeps its length (docs/adr/0017)', () => {
  const env = platform.computeEnv({ platform: 'emery' });
  const page = bootGeneratedPage(THREE, 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'edit', j: 4 });
  page.tapSegment('screenGraphHighLow', 'off', 'modal');
  page.clickModalToggle('screenGraphGridLines');
  page.doneDialog();
  assert.deepEqual(displayKeys(page, 0), ['off', true, '', ''], 'premise: its own');
  page.tapEditor({ se: 'relayout' });
  page.tapEditor({ se: 'pick', id: 'forecast', cal: '3' });
  page.tapEditor({ se: 'addnow' });
  assert.equal(M.screensOf(page.S, env)[0][1].rows, '3', 'premise: the Full calendar');
  assert.deepEqual(displayKeys(page, 0), ['off', true, '', ''], 'kept');
});

test('the forecast graph\'s sheet: the scale every screen shares says so while there are several screens; Larger graph '
  + 'fonts is the Style pane\'s', () => {
  const page = bootGeneratedPage(Object.assign({}, THREE, { secondaryLine: 'feels' }), 'emery');
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'edit', j: 4 });
  let html = page.modal.innerHTML;
  assert.ok(html.indexOf('not only the air temperature. Every screen shares this.') !== -1, 'the scale, with a feels-like line');
  assert.ok(html.indexOf('data-k="forecastAxisScale"') > html.indexOf('data-k="screenGraphShading"'));
  assert.equal(html.indexOf('data-k="largeGraphFont"'), -1, 'Larger graph fonts is not the sheet\'s');
  // One setting: a tap stores it for every screen, and × puts it back.
  page.clickModalToggle('forecastAxisScale');
  assert.equal(page.S.forecastAxisScale, true);
  // The scale goes with the screen's High and low Off.
  page.tapSegment('screenGraphHighLow', 'off', 'modal');
  html = page.modal.innerHTML;
  assert.equal(html.indexOf('data-k="forecastAxisScale"'), -1);
  page.cancelDialog();
  assert.equal(page.S.forecastAxisScale, false);
  // One screen: no tail; a graph without a feels-like or dew point line: no scale.
  const emery = platform.computeEnv({ platform: 'emery' });
  const openSheet = (S) => {
    const one = bootGeneratedPage(S, 'emery');
    one.tapAction('openScreen', 0);
    one.tapEditor({ se: 'edit', j: M.idxOf(M.screensOf(one.S, emery)[0], 'fc') });
    return one.modal.innerHTML;
  };
  html = openSheet({ provider: 'dwd', secondaryLine: 'feels' });
  assert.ok(html.indexOf('not only the air temperature.') !== -1);
  assert.equal(html.indexOf('Every screen shares this.'), -1);
  html = openSheet({ provider: 'dwd' });
  assert.equal(html.indexOf('data-k="forecastAxisScale"'), -1);
  // Larger graph fonts, every graph's labels on every screen, is beside the theme, on the Pebble Time 2 alone.
  const style = (watch) => {
    const p = bootGeneratedPage(THREE, watch);
    p.clickTab('watchface:style');
    return p.scroll.innerHTML;
  };
  assert.match(style('emery'), /Larger graph fonts[\s\S]*Show the graph labels in bigger type\.</);
  assert.equal(style('basalt').indexOf('data-k="largeGraphFont"'), -1);
});

test('the editor on a Pebble Time 2: the sheet\'s Edit graph opens the screen\'s graph over the sheet as the screen shows it, '
  + 'at its length and with its own display, which the graph never stores', () => {
  const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
  const GSP = require('../../../src/pkjs/page/forecast-graphs/graph-styles-page.js');
  // Long stores the long span; the screen draws it at 5 days, a length of its own.
  const two = { provider: 'dwd', layoutPreset: 'custom', radarMode: 'off', healthMode: 'off', forecastHours: '24',
    viewCount: '2', viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1', viewTop1: 'none', viewBody1: 'forecast',
    viewStyle1: '2', viewLength1: '120',
    graphStyles: GS.withName({ graphStyles: GS.withStyle({}, 1, { forecastHours: '48' }) }, 1, 'Long') };
  const e = bootGeneratedPage(two, 'emery');
  e.tapAction('openScreen', 1);
  const j = M.idxOf(M.screensOf(e.S, platform.computeEnv({ platform: 'emery' }))[1], 'fc');
  assert.equal(editorRows(editorOf(e).body)[j], 'Long · 5 days · Fill');
  e.tapEditor({ se: 'edit', j: j });
  assert.ok(sheetRow(e, 'screenGraphHighLow').hint, 'its sheet');
  assert.ok(e.modal.innerHTML.indexOf('Change the graph’s lines, rain bars, and colors, on every screen that shows it.') !== -1);
  e.tapSegment('screenGraphHighLow', 'off', 'modal');
  e.clickModalToggle('screenGraphGridLines');
  e.tapAction('screenGraphEditGraph', undefined, 'modal');
  const dlg = e.modal.innerHTML;
  assert.ok(dlg.indexOf('id="esheet-ttl-graph">Long</span>') !== -1, 'Long\'s dialog');
  assert.ok(dlg.indexOf('<span class="dlg-kick">Forecast graph</span>') !== -1, 'over the sheet');
  assert.ok(dlg.indexOf('data-dlg-back') !== -1, 'its ‹ goes back to the sheet');
  assert.deepEqual([e.S[GSP.AT], e.S.forecastHours, e.S.forecastAxisNumbers, e.S.gridLines], ['120', '120', 'off', true],
    'every row of it reads the screen\'s 5 days and display');
  ['forecastAxisNumbers', 'gridLines', 'gridValues', 'dayNightShading', 'forecastHours'].forEach((key) =>
    assert.equal(dlg.indexOf('data-k="' + key + '"'), -1, 'no ' + key + ' row'));
  e.tapSegment('barSource', 'off', 'modal');
  e.backDialog();
  assert.ok(e.modal.innerHTML.indexOf('id="esheet-ttl-' + SP.GRAPH_SHEET + '"') !== -1, 'back on the sheet');
  assert.deepEqual([e.S.forecastHours, e.S[GSP.SWAP]], ['24', undefined], 'the first graph back in the flat keys');
  e.doneDialog();
  const long = GS.parse(GSP.normalize(e.S)).styles[1];
  assert.deepEqual([long.forecastHours, long.barSource], ['48', 'off'], 'Long keeps the length it stores, its edit kept');
  // An edit stores every value the graph reads (as it did: graph-styles-page.js THE SWAP), the
  // display as the graph read it, never the screen's.
  assert.deepEqual([long.forecastAxisNumbers, long.gridLines], [e.S.forecastAxisNumbers, e.S.gridLines],
    'and none of the screen\'s display: the values it read before, the first graph\'s');
  assert.notDeepEqual([long.forecastAxisNumbers, long.gridLines], ['off', true]);
  assert.deepEqual([e.S.viewLength1, e.S.viewHighLow1, e.S.viewGridLines1], ['120', 'off', true]);
  assert.equal(editorRows(editorOf(e).body)[j], 'Long · 5 days · Fill');
  // × on the graph's dialog puts back the sheet's changes and its own, and closes both.
  e.tapEditor({ se: 'edit', j: j });
  e.clickModalToggle('screenGraphShading');
  e.tapAction('screenGraphEditGraph', undefined, 'modal');
  e.tapSegment('barSource', 'rain', 'modal');
  e.cancelDialog();
  assert.equal(e.modal.innerHTML, '', 'both closed');
  assert.ok(e.editor(), 'back in the editor');
  assert.equal(e.S.viewShading1, '');
  assert.equal(GS.settingsFor(GSP.normalize(e.S), 1).barSource, 'off');
  assert.equal(e.S[GSP.SWAP], undefined);
});

test('the editor elsewhere offers no Daily summary', () => {
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 0);
  assert.equal(editorAddChips(editorOf(page).body).indexOf('Daily summary'), -1);
});

test('Add: a chip per status bar, by its name, in the bars\' place; a tap puts the bar there at once', () => {
  const page = bootGeneratedPage(Object.assign({ statusRadarName: 'Sky' }, THREE));
  page.tapAction('openScreen', 1);
  let body = editorOf(page).body;
  // Flick 1 shows the Health bar: the other two by their names, in the status bars' group. No
  // picker, and no New status bar on a watch without bars 4 to 6.
  assert.deepEqual(editorAddChips(body), ['Forecast bar', 'Sky', 'Forecast graph', 'Rain radar', 'Calendar']);
  assert.ok(body.indexOf(ui.chip('Sky', { 'data-se': 'add', 'data-k': 'radarbar' }, { icon: 'plus' })) !== -1);
  assert.equal(body.indexOf('data-se="newbar"'), -1);
  // A bar the screen shows is never added again, whatever asks for it.
  page.tapEditor({ se: 'add', k: 'healthbar' });
  assert.deepEqual(M.screensOf(page.S, BASALT)[1].map((x) => x.k), ['strip', 'clock', 'healthbar', 'health']);
  // A tap: the bar above the bottom graph, the editor repainted.
  page.tapEditor({ se: 'add', k: 'radarbar' });
  assert.deepEqual(M.screensOf(page.S, BASALT)[1].map((x) => x.k), ['strip', 'clock', 'healthbar', 'radarbar', 'health']);
  body = editorOf(page).body;
  assert.deepEqual(editorRows(body), ['Watch bar', 'Clock', 'Health bar', 'Sky', 'Health graph · Fill']);
  // Two bars: a screen's most, so no bar chips, and a forged tap adds no third.
  assert.deepEqual(editorAddChips(body), ['Forecast graph', 'Calendar']);
  page.tapEditor({ se: 'add', k: 'fcbar' });
  assert.equal(M.screensOf(page.S, BASALT)[1].length, 5);
});

test('the editor\'s rows: the calendar\'s rows and a graph\'s size are dropdowns, every piece has an Edit; nothing folds or shows twice', () => {
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 0);
  const body = editorOf(page).body;
  // The Calendar: its name, its rows as the page's dropdown (which opens its picker), its Edit, its ✕.
  assert.ok(editorRow(body, 1).indexOf('<div class="se-mid"><span class="se-name">Calendar</span><span class="se-ctl">'
    + ui.dropdown('2 rows', { 'data-se': 'size', 'data-j': 1, 'aria-haspopup': 'dialog', 'aria-label': 'Rows: 2 rows' })
    + ui.editButton('Edit', { 'data-se': 'edit', 'data-j': 1, 'aria-haspopup': 'dialog', 'aria-label': 'Edit Calendar' })
    + '</span></div>') !== -1, editorRow(body, 1));
  // A graph: its size the same way (no graph picker on a watch with one graph), then the
  // forecast graph's Edit, which opens its dialog over the editor.
  assert.ok(editorRow(body, 4).indexOf('<span class="se-ctl">'
    + ui.dropdown('Fill', { 'data-se': 'size', 'data-j': 4, 'aria-haspopup': 'dialog', 'aria-label': 'Size: Fill' })
    + ui.editButton('Edit', { 'data-se': 'edit', 'data-j': 4, 'aria-haspopup': 'dialog',
      'aria-label': 'Edit ' + editorRows(body)[4].split(' · ')[0] })
    + '</span>') !== -1, editorRow(body, 4));
  // A bar: its Edit, which opens the bar's dialog over the editor. Its Add chip picked which bar.
  assert.ok(editorRow(body, 3).indexOf('<div class="se-mid"><span class="se-name">Forecast bar</span><span class="se-ctl">'
    + ui.editButton('Edit', { 'data-se': 'edit', 'data-j': 3, 'aria-haspopup': 'dialog', 'aria-label': 'Edit Forecast bar' })
    + '</span></div>') !== -1, editorRow(body, 3));
  // The Clock: its name and its Edit.
  assert.ok(editorRow(body, 2).indexOf('<div class="se-mid"><span class="se-name">Clock</span><span class="se-ctl">'
    + ui.editButton('Edit', { 'data-se': 'edit', 'data-j': 2, 'aria-haspopup': 'dialog', 'aria-label': 'Edit Clock' })
    + '</span></div>') !== -1, editorRow(body, 2));
  // Nothing folds, nothing is said twice, no move buttons, no graph picker.
  ['class="chev', 'aria-expanded', 'se-val', 'se-more', 'Also on', 'Move up', 'Move down', 'data-se="style"'].forEach((gone) => {
    assert.equal(body.indexOf(gone), -1, gone);
  });
  // The ≡ is a button the arrow keys move; the Watch bar has none.
  assert.ok(editorRow(body, 1).indexOf('<button type="button" class="se-grip" data-grip="1" title="Drag to move" '
    + 'aria-label="Move Calendar (arrow keys)">' + ui.icon('grip') + '</button>') !== -1, editorRow(body, 1));
  assert.equal(editorRow(body, 0).indexOf('data-grip'), -1);
});

test('the editor: a bar\'s Edit opens its dialog over the editor, which shows what Done kept and nothing × put back', () => {
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'edit', j: 3 });
  let dlg = page.modal.innerHTML;
  assert.ok(dlg.indexOf('id="esheet-ttl-bar-forecast">Forecast bar</span>') !== -1, 'the Forecast bar\'s dialog');
  assert.ok(dlg.indexOf('<span class="dlg-kick">Default</span>') !== -1, 'opened from the screen');
  assert.equal(dlg.indexOf('data-dlg-rename-ok'), -1, 'its name is not open to type');
  page.renameDialog();
  page.enterRename('Commute');
  page.doneDialog();
  assert.equal(page.modal.innerHTML, '', 'the dialog closed');
  assert.ok(page.editor(), 'back in the editor');
  assert.equal(page.S.statusForecastName, 'Commute');
  assert.deepEqual(editorRows(editorOf(page).body).slice(3, 4), ['Commute'], 'the row says the name Done kept');
  // × puts back what the dialog changed, and the editor shows it.
  page.tapEditor({ se: 'edit', j: 3 });
  page.renameDialog();
  page.enterRename('Errands');
  page.cancelDialog();
  assert.equal(page.S.statusForecastName, 'Commute');
  assert.deepEqual(editorRows(editorOf(page).body).slice(3, 4), ['Commute']);
  // The Watch bar's Edit opens the Watch bar's dialog.
  page.tapEditor({ se: 'edit', j: 0 });
  dlg = page.modal.innerHTML;
  assert.ok(dlg.indexOf('id="esheet-ttl-bar-top">Watch bar</span>') !== -1, 'the Watch bar\'s dialog');
  page.doneDialog();
});

test('the editor: the forecast graph\'s Edit opens the graph the screen draws in its dialog over the editor', () => {
  // A watch with one graph: its one graph's dialog, opened from the screen.
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 0);
  page.tapEditor({ se: 'edit', j: 4 });
  let dlg = page.modal.innerHTML;
  assert.ok(dlg.indexOf('id="esheet-ttl-graph"') !== -1, 'the graph\'s dialog');
  assert.ok(dlg.indexOf('<span class="dlg-kick">Default</span>') !== -1, 'opened from the screen');
  page.doneDialog();
  assert.equal(page.modal.innerHTML, '', 'the dialog closed');
  assert.ok(page.editor(), 'back in the editor');
  // The Pebble Time 2: the graph the screen draws, here the second of two.
  const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
  const two = { provider: 'dwd', layoutPreset: 'custom', radarMode: 'off', healthMode: 'off', forecastHours: '24',
    viewCount: '2', viewTop0: 'cal', viewBody0: 'forecast', viewStyle0: '1', viewTop1: 'none', viewBody1: 'forecast',
    viewStyle1: '2', graphStyles: GS.withName({ graphStyles: GS.withStyle({}, 1, { forecastHours: '48' }) }, 1, 'Long') };
  const e = bootGeneratedPage(two, 'emery');
  e.tapAction('openScreen', 1);
  const j = M.idxOf(M.screensOf(e.S, platform.computeEnv({ platform: 'emery' }))[1], 'fc');
  assert.match(editorOf(e).body, new RegExp('data-se="edit" data-j="' + j + '"'));
  // There its Edit opens the screen's sheet (docs/adr/0017), whose Edit graph opens the graph.
  e.tapEditor({ se: 'edit', j: j });
  assert.ok(e.modal.innerHTML.indexOf('id="esheet-ttl-' + SP.GRAPH_SHEET + '">Forecast graph</span>') !== -1, 'its sheet');
  assert.ok(e.modal.innerHTML.indexOf('<span class="dlg-kick">Flick 1</span>') !== -1, 'opened from the screen');
  e.tapAction('screenGraphEditGraph', undefined, 'modal');
  assert.ok(e.modal.innerHTML.indexOf('id="esheet-ttl-graph">Long</span>') !== -1, 'Long\'s dialog');
  assert.equal(e.S.forecastHours, '48', 'Long in the dialog');
  e.backDialog();
  e.doneDialog();
  assert.equal(e.modal.innerHTML, '', 'closed');
  assert.equal(e.S.forecastHours, '24', 'closed: the first graph back in the flat keys');
  // A watch with one graph has no sheet: the shading stays in its graph's dialog.
  page.tapEditor({ se: 'edit', j: 4 });
  assert.ok(page.modal.innerHTML.indexOf('data-k="dayNightShading"') !== -1);
  assert.equal(page.modal.innerHTML.indexOf('screenGraph'), -1);
  page.doneDialog();
});

test('the editor: Edit on the clock, the calendar, the radar and the health graph opens its dialog, for every screen', () => {
  const page = bootGeneratedPage(THREE, 'diorite');
  const DIORITE = platform.computeEnv({ platform: 'diorite' });
  const edit = (i, k) => {
    page.tapAction('openScreen', i);
    page.tapEditor({ se: 'edit', j: M.idxOf(M.screensOf(page.S, DIORITE)[i], k) });
    return page.modal.innerHTML;
  };
  [[0, 'clock', 'clock', 'Clock', 'Default'], [0, 'cal', 'calendar', 'Calendar', 'Default'],
    [1, 'health', 'healthGraph', 'Health graph', 'Flick 1'], [2, 'radar', 'radarGraph', 'Rain radar', 'Flick 2']]
    .forEach(([i, k, sheet, title, from]) => {
      const dlg = edit(i, k);
      assert.ok(dlg.indexOf('id="esheet-ttl-' + sheet + '">' + title + '</span>') !== -1, title + '\'s dialog');
      assert.ok(dlg.indexOf('<span class="dlg-kick">' + from + '</span>') !== -1, title + ': opened from its screen');
      assert.ok(dlg.indexOf('All your screens share these settings.') !== -1, title + ': says whose settings they are');
      page.doneDialog();
      assert.equal(page.modal.innerHTML, '', title + ': Done closes it');
      assert.ok(page.editor(), title + ': back in the editor');
      page.tapEditor({ se: 'close' });
    });
  // Done keeps what the dialog changed, × puts it back, and the editor's picture follows both.
  edit(0, 'clock');
  page.tapSegment('timeFont', 'leco', 'modal');
  page.doneDialog();
  page.tapEditor({ se: 'close' });
  assert.equal(page.S.timeFont, 'leco');
  edit(0, 'clock');
  page.tapSegment('timeFont', 'bitham', 'modal');
  page.cancelDialog();
  assert.equal(page.S.timeFont, 'leco');
  // One screen: nobody shares.
  const one = bootGeneratedPage({ provider: 'dwd', radarMode: 'off', healthMode: 'off' }, 'basalt');
  one.tapAction('openScreen', 0);
  one.tapEditor({ se: 'edit', j: M.idxOf(M.screensOf(one.S, BASALT)[0], 'clock') });
  assert.ok(one.modal.innerHTML.indexOf('id="esheet-ttl-clock"') !== -1);
  assert.equal(one.modal.innerHTML.indexOf('All your screens share these settings.'), -1);
  // A health graph has nothing to set on a watch without a heart-rate sensor: no Edit, and a tap
  // that asks for one anyway opens nothing.
  const basalt = bootGeneratedPage(THREE);
  basalt.tapAction('openScreen', 1);
  const health = M.idxOf(M.screensOf(basalt.S, BASALT)[1], 'health');
  assert.doesNotMatch(editorRow(editorOf(basalt).body, health), /data-se="edit"/);
  basalt.tapEditor({ se: 'edit', j: health });
  assert.equal(basalt.modal.innerHTML, '');
});

test('the editor\'s ≡ and the arrow keys: a row moves a place, keeps the focus, and a move that breaks a rule stays with why', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 0);
  const ed = page.editor();
  const key = (j, k) => page.docDispatch('keydown', { key: k, target: grip(j), preventDefault() {} });
  key(2, 'ArrowDown');
  assert.deepEqual(M.screensOf(page.S, BASALT)[0].map((x) => x.k), ['strip', 'cal', 'fcbar', 'clock', 'fc']);
  assert.equal(ed.querySelector('[data-grip="3"]').focuses, 1, 'the ≡ keeps the focus at its new place');
  // The graph above the bar: with a calendar it stays at the bottom, and the toast says so.
  key(4, 'ArrowUp');
  assert.deepEqual(M.screensOf(page.S, BASALT)[0].map((x) => x.k), ['strip', 'cal', 'fcbar', 'clock', 'fc'], 'nothing moved');
  assert.equal(ed.querySelector('[data-se-toast]').textContent, 'With a calendar, the graph stays at the bottom.');
  assert.equal(ed.querySelector('[data-grip="4"]').focuses, 1, 'the focus stays on the ≡ that did not move');
  t.mock.timers.tick(3000);
  assert.equal(ed.querySelector('[data-se-toast]').textContent, '');
  // Nowhere to go below the last row; other keys do nothing.
  key(4, 'ArrowDown');
  key(1, 'Enter');
  assert.deepEqual(M.screensOf(page.S, BASALT)[0].map((x) => x.k), ['strip', 'cal', 'fcbar', 'clock', 'fc']);
  assert.ok(page.editor(), 'still open');
  // Escape closes the editor.
  page.docDispatch('keydown', { key: 'Escape', preventDefault() {} });
  assert.equal(page.editor(), null);
});

test('the editor is a modal dialog of its own: the page under it is out of reach, and Escape closes one layer', () => {
  const page = bootGeneratedPage(THREE, 'basalt', { dialog: true });
  const escape = () => {
    let taken = false;
    page.docDispatch('keydown', { key: 'Escape', target: {}, preventDefault() { taken = true; } });
    return taken;
  };
  page.tapAction('openScreen', 0);
  const ed = page.editor();
  assert.deepEqual([ed.tagName, ed.open, ed.getAttribute('aria-labelledby')], ['DIALOG', true, 'seTitle']);
  page.tapEditor({ se: 'relayout' });
  assert.equal(escape(), true);
  assert.equal(page.editor(), ed, 'Change layout went, the editor stays');
  assert.equal(ed.open, true);
  // A dialog over it takes the key itself.
  page.tapEditor({ se: 'edit', j: 0 });
  assert.equal(page.modal.open, true, 'premise: the bar\'s dialog');
  assert.equal(escape(), false);
  assert.equal(page.editor(), ed);
  page.modal.dispatch('cancel', { preventDefault() {} });
  assert.equal(page.modal.open, false);
  assert.equal(escape(), true);
  assert.equal(page.editor(), null);
  assert.equal(ed.open, false);
});

test('a repaint of the editor keeps the focus; a dialog over it hands it back to what opened it', () => {
  const page = bootGeneratedPage(THREE, 'basalt', { dialog: true });
  page.tapAction('openScreen', 0);
  const ed = page.editor(), way = ed.querySelector('.dlg-x');
  const edit = { tagName: 'BUTTON', attributes: [{ name: 'data-se', value: 'edit' }, { name: 'data-j', value: '0' }],
    getAttribute: (n) => ({ 'data-se': 'edit', 'data-j': '0' }[n] || null), closest: () => edit, focuses: 0,
    focus() { edit.focuses += 1; } };
  let there = [edit];
  ed.contains = (x) => x === edit;
  ed.querySelectorAll = (sel) => (sel === 'button[data-se="edit"][data-j="0"]' ? there : []);
  ed.dispatch('click', { target: edit });
  assert.equal(page.modal.open, true, 'premise: the bar\'s dialog');
  page.modal.dispatch('cancel', { preventDefault() {} });
  assert.equal(edit.focuses, 1);
  // The control that has the focus goes with a repaint: on to the header's way back.
  page.window.document.activeElement = edit;
  there = [];
  const before = way.focuses;
  page.tapEditor({ se: 'relayout' });
  assert.equal(way.focuses, before + 1);
  // Closed with nothing left to go back to (Add a screen's row, gone with the last screen there can
  // be): on to the row of the screen edited.
  page.window.document.activeElement = null;
  page.asked.length = 0;
  page.tapEditor({ se: 'close' });
  assert.ok(page.asked.indexOf('.scr-row [data-action="openScreen"][data-action-arg="0"]') !== -1);
});

test('the Screens card\'s rows open a screen of their own, so each ends on the red arrow', () => {
  const page = bootGeneratedPage(THREE);
  const html = page.scroll.innerHTML;
  [0, 1, 2].forEach((i) => {
    // The card's row (the pictures pinned over the card open the editor too, by the picture).
    const row = html.indexOf('<div class="ui-row scr-row" data-scr-row="' + i + '">');
    assert.ok(row !== -1, 'row ' + i);
    const at = html.indexOf('data-action="openScreen" data-action-arg="' + i + '"', row);
    const end = html.indexOf('</button>', at) + '</button>'.length;
    assert.ok(html.slice(at, end).endsWith(ui.navArrow() + '</button>'), html.slice(at, end));
  });
});

test('a drag by the handle moves a row; one that breaks a rule snaps back and says which', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 0);
  const ed = page.editor();
  // The list's rows as the browser lays them out: 40 px each, from the top.
  ed.querySelector('#seList').children = [0, 1, 2, 3, 4].map((j) => ({ style: {},
    classList: { add() {}, remove() {} }, getBoundingClientRect: () => ({ top: j * 40, height: 40 }) }));
  const drag = (j, from, to, id) => {
    ed.dispatch('pointerdown', { target: grip(j), clientY: from, pointerId: id, button: 0, preventDefault() {} });
    ed.dispatch('pointermove', { clientY: to, pointerId: id });
    ed.dispatch('pointerup', { pointerId: id });
    t.mock.timers.tick(0);   // the click a drag ends in is not a tap
  };
  // The Forecast graph dragged up under the Watch bar: with a calendar it stays at the bottom.
  drag(4, 180, 50, 1);
  const toast = ed.querySelector('[data-se-toast]');
  assert.equal(toast.textContent, 'With a calendar, the graph stays at the bottom.');
  assert.deepEqual(M.screensOf(page.S, BASALT)[0], DEFAULT_SCREENS[0], 'nothing moved');
  t.mock.timers.tick(3000);
  assert.equal(toast.textContent, '', 'the note goes after three seconds');
  // The Forecast bar dragged above the Clock keeps every rule: it moves.
  drag(3, 140, 90, 2);
  assert.deepEqual(M.screensOf(page.S, BASALT)[0].map((x) => x.k), ['strip', 'cal', 'fcbar', 'clock', 'fc']);
  assert.equal(toast.textContent, '');
});

test('Delete screen at the foot of a flick screen\'s editor', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = bootGeneratedPage(THREE);
  page.tapAction('openScreen', 2);
  page.tapEditor({ se: 'delscreen' });
  assert.equal(page.editor(), null, 'the editor closes');
  assert.deepEqual(cardRows(page.scroll.innerHTML).map((r) => r[0]), ['Default', 'Flick 1']);
  assert.ok(page.scroll.innerHTML.indexOf('Flick 2 deleted.') !== -1, 'with its Undo');
});

test('the radar off: the Rain radar row says so with a way back on, and the picture draws without it', () => {
  const page = bootGeneratedPage(THREE);
  page.clickTab('setup');
  page.openSelect('radarSource');
  page.pickOption('radarSource', 'off');
  assert.equal(page.S.radarEnabled, false);
  assert.equal(page.S.radarProvider, 'rainbow', 'the source is kept');
  page.clickTab('watchface');
  assert.equal(cardRows(page.scroll.innerHTML)[2][1], 'Clock · Radar bar · Rain radar (off)');
  page.tapAction('openScreen', 2);
  let ed = editorOf(page);
  assert.ok(ed.body.indexOf('<div class="se-sub se-off"><span>The rain radar is off.</span>'
    + '<button type="button" class="se-link" data-se="radaron">Turn on</button></div>') !== -1);
  assert.match(ed.body, /aria-label="Flick 2: Clock · Radar bar · Rain radar \(off\)"/);
  page.tapEditor({ se: 'radaron' });
  ed = editorOf(page);
  assert.equal(page.S.radarEnabled, true);
  assert.equal(page.S.radarProvider, 'rainbow');
  assert.equal(ed.body.indexOf('The rain radar is off.'), -1);
  assert.equal(page.S.radarMode, 'graph');
});

test('Save writes the modes the screens work out, and the Rain radar picker\'s two keys', async () => {
  const page = bootGeneratedPage(THREE);
  page.tapAction('deleteScreen', 2);   // the Rain radar screen
  page.tapAction('deleteScreen', 1);   // the Health screen
  let blob = await page.save();
  // Rain stays ticked on the Watch bar (the default), so the radar is still fetched for it.
  assert.deepEqual([blob.layoutPreset, blob.viewCount, blob.radarMode, blob.healthMode],
    ['custom', '1', 'countdown', 'off']);
  assert.equal(blob.radarSource, undefined, 'the picker itself is page-only');
  // The radar off: no fetch, the source kept.
  const off = bootGeneratedPage(Object.assign({ radarProvider: 'dwd' }, THREE));
  off.clickTab('setup');
  off.openSelect('radarSource');
  off.pickOption('radarSource', 'off');
  blob = await off.save();
  assert.deepEqual([blob.radarEnabled, blob.radarProvider, blob.radarMode, blob.healthMode], [false, 'dwd', 'off', 'all']);
});

test('aplite: the Layout card, no Screens card, no Rain radar row', () => {
  const page = bootGeneratedPage(THREE, 'aplite');
  const html = page.scroll.innerHTML;
  assert.deepEqual((html.match(/data-k="layoutPreset" data-v="[^"]*"/g) || []).map((x) => /data-v="([^"]*)"/.exec(x)[1]),
    ['fullCal', 'compactCal', 'noCal']);
  assert.equal(cardRows(html).length, 0, 'no Screens card');
  assert.equal(html.indexOf('data-action="openScreen"'), -1, 'the pinned screen is a picture');
  page.clickTab('setup');
  assert.equal(page.scroll.innerHTML.indexOf('data-select="radarSource"'), -1);
});
