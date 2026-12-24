'use strict';
// test/page/status-bars/config-on-demand.test.js — the Alerts (On demand) on the settings page, end to end on
// the REAL generated settings page (test/helpers/page-harness.js): the Alerts tab and its
// rows (live texts ending on where each alert shows, item dialogs); each item dialog's Shows
// on card (one row per status bar the watch can draw, a Left and a Right tick writing that
// side's list through its writer, a bar no screen shows inert), checked against
// on-demand.js tickOn / untickFrom; each bar's Alerts nav row, last in the bar's dialog (the
// placed items' icons per side; a tap brings the Alerts tab); the rain notes, the resets,
// and the aplite page, which has none of it. The schema shape itself is pinned in
// test/page/settings/config-schema.test.js; this file checks what the page renders and does.
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { rowOf, hintOf, activePane } = require('../../helpers/page-rows.js');
const { placeOf } = require('../../helpers/schema-places.js');
const OD = require('../../../src/pkjs/status-bars/domain/on-demand.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const SCHEMA = require('../../../src/pkjs/page/settings/schema.js');
const showWhen = require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
// After the engine: the glyphs register into PConf.icons only once it is there.
const ICONS = require('../../../src/pkjs/page/status-bars/status-slot-icons.js').ICONS;
const onbuild = require('../../../src/pkjs/page/settings/onbuild.js');
const PC = global.PConf;

// An upgraded install's screens, the state these tests were written for: the Default, Health
// and Rain radar screens, so every bar shows (a new install starts on the Default alone).
const THREE_SCREENS = { radarMode: 'graph', healthMode: 'all' };

/**
 * Boot the page on one tab, or one pane of a tab.
 * @param {string} tab its address ('alerts', 'watchface:bars')
 * @param {Object} [cfg] stored settings (provider dwd and three screens unless given)
 * @param {string} [platformName] Pebble platform (default basalt)
 * @returns {Object} the page-harness handle
 */
function onTab(tab, cfg, platformName) {
  const page = bootGeneratedPage(Object.assign({ provider: 'dwd' }, THREE_SCREENS, cfg || {}), platformName);
  page.clickTab(tab);
  return page;
}
const watchTab = (cfg, platformName) => onTab('watchface:bars', cfg, platformName);
const alertsTab = (cfg, platformName) => onTab('alerts', cfg, platformName);

/**
 * Where each card opens in rendered markup (the card's own div, not its header's).
 * @param {string} html rendered markup
 * @returns {number[]} the offsets, in order
 */
function cardStarts(html) {
  const out = [];
  const re = /<div class="card(?: [^"]*)?"[^>]*>/g;
  let m;
  while ((m = re.exec(html))) { out.push(m.index); }
  return out;
}

// Each item's dialog, the one its Alerts-tab row opens.
const SHEET = { battery: 'odBattery', bt: 'odBluetooth', qt: 'odQuiet', snooze: 'odSleep', rain: 'alertRain',
  gust: 'alertGust', uv: 'alertUv', aqi: 'alertAqi', pollen: 'alertPollen', wind: 'alertWind', moon: 'odMoon' };
const CODES = OD.ITEMS.map((i) => i.code);
// The grid's rows by name, in the page's order (the Status bars pane's).
const BAR_NAMES = { top: 'Watch bar', forecast: 'Forecast bar', health: 'Health bar', radar: 'Radar bar' };
const PAGE_BARS = ['top', 'forecast', 'health', 'radar'];
// The Alerts nav row's summary while nothing is placed on its bar.
const NONE = 'None';

/**
 * The attributes of the tick the open sheet draws for one list and one item, read off its
 * markup the way a browser hands the engine the tapped element.
 * @param {Object} page the page-harness handle
 * @param {string} key the side's list, e.g. 'statusTopOnDemandRightItems'
 * @param {string} code the sheet's item
 * @returns {Object<string, string>} attribute name to value ('' for a bare attribute)
 */
