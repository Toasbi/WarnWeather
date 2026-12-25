// test/page/settings/settings-restructure.test.js — the settings page's four tabs (Weather · Watchface ·
// Alerts · Setup) and Watchface's four panes as a user drives them: the shared Night hours and
// its Separate hours, the full-screen dialogs' Done / × / ‹, and a page that saves the
// same values however much of it was opened. Through the real generated page (the
// harness boots page.generated.js against a fake DOM).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { activePane } = require('../../helpers/page-rows.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
// The engine reads the shared dual-use modules off global.PConf: load them first.
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
const E = require('../../../src/pkjs/config-ui/lib/engine.js');
const platformLib = require('../../../src/pkjs/config-ui/lib/platform.js');
const nightHours = require('../../../src/pkjs/page/theme/night-hours.js');

const PAIRS = [['backlightDimStartHour', 'backlightDimEndHour'], ['themeAutoStartHour', 'themeAutoEndHour'],
  ['sleepStartHour', 'sleepEndHour']];

test('the four tabs, in order; Watchface opens, on its first pane', () => {
  assert.deepEqual(schema.tabs.map(t => t.label), ['Weather', 'Watchface', 'Alerts', 'Setup']);
  assert.deepEqual(schema.tabs.filter(t => t.panes).map(t => [t.id, t.panes.map(pane => pane.label)]),
    [['watchface', ['Screens', 'Status bars', 'Graphs', 'Style']]]);
  assert.equal(activePane(bootGeneratedPage({ provider: 'dwd' }, 'emery')), 'watchface:screens');
  assert.equal(E.initialTab(schema, {}), 'watchface');
  assert.equal(E.initialTab(schema, { startOnWeatherTab: true }), 'weather');
});

test('the arrow keys go from pane to pane, round the ends; Home and End to the first and the last', () => {
  const page = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  /** Press a key on the shown pane's segment: the pane shown then, and whether the page took the key. */
  const press = (key) => {
    const ids = [...page.scroll.innerHTML.matchAll(/data-pane="([^"]+)"/g)].map((m) => m[1]);
    const all = ids.map((id) => ({ click: () => page.clickPane(...id.split(':')) }));
    const on = all[ids.indexOf(activePane(page))];
    let taken = false;
    on.parentNode = { querySelectorAll: () => all };
    on.closest = (sel) => (sel === '[data-pane]' ? on : null);
    page.scroll.dispatch('keydown', { key, target: on, preventDefault() { taken = true; } });
    return [activePane(page).split(':')[1], taken];
  };
  assert.deepEqual(['ArrowRight', 'End', 'ArrowRight', 'ArrowLeft', 'Home', 'x'].map(press),
    [['bars', true], ['style', true], ['screens', true], ['style', true], ['screens', true], ['screens', false]]);
});

