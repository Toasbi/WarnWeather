// test/page/layout/piece-dialogs.test.js — the clock's and the calendar's dialogs, opened from their
// rows in Watchface › Style (screens-schema.js CLOCK_CALENDAR): each row says how its piece is set
// (piece-summaries.js), and each dialog pins a picture of the piece as it is set (preview-watch.js
// clockPiece, calendarPiece). The same dialogs from the screen editor are config-screens-page.test.js's.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { hintOf } = require('../../helpers/page-rows.js');
const M = require('../../../src/pkjs/layout/domain/screens.js');

const STYLE = 'watchface:style';
const THREE_SCREENS = { provider: 'openmeteo', radarMode: 'graph', healthMode: 'all' };
const NO_CALENDAR = Object.assign({ provider: 'openmeteo', layoutPreset: 'custom', viewCount: '1' },
  M.compileKeys([{ k: 'strip' }, { k: 'clock' }, { k: 'fcbar' }, { k: 'fc', size: 'fill' }], 0));

const summary = (page, sheetId) => hintOf(page.scroll.innerHTML, 'data-edit-sheet="' + sheetId + '"');

/**
 * The picture pinned over the open dialog.
 * @param {Object} page A bootGeneratedPage handle.
 * @returns {string} Its <svg>.
 */
function picture(page) {
  const m = /<div class="wpv-piece">(<svg[\s\S]*?<\/svg>)<\/div>/.exec(page.modal.innerHTML);
  assert.ok(m, 'a picture is pinned over the dialog');
  return m[1];
}

test('the Clock row names its font, and the picture over its dialog follows every row that changes the clock', () => {
  const page = bootGeneratedPage({ provider: 'openmeteo' }, 'emery');
  page.openTabSheet(STYLE, 'clock');
  const seen = [picture(page)];
  const changes = (name) => {
    assert.ok(!seen.includes(picture(page)), name + ' changes the picture');
    seen.push(picture(page));
  };
  page.tapSegment('timeFont', 'leco', 'modal');
  changes('Font');
  page.clickModalToggle('timeLeadingZero');
  changes('Leading zero');
  page.clickModalToggle('timeShowAmPm');
  changes('AM/PM');
  page.S.colorTime = 0x00FF00;
  page.ctx.render();
  changes('Color');
  page.doneDialog();
  assert.equal(summary(page, 'clock'), 'Leco font');
});

test('the Calendar row says when its weeks start and whose holidays it marks, and its picture follows', () => {
  const page = bootGeneratedPage({ provider: 'openmeteo' }, 'emery');
  page.clickTab(STYLE);
  assert.equal(summary(page, 'calendar'), 'Week starts on Monday · Holidays: Germany');
  page.openEditSheet('calendar');
  const before = picture(page);
  page.tapSegment('weekStartDay', 'sun', 'modal');
  assert.notEqual(picture(page), before);
  page.clickModalToggle('holidaysEnabled');
  page.doneDialog();
  assert.equal(summary(page, 'calendar'), 'Week starts on Sunday · No holidays');
  const none = bootGeneratedPage({ provider: 'openmeteo', holidayCountry: 'none' }, 'emery');
  none.clickTab(STYLE);
  assert.equal(summary(none, 'calendar'), 'Week starts on Monday · No holidays');
});

test('the Calendar\'s Holidays card: its switch heads it, over whose holidays and their color', () => {
  const page = bootGeneratedPage({ provider: 'openmeteo' }, 'emery');
  const holidays = () => /<span class="ttl">Holidays<\/span>[\s\S]*?(?=<div class="card)/.exec(page.modal.innerHTML)[0];
  page.openTabSheet(STYLE, 'calendar');
  assert.match(holidays(), /^<span class="ttl">Holidays<\/span>[\s\S]*data-k="holidaysEnabled"[\s\S]*Highlights public holidays in the calendar\.[\s\S]*data-select="holidayCountry"/);
  assert.ok(page.modal.innerHTML.indexOf('data-color="colorUSFederal"') !== -1);
  page.clickModalToggle('holidaysEnabled');
  assert.doesNotMatch(holidays(), /holidayCountry|holidayRegion/);
  assert.equal(page.modal.innerHTML.indexOf('data-color="colorUSFederal"'), -1, 'no color for a highlight that is off');
});

test('a dialog of a piece the screens share says so, with several screens', () => {
  const shared = 'All your screens share these settings.';
  ['clock', 'calendar'].forEach((sheetId) => {
    assert.ok(bootGeneratedPage(THREE_SCREENS, 'emery').openTabSheet(STYLE, sheetId).includes(shared), sheetId);
    assert.ok(!bootGeneratedPage(NO_CALENDAR, 'emery').openTabSheet(STYLE, sheetId).includes(shared), sheetId + ', one screen');
  });
});

test('the Calendar\'s dialog says when no screen shows it, and links to the screens', () => {
  const note = 'No screen shows the calendar.';
  const html = bootGeneratedPage(NO_CALENDAR, 'basalt').openTabSheet(STYLE, 'calendar');
  assert.ok(html.includes(note));
  assert.ok(html.slice(html.indexOf(note)).includes('data-goto-section="screens"'));
  assert.ok(!bootGeneratedPage(THREE_SCREENS, 'basalt').openTabSheet(STYLE, 'calendar').includes(note));
  // aplite has no screens to add it to: its Layout is a choice of three.
  assert.ok(!bootGeneratedPage({ provider: 'openmeteo', layoutPreset: 'noCal' }, 'aplite')
    .openTabSheet(STYLE, 'calendar').includes(note));
});

test('Style pins a picture of every screen, to look at only', () => {
  const page = bootGeneratedPage(THREE_SCREENS, 'emery');
  page.clickTab(STYLE);
  const pin = /<div class="wpv-look"[^>]*>([\s\S]*?)<div class="card/.exec(page.scroll.innerHTML)[1];
  assert.deepEqual([...pin.matchAll(/class="wpv-v" role="img" aria-label="([^:"]*):/g)].map((m) => m[1]),
    ['Default', 'Flick 1', 'Flick 2']);
  assert.ok(!/<button|data-action/.test(pin), 'nothing to tap');
});