function tickAttrs(page, key, code) {
  const tag = (page.modal.innerHTML.match(/<button type="button" class="chk-tick[^>]*>/g) || [])
    .find((b) => b.indexOf(' data-k="' + key + '" data-check="' + code + '" data-write="onDemandTick"') !== -1);
  assert.ok(tag, 'the open sheet draws the ' + key + ' tick for ' + code + ', written by onDemandTick');
  const attrs = {};
  const re = /\s([a-z-]+)(?:="([^"]*)")?/g;
  let m;
  while ((m = re.exec(tag.slice('<button'.length, -1)))) { attrs[m[1]] = m[2] === undefined ? '' : m[2]; }
  return attrs;
}

/**
 * Tap one tick in the open sheet's Shows on grid (the engine's [data-check] path), as the
 * sheet renders it: the tick names its list, the item and the grid's writer
 * (reset-status-defaults.js onDemandTick), and shows whether the list holds the item.
 * @param {Object} page the page-harness handle
 * @param {string} key the side's list, e.g. 'statusTopOnDemandRightItems'
 * @param {string} code the sheet's item
 */
function tick(page, key, code) {
  const attrs = tickAttrs(page, key, code);
  const t = {
    getAttribute: n => (Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
    closest: sel => (sel === '[data-check]' ? t : null)
  };
  page.modal.dispatch('click', { target: t });
}

/**
 * Open an item's sheet and tap one side of one bar in its Shows on grid.
 * @param {Object} page the page-harness handle
 * @param {string} bar an on-demand.js BARS bar
 * @param {string} side 'left' | 'right'
 * @param {string} code the item
 */
function place(page, bar, side, code) {
  page.openEditSheet(SHEET[code]);
  tick(page, OD.itemsKey(bar, side), code);
}

/**
 * The two tick buttons of one bar's row in the open sheet's Shows on grid, Left then Right.
 * @param {string} sheet the sheet's markup
 * @param {string} bar an on-demand.js BARS bar
 * @returns {string[]} the buttons' opening tags ([] when the bar has no row)
 */
function ticksOf(sheet, bar) {
  const at = sheet.indexOf('<span class="lbl">' + BAR_NAMES[bar] + '</span>');
  if (at === -1) { return []; }
  const row = sheet.slice(sheet.lastIndexOf('<div class="row chk-opt', at), sheet.indexOf('</span></div>', at));
  return row.match(/<button[^>]*>/g) || [];
}
/**
 * Which side of a bar the open sheet's grid ticks.
 * @param {string} sheet the sheet's markup
 * @param {string} bar an on-demand.js BARS bar
 * @returns {string} 'left' | 'right' | 'none' | 'both'
 */
function ticked(sheet, bar) {
  const on = ticksOf(sheet, bar).map((b) => /aria-checked="true"/.test(b));
  return on[0] && on[1] ? 'both' : on[0] ? 'left' : on[1] ? 'right' : 'none';
}

const BAR_OF = { 'Watch bar': 'top', 'Forecast bar': 'forecast', 'Health bar': 'health', 'Radar bar': 'radar' };
/**
 * A bar's dialog (screens.js barSheet), the one its name in the Status bars pane's Your status bars
 * card opens: opened, read, then closed with Done.
 * @param {Object} page the page-harness handle
 * @param {string} title the bar's name, e.g. 'Watch bar'
 * @returns {string} the dialog's markup
 */
function barDialogHtml(page, title) {
  page.openEditSheet('bar-' + BAR_OF[title]);
  const html = page.modal.innerHTML;
  page.doneDialog();
  return html;
}
/**
 * A bar's Alerts nav row, the last row of its dialog's Slots card.
 * @param {Object} page the page-harness handle
 * @param {string} title the bar's name, e.g. 'Watch bar'
 * @returns {string} the row's markup ('' when the dialog has no such row)
 */
const barRow = (page, title) => rowOf(barDialogHtml(page, title), '<div class="lbl">Alerts</div>');
/**
 * A bar's Alerts nav row summary.
 * @param {Object} page the page-harness handle
 * @param {string} title the bar's name
 * @returns {string} the summary's inner markup ('' for none)
 */
const barHint = (page, title) => hintOf(barRow(page, title), '<div class="lbl">Alerts</div>');
/**
 * Where a card's title sits, a title the settings name (a bar's, titleBy) as well.
 * @param {string} html rendered page markup
 * @param {string} title the card's title text
 * @returns {number} its index, -1 when absent
 */
function titleAt(html, title) {
  const m = new RegExp('<span class="ttl"(?: data-title-by="[^"]*")?>' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    + '</span>').exec(html);
  return m ? m.index : -1;
}
/**
 * One side's icon run as the Alerts nav row draws it: "Left" or "Right", then each item's
 * glyph, named for a screen reader.
 * @param {string} side 'left' | 'right'
 * @param {string[]} codes the items, in priority order
 * @returns {string} the run's markup
 */
function iconRun(side, codes) {
  return '<span class="ico-run">' + (side === 'left' ? 'Left ' : 'Right ') + codes.map((code) => {
    const item = OD.ITEMS[OD.itemIndex(code)];
    return '<span class="lbl-ico" role="img" aria-label="' + item.label + '">' + ICONS[item.icon] + '</span>';
  }).join('') + '</span>';
}
const TOP_HINT = iconRun('left', ['bt', 'qt', 'snooze', 'rain']) + ' '
  + iconRun('right', ['battery', 'gust', 'uv', 'aqi', 'wind']);

test('each bar\'s dialog ends on one Alerts nav row: the icons on each side, a tap brings the list of alerts', () => {
  const page = watchTab();
  const html = page.scroll.innerHTML;
  const dialog = barDialogHtml(page, 'Watch bar');
  const top = rowOf(dialog, '<div class="lbl">Alerts</div>');
  assert.ok(top.startsWith('<div class="row nav" data-goto-section="onDemandItems" role="button" tabindex="0"'
    + ' style="cursor:pointer"><div class="lft"><div class="lbl">Alerts</div>'), 'a nav row to the list of alerts, labelled Alerts');
  assert.ok(top.indexOf('<div class="rgt"><span class="nav-note">Alerts</span><span class="chev nav" aria-hidden="true">&#8250;</span></div>')
    !== -1, 'it names where it goes, then the chevron');
  assert.equal(barHint(page, 'Watch bar'), TOP_HINT, 'Left + its icons, Right + its icons');
  assert.equal(top.indexOf('data-edit-sheet'), -1, 'no dialog of its own');
  assert.equal(top.indexOf('thr-btn'), -1, 'no Edit button');
  assert.equal(top.indexOf('data-hint-for'), -1, 'no key behind its summary');
  // A nav row's summary is always in view, even with Setup › Misc › Hide info text on: no '?'.
  const q = watchTab({ hideInfoText: true });
  assert.ok(q.scroll.innerHTML.indexOf('class="info-q"') !== -1, 'premise: the \'?\' mode draws its buttons');
  assert.equal(barRow(q, 'Watch bar').indexOf('info-q'), -1, 'the Alerts row has no \'?\' in that mode');
  assert.equal(barHint(q, 'Watch bar'), TOP_HINT, 'and keeps its summary in view');
  // A row of its own: the slot above does not join it. The right slot holds the watch battery
  // (the default), whose Look is in the dialog its Edit button opens, not under the slot.
  assert.match(rowOf(dialog, 'class="sel-wrap" data-select="statusTopRight"'), /^<div class="row slot">/,
    'a row of its own: the slot above no longer joins it');
  assert.equal(dialog.indexOf('data-k="batterySlotLook"'), -1, 'no Look row under the slot');
  assert.equal(barHint(page, 'Forecast bar'), NONE, 'nothing placed: None');
  ['Health bar', 'Radar bar'].forEach((title) =>
    assert.equal(barHint(page, title), NONE, title + ': its row by default (radar Graph, health All)'));
  ['odTop', 'odForecast', 'odRadar', 'odHealth'].forEach((id) =>
    assert.equal((html + dialog).indexOf('data-edit-sheet="' + id + '"'), -1, id + ': the per-bar sheets are gone'));
  assert.equal(dialog.indexOf('data-select="statusTopOnDemand'), -1, 'no Enabled/Disabled dropdown');
  assert.equal(html.indexOf('<div class="lbl">Alerts</div>'), -1, 'the tab itself draws no Alerts row');
});

test('Your status bars shows the alerts on each bar\'s row, the icons its dialog\'s Alerts row shows; with none, no line', () => {
  // The owner, 2026-11-09: "I also want to see right away if there are alarms set for the bar".
  const page = watchTab({ statusForecastOnDemandRightItems: 'uv' });
  const html = page.scroll.innerHTML;
  // A bar's name block in its row's button, which carries its alerts under its name.
  const nameOf = (bar) => {
    const row = html.indexOf('<button type="button" class="bl-open" data-edit-sheet="bar-' + bar + '"');
    assert.ok(row !== -1, bar + ' listed');
    const at = html.indexOf('<span class="bl-name">', row);
    return html.slice(at, html.indexOf('<span class="sbp one', at));
  };
  const line = (hint) => '<span class="ui-d bl-al"><span class="bl-al-cap">Alerts</span><span class="bl-al-runs">' + hint
    + '</span></span></span>';
  assert.ok(nameOf('top').endsWith(line(TOP_HINT)), 'the Watch bar\'s: Left + its icons, Right + its icons');
  assert.equal(barHint(page, 'Watch bar'), TOP_HINT, 'the same as its dialog\'s Alerts row');
  assert.ok(nameOf('forecast').endsWith(line(iconRun('right', ['uv']))), 'one placed on the Forecast bar');
  ['health', 'radar'].forEach((bar) => assert.equal(nameOf(bar).indexOf('bl-al'), -1, bar + ': none placed, no line'));
});

const RESET_BUTTON = '<button type="button" class="lbl-act" data-action="resetStatusSlots" data-action-arg=""'
  + ' aria-label="Reset status bars to defaults">';

test('the Status bars pane: Your status bars in the owner\'s order, each row opening the bar\'s dialog, the reset beside the title', () => {
  // The owner, 2026-10-01: "1: watch status bar 2 weather 3 health 4 radar" (the page only;
  // the wire keeps its order). The health bar needs a health mode with a status bar.
  const page = watchTab({ healthMode: 'status' });
  const html = page.scroll.innerHTML;
  const at = (bar) => html.indexOf('<button type="button" class="bl-open" data-edit-sheet="bar-' + bar + '"');
  PAGE_BARS.forEach((bar) => assert.ok(at(bar) !== -1, bar + ': its row opens its dialog'));
  assert.deepEqual(PAGE_BARS.slice().sort((a, b) => at(a) - at(b)), PAGE_BARS, 'Watch, Forecast, Health, Radar');
  PAGE_BARS.forEach((bar) => assert.ok(at(bar) > titleAt(html, 'Your status bars'), bar + ': in the Your status bars card'));
  PAGE_BARS.forEach((bar) => assert.ok(barRow(page, BAR_NAMES[bar]) !== '', bar + ': its dialog\'s Alerts row'));
  assert.equal(html.indexOf('<div class="lbl">Alerts</div>'), -1, 'no Alerts row on the tab itself');
  // The reset is the Reset button beside the card's title, in view: after the title, before the
  // first bar.
  const reset = html.indexOf(RESET_BUTTON);
  assert.ok(reset > titleAt(html, 'Your status bars') && reset < at('top'), 'the reset: in the card\'s title line');
  assert.equal(html.split('data-action="resetStatusSlots"').length, 2, 'one reset');
  assert.equal(html.indexOf('txt-act-btn'), -1, 'no boxed chip on the tab');
});

test('the status bars reset asks first: Cancel keeps every slot, Reset puts them back', () => {
  const page = bootGeneratedPage(Object.assign({ provider: 'dwd' }, THREE_SCREENS,
    { statusTopOnDemandLeftItems: 'uv', statusBoldAll: true }), undefined, { dialog: true });
  page.clickTab('watchface:bars');
  act(page, 'resetStatusSlots');
  assert.match(page.modal.innerHTML, /Reset status bars to defaults\?/, 'a tap asks');
  assert.ok(page.modal.innerHTML.indexOf('<p class="cfm-body">Every status slot goes back to its default item and'
    + ' settings, and each alert goes back to its default side. Alert levels and colors don’t change.</p>') !== -1,
  'and says what changes and what stays');
  assert.match(page.modal.innerHTML, /data-confirm="action">Reset</);
  assert.match(page.modal.innerHTML, /data-confirm="save">Cancel</);
  page.tapModal('[data-confirm]', 'data-confirm', 'save');
  assert.equal(page.modal.innerHTML, '', 'Cancel closes it');
  assert.equal(page.S.statusTopOnDemandLeftItems, 'uv', 'and keeps the alerts where they were');
  assert.equal(page.S.statusBoldAll, true, 'and Bold values');
  act(page, 'resetStatusSlots');
  page.tapModal('[data-confirm]', 'data-confirm', 'action');
  assert.equal(page.modal.innerHTML, '', 'Reset closes it');
  assert.equal(page.S.statusTopOnDemandLeftItems, OD.DEFAULTS.statusTopOnDemandLeftItems, 'and puts the alerts back');
  assert.equal(page.S.statusBoldAll, true, 'Bold values stays: a Style setting');
});

// aplite has no alerts, no Bold and no levels: its dialog names what the reset does there, the
// Watch bar's icons and vibration too (blocks.js resetStatusSlots.ask).
test('aplite: the status bars reset asks in aplite\'s words, then puts its Watch bar rows back', () => {
  const page = bootGeneratedPage({ showQt: false, vibe: false }, 'aplite', { dialog: true });
  page.clickTab('watchface:bars');
  act(page, 'resetStatusSlots');
  assert.ok(page.modal.innerHTML.indexOf('<p class="cfm-body">Every status slot goes back to its default item and'
    + ' settings, and so do the Watch bar’s icons and vibration.</p>') !== -1, 'no alerts, Bold or levels named');
  page.tapModal('[data-confirm]', 'data-confirm', 'action');
  assert.strictEqual(page.S.showQt, true, 'the quiet time icon back on');
  assert.strictEqual(page.S.vibe, true, 'and the vibration');
});

/**
 * @param {Object} page the page-harness handle
 * @returns {string} the tab the bar marks active
 */
const activeTab = (page) => (/<button class="tab on" data-tab="([^"]*)"/.exec(page.tabs.innerHTML) || [])[1];

test('a tap on a bar dialog\'s Alerts row closes the dialog and brings the list of alerts into view', () => {
  // Where the Alerts tab's list of alerts starts: its System info card, under Your alerts.
  const LIST = [620, 300];
  const page = bootGeneratedPage(Object.assign({ provider: 'dwd' }, THREE_SCREENS), 'basalt',
    { layout: { at: { '[data-sec~="onDemandItems"]': LIST } } });
  page.clickTab('watchface:bars');
  page.openEditSheet('bar-forecast');
  const row = rowOf(page.modal.innerHTML, '<div class="lbl">Alerts</div>');
  const attrs = {};
  /^<div class="row nav" ([^>]*) role="button"/.exec(row)[1]
    .replace(/(data-[\w-]+)="([^"]*)"/g, (m, name, value) => { attrs[name] = value; });
  assert.deepEqual(attrs, { 'data-goto-section': 'onDemandItems' }, 'the row\'s place: the list of alerts');
  page.tapLink(attrs, 'modal');
  assert.equal(page.modal.innerHTML, '', 'the dialog closed');
  assert.equal(activeTab(page), 'alerts');
  assert.equal(page.scroll.scrollTop, LIST[0], 'the list at the top of the tab');
  assert.deepEqual(page.focused(), { sec: 'onDemandItems', part: 'title', text: 'System info', tabindex: '-1' },
    'focus on its first card\'s title');
  assert.deepEqual(page.rings(), [{ sec: 'onDemandItems', cls: 'sec-hit' }], 'the card lights up once');
});