test('page-only keys are never stored: the Night hours, Separate hours and the Rain radar picker', () => {
  const uiOnly = [];
  schema.tabs.forEach(t => t.sections.forEach(s => s.items.forEach(it => { if (it.uiOnly) { uiOnly.push(it.messageKey); } })));
  // The Rain radar picker writes radarEnabled and radarProvider (screens-page.js), so its Off
  // keeps the source.
  // The graph styles' pick, New graph's picker and the name a graph's dialog renames
  // (graph-styles-page.js) write graphStyles and the screens' viewStyle keys; the screen
  // editor's Rows and Size picker (screens-page.js) writes the screen's rows. The Weather
  // dialog's Use another source only names the picker that opens next (weather-sources-page.js).
  // The Plugin value dialog's Updates rows, one per plugin its slot reads, write pluginValueEvery
  // (plugin-value-page.js updatesPicked), and Add values' Plugin row only names the plugin whose
  // values it lists: its ticks stay the page's until its Done writes the slot's text and values
  // (addDone); a countdown's Add values has the row too, hidden. An app slot's Updates row writes
  // pluginValueEvery the same way (app-slots-page.js updatesPicked), and its lead row (the Tide's Next,
  // the Weather station's Reading, the Smart home's Show) its slot's text and values (leadPicked). A
  // countdown's dialog rows, its Count down to, Show seconds and After a flick among them, mirror the
  // fields packed in its one setting (countdown-page.js syncMirrors fills them at every render, and
  // countdownField and countdownTimePicked pack a change back), and Add a plugin countdown's list
  // only names the countdown it adds (addPicked). Daily summary's editor's Days, Weather icons,
  // Weekdays, Bold values and Stack high and low write the screen's own keys (screens-page.js
  // dailyPicked), and the forecast graph's sheet's High and low, Grid lines, Grid line values and Day
  // / night shading the screen's graph display (screens-page.js graphPicked, docs/adr/0017).
  assert.deepEqual(uiOnly.sort(), ['@AppSlotLead', '@AppSlotLead', '@AppSlotLead', '@AppSlotUpdates',
    '@AppSlotUpdates', '@AppSlotUpdates', '@Check', '@CountTo', '@Every', '@Flick', '@From1', '@From2', '@From3', '@From4',
    '@Lead', '@PluginValueAddPlugin', '@PluginValueAddPlugin',
    '@PluginValueUpdates1', '@PluginValueUpdates2', '@PluginValueUpdates3',
    '@PluginValueUpdates4', '@Replace', '@Seconds', '@To1', '@To2', '@To3', '@To4', '@WhileOn', 'countdownAddKind',
    'dailyEditBold', 'dailyEditDays', 'dailyEditIcons', 'dailyEditStack', 'dailyEditWeekdays', 'graphStyleName',
    'graphStyleNewFrom', 'graphStylePick', 'nightHoursFrom', 'nightHoursSeparate', 'nightHoursTo', 'radarSource',
    'screenGraphGridLines', 'screenGraphGridValues', 'screenGraphHighLow', 'screenGraphShading', 'screenRowSize',
    'weatherOtherSourceFor']);
  const S = E.hydrate(schema, {}, platformLib.computeEnv({ platform: 'emery' }));
  const blob = E.serialize(schema, S);
  uiOnly.forEach(k => assert.equal(Object.prototype.hasOwnProperty.call(blob, k), false, k));
  assert.deepEqual(Object.keys(blob).filter((k) => /PluginValueUpdates\d$|AppSlotUpdates$/.test(k)),
    [], 'nor each slot\'s Updates rows, as its dialog binds them');
});

test('the info text shows by default; Setup\'s Hide info text puts it behind ? buttons, page-only', async () => {
  const hint = 'Auto matches the Pebble app\'s light or dark theme.';
  const p = bootGeneratedPage({ provider: 'dwd' }, 'basalt');
  p.clickTab('setup');
  let html = p.scroll.innerHTML;
  assert.equal(html.indexOf('info-q'), -1, 'no ? by default');
  assert.ok(html.indexOf(hint) !== -1, 'hints in view');
  p.clickToggle('hideInfoText');
  html = p.scroll.innerHTML;
  assert.ok(html.indexOf('data-info="k:configTheme"') !== -1, 'the ? buttons appear at once');
  assert.equal(html.indexOf('data-info="k:startOnWeatherTab"'), -1, 'but on a row whose label says it all');
  assert.equal(html.indexOf(hint), -1, 'and the text goes');
  p.toggleInfo('k:configTheme');
  assert.ok(p.scroll.innerHTML.indexOf(hint) !== -1);
  const blob = await p.save();
  assert.equal(blob.hideInfoText, true, 'the choice is kept with the page\'s settings');
  const again = bootGeneratedPage({ provider: 'dwd', hideInfoText: true }, 'basalt');
  again.clickTab('setup');
  assert.ok(again.scroll.innerHTML.indexOf('data-info="k:configTheme"') !== -1, 'and the page reopens that way');
});

test('Separate hours reads the pairs the night features use, ignoring the ones they do not', () => {
  const emery = platformLib.computeEnv({ platform: 'emery' });
  // Defaults: dim 0–7, saver 0–7, the theme's custom hours 20–7 but the theme follows the sun.
  assert.equal(nightHours.nightHoursSeparate(E.hydrate(schema, {}, emery), emery), false);
  assert.equal(nightHours.nightHoursSeparate(E.hydrate(schema, { themeAuto: true, themeAutoMode: 'manual' }, emery), emery),
    true, 'a custom-hours night theme at 20–7 differs from 0–7');
  assert.equal(nightHours.nightHoursSeparate(E.hydrate(schema, { sleepStartHour: '23' }, emery), emery), true);
  assert.equal(nightHours.nightHoursSeparate(E.hydrate(schema, { sleepStartHour: '23', sleepNightEnabled: false }, emery),
    emery), false, 'a feature that is off does not count');
  const basalt = platformLib.computeEnv({ platform: 'basalt' });
  assert.equal(nightHours.nightHoursSeparate(E.hydrate(schema, { backlightDimStartHour: '23' }, basalt), basalt), false,
    'Dim backlight is not on this watch');
});

