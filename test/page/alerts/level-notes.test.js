'use strict';
// test/page/alerts/level-notes.test.js — the notes on each weather alert's default levels
// (page/alerts/level-notes-schema.js), under the levels slider of its dialog, the numbers they
// explain (alerts-page.js levelNote picks the one that shows). They write the seed numbers out
// next to the published levels they sit on, so nothing derives them: this holds every note to its
// unit's or scale's seed pair (status-thresholds.js seedPair), and its gate to the contract's
// scaleVariant and, for pollen, to the pollen source the Provider reads (pollen-days.js
// sourceOf), so that exactly one note shows for every combination of the pickers.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
const showWhen = require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const thresholds = require('../../../src/pkjs/alerts/domain/status-thresholds.js');
const pollenDays = require('../../../src/pkjs/weather/domain/pollen-days.js');

const ALERT_STEMS = ['Gust', 'Uv', 'Aqi', 'Pollen', 'Wind'];
// The label each variant's numbers carry in the copy ('kph' as the page writes it);
// a unitless kind's numbers stand alone.
const UNIT_LABEL = { kph: 'kph', mph: 'mph', kn: 'kn', us: '', eu: '', '': '' };

const allSections = () => schema.tabs.reduce((acc, t) => acc.concat(t.sections), []);

/**
 * @param {string} stem Alert kind key stem.
 * @returns {Object} The levels slider (range row) of the kind's alert sheet.
 */
function sliderOf(stem) {
  const sheet = allSections().find((s) => s.sheetId === 'alert' + stem);
  assert.ok(sheet, 'alert' + stem + ' exists');
  const range = sheet.items.find((it) => it.type === 'range' && it.messageKey === 'thresh' + stem + 'Warn');
  assert.ok(range, 'alert' + stem + ' carries its levels slider');
  return range;
}

/**
 * @param {string} stem Alert kind key stem.
 * @returns {Object[]} The notes the kind's levels slider picks its hint from.
 */
function notesOf(stem) {
  const from = sliderOf(stem).hintFrom;
  assert.equal(from && from.resolver, 'levelNote', stem + ': the slider says where its defaults come from');
  assert.ok(Array.isArray(from.args.notes) && from.args.notes.length, stem + ': from its notes');
  return from.args.notes;
}

/**
 * Whether the copy states a number on its own: not part of a longer number or a
 * decimal, and followed by the unit when it has one.
 * @param {string} text Note text, tags stripped.
 * @param {number} n The number.
 * @param {string} unit Its label ('' for none).
 * @returns {boolean}
 */
function states(text, n, unit) {
  const num = String(n).replace('.', '\\.');
  return new RegExp('(^|[^\\d.])' + num + (unit ? ' ' + unit + '\\b' : '(?![\\d]|\\.\\d)')).test(text);
}

const plain = (html) => html.replace(/<[^>]*>/g, '');

// Every combination of the pickers the variants hang on, absent values included (an
// install that never stored a unit reads the fallbacks): the units, the AQI's source and
// scale, and the Provider, whose pollen source the pollen notes follow.
const COMBOS = [];
[undefined, 'kph', 'mph', 'knots'].forEach((windUnits) =>
  [undefined, 'auto', 'waqi', 'openmeteo'].forEach((aqiSource) =>
    [undefined, 'european', 'us'].forEach((aqiScale) =>
      [undefined, 'dwd', 'openmeteo', 'metno'].forEach((provider) => {
        const S = {};
        if (windUnits !== undefined) { S.windUnits = windUnits; }
        if (aqiSource !== undefined) { S.aqiSource = aqiSource; }
        if (aqiScale !== undefined) { S.aqiScale = aqiScale; }
        if (provider !== undefined) { S.provider = provider; }
        COMBOS.push(S);
      }))));

test('exactly one note holds per alert for every unit and AQI scale, and it states that variant\'s seed pair', () => {
  const levelNote = global.PConf.hintResolvers.get('levelNote');
  ALERT_STEMS.forEach((stem) => {
    const notes = notesOf(stem);
    COMBOS.forEach((S) => {
      const shown = notes.filter((c) => showWhen.isVisible(c, Object.assign({ env: {} }, S)));
      const what = stem + ' ' + JSON.stringify(S);
      assert.equal(shown.length, 1, what + ': one note');
      assert.equal(levelNote(S, {}, { notes }), shown[0].text, what + ': the slider\'s hint');
      const seed = thresholds.seedPair(stem, S);
      const unit = UNIT_LABEL[thresholds.scaleVariant(stem, S)];
      const text = plain(shown[0].text);
      assert.ok(states(text, seed.warn, unit), what + ': states warn ' + seed.warn + ' ' + unit + ' in "' + text + '"');
      assert.ok(states(text, seed.danger, unit),
        what + ': states danger ' + seed.danger + ' ' + unit + ' in "' + text + '"');
      assert.match(text, /^(?:The defaults|By default)/, what + ': speaks of the defaults');
    });
  });
});