// --- the Shows on grids -------------------------------------------------------------
const CAPS = '<span class="chk-caps" aria-hidden="true"><span>Left</span><span>Right</span></span>';
const NOTE = 'Select where it shows, one side per bar.';
// A metric alert's note adds the merge into the slot that shows its value.
const MERGE = { gust: 'the gust speed', uv: 'the UV index', aqi: 'the air quality index',
  pollen: 'the pollen level', wind: 'the wind speed' };
// Where the defaults put each item on the Watch bar ('none': Pollen and the Moon phase).
const TOP_SIDE = { battery: 'right', bt: 'left', qt: 'left', snooze: 'left', rain: 'left', gust: 'right',
  uv: 'right', aqi: 'right', pollen: 'none', wind: 'right', moon: 'none' };

test('every item dialog opens on its Shows on card: a row per status bar, a Left and a Right tick, then the note', () => {
  const page = alertsTab();
  CODES.forEach((code) => {
    page.openEditSheet(SHEET[code]);
    const sheet = page.modal.innerHTML;
    assert.equal(sheet.indexOf('info-q'), -1, code + ': no \'?\' by default: the intro and the note are in view');
    const card = sheet.indexOf('<span class="ttl">Shows on</span>');
    assert.ok(sheet.indexOf('<div class="card nohdr dlg-intro"><div class="intro">') !== -1 && card > sheet.indexOf('<div class="card nohdr dlg-intro"><div class="intro">'),
      code + ': the intro, then the Shows on card');
    assert.equal(cardStarts(sheet).filter((s) => s < card).length, 2,
      code + ': the dialog\'s first card after the intro\'s');
    const grid = sheet.indexOf('<div class="chk-list" role="group" aria-label="Shows on"><div class="subhdr grp chk-hdr'
      + ' caps-only"><span></span>' + CAPS + '</div>');
    assert.ok(grid > card, code + ': the grid in that card, its header the Left / Right captions alone');
    assert.equal(sheet.indexOf('<div class="row'), sheet.indexOf('<div class="row stack chk-row'),
      code + ': the grid is the dialog\'s first control');
    assert.equal(sheet.split('aria-label="Shows on"').length - 1, 1, code + ': one grid');
    const at = PAGE_BARS.map((bar) => sheet.indexOf('<span class="lbl">' + BAR_NAMES[bar] + '</span>'));
    assert.ok(at.every((a, i) => a > grid && (i === 0 || a > at[i - 1])), code + ': the bars in the page\'s order');
    PAGE_BARS.forEach((bar) => {
      const t = ticksOf(sheet, bar);
      assert.equal(t.length, 2, code + ' ' + bar + ': two ticks');
      OD.SIDES.forEach((side, c) => {
        const key = OD.itemsKey(bar, side);
        assert.match(t[c], new RegExp('aria-label="' + BAR_NAMES[bar] + ', ' + (c ? 'Right' : 'Left') + '" data-k="'
          + key + '" data-check="' + code + '" data-write="onDemandTick"'), code + ' ' + bar + ' ' + side);
      });
      assert.equal(ticked(sheet, bar), bar === 'top' ? TOP_SIDE[code] : 'none', code + ' ' + bar + ': the default');
    });
    // The note is the card's intro, in view right above the grid: the merge sentence for a
    // metric alert alone.
    assert.ok(sheet.indexOf('<div class="intro">' + NOTE
      + (MERGE[code] ? ' If the slot on that side already shows ' + MERGE[code] + ', the alert colors that slot instead.' : '')
      + '</div><div class="row stack chk-row">', card) !== -1, code + ': the note leads the grid');
  });
});

test('a tick places the item; ticking the other side moves it; unticking leaves it on neither', () => {
  const page = alertsTab();
  // Bluetooth is on the Watch bar's left: ticking Right moves it.
  place(page, 'top', 'right', 'bt');
  assert.equal(page.S.statusTopOnDemandRightItems, 'battery,bt,gust,uv,aqi,wind');
  assert.equal(page.S.statusTopOnDemandLeftItems, 'qt,snooze,rain', 'gone from the left');
  assert.equal(ticked(page.modal.innerHTML, 'top'), 'right', 'the sheet shows the move');
  // And back: Battery is on the right, ticking Left moves it.
  place(page, 'top', 'left', 'battery');
  assert.equal(page.S.statusTopOnDemandLeftItems, 'battery,qt,snooze,rain');
  assert.equal(page.S.statusTopOnDemandRightItems, 'bt,gust,uv,aqi,wind');
  // Unticking the ticked side leaves the item on neither.
  place(page, 'top', 'left', 'battery');
  assert.equal(page.S.statusTopOnDemandLeftItems, 'qt,snooze,rain');
  assert.equal(page.S.statusTopOnDemandRightItems, 'bt,gust,uv,aqi,wind');
  assert.equal(ticked(page.modal.innerHTML, 'top'), 'none');
  // Pollen ticks from nothing onto the right alone.
  place(page, 'top', 'right', 'pollen');
  assert.equal(page.S.statusTopOnDemandRightItems, 'bt,gust,uv,aqi,pollen,wind');
  assert.equal(page.S.statusTopOnDemandLeftItems, 'qt,snooze,rain', 'the left list is not touched');
  // Another bar keeps its own lists, in the priority order, not the tap order.
  place(page, 'forecast', 'right', 'uv');
  place(page, 'forecast', 'right', 'battery');
  assert.equal(page.S.statusForecastOnDemandRightItems, 'battery,uv');
  assert.equal(OD.sideOf(page.S, 'forecast', 'uv'), 'right', 'the watch shows it there');
  page.doneDialog();
  page.clickTab('watchface:bars');
  assert.equal(barHint(page, 'Forecast bar'), iconRun('right', ['battery', 'uv']), 'the bar\'s dialog shows it');
});

test('pinned: the lists a tick stores', () => {
  const page = alertsTab();
  // A tick keeps every other item on that side (a one-option list would wipe them).
  place(page, 'top', 'left', 'battery');
  assert.equal(page.S.statusTopOnDemandLeftItems, 'battery,bt,qt,snooze,rain');
  assert.equal(page.S.statusTopOnDemandRightItems, 'gust,uv,aqi,wind');
  // From an empty bar: R+uv, R+bt, L+bt, R-uv.
  const lists = () => [page.S.statusForecastOnDemandLeftItems, page.S.statusForecastOnDemandRightItems];
  place(page, 'forecast', 'right', 'uv');
  assert.deepEqual(lists(), ['', 'uv']);
  place(page, 'forecast', 'right', 'bt');
  assert.deepEqual(lists(), ['', 'bt,uv']);
  place(page, 'forecast', 'left', 'bt');
  assert.deepEqual(lists(), ['bt', 'uv']);
  place(page, 'forecast', 'right', 'uv');
  assert.deepEqual(lists(), ['bt', '']);
});

/**
 * A seeded PRNG (mulberry32), so every run replays the same sequences.
 * @param {number} seed the seed
 * @returns {function(): number} a generator of floats in [0, 1)
 */
function mulberry32(seed) {
  let a = seed;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// The four bars every watch has (bars 4 to 6 are Pebble Time 2 only and made on the page:
// test/page/status-bars/config-extra-bars.test.js).
const LIST_KEYS = [];
OD.BLOB_BARS.forEach((b) => OD.SIDES.forEach((side) => LIST_KEYS.push(OD.itemsKey(b.bar, side))));

test('300 seeded tick sequences through the grids store what on-demand.js tickOn / untickFrom store', () => {
  // All four bars exist (radar Graph, health All) and nothing is blocked (DWD, radar on).
  const page = alertsTab({ radarMode: 'graph', healthMode: 'all' });
  for (let s = 0; s < 300; s++) {
    const rnd = mulberry32(s + 1);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    // The defaults first, then random canonical states: each item on neither side, the
    // left or the right of each bar.
    const start = {};
    OD.BLOB_BARS.forEach((b) => {
      const sides = { left: [], right: [] };
      OD.ITEMS.forEach((it) => { const r = rnd(); if (r < 1 / 3) { sides.left.push(it.code); } else if (r < 2 / 3) { sides.right.push(it.code); } });
      OD.SIDES.forEach((side) => {
        const key = OD.itemsKey(b.bar, side);
        start[key] = s === 0 ? OD.DEFAULTS[key] : OD.canonical(sides[side]);
      });
    });
    Object.assign(page.S, start);
    const oracle = Object.assign({}, start);
    for (let i = 0; i < 12; i++) {
      const bar = pick(OD.BLOB_BARS).bar, side = pick(OD.SIDES), code = pick(CODES);
      const key = OD.itemsKey(bar, side);
      if (OD.parse(oracle[key]).indexOf(code) >= 0) { OD.untickFrom(oracle, key, [code]); } else { OD.tickOn(oracle, bar, side, code); }
      place(page, bar, side, code);
      const got = {};
      LIST_KEYS.forEach((k) => { got[k] = page.S[k]; });
      assert.deepEqual(got, oracle, 'sequence ' + s + ', step ' + i + ': ' + [bar, side, code].join(' '));
      OD.BLOB_BARS.forEach((b) => {
        const right = OD.parse(page.S[OD.itemsKey(b.bar, 'right')]);
        assert.ok(!OD.parse(page.S[OD.itemsKey(b.bar, 'left')]).some((c) => right.indexOf(c) >= 0),
          'sequence ' + s + ', step ' + i + ': ' + b.bar + ' holds an item on one side at most');
      });
    }
  }
});

const RADAR_OFF_BOX = 'The rain alert needs the rain radar. Turn it on in <button type="button" class="txt-link"'
  + ' data-goto-section="dataSources">Setup › Data sources</button>.';

test('Rain with the radar off: the grid goes inert and keeps its ticks, and a box in the Shows on card says why', () => {
  const page = alertsTab({ radarEnabled: false });
  page.openEditSheet('alertRain');
  const sheet = page.modal.innerHTML;
  PAGE_BARS.forEach((bar) => {
    assert.match(sheet.slice(sheet.lastIndexOf('<div class="row chk-opt',
      sheet.indexOf('<span class="lbl">' + BAR_NAMES[bar] + '</span>'))), /^<div class="row chk-opt[^"]* off"/,
    bar + ': inert');
    ticksOf(sheet, bar).forEach((b) => assert.match(b, / disabled aria-disabled="true">$/, bar + ' ' + b));
  });
  // The Radar bar shows without radar data, so its row stays, inert like the others, with no
  // reason of its own: only the item cannot show.
  assert.equal(ticksOf(sheet, 'radar').length, 2, 'the radar bar keeps its row with the radar off');
  assert.ok(sheet.indexOf('<span class="lbl">Radar bar</span></span>') !== -1, 'with no reason of its own');
  assert.equal(ticked(sheet, 'top'), 'left', 'Rain keeps its tick');
  const box = sheet.indexOf('<div class="static info"><div class="info-box">' + RADAR_OFF_BOX + '</div></div>');
  assert.ok(box > sheet.indexOf('<span class="ttl">Shows on</span>'), 'the box sits in the Shows on card');
  assert.ok(box < sheet.indexOf('aria-label="Shows on"'), 'above the grid');
  assert.ok(box < sheet.indexOf('data-k="rainAlertDisplay"'), 'and comes before the Look');
  // A tap on an inert tick changes nothing.
  assert.equal(tickAttrs(page, 'statusTopOnDemandLeftItems', 'rain').disabled, '', 'the tick is disabled');
  tick(page, 'statusTopOnDemandLeftItems', 'rain');
  assert.equal(page.S.statusTopOnDemandLeftItems, 'bt,qt,snooze,rain', 'a gated tap changes nothing');
  // The radar on: no box, and the rows are live.
  const on = alertsTab({ radarEnabled: true });
  on.openEditSheet('alertRain');
  assert.equal(on.modal.innerHTML.indexOf(RADAR_OFF_BOX), -1, 'no box while the radar is on');
  assert.equal(on.modal.innerHTML.indexOf(' disabled'), -1, 'nothing inert');
  // The Watch bar's dialog leaves Rain out while it cannot show.
  page.clickTab('watchface:bars');
  assert.equal(barHint(page, 'Watch bar'), iconRun('left', ['bt', 'qt', 'snooze']) + ' '
    + iconRun('right', ['battery', 'gust', 'uv', 'aqi', 'wind']));
});