test('shared Night hours: one pick writes all three pairs; the page shows one row', async () => {
  // All three in use on emery: Dim backlight and Battery saver by default, the Night theme
  // on custom hours that match theirs.
  const p = bootGeneratedPage({ provider: 'dwd', themeAuto: true, themeAutoMode: 'manual', themeAutoStartHour: '0',
    themeAutoEndHour: '7' }, 'emery');
  p.clickTab('watchface:style');
  assert.ok(p.scroll.innerHTML.indexOf('<div class="lbl">Night hours</div>') !== -1, 'the one shared row');
  ['backlightDimStartHour', 'themeAutoStartHour', 'sleepStartHour'].forEach(k =>
    assert.equal(p.scroll.innerHTML.indexOf('data-select="' + k + '"'), -1, k + ' has no row of its own'));
  p.openSelect('nightHoursFrom');
  p.pickOption('nightHoursFrom', '22');
  p.openSelect('nightHoursTo');
  p.pickOption('nightHoursTo', '6');
  PAIRS.forEach(([a, b]) => { assert.equal(p.S[a], '22', a); assert.equal(p.S[b], '6', b); });
  const blob = await p.save();
  PAIRS.forEach(([a, b]) => { assert.equal(blob[a], '22'); assert.equal(blob[b], '6'); });
  assert.equal(Object.prototype.hasOwnProperty.call(blob, 'nightHoursFrom'), false);
});

test('opened and saved untouched, the shared mode writes no hour', async () => {
  // The theme keeps 20–7 for its custom hours while it follows the sun: shared mode, and
  // nothing the user did asks for the three pairs to be made equal.
  const p = bootGeneratedPage({ provider: 'dwd' }, 'emery');
  assert.equal(p.S.nightHoursSeparate, false);
  const blob = await p.save();
  assert.equal(blob.themeAutoStartHour, '20');
  assert.equal(blob.sleepStartHour, '0');
});

test('a night feature switched on in shared mode takes the Night hours on Save', async () => {
  // The theme's own hours are its defaults (20–7): nothing the user set, so it joins.
  const p = bootGeneratedPage({ provider: 'dwd', sleepStartHour: '22', sleepEndHour: '6', themeAutoMode: 'manual' },
    'basalt');
  p.clickTab('watchface:style');
  assert.equal(p.S.nightHoursFrom, '22', 'the Night hours open on the saver\'s hours');
  p.clickToggle('themeAuto');
  assert.equal(p.S.nightHoursSeparate, false, 'still one shared row');
  const blob = await p.save();
  assert.equal(blob.themeAutoStartHour, '22');
  assert.equal(blob.themeAutoEndHour, '6');
});

test('a feature that is off keeps its own stored hours, whatever the Night hours do', async () => {
  // The Night theme is on but follows the sun: its custom hours are not in use.
  const p = bootGeneratedPage({ provider: 'dwd', themeAuto: true }, 'basalt');
  p.clickTab('watchface:style');
  p.openSelect('nightHoursFrom');
  p.pickOption('nightHoursFrom', '22');
  p.clickToggle('sleepNightEnabled');
  p.clickToggle('sleepNightEnabled');
  const blob = await p.save();
  assert.equal(blob.sleepStartHour, '22', 'the saver follows the Night hours');
  assert.equal(blob.themeAutoStartHour, '20', 'the sun-following theme keeps its own custom hours');
  assert.equal(blob.themeAutoEndHour, '7');
});

test('a feature switched on with hours the user set keeps them: Separate hours turns on', async () => {
  const p = bootGeneratedPage({ provider: 'dwd', themeAuto: false, themeAutoMode: 'manual', themeAutoStartHour: '22',
    themeAutoEndHour: '6' }, 'basalt');
  p.clickTab('watchface:style');
  assert.equal(p.S.nightHoursSeparate, false, 'the theme is off, so one shared row (the saver\'s 0–7)');
  p.clickToggle('themeAuto');
  assert.equal(p.S.nightHoursSeparate, true, 'switched on, its own 22–6 would be lost: the hours split');
  const html = p.scroll.innerHTML;
  assert.ok(html.indexOf('data-select="themeAutoStartHour"') !== -1, 'the theme\'s From–To shows');
  const blob = await p.save();
  assert.equal(blob.themeAutoStartHour, '22');
  assert.equal(blob.themeAutoEndHour, '6');
  assert.equal(blob.sleepStartHour, '0', 'the saver keeps its hours');
});