test('one note per unit or scale a kind\'s seed varies by, and pollen\'s per pollen source', () => {
  const variants = (stem) => new Set(COMBOS.map((S) => thresholds.scaleVariant(stem, S)
    + (stem === 'Pollen' ? ' ' + pollenDays.sourceOf(S.provider) : ''))).size;
  ALERT_STEMS.forEach((stem) => {
    assert.equal(notesOf(stem).length, variants(stem), stem);
    const range = sliderOf(stem);
    assert.equal(range.label, 'Warn · danger', stem + ': the slider names its two values');
    assert.equal(range.joinPrevious, undefined, stem + ': the slider stands off, not joined');
  });
});

test('each note carries one reference link, opening outside the page', () => {
  ALERT_STEMS.forEach((stem) => notesOf(stem).forEach((c) => {
    const links = c.text.match(/<a [^>]*>/g) || [];
    assert.equal(links.length, 1, stem + ': one link');
    assert.match(links[0], /^<a target='_blank' href='https:\/\/[^'\s()]+'>$/, stem + ': ' + links[0]);
    assert.doesNotMatch(c.text, /&(?!amp;)/, stem + ': a bare & is escaped');
  }));
});

test('the copy follows the page\'s words: warn and danger, kph, no "threshold", no "your level"', () => {
  ALERT_STEMS.forEach((stem) => notesOf(stem).forEach((c) => {
    const text = plain(c.text);
    assert.doesNotMatch(text, /threshold|your level|km\/h/i, stem + ': ' + text);
    assert.doesNotMatch(text, /'/, stem + ': typographic apostrophes');
    assert.ok(text.split(/\s+/).length <= 40, stem + ': a hint, not an article: ' + text);
  }));
});

test('the goal kinds\' levels get no notes', () => {
  const all = schema.tabs.reduce((acc, t) => acc.concat(t.sections), []);
  ['Steps', 'Sleep', 'Distance'].forEach((stem) => {
    const sheet = all.find((s) => s.sheetId === 'thresh' + stem);
    assert.ok(sheet, stem);
    const range = sheet.items.find((it) => it.type === 'range');
    assert.ok(range, stem + ': the goal sheet carries its levels slider');
    assert.equal(range.hintFrom, undefined, stem + ': its slider says its unit alone');
  });
});

// Rendered: the note stands right under the slider it explains. The page's Hide info text mode folds
// it behind the slider's '?', like every hint.
test('the dialog shows the pickers\' note under its slider; Hide info text folds it behind the slider\'s \'?\'', () => {
  const { bootGeneratedPage } = require('../../helpers/page-harness.js');
  const open = (cfg) => {
    const page = bootGeneratedPage(Object.assign({ provider: 'dwd' }, cfg));
    page.clickTab('alerts');
    page.openEditSheet('alertWind');
    return page;
  };
  // The default wind unit is kph: exactly that note shows.
  const kph = notesOf('Wind').filter((c) => showWhen.isVisible(c, { windUnits: 'kph' }));
  assert.equal(kph.length, 1, 'one kph note');
  const html = open({}).modal.innerHTML;
  const slider = html.indexOf('data-range="threshWindWarn"');
  const note = html.indexOf('<div class="hint" data-hint-for="threshWindWarn">' + kph[0].text + '</div>');
  assert.ok(slider !== -1 && note > slider && note < html.indexOf('data-k="alertWindDisplay"'),
    'under the slider, before the Look');
  assert.equal(html.split(kph[0].text).length - 1, 1, 'once');
  notesOf('Wind').filter((c) => c !== kph[0])
    .forEach((c) => assert.equal(html.indexOf(c.text), -1, 'and no other unit\'s note'));

  const page = open({ hideInfoText: true });
  assert.equal(page.modal.innerHTML.indexOf(kph[0].text), -1, 'the note waits behind the \'?\'');
  page.toggleInfo('k:threshWindWarn', 'modal');
  assert.ok(page.modal.innerHTML.indexOf(kph[0].text) !== -1, 'and shows once it is opened');
});

test('the pollen notes name only the source the Provider reads', () => {
  // One note shows for each Provider (the COMBOS test above): the one it reads.
  const shown = (provider) => plain(notesOf('Pollen').find((c) => showWhen.isVisible(c, { env: {}, provider })).text);
  const dwd = shown('dwd');
  assert.match(dwd, /DWD/, 'the DWD\'s index with the DWD');
  assert.match(dwd, /half level/, 'its half levels');
  assert.doesNotMatch(dwd, /CAMS|Open-Meteo/);
  ['openmeteo', 'metno', undefined].forEach((provider) => {
    const cams = shown(provider);
    assert.match(cams, /CAMS forecast \(Open-Meteo\)/, 'the CAMS forecast with every other Provider');
    assert.match(cams, /whole levels/);
    assert.doesNotMatch(cams, /DWD|German/, 'no word of the DWD');
  });
});