test('Pollen with every Provider: its Alerts-tab row, a dialog naming the pollen source in use, the Alerts row\'s icon', () => {
  [['openmeteo', 'CAMS forecast (Open-Meteo)', 'DWD'], ['dwd', '(DWD)</a>', 'CAMS']].forEach(([provider, names, never]) => {
    const page = alertsTab({ provider, statusTopOnDemandRightItems: 'pollen,wind' });
    assert.ok(page.scroll.innerHTML.indexOf('data-edit-sheet="alertPollen"') !== -1, provider + ': the Pollen row');
    page.openEditSheet('alertPollen');
    assert.ok(page.modal.innerHTML.indexOf(names) !== -1, provider + ': names its source');
    assert.equal(page.modal.innerHTML.indexOf(never), -1, provider + ': names no other');
  });
  const page = alertsTab({ provider: 'openmeteo', statusTopOnDemandRightItems: 'pollen,wind' });
  page.clickTab('watchface:bars');
  assert.equal(barHint(page, 'Watch bar'), iconRun('left', ['bt', 'qt', 'snooze', 'rain'])
    + ' ' + iconRun('right', ['pollen', 'wind']));
});

// The grid's live rows are the bars whose Alerts row the Status bars pane shows: the same
// gates (on-demand.js barExists vs RADAR_BAR_WHEN / HEALTH_BAR_WHEN: a screen shows the bar),
// for every radar and health mode a preset's screens follow, on every watch with Alerts. A bar
// the watch can draw but no screen shows keeps an inert row that says so; a bar the hardware
// never draws has none.
test('the grid lists every bar the watch draws, live exactly where a screen shows it; the Status bars pane has them all', () => {
  const bars = PC.optionsResolvers.get('onDemandBars');
  const pane = placeOf(SCHEMA, 'watchface:bars');
  const sections = PAGE_BARS.map((bar) => pane.sections.find((s) => s.title === BAR_NAMES[bar]));
  const rows = sections.map((sec) => sec.items.find((i) => i.type === 'button' && i.label === 'Alerts'));
  const args = { code: 'uv' };
  // Why a bar the watch can draw is not drawn (alerts-page.js barOffReason), by its name.
  const reason = (bar) => 'No screen shows ' + BAR_NAMES[bar];
  ['basalt', 'emery', 'diorite', 'flint'].forEach((p) => {
    const env = platform.computeEnv({ platform: p });
    // The hardware's own gate: a watch without the radar view or Health never draws that bar.
    const canDraw = { top: true, forecast: true, radar: env.radar !== false, health: env.health !== false };
    ['off', 'countdown', 'status', 'graph'].forEach((radarMode) => ['off', 'slot', 'status', 'all'].forEach((healthMode) => {
      const S = { radarMode, healthMode, provider: 'dwd' };
      const ctx = Object.assign({ env }, S);
      const label = [p, radarMode, healthMode].join(' ');
      // Your status bars: the Status bars pane lists every bar the watch can draw, a screen showing it
      // or not (its Name row says where it shows).
      const listed = PAGE_BARS.filter((bar, i) => showWhen.isVisible(sections[i], ctx) && showWhen.isVisible(rows[i], ctx));
      assert.deepEqual(listed, PAGE_BARS.filter((bar) => canDraw[bar]), label + ': the tab lists every bar it can draw');
      const shown = PAGE_BARS.filter((bar) => canDraw[bar] && OD.barExists(S, bar, env));
      const got = bars(S, env, args);
      assert.deepEqual(got.map((o) => o[1]), PAGE_BARS.filter((bar) => canDraw[bar]), label + ': every bar it can draw');
      assert.deepEqual(got.filter((o) => !o[2].disabled).map((o) => o[0]), shown.map((bar) => BAR_NAMES[bar]),
        label + ': live exactly where a screen shows the bar');
      got.forEach((o) => {
        const keys = [OD.itemsKey(o[1], 'left'), OD.itemsKey(o[1], 'right')];
        assert.deepEqual(o[2], shown.indexOf(o[1]) >= 0 ? { keys }
          : { keys, disabled: true, desc: reason(o[1]) }, label + ' ' + o[1]);
      });
    }));
  });
  // Like those rows, the grid follows the screens: 'Weather only' with the radar on Graph
  // draws its radar graph on top and no Radar bar, so neither offers it.
  const env = platform.computeEnv({ platform: 'basalt' });
  const S = { layoutPreset: 'weatherOnly', radarMode: 'graph', healthMode: 'off', provider: 'dwd' };
  assert.deepEqual(bars(S, env, args).find((o) => o[1] === 'radar')[2], { keys: [OD.itemsKey('radar', 'left'),
    OD.itemsKey('radar', 'right')], disabled: true, desc: 'No screen shows Radar bar' }, 'the Radar row goes inert');
  assert.equal(showWhen.isVisible(sections[3], Object.assign({ env }, S)), true,
    'and the Status bars pane keeps its card (its Name row says no screen shows it)');
  // Named: the reason and the row speak the bar's name.
  const named = bars(Object.assign({ statusRadarName: 'Wind' }, S), env, args).find((o) => o[1] === 'radar');
  assert.equal(named[0], 'Wind', 'the row reads by the bar\'s name');
  assert.equal(named[2].desc, 'No screen shows Wind', 'and so does its reason');
  // A blocked item: every row inert. Radar mode Status draws every bar, so only the item can
  // make a row inert: Rain while the radar is off (Setup › Data sources).
  const rain = (over) => bars(Object.assign({ radarMode: 'status', healthMode: 'all', provider: 'dwd' }, over),
    env, { code: 'rain' });
  assert.equal(rain({}).length, 4, 'all four bars');
  assert.ok(rain({}).every((o) => o[2].disabled === undefined), 'Rain with the radar on: live');
  assert.ok(rain({ radarEnabled: false }).every((o) => o[2].disabled === true), 'Rain with the radar off: inert');
  const pollen = bars({ radarMode: 'status', healthMode: 'all', provider: 'metno' }, env, { code: 'pollen' });
  assert.equal(pollen.length, 4, 'all four bars');
  assert.ok(pollen.every((o) => o[2].disabled === undefined), 'Pollen with any Provider: live');
});

// --- the Alerts tab -----------------------------------------------------------------
const ON_DEMAND_INTRO = 'Alerts show at the edges of your status bars, and only while they matter. Tap one to choose'
  + ' where and when it shows. When a bar is full, its slots shorten or hide first, then the alerts lower on this page.';