test('Separate hours: on at load when the pairs differ, a From–To per feature; off copies one into all', () => {
  const p = bootGeneratedPage({ provider: 'dwd', themeAuto: true, themeAutoMode: 'manual', themeAutoStartHour: '21',
    themeAutoEndHour: '6', sleepStartHour: '0', sleepEndHour: '7' }, 'basalt');
  p.clickTab('watchface:style');
  assert.equal(p.S.nightHoursSeparate, true);
  const html = p.scroll.innerHTML;
  assert.equal(html.indexOf('<div class="lbl">Night hours</div>'), -1, 'no shared row');
  assert.ok(html.indexOf('data-select="themeAutoStartHour"') !== -1 && html.indexOf('data-select="sleepStartHour"') !== -1);
  assert.ok(html.indexOf('data-k="nightHoursSeparate" data-toggle="1"') !== -1, 'Separate hours is in view');
  p.clickToggle('nightHoursSeparate');
  assert.equal(p.S.nightHoursSeparate, false);
  // The first feature in use is the Night theme (21–6): every pair takes it.
  [['themeAutoStartHour', 'themeAutoEndHour'], ['sleepStartHour', 'sleepEndHour']].forEach(([a, b]) => {
    assert.equal(p.S[a], '21', a);
    assert.equal(p.S[b], '6', b);
  });
});

test('a forecast line that picks a later line\'s metric clears it, though the two sit in different dialogs', async () => {
  const p = bootGeneratedPage({ provider: 'dwd', secondaryLine: 'precip_prob', thirdLine: 'wind', fourthLine: 'gust' },
    'basalt');
  p.clickTab('watchface:graphs');
  p.openEditSheet('lineMain');
  const pick = { getAttribute: n => (n === 'data-k' ? 'secondaryLine' : (n === 'data-select-pick' ? 'gust' : null)),
    closest: sel => (sel === '[data-select-pick]' ? pick : null) };
  p.modal.dispatch('click', { target: pick });
  assert.equal(p.S.secondaryLine, 'gust');
  assert.equal(p.S.fourthLine, 'off', 'the Third metric dialog never opened, and still lets go of gusts');
  p.doneDialog();
  const blob = await p.save();
  assert.equal(blob.fourthLine, 'off');
  assert.equal(blob.thirdLine, 'wind');
});

test('a dialog\'s × puts back everything it changed, nested dialogs included; Done keeps', () => {
  const p = bootGeneratedPage({ provider: 'dwd' }, 'basalt');
  p.clickTab('watchface:graphs');
  const before = { fill: p.S.secondaryLineFill, line: p.S.gcPrecipLineDark };
  p.openEditSheet('lineMain');
  assert.ok(p.modal.innerHTML.indexOf('data-dlg-close') !== -1, 'a dialog opened from a tab has ×');
  p.clickModalToggle('secondaryLineFill');
  p.openNestedSheet('gcPrecip');
  assert.ok(p.modal.innerHTML.indexOf('data-dlg-back') !== -1, 'a nested dialog has ‹');
  const pick = { getAttribute: n => (n === 'data-k' ? 'gcPrecipLineDark' : (n === 'data-color-pick' ? '#FF0000' : null)),
    closest: sel => (sel === '[data-color-pick]' ? pick : null) };
  p.modal.dispatch('click', { target: pick });
  assert.equal(p.S.gcPrecipLineDark, '#FF0000');
  p.backDialog();
  assert.ok(p.modal.innerHTML.indexOf('id="esheet-ttl-lineMain"') !== -1, '‹ steps back to the line dialog');
  assert.equal(p.S.gcPrecipLineDark, '#FF0000', '‹ keeps the nested change');
  p.cancelDialog();
  assert.equal(p.modal.innerHTML, '', '× closes');
  assert.equal(p.S.secondaryLineFill, before.fill);
  assert.equal(p.S.gcPrecipLineDark, before.line, '× put the nested dialog\'s change back too');
  p.openEditSheet('lineMain');
  p.clickModalToggle('secondaryLineFill');
  p.doneDialog();
  assert.equal(p.S.secondaryLineFill, !before.fill, 'Done keeps');
});

test('a slot dialog opens its alert\'s levels on top of it, and ‹ comes back', () => {
  const p = bootGeneratedPage({ provider: 'dwd', statusForecastRight: 'uv' }, 'basalt');
  p.clickTab('watchface:bars');
  p.openEditSheet('threshUv');
  // The harness's tap has no card around it, so the kicker falls back to the tab's label
  // (in the page it is the tapped row's card title, e.g. "Your status bars").
  assert.ok(p.modal.innerHTML.indexOf('<span class="dlg-kick">Watchface</span>') !== -1);
  assert.ok(p.modal.innerHTML.indexOf('data-edit-sheet="alertUv"') !== -1, 'the Alert levels and colors row');
  p.openNestedSheet('alertUv');
  assert.ok(p.modal.innerHTML.indexOf('id="esheet-ttl-alertUv"') !== -1);
  assert.ok(p.modal.innerHTML.indexOf('<span class="dlg-kick">UV index slot</span>') !== -1, 'its kicker is the slot dialog');
  p.backDialog();
  assert.ok(p.modal.innerHTML.indexOf('id="esheet-ttl-threshUv"') !== -1);
});

test('the page saves the same values however much of it was opened', async () => {
  for (const plat of ['basalt', 'emery', 'aplite']) {
    const cfg = { provider: 'dwd', themeAuto: true, themeAutoMode: 'manual', windSlotDisplay: 'both',
      statusBoldAll: true, firstWeek: 'curr', secondaryLine: 'wind', fourthLine: 'pressure' };
    const quick = await bootGeneratedPage(cfg, plat).save();
    const p = bootGeneratedPage(cfg, plat);
    // aplite has no Alerts tab.
    const offered = schema.tabs.filter(t => p.tabs.innerHTML.includes('data-tab="' + t.id + '"'));
    assert.equal(offered.length, plat === 'aplite' ? 3 : 4, plat);
    offered.forEach(t => (t.panes ? t.panes.map(pane => t.id + ':' + pane.id) : [t.id]).forEach(place => {
      p.clickTab(place);
      p.openAllMore('scroll');
    }));
    offered.forEach(t => t.sections.forEach(sec => {
      if (!sec.sheetOnly || !sec.sheetId) { return; }
      p.clickTab(t.id);
      try { p.openEditSheet(sec.sheetId); } catch (e) { return; }
      p.openAllMore('modal');
      p.doneDialog();
    }));
    const full = await p.save();
    assert.deepEqual(full, quick, plat);
  }
});

test('a choice made on another watch survives a save it was not drawn in, as on the old page', async () => {
  // The phone keeps one settings blob for every watch it pairs with: a heart-rate slot
  // set on a Time 2 is not offered on a Time, a feels-like line not on a Classic.
  const basalt = await bootGeneratedPage({ provider: 'dwd', statusTopLeft: 'hr' }, 'basalt').save();
  assert.equal(basalt.statusTopLeft, 'hr', 'untouched, the slot keeps it');
  const p = bootGeneratedPage({ provider: 'dwd', statusTopLeft: 'hr' }, 'basalt');
  p.clickTab('setup');
  p.clickToggle('startOnWeatherTab');
  assert.equal((await p.save()).statusTopLeft, 'hr', 'an unrelated change keeps it too');
  const aplite = await bootGeneratedPage({ provider: 'dwd', thirdLine: 'feels' }, 'aplite').save();
  assert.equal(aplite.thirdLine, 'feels');
  // Drawn, the row shows what this watch can do and saves that — the old page's rule. The
  // slot's row is in the Watch bar's dialog.
  const shown = bootGeneratedPage({ provider: 'dwd', statusTopLeft: 'hr' }, 'basalt');
  shown.clickTab('watchface:bars');
  assert.equal((await shown.save()).statusTopLeft, 'hr', 'the tab alone draws no slot row');
  const opened = bootGeneratedPage({ provider: 'dwd', statusTopLeft: 'hr' }, 'basalt');
  opened.clickTab('watchface:bars');
  opened.openEditSheet('bar-top');
  opened.doneDialog();
  assert.notEqual((await opened.save()).statusTopLeft, 'hr');
});