test('the Alerts tab: Your alerts, then the System info, Weather alerts and Sky cards', () => {
  const page = alertsTab();
  assert.deepEqual((page.tabs.innerHTML.match(/data-tab="[^"]*"/g) || []).map((a) => a.slice(10, -1)),
    ['weather', 'watchface', 'alerts', 'setup']);
  assert.match(page.tabs.innerHTML, /<button class="tab on" data-tab="alerts"[^>]*>.*?<span class="tab-lbl">Alerts<\/span><\/button>/);
  const html = page.scroll.innerHTML;
  const first = html.indexOf('<span class="ttl">Your alerts</span>');
  assert.ok(first !== -1, 'a titled card');
  assert.equal(cardStarts(html).filter((s) => s < first).length, 1, 'Your alerts leads the tab');
  assert.equal(cardStarts(html).length, 4, 'Your alerts, System info, Weather alerts, Sky');
  // What holds for every alert, in view as the card's intro; the reset beside the title, like the
  // other cards' resets.
  assert.equal(html.indexOf('info-q'), -1, 'no \'?\' by default');
  assert.equal(html.indexOf('<span class="ttl">Your alerts</span></span><button type="button" class="lbl-act"'
    + ' data-action="resetOnDemand" data-action-arg="" aria-label="Reset alerts to defaults">Reset</button></div><div>'
    + '<div class="intro">'
    + ON_DEMAND_INTRO + '</div>'), first, 'the title, its reset, then the intro');
  const system = html.indexOf('<span class="ttl">System info</span>');
  assert.ok(html.indexOf('<span class="ttl">Weather alerts</span>') > system, 'System info, then Weather alerts');
  assert.ok(html.indexOf('<span class="ttl">Sky</span>') > html.indexOf('<span class="ttl">Weather alerts</span>'),
    'then Sky');
  ['weather', 'watchface:screens', 'watchface:bars', 'watchface:graphs', 'watchface:style', 'setup'].forEach((tab) => {
    const other = onTab(tab).scroll.innerHTML;
    assert.equal(other.indexOf('Your alerts'), -1, tab + ': no Alerts card');
    assert.equal(other.indexOf('resetOnDemand'), -1, tab + ': no Alerts reset');
  });
});

// The levels' graph link brings the list of graphs, whose metric dialogs hold Visible values, into view.
test('the Alert levels\' graph link opens Watchface › Graphs, whichever pane showed last', () => {
  const page = onTab('watchface:style');
  page.clickTab('alerts');
  const link = '<button type="button" class="txt-link" data-goto-section="graphStyle">';
  // The three metrics whose graph line can follow the levels (Visible values: Alert) say so, by name.
  const linesOf = (id) => {
    page.openEditSheet(id);
    const said = /So does a graph’s (\w+) line with Visible values set to Alert, in <button/.exec(page.modal.innerHTML);
    assert.equal(Boolean(said), page.modal.innerHTML.indexOf(link) !== -1, id + ': the sentence and its link, or neither');
    return said && said[1];
  };
  assert.deepEqual(['alertGust', 'alertUv', 'alertAqi', 'alertPollen', 'alertWind'].map(linesOf),
    ['gust', 'UV', null, null, 'wind']);
  page.tapLink({ 'data-goto-section': 'graphStyle' }, 'modal');
  assert.equal(page.modal.innerHTML, '', 'the dialog closed');
  assert.equal(activeTab(page), 'watchface');
  assert.equal(activePane(page), 'watchface:graphs');
});

test('the Alerts tab rows: each opens its item\'s dialog, with an icon, a live text and where it shows', () => {
  const html = alertsTab().scroll.innerHTML;
  const row = (sheetId, icon, label, hint, faint) => {
    const r = rowOf(html, 'data-edit-sheet="' + sheetId + '"');
    assert.match(r, new RegExp('^<div class="row nav" data-edit-sheet="' + sheetId + '" role="button"'),
      label + ': a nav row opening its dialog');
    assert.ok(r.indexOf('<span class="lbl-ico" aria-hidden="true">' + ICONS[icon] + '</span>' + label) !== -1,
      label + ': the icon leads the label');
    assert.ok(r.indexOf('<div class="hint' + (faint ? ' faint' : '') + '">' + hint + '</div>') !== -1,
      label + ': ' + r);
    assert.ok(r.indexOf('<span class="chev nav" aria-hidden="true">&#8250;</span></div></div>') !== -1, label + ': a chevron');
    assert.equal(r.indexOf('<span>Edit</span>'), -1, label + ': no Edit button');
    return r;
  };
  // basalt's default top-right slot is the Watch battery glyph, so the item stands in.
  row('odBattery', 'battery', 'Battery', 'At 10% or below · Hidden while a battery slot shows the charge'
    + ' · Watch bar, right');
  // Vibrate on disconnect ships on (2.2.0), so the row names it.
  row('odBluetooth', 'bluetooth', 'Bluetooth', 'When disconnected · Vibrates on disconnect · Watch bar, left');
  // Quiet time and Sleep have a dialog that places them (the owner, 2026-10-02).
  row('odQuiet', 'quiet', 'Quiet time', 'While Quiet Time is on · Watch bar, left');
  row('odSleep', 'snooze', 'Battery saver', 'During the Battery saver hours, 0:00–7:00 · Watch bar, left');
  row('alertRain', 'rain', 'Rain', 'Within 60 min · Text · Watch bar, left');
  row('alertUv', 'uv', 'UV index', 'Warn 6 · Danger 8 · Watch bar, right');
  row('alertGust', 'gust', 'Wind gusts', 'Warn 65 kph · Danger 90 kph · Watch bar, right');
  row('alertPollen', 'pollen', 'Pollen', 'Not in any status bar', true);
  // Each group is a card of its own, titled by its old sub-header.
  const cardOf = (sheetId) => {
    const at = html.indexOf('data-edit-sheet="' + sheetId + '"');
    const ttl = html.lastIndexOf('<span class="ttl">', at);
    return html.slice(ttl + '<span class="ttl">'.length, html.indexOf('</span>', ttl));
  };
  ['odBattery', 'odBluetooth', 'odQuiet', 'odSleep'].forEach((id) =>
    assert.equal(cardOf(id), 'System info', id));
  ['alertRain', 'alertGust', 'alertUv', 'alertAqi', 'alertPollen', 'alertWind'].forEach((id) =>
    assert.equal(cardOf(id), 'Weather alerts', id));
  assert.ok(rowOf(html, 'data-edit-sheet="alertUv"').indexOf('pen-dot') !== -1, 'a placed alert shows its colours');
  assert.equal(rowOf(html, 'data-edit-sheet="alertPollen"').indexOf('pen-dot'), -1, 'an unplaced one none');
});

test('the Quiet time and Sleep dialogs: their intro, then the Shows on card alone', () => {
  const page = alertsTab();
  [['odQuiet', 'qt', 'Quiet time', 'Shows the quiet time icon while Quiet Time is on.'],
    ['odSleep', 'snooze', 'Battery saver', 'Shows the sleep icon during the Battery saver hours, which you set in '
      + '<button type="button" class="txt-link" data-goto-section="night">Watchface › Style</button>.']
  ].forEach(([id, code, title, intro]) => {
    page.openEditSheet(id);
    const sheet = page.modal.innerHTML;
    assert.ok(sheet.indexOf('id="esheet-ttl-' + id + '">' + title + '</span>') !== -1, id + ': the title');
    assert.ok(sheet.indexOf('<div class="ssel-list esheet"><div class="card nohdr dlg-intro"><div class="intro">' + intro + '</div></div><div class="card">')
      !== -1, id + ': the intro in view, then the card');
    assert.equal(cardStarts(sheet).length, 2, id + ': the intro card and one card');
    assert.equal(sheet.split('<div class="row').length - 1, 1 + PAGE_BARS.length, id + ': the grid\'s rows alone');
    assert.equal(sheet.indexOf('more-row'), -1, id + ': nothing behind More options');
    assert.ok(sheet.indexOf('data-check="' + code + '"') !== -1, id + ': ticks its own item');
    assert.ok(sheet.indexOf('<div class="intro">' + NOTE + '</div><div class="row stack chk-row">') !== -1,
      id + ': the note leads the grid');
    // Onto the Forecast bar's right.
    tick(page, OD.itemsKey('forecast', 'right'), code);
    assert.equal(OD.sideOf(page.S, 'forecast', code), 'right', id + ': placed');
    page.doneDialog();
  });
  assert.equal(page.S.statusForecastOnDemandRightItems, 'qt,snooze', 'in the priority order');
});

// --- the live texts, resolver by resolver -------------------------------------------
const hint = (id) => PC.hintResolvers.get(id);
const ENV = { basalt: platform.computeEnv({ platform: 'basalt' }), emery: platform.computeEnv({ platform: 'emery' }) };
// A state as the page holds it: every On demand key hydrated with its default.
const state = (S) => Object.assign({}, OD.DEFAULTS, S);

// Where the defaults put an item, as each row's text ends.
const TOP_RIGHT = ' · Watch bar, right';
const TOP_LEFT = ' · Watch bar, left';

test('Battery: the warn level on the watch\'s step, the Look, where it shows, and "Not in any status bar"', () => {
  const t = hint('onDemandBatteryText');
  const empty = { statusTopRight: 'sun' };
  assert.equal(t(state(empty), ENV.basalt), 'At 10% or below' + TOP_RIGHT);
  assert.equal(t(state(Object.assign({ batteryLowDisplay: 'value' }, empty)), ENV.basalt),
    'At 10% or below · Icon + value' + TOP_RIGHT);
  assert.equal(t(state(Object.assign({ batteryLowLevel: '15' }, empty)), ENV.basalt), 'At 20% or below' + TOP_RIGHT,
    'a stored 15 reads as the next 10 % step off emery');
  assert.equal(t(state(Object.assign({ batteryLowLevel: '15' }, empty)), ENV.emery), 'At 15% or below' + TOP_RIGHT);
  assert.equal(t(state(Object.assign({ batteryLowLevel: '25' }, empty)), platform.computeEnv(null)),
    'At 30% or below' + TOP_RIGHT, 'an unknown watch reads the 10 % steps');
  assert.equal(t(state(Object.assign({ statusTopOnDemandRightItems: 'rain' }, empty)), ENV.basalt), 'Not in any status bar');
  assert.equal(t(state(Object.assign({ statusForecastOnDemandRightItems: 'battery' }, empty)), ENV.basalt),
    'At 10% or below · Watch bar, right · Forecast bar, right', 'every bar edge it sits on, in the page\'s order');
});

// W7 (revised 2026-09-30): a bar that shows the watch battery in a slot leaves the item
// out while that slot is visible — the glyph or the percentage, whatever the item's Look.
test('Battery: "Hidden while a battery slot shows the charge" only where the item and a battery slot share a bar', () => {
  const t = hint('onDemandBatteryText');
  const SUFFIX = ' · Hidden while a battery slot shows the charge';
  ['icon', 'text'].forEach((slotLook) => ['icon', 'value'].forEach((look) => {
    const S = state({ statusTopRight: 'battery', batterySlotLook: slotLook, batteryLowDisplay: look });
    const want = 'At 10% or below' + (look === 'value' ? ' · Icon + value' : '') + SUFFIX + TOP_RIGHT;
    assert.equal(t(S, ENV.basalt), want, slotLook + ' slot look / ' + look);
    assert.equal(t(S, ENV.emery), want, slotLook + ' slot look / ' + look + ' on emery');
  }));
  // The phone battery is not the watch battery.
  const phone = Object.assign({ phoneBattery: true }, ENV.basalt);
  assert.equal(t(state({ statusTopRight: 'phoneBattery' }), phone), 'At 10% or below' + TOP_RIGHT);
  // The item placed on another bar than the battery slot's: nothing to hide it.
  const elsewhere = state({ statusTopRight: 'battery', statusTopOnDemandRightItems: 'rain',
    statusForecastOnDemandLeftItems: 'battery' });
  assert.equal(t(elsewhere, ENV.basalt), 'At 10% or below · Forecast bar, left');
  // A battery slot anywhere in the bar silences it: the watch counts every slot that shows
  // the battery (on_demand.h od_slot_shows_battery).
  assert.equal(t(state({ statusTopRight: 'sun', statusTopLeft: 'battery' }), ENV.basalt),
    'At 10% or below' + SUFFIX + TOP_RIGHT);
  // The item on both bars: the top bar's slot silences it.
  assert.equal(t(Object.assign({}, elsewhere, { statusTopOnDemandRightItems: 'battery' }), ENV.basalt),
    'At 10% or below' + SUFFIX + TOP_RIGHT + ' · Forecast bar, left');
});

test('Bluetooth, Quiet time and Sleep: their rules, the vibration, the Battery saver', () => {
  const bt = hint('onDemandBluetoothText');
  [['disconnected', 'When disconnected'], ['connected', 'When connected'], ['both', 'Always'], ['none', 'Never']]
    .forEach(([v, text]) => assert.equal(bt(state({ btIcons: v }), ENV.basalt), text + TOP_LEFT, v));
  assert.equal(bt(state({ vibe: true }), ENV.basalt), 'When disconnected · Vibrates on disconnect' + TOP_LEFT);
  assert.equal(bt(state({ vibe: true, statusTopOnDemandLeftItems: 'qt' }), ENV.basalt),
    'Not in any status bar · Vibrates on disconnect', 'the vibration does not depend on the placement');
  const qt = hint('onDemandPlainText');
  const args = { code: 'qt', text: 'While Quiet Time is on' };
  assert.equal(qt(state({}), ENV.basalt, args), 'While Quiet Time is on' + TOP_LEFT);
  assert.equal(qt(state({ statusTopOnDemandLeftItems: 'bt' }), ENV.basalt, args), 'Not in any status bar');
  const sleep = hint('onDemandSleepText');
  assert.equal(sleep(state({ sleepNightEnabled: true, sleepStartHour: '22', sleepEndHour: '6' }), ENV.basalt),
    'During the Battery saver hours, 22:00–6:00' + TOP_LEFT);
  assert.equal(sleep(state({ sleepNightEnabled: false }), ENV.basalt),
    'Battery saver is off (Watchface › Style)');
  assert.equal(sleep(state({ statusTopOnDemandLeftItems: 'bt' }), ENV.basalt), 'Not in any status bar');
});

test('Moon phase: the days its Show names, Today + tomorrow when picked, where it shows', () => {
  const t = hint('onDemandMoonText');
  const ARGS = { shows: [['Always', 'always'], ['At full moon', 'full'], ['At new moon', 'new'],
    ['At new and full moon', 'both']], days: [['Today', 'today'], ['Today + tomorrow', 'tomorrow']] };
  const placed = (S) => state(Object.assign({ statusForecastOnDemandRightItems: 'moon' }, S));
  assert.equal(t(state({}), ENV.basalt, ARGS), 'Not in any status bar', 'the defaults place it nowhere');
  assert.equal(t(placed({}), ENV.basalt, ARGS), 'At full moon · Forecast bar, right', 'the mockup\'s row');
  ARGS.shows.forEach(([label, value]) =>
    assert.equal(t(placed({ moonItemShow: value }), ENV.basalt, ARGS), label + ' · Forecast bar, right', value));
  assert.equal(t(placed({ moonItemShow: 'always', moonItemDays: 'tomorrow' }), ENV.basalt, ARGS),
    'Always · Today + tomorrow · Forecast bar, right');
  assert.equal(t(placed({ moonItemShow: 'half', moonItemDays: 'never' }), ENV.basalt, ARGS),
    'At full moon · Forecast bar, right', 'an unknown value reads as the default the phone bakes with');
});

test('the Moon phase dialog: its intro, the Shows on card, then When: Show, Days, and the mark once Days looks ahead', () => {
  const page = alertsTab();
  page.openEditSheet('odMoon');
  let sheet = page.modal.innerHTML;
  assert.ok(sheet.indexOf('id="esheet-ttl-odMoon">Moon phase</span>') !== -1, 'the title');
  assert.ok(sheet.indexOf('<div class="card nohdr dlg-intro"><div class="intro">Shows tonight’s moon phase.</div></div>')
    !== -1, 'the intro');
  const when = sheet.indexOf('<span class="ttl">When</span>');
  assert.ok(when > sheet.indexOf('<span class="ttl">Shows on</span>'), 'When after Shows on');
  // A select's trigger names its key in data-select, a segmented control's buttons in data-k.
  const at = (k) => Math.max(sheet.indexOf('data-k="' + k + '"'), sheet.indexOf('data-select="' + k + '"'));
  assert.ok(at('moonItemShow') > when && at('moonItemDays') > at('moonItemShow'), 'Show, then Days');
  assert.equal(at('moonItemNextDayMark'), -1, 'Today: no mark row');
  assert.equal(sheet.indexOf('more-row'), -1, 'nothing behind More options');
  // Today + tomorrow: the mark row, labelled by the marks alone, the watch drawing each left of the moon.
  page.S.moonItemDays = 'tomorrow';
  page.doneDialog();
  page.openEditSheet('odMoon');
  sheet = page.modal.innerHTML;
  assert.ok(sheet.indexOf('data-select="moonItemNextDayMark"') > sheet.indexOf('data-k="moonItemDays"'), 'the mark row');
  assert.ok(sheet.indexOf('aria-label="Tomorrow&#39;s mark: »"') !== -1, 'on », the default');
  const item = SCHEMA.tabs.find((tb) => tb.id === 'alerts').sections.find((s) => s.sheetId === 'odMoon').items
    .find((i) => i.messageKey === 'moonItemNextDayMark');
  assert.deepEqual(item.options, [['»', 'raquo'], ['>', 'gt'], ['+', 'plus'], ['*', 'star'], ['No mark', 'none']]);
  assert.deepEqual(item.options.map((o) => o[1]), OD.NEXT_DAY_MARKS, 'the contract\'s marks, in its order');
  page.doneDialog();
});

test('the Alerts row\'s icons, resolver by resolver', () => {
  const icons = hint('onDemandBarIcons');
  const args = { bar: 'top', where: NONE };
  const right = (list, cfg) => state(Object.assign({ statusTopOnDemandLeftItems: '', statusTopOnDemandRightItems: list },
    cfg || {}));
  assert.equal(icons(state({}), ENV.basalt, args), TOP_HINT, 'the defaults');
  assert.equal(icons(right('pollen,wind', { provider: 'dwd' }), ENV.basalt, args),
    iconRun('right', ['pollen', 'wind']));
  assert.equal(icons(right('pollen,wind', { provider: 'metno' }), ENV.basalt, args),
    iconRun('right', ['pollen', 'wind']), 'Pollen with every Provider');
  assert.equal(icons(right('rain', { radarEnabled: false }), ENV.basalt, args),
    'None of the alerts placed here can show.', 'placed, but nothing that can show');
  assert.equal(icons(right('rain,pollen', { radarEnabled: false, provider: 'metno' }), ENV.basalt, args),
    iconRun('right', ['pollen']), 'only the blocked item drops out');
  assert.equal(icons(state({ statusTopOnDemandLeftItems: 'rain', statusTopOnDemandRightItems: 'uv',
    radarEnabled: false }), ENV.basalt, args), iconRun('right', ['uv']), 'a side with nothing to show drops out');
  assert.equal(icons(state({ statusTopOnDemandLeftItems: 'snooze,bt', statusTopOnDemandRightItems: '' }),
    ENV.basalt, args), iconRun('left', ['bt', 'snooze']), 'the priority order');
  assert.equal(icons(right(''), ENV.basalt, args), NONE, 'nothing placed: the schema\'s word for it');
  assert.equal(icons(state({ statusForecastOnDemandRightItems: 'aqi' }), ENV.basalt, { bar: 'forecast', where: NONE }),
    iconRun('right', ['aqi']), 'each bar reads its own lists');
});

test('the Battery sheet renders one Warn level slider per platform, a stored 15 at the watch\'s step', () => {
  const at = (platformName) => {
    const page = alertsTab({ batteryLowLevel: '15' }, platformName);
    page.openEditSheet('odBattery');
    assert.equal(page.S.batteryLowLevel, '15', platformName + ': shown at its step, not written back');
    return page.modal.innerHTML;
  };
  const basalt = at('basalt');
  assert.equal((basalt.match(/data-range="batteryLowLevel"/g) || []).length, 1, 'one slider');
  assert.match(basalt, /class="rng single" data-range="batteryLowLevel" data-v="20"/, '15 shows as 20');
  assert.match(basalt, /<div class="rng-ends"><span>10%<\/span><span>30%<\/span><\/div>/);
  assert.ok(basalt.indexOf('aria-label="Shows on"') < basalt.indexOf('data-range="batteryLowLevel"'),
    'under the Shows on grid');
  const emery = at('emery');
  assert.equal((emery.match(/data-range="batteryLowLevel"/g) || []).length, 1, 'one slider');
  assert.match(emery, /class="rng single" data-range="batteryLowLevel" data-v="15"/, 'emery keeps 15');
  assert.match(emery, /<div class="rng-ends"><span>5%<\/span><span>30%<\/span><\/div>/);
});

/**
 * A one-thumb .rng root inside the open Battery sheet, as the range wiring reads it: its
 * data-v, the readout/fill/thumb nodes a move repaints, and a 100 px track from x = 0.
 * @param {number} v the shown value (data-v)
 * @returns {{root: Object, thumb: Object}} the root stub and its thumb
 */
function warnLevelSlider(v) {
  const attrs = { 'data-range': 'batteryLowLevel', 'data-v': String(v) };
  const node = () => ({ style: {}, setAttribute() {}, textContent: '' });
  const nodes = { '.rng-val': node(), '.rng-fill': node(), '[data-range-thumb=v]': node(),
    '.rng-track': { getBoundingClientRect: () => ({ left: 0, width: 100 }) } };
  const root = { isConnected: true, getAttribute: n => (n in attrs ? attrs[n] : null),
    setAttribute(n, val) { attrs[n] = String(val); }, querySelector: sel => nodes[sel] || null };
  const thumb = { getAttribute: n => (n === 'data-range-thumb' ? 'v' : null),
    closest: sel => (sel === '[data-range-thumb]' ? thumb : (sel === '.rng' ? root : null)),
    focus() {}, setPointerCapture() {} };
  return { root, thumb };
}

test('moving the Warn level thumb stores one plain integer on the watch\'s step', () => {
  // The write the snap-up display defers: a moved thumb stores the level as a bare
  // integer string (what on-demand.js batteryLevel parses), on the step of the slider the
  // platform shows — never the dual range's "lo-hi" shape, never an off-grid value.
  [['basalt', '20', 20], ['emery', '15', 15]].forEach(([platformName, nudged, dragged]) => {
    const page = alertsTab({ batteryLowLevel: '10' }, platformName);
    page.openEditSheet('odBattery');
    const s = warnLevelSlider(10);
    page.modal.dispatch('keydown', { target: s.thumb, key: 'ArrowRight', preventDefault() {} });
    assert.strictEqual(page.S.batteryLowLevel, nudged, platformName + ': one step up from 10');
    // A drag lands between steps: 48 % of the track is a raw 19.6 on 10..30 and a raw 17
    // on 5..30, which snap to the nearest step, 20 and 15.
    page.S.batteryLowLevel = '30';
    const d = warnLevelSlider(30);
    const off = { closest: () => null };
    page.modal.dispatch('pointerdown', { target: d.thumb, pointerId: 9, preventDefault() {} });
    page.modal.dispatch('pointermove', { target: off, pointerId: 9, clientX: 48 });
    page.modal.dispatch('pointerup', { target: off, pointerId: 9 });
    assert.strictEqual(page.S.batteryLowLevel, String(dragged), platformName + ': a drag snaps to the step');
    assert.equal(d.root.getAttribute('data-v'), String(dragged), platformName + ': the thumb shows it');
  });
});

test('aplite: no Alerts tab, card, rows, links or sheets — the Watch bar keeps its own rows', () => {
  const page = watchTab({}, 'aplite');
  const tab = page.scroll.innerHTML;
  const top = barDialogHtml(page, 'Watch bar');
  const html = tab + top;
  assert.equal(page.tabs.innerHTML.indexOf('data-tab="alerts"'), -1, 'no Alerts tab');
  assert.equal(html.indexOf('<div class="lbl">Alerts</div>'), -1, 'no Alerts rows');
  assert.equal(html.indexOf('data-goto-'), -1, 'no link to a tab or a card it lacks');
  assert.equal(html.indexOf('OnDemand'), -1, 'no side lists');
  // Nor anywhere else, behind every More options too.
  ['weather', 'watchface:screens', 'watchface:graphs', 'watchface:style', 'setup'].forEach((tab) => {
    const other = onTab(tab, {}, 'aplite');
    other.openAllMore('scroll');
    const h = other.scroll.innerHTML;
    assert.equal(h.indexOf('Your alerts'), -1, tab + ': no card');
    assert.equal(h.indexOf('resetOnDemand'), -1, tab + ': no card reset');
    assert.equal(h.indexOf('data-goto-section="onDemandItems"'), -1, tab + ': no link to the list of alerts');
  });
  assert.ok(onTab('setup', {}, 'aplite').scroll.innerHTML.indexOf('data-k="locationMode"') !== -1,
    'the Setup tab renders its Location card');
  ['batteryLowOnly', 'showQt', 'vibe'].forEach((k) =>
    assert.ok(top.indexOf('data-k="' + k + '" data-toggle="1"') !== -1, k + ': a row in the Watch bar\'s dialog'));
  assert.ok(top.indexOf('data-select="btIcons"') !== -1, 'btIcons row');
  // A sheet opened anyway renders nothing (its section gate).
  ['alertUv', 'odQuiet', 'odBattery', 'odLists'].forEach((id) => {
    const t = { getAttribute: n => (n === 'data-edit-sheet' ? id : null), closest: sel => (sel === '[data-edit-sheet]' ? t : null) };
    page.scroll.dispatch('click', { target: t });
    assert.equal(page.modal.innerHTML, '', id + ': nothing');
  });
  // A link to the list of alerts changes nothing there.
  page.tapLink({ 'data-goto-section': 'onDemandItems' });
  assert.equal(activePane(page), 'watchface:bars', 'the pane stays put');
  const basaltPage = watchTab();
  const basalt = basaltPage.scroll.innerHTML + barDialogHtml(basaltPage, 'Watch bar');
  ['batteryLowOnly', 'showQt'].forEach((k) =>
    assert.equal(basalt.indexOf('data-k="' + k + '"'), -1, k + ': not on a watch with Alerts'));
});

test('aplite: the Watch bar\'s Bluetooth picker keeps its own title, not the Bluetooth dialog\'s', () => {
  // The Bluetooth sheet's btIcons/vibe copies are gated at item level, so the engine's
  // "shown copy of a key" lookup (the picker title, a trigger relabel) never lands on them
  // on aplite, whose sheet section is hidden.
  const page = watchTab({}, 'aplite');
  page.openEditSheet('bar-top');
  const t = { getAttribute: n => (n === 'data-select' ? 'btIcons' : null), closest: sel => (sel === '[data-select]' ? t : null) };
  page.modal.dispatch('click', { target: t });
  assert.ok(page.modal.innerHTML.indexOf('<button type="button" class="sel-wrap" data-select="btIcons"'
    + ' aria-label="Show Bluetooth icon when: Disconnected"') !== -1, 'the picker reads by its own label');
  assert.ok(page.modal.innerHTML.indexOf('aria-label="Show Bluetooth icon when options"') !== -1, 'the list label');
  // The evalCtx shape: the settings with env beside them.
  const ctx = (platformName) => ({ provider: 'dwd', env: platform.computeEnv({ platform: platformName }) });
  const labels = {
    aplite: { btIcons: 'Show Bluetooth icon when', vibe: 'Vibrate on Bluetooth disconnect' },
    basalt: { btIcons: 'Show when', vibe: 'Vibrate on disconnect' }
  };
  Object.keys(labels).forEach((p) => ['btIcons', 'vibe'].forEach((k) =>
    assert.equal(PC.engine.findShownItem(SCHEMA, k, ctx(p)).label, labels[p][k], k + ' on ' + p)));
});

/**
 * Dispatch a [data-action] button in #scroll.
 * @param {Object} page the page-harness handle
 * @param {string} action the action id
 */
function act(page, action) {
  const t = {
    getAttribute: n => (n === 'data-action' ? action : null),
    closest: sel => (sel === '[data-action]' ? t : null)
  };
  page.scroll.dispatch('click', { target: t });
}

// It reaches every alert at once, so it asks, and says what it leaves alone: the countdowns too, on
// the watch that has them.
test('the Alerts tab\'s reset asks first: Cancel changes nothing, Reset puts the alerts back', () => {
  const BODY = { basalt: 'Alert levels and colors don’t change.',
    emery: 'Alert levels, colors, and your countdowns don’t change.' };
  Object.keys(BODY).forEach((watch) => {
    const page = bootGeneratedPage({ provider: 'dwd', batteryLowLevel: '30', statusTopOnDemandLeftItems: 'uv' }, watch,
      { dialog: true });
    page.clickTab('alerts');
    act(page, 'resetOnDemand');
    assert.match(page.modal.innerHTML, /Reset alerts to defaults\?/, watch + ': a tap asks');
    assert.ok(page.modal.innerHTML.indexOf('<p class="cfm-body">Every alert goes back to its default place and settings. '
      + BODY[watch] + '</p>') !== -1, watch + ': and says what changes and what stays');
    page.tapModal('[data-confirm]', 'data-confirm', 'save');
    assert.equal(page.modal.innerHTML, '', watch + ': Cancel closes it');
    assert.deepEqual([page.S.batteryLowLevel, page.S.statusTopOnDemandLeftItems], ['30', 'uv'], watch + ': nothing changed');
    act(page, 'resetOnDemand');
    page.tapModal('[data-confirm]', 'data-confirm', 'action');
    assert.deepEqual([page.S.batteryLowLevel, page.S.statusTopOnDemandLeftItems],
      ['10', OD.DEFAULTS.statusTopOnDemandLeftItems], watch + ': Reset puts them back');
  });
});

test('both resets restore where each item shows; the Alerts tab\'s also the items\' settings', () => {
  const moved = { statusTopOnDemandLeftItems: 'uv', statusTopOnDemandRightItems: 'rain',
    statusForecastOnDemandRightItems: 'bt' };
  const page = alertsTab(Object.assign({ alertUvDisplay: 'icon', rainAlertDisplay: 'icon', batteryLowLevel: '30',
    btIcons: 'none', moonItemShow: 'always', moonItemDays: 'tomorrow', moonItemNextDayMark: 'star' }, moved));
  act(page, 'resetOnDemand');
  assert.equal(page.S.alertUvDisplay, 'value', 'the Look back to Icon + value');
  assert.equal(page.S.rainAlertDisplay, 'text');
  assert.equal(page.S.batteryLowLevel, '10');
  assert.equal(page.S.btIcons, 'disconnected');
  assert.deepEqual([page.S.moonItemShow, page.S.moonItemDays, page.S.moonItemNextDayMark], ['full', 'today', 'raquo'],
    'the Moon phase\'s When');
  LIST_KEYS.forEach((k) => assert.equal(page.S[k], OD.DEFAULTS[k], k + ': back where the defaults put it'));
  const slots = watchTab(moved);
  act(slots, 'resetStatusSlots');
  LIST_KEYS.forEach((k) => assert.equal(slots.S[k], OD.DEFAULTS[k], k + ': the status card\'s reset too'));
});

const NO_TOP_NOTE = 'Alerts don’t show on your Default screen, which has no Watch bar. Open an alert and select a bar'
  + ' that screen shows.';

test('no Watch bar on the Default view and no Alerts on its bars: the card says so', () => {
  const shows = (cfg) => alertsTab(cfg).scroll.innerHTML.indexOf('<div class="info-box">' + NO_TOP_NOTE + '</div>') !== -1;
  // Weather only drops the strip in every radar mode but 'Rain alert only'.
  assert.ok(shows({ layoutPreset: 'weatherOnly', radarMode: 'graph' }), 'Weather only, defaults: shown');
  assert.ok(!shows({ layoutPreset: 'weatherOnly', radarMode: 'graph',
    statusForecastOnDemandLeftItems: 'uv' }), 'the forecast bar carries items: hidden');
  assert.ok(shows({ layoutPreset: 'weatherOnly', radarMode: 'graph',
    statusForecastOnDemandLeftItems: '' }), 'nothing placed does not count');
  assert.ok(!shows({ layoutPreset: 'weatherOnly', radarMode: 'status',
    statusRadarOnDemandRightItems: 'rain' }),
  'radar status: the radar bar is on the Default view and carries items: hidden');
  assert.ok(shows({ layoutPreset: 'weatherOnly', radarMode: 'graph',
    statusRadarOnDemandRightItems: 'rain' }),
  'radar graph: no radar bar on the Default view, so it does not count');
  assert.ok(!shows({ layoutPreset: 'weatherOnly', radarMode: 'countdown' }),
    'Rain alert only keeps the Default view\'s strip: hidden');
  assert.ok(!shows({}), 'defaults: hidden');
  // A custom layout: the Default view's strip switch and the bars its seats hold.
  const custom = { layoutPreset: 'custom', viewStripOff0: true, viewUpper0: 'weather', viewLower0: 'off' };
  assert.ok(shows(custom), 'custom, strip off, forecast bar without items: shown');
  assert.ok(!shows(Object.assign({}, custom, {
    statusForecastOnDemandRightItems: 'bt' })), 'the forecast bar carries items: hidden');
  assert.ok(!shows(Object.assign({}, custom, { viewStripOff0: false })), 'custom with its strip: hidden');
  const health = Object.assign({}, custom, { viewLower0: 'health',
    statusHealthOnDemandLeftItems: 'battery' });
  assert.ok(!shows(Object.assign({ healthMode: 'status' }, health)), 'a health seat carrying items: hidden');
  // The Health bar is a status bar like the others: it stays without health (3.0.0), so its
  // items count whatever the health mode.
  assert.ok(!shows(Object.assign({ healthMode: 'off' }, health)), 'a Health bar without health still counts');
});

const RAIN_UNPLACED_BOX = 'The rain alert isn’t on any status bar yet. To show it, select a side below.';

test('the Rain dialog\'s box and grid show Rain unplaced, and a tick places it', () => {
  // Rain alert only (a preset's mode: its screens have no Radar bar) with Rain on no bar.
  const page = alertsTab({ radarMode: 'countdown', statusTopOnDemandLeftItems: 'bt' });
  page.openEditSheet('alertRain');
  const sheet = page.modal.innerHTML;
  const box = sheet.indexOf('<div class="static info"><div class="info-box">' + RAIN_UNPLACED_BOX + '</div></div>');
  assert.ok(box > sheet.indexOf('<span class="ttl">Shows on</span>') && box < sheet.indexOf('aria-label="Shows on"'),
    'the box: in the Shows on card, above the grid');
  PAGE_BARS.forEach((bar) => assert.equal(ticked(sheet, bar), 'none', bar));
  assert.ok(sheet.indexOf('<span class="lbl">Radar bar</span><span class="hint">No screen shows Radar bar</span>')
    !== -1, 'the radar bar\'s row is inert while no screen shows it, and says why');
  // A tick places Rain, and the box goes.
  tick(page, 'statusTopOnDemandLeftItems', 'rain');
  assert.equal(page.S.statusTopOnDemandLeftItems, 'bt,rain');
  assert.equal(page.modal.innerHTML.indexOf(RAIN_UNPLACED_BOX), -1, 'placed: no box');
});

// The rain alert's window is its dialog's row alone, in any radar mode.
test('no tab outside Alerts carries the rain window, in any radar mode', () => {
  ['off', 'countdown', 'status', 'graph'].forEach((mode) => {
    ['watchface:screens', 'watchface:bars', 'watchface:graphs', 'watchface:style', 'setup'].forEach((place) => {
      const page = onTab(place, { radarMode: mode, rainCountdownHorizon: '30' });
      page.openAllMore('scroll');
      assert.equal(page.scroll.innerHTML.indexOf('data-k="rainCountdownHorizon"'), -1, place + ' / ' + mode);
    });
  });
});

test('the Rain dialog holds the one rain window', () => {
  const page = onTab('watchface', { radarMode: 'graph', statusTopOnDemandLeftItems: 'bt' });
  page.openAllMore('scroll');
  assert.equal(page.scroll.innerHTML.indexOf('data-k="rainCountdownHorizon"'), -1, 'no copy on the Watchface tab');
  page.clickTab('alerts');
  page.openEditSheet('alertRain');
  assert.match(rowOf(page.modal.innerHTML, 'data-k="rainCountdownHorizon"'),
    /^<div class="row"><div class="lft"><div class="lbl">Time window<\/div><\/div><div class="rgt">[\s\S]*<div class="hint">How far ahead to look for rain\./,
    'the Rain dialog\'s Time window, its hint in view');
  assert.equal((page.modal.innerHTML.match(/data-k="rainCountdownHorizon" data-v=/g) || []).length,
    3, 'its three windows');
});

test('the Rain dialog reads the stored window, writes a pick, and Save carries it', async () => {
  const lit = (p) => {
    const m = p.modal.innerHTML.match(/class="on" data-k="rainCountdownHorizon" data-v="([^"]*)"/);
    return m ? m[1] : null;
  };
  const page = alertsTab({ radarMode: 'countdown', rainCountdownHorizon: '30' });
  page.openEditSheet('alertRain');
  assert.equal(lit(page), '30', 'the stored window is the lit segment');
  page.tapSegment('rainCountdownHorizon', '120', 'modal');
  assert.equal(page.S.rainCountdownHorizon, '120', 'the pick lands in the state');
  assert.equal(lit(page), '120', 'and lights its segment');
  assert.equal((await page.save()).rainCountdownHorizon, '120', 'Save carries the pick');
  // An absent key reads as the contract's default window, and Save writes it.
  const fresh = alertsTab({ radarMode: 'graph' });
  fresh.openEditSheet('alertRain');
  assert.equal(lit(fresh), '60', 'no stored window: 60 min lit');
  assert.equal((await fresh.save()).rainCountdownHorizon, '60', 'Save writes the default');
});

test('the slot dialog\'s Alert levels row opens the Alerts tab\'s dialog for them, and ‹ comes back', () => {
  const page = watchTab();
  page.openEditSheet('threshUv');
  const row = rowOf(page.modal.innerHTML, 'data-edit-sheet="alertUv"');
  assert.match(row, /^<div class="row nav" data-edit-sheet="alertUv" role="button"/, 'a nav row');
  assert.ok(row.indexOf('<div class="lbl">Alert levels and colors</div><div class="hint">Warn 6 · Danger 8</div>')
    !== -1, 'its summary: the levels alone, no placement');
  assert.ok(row.indexOf('<span class="nav-note">Alerts</span>') !== -1, 'it names the tab they belong to');
  assert.equal(page.modal.innerHTML.indexOf('are set in the'), -1, 'the old info-box pointer is gone');
  page.openNestedSheet('alertUv');
  assert.ok(page.modal.innerHTML.indexOf('id="esheet-ttl-alertUv">UV index alert</span>') !== -1,
    'the Alerts tab\'s UV dialog opens');
  assert.ok(page.modal.innerHTML.indexOf('<span class="dlg-kick">UV index slot</span>') !== -1,
    'over the slot dialog, which it names');
  assert.ok(page.modal.innerHTML.indexOf('data-range="threshUvWarn"') !== -1, 'with the levels');
  assert.ok(page.modal.innerHTML.indexOf('data-dlg-back') !== -1, 'a ‹ back, not a ×');
  page.backDialog();
  assert.ok(page.modal.innerHTML.indexOf('id="esheet-ttl-threshUv"') !== -1, '‹ returns to the slot dialog');
  assert.equal(activePane(page), 'watchface:bars', 'the Status bars pane stays underneath');
});

test('the page heals the side lists on open: canonical order, unknown codes out, Left wins an overlap', () => {
  const S = { statusTopOnDemandLeftItems: 'snooze,bt,zzz,bt', statusTopOnDemandRightItems: 'bt,battery,rain',
    statusForecastOnDemandLeftItems: 7, statusForecastOnDemandRightItems: '' };
  const writes = [];
  onbuild.onHeal(new Proxy(S, { set: (o, k, v) => { writes.push(k); o[k] = v; return true; } }), ENV.basalt);
  assert.equal(S.statusTopOnDemandLeftItems, 'bt,snooze');
  assert.equal(S.statusTopOnDemandRightItems, 'battery,rain', 'Bluetooth stays on the left');
  assert.equal(S.statusForecastOnDemandLeftItems, '', 'a non-string list reads its default');
  assert.ok(writes.indexOf('statusForecastOnDemandRightItems') === -1, 'a clean list is not rewritten');
  assert.ok(writes.indexOf('statusRadarOnDemandLeftItems') !== -1 || S.statusRadarOnDemandLeftItems === '',
    'an absent list lands on its default');
});