test('with no night feature in use there is no Night hours row to pick in', () => {
  const p = bootGeneratedPage({ provider: 'dwd', sleepNightEnabled: false, themeAuto: false }, 'basalt');
  p.clickTab('watchface:style');
  assert.equal(p.scroll.innerHTML.indexOf('data-select="nightHoursFrom"'), -1, 'nothing reads the hours');
  assert.equal(p.scroll.innerHTML.indexOf('data-k="nightHoursSeparate"'), -1, 'nor Separate hours');
  p.clickToggle('sleepNightEnabled');
  assert.ok(p.scroll.innerHTML.indexOf('data-select="nightHoursFrom"') !== -1, 'the saver on: the row is back');
});

test('the one feature switched on brings its own hours: the Night hours become them', async () => {
  const p = bootGeneratedPage({ provider: 'dwd', sleepNightEnabled: false, themeAuto: false, themeAutoMode: 'manual',
    themeAutoStartHour: '22', themeAutoEndHour: '6' }, 'basalt');
  p.clickTab('watchface:style');
  p.clickToggle('themeAuto');
  assert.equal(p.S.nightHoursSeparate, false, 'nothing else uses hours: no need to split');
  assert.equal(p.S.nightHoursFrom, '22');
  assert.equal(p.S.nightHoursTo, '6');
  const blob = await p.save();
  assert.equal(blob.themeAutoStartHour, '22');
  assert.equal(blob.themeAutoEndHour, '6');
  assert.equal(blob.sleepStartHour, '0', 'the saver is off and keeps its own');
});

test('Separate hours off and straight back on gives every feature its own hours back', async () => {
  const cfg = { provider: 'dwd', backlightDimStartHour: '21', backlightDimEndHour: '5', themeAuto: true,
    themeAutoMode: 'manual', themeAutoStartHour: '23', themeAutoEndHour: '8', sleepStartHour: '1', sleepEndHour: '6' };
  const p = bootGeneratedPage(cfg, 'emery');
  p.clickTab('watchface:style');
  assert.equal(p.S.nightHoursSeparate, true);
  p.clickToggle('nightHoursSeparate');
  assert.equal(p.S.sleepStartHour, '21', 'off: one set of hours for all');
  p.clickToggle('nightHoursSeparate');
  const blob = await p.save();
  assert.deepEqual([blob.backlightDimStartHour, blob.themeAutoStartHour, blob.sleepStartHour], ['21', '23', '1']);
  assert.deepEqual([blob.backlightDimEndHour, blob.themeAutoEndHour, blob.sleepEndHour], ['5', '8', '6']);
  // A Night hours pick in between is a choice: back on, the features keep it.
  const q = bootGeneratedPage(cfg, 'emery');
  q.clickTab('watchface:style');
  q.clickToggle('nightHoursSeparate');
  q.openSelect('nightHoursFrom');
  q.pickOption('nightHoursFrom', '22');
  q.clickToggle('nightHoursSeparate');
  assert.equal((await q.save()).sleepStartHour, '22');
});

test('More options stays folded for the alert colours the page filled in, and opens for one the user picked', async () => {
  // Pick Light, save, save once more (the page writes the alerts' automatic colours back), reopen.
  const p = bootGeneratedPage({ provider: 'dwd' }, 'basalt');
  p.clickTab('watchface:style');
  p.openSelect('theme');
  p.pickOption('theme', 'light');
  const once = await p.save();
  assert.equal(once.colorTime, '#000000', 'the theme conversion ran');
  const twice = await bootGeneratedPage(once, 'basalt').save();
  const moreOf = (cfg) => {
    const r = bootGeneratedPage(cfg, 'basalt');
    r.clickTab('alerts');
    r.openEditSheet('alertGust');
    return /data-more="dlg:alertGust\/\d+#more" aria-expanded="(true|false)"/.exec(r.modal.innerHTML)[1];
  };
  assert.equal(moreOf(twice), 'false');
  assert.equal(moreOf(Object.assign({}, twice, { threshGustDangerColor: '#00FF00' })), 'true');
});

test('the graph dialog folds no row behind More options: every row shows', () => {
  const { graphDialog } = require('../../helpers/graph-dialog.js');
  const folded = graphDialog(schema).items.filter((it) => it.more);
  assert.deepEqual(folded.map((it) => it.messageKey || it.label || it.type), []);
  const bars = graphDialog(schema).items.filter((it) => it.messageKey === 'rainBarColor' || it.messageKey === 'rainBarFrom');
  assert.equal(bars.length, 2, 'Bar color and Bars from are in the dialog');
});
