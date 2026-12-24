// test/page/theme/night-card.test.js — the Night card (theme-schema.js NIGHT, Watchface › Style): the
// Night hours, then Dim backlight, Night theme and Battery saver, each a switch with the rows it
// reveals. Each keeps its hours in its own stored pair; one shared Night hours row stands for all
// three, and Separate hours brings back a From – To for each. Both are page-only (uiOnly).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const showWhen = require('../../../src/pkjs/config-ui/lib/show-when.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const nightHours = require('../../../src/pkjs/page/theme/night-hours.js');
const { placeOf, renderPlace } = require('../../helpers/schema-places.js');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
const E = require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');

const style = placeOf(schema, 'watchface:style');
const night = style.sections.find((s) => s.id === 'night');
const byKey = (k) => night.items.find((i) => i.messageKey === k);
const envOf = (p) => platform.computeEnv({ platform: p });
const basaltEnv = envOf('basalt');
const emeryEnv = envOf('emery');
const visIn = (env) => (item, S) => showWhen.isVisible(item, Object.assign({ env }, S));
const NIGHT_SEPARATE = { key: 'nightHoursSeparate', eq: true };
const SWITCHES = ['backlightDim', 'themeAuto', 'sleepNightEnabled'];

test('the Style pane: Theme & text, Clock & calendar and Night, each dialog after its card', () => {
  assert.deepEqual(style.sections.map((s) => (s.sheetOnly ? '>' + s.sheetId : s.title)),
    ['Theme & text', 'Clock & calendar', '>clock', '>calendar', 'Night', '>backlightColor']);
  assert.deepEqual(style.sections[0].items.map((i) => i.messageKey),
    ['theme', 'theme', 'statusBoldAll', 'largeGraphFont']);
});

test('the Night card: the hours, then each feature\'s switch with its own rows, and Separate hours last', () => {
  assert.equal(night.intro, undefined);
  assert.deepEqual(night.items.map((i) => i.messageKey || '>' + i.sheetId), [
    'nightHoursFrom', 'nightHoursTo',
    'backlightDim', '>backlightColor', 'backlightDimStartHour', 'backlightDimEndHour',
    'themeAuto', 'themeNight', 'themeNight', 'themeAutoMode', 'themeAutoMode',
    'themeAutoStartHour', 'themeAutoEndHour',
    'sleepNightEnabled', 'sleepStartHour', 'sleepEndHour',
    'nightHoursSeparate'
  ]);
  assert.deepEqual(night.items.filter((i) => i.more), [], 'nothing hides behind More options');
  SWITCHES.forEach((k) => {
    assert.equal(byKey(k).type, 'toggle', k);
    assert.ok(byKey(k).hint, k + ' says what it does');
  });
});

test('themeAutoMode is the only mode key: two rows for it, one of which shows', () => {
  const modes = night.items.filter((i) => i.type === 'segmented');
  assert.deepEqual(modes.map((i) => i.messageKey), ['themeAutoMode', 'themeAutoMode']);
  // Same stored values under both labels: 'manual' is relabelled, never renamed.
  assert.deepEqual(modes[0].options, [['Sunrise/sunset', 'sun'], ['Night hours', 'manual']]);
  assert.deepEqual(modes[1].options, [['Sunrise/sunset', 'sun'], ['Custom', 'manual']]);
  modes.forEach((m) => assert.equal(m.defaultValue, 'sun'));
  [false, true].forEach((separate) => {
    const shown = modes.filter((m) => visIn(basaltEnv)(m, { themeAuto: true, nightHoursSeparate: separate }));
    assert.deepEqual(shown, [modes[separate ? 1 : 0]], 'Separate hours ' + separate);
  });
});

// --- how the card is drawn ---
// Between two top-level rows there is a line and full spacing, whether or not the group above is open;
// the rows a switch reveals join it with no line and tight spacing. Rendered by the engine, since which
// row draws a line depends on what shows.

const OPENER_RE = new RegExp('data-(?:k|select)="(?:' + ['nightHoursFrom', 'nightHoursSeparate'].concat(SWITCHES).join('|') + ')"');
const ROW_RE = /<(?:div|button)(?: type="button")? class="((?:row|static|subhdr|intro|blockrow)(?:\s[^"]*)?)"/g;

/**
 * The Night card's rows as drawn, in order: each row's classes, with ":<title>" on a top-level row.
 * @param {Object} state The settings changed from their defaults.
 * @param {Object} env The watch.
 * @returns {string[]}
 */
function outlineOf(state, env) {
  const S = Object.assign(E.hydrate(schema, {}), state);
  const body = renderPlace(E, schema, 'watchface:style', { S, ENV: env, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: null, selectQuery: '', collapsed: {}, evalCtx: Object.assign({}, S, { env }) });
  const at = body.indexOf('>Night<');
  const card = body.slice(at, (body.indexOf('<div class="card', at) + 1) || undefined);
  return [...card.matchAll(ROW_RE)].map((m) => {
    const own = card.slice(m.index + 1).split(/<(?:div|button)(?: type="button")? class="row/)[0];
    const title = OPENER_RE.test(own) && /class="lbl">([^<]*)</.exec(own);
    // ` wrap` only says the hint is long enough to wrap under the label.
    return m[1].replace(/ wrap\b/, '') + (title ? ':' + title[1] : '');
  });
}

const opens = (row) => row.indexOf(':') !== -1;
const drawsLine = (row) => !/\bnbl?\b/.test(row.split(':')[0]);

test('the card draws a line between its groups and none inside one', () => {
  assert.deepEqual(outlineOf({ backlightDim: false, themeAuto: false, sleepNightEnabled: false }, emeryEnv),
    ['row:Dim backlight', 'row:Night theme', 'row:Battery saver'],
    'nothing on: no hours to pick, and each switch is on a line of its own');
  assert.deepEqual(outlineOf({ themeAuto: true, themeAutoMode: 'manual' }, emeryEnv), [
    'row hours:Night hours',
    'row nb:Dim backlight', 'row nav indent',
    'row nb:Night theme', 'row nb indent', 'row indent',
    'row:Battery saver',
    'row:Separate hours',
  ]);
  assert.deepEqual(outlineOf({ themeAuto: true, themeAutoMode: 'manual', nightHoursSeparate: true }, emeryEnv), [
    'row nb:Dim backlight', 'row nav nb indent', 'row hours indent',
    'row nb:Night theme', 'row nb indent', 'row nb indent', 'row hours indent',
    'row nb:Battery saver', 'row hours indent',
    'row:Separate hours',
  ]);
  assert.deepEqual(outlineOf({}, basaltEnv),
    ['row hours:Night hours', 'row:Night theme', 'row:Battery saver', 'row:Separate hours'],
    'a white backlight has no Dim backlight');
  assert.deepEqual(outlineOf({}, envOf('aplite')), ['row hours:Night hours', 'row:Battery saver'],
    'aplite has no theme to switch, so no hours to keep apart');
});

test('on every watch, in every state, a joined row is tight and a group ends on a line', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../../src/pkjs/config-ui/lib/shell.html'), 'utf8');
  assert.match(css, /\.row\.nb,[^{]*\{\s*padding-bottom:\s*\d+px/, '.row.nb trims the space under a joined row');
  const states = [{}, { backlightDim: false, sleepNightEnabled: false }, { themeAuto: true },
    { themeAuto: true, themeAutoMode: 'manual' }, { themeAuto: true, nightHoursSeparate: true },
    { themeAuto: true, themeAutoMode: 'manual', nightHoursSeparate: true }];
  require('../../../package.template.json').pebble.targetPlatforms.forEach((p) => states.forEach((state) => {
    const rows = outlineOf(state, envOf(p)), name = p + ' ' + JSON.stringify(state);
    assert.ok(rows.length && opens(rows[0]), name + ': opens on a top-level row');
    rows.forEach((row, i) => {
      assert.match(row, /^row\b/, name + ': rows only');
      if (i === rows.length - 1) { return; }
      // A loose join (nbl) would drop the line and keep the full spacing.
      if (opens(rows[i + 1])) { assert.ok(drawsLine(row), name + ': a line under ' + row); }
      else { assert.match(row, /\bnb\b/, name + ': ' + row + ' joins the row under it'); }
    });
  }));
});

test('the shared Night hours store nothing, and show while a feature reads them', () => {
  const from = byKey('nightHoursFrom'), to = byKey('nightHoursTo');
  assert.equal(from.groupLabel, 'Night hours');
  assert.equal(from.inline, to.inline, 'one From/To row');
  [from, to].forEach((it) => {
    assert.equal(it.uiOnly, true, it.messageKey + ' is never stored');
    assert.equal(it.onChange, 'nightHoursSync', it.messageKey + ' writes the pairs');
    assert.equal(it.initFrom.resolver, 'nightHoursValue', it.messageKey + ' opens on the pairs\' hours');
    assert.deepEqual(it.showWhen.all[0], { not: NIGHT_SEPARATE }, it.messageKey + ' gives way to Separate hours');
    assert.equal(it.showWhen.all[1].any.length, 3, 'Dim backlight, the Night theme on its own hours, the Battery saver');
  });
  const separate = byKey('nightHoursSeparate');
  assert.equal(separate.uiOnly, true);
  assert.equal(separate.initFrom.resolver, 'nightHoursSeparate', 'on as the page opens when the pairs differ');
});

// The saver stops every update to the watch, not only the weather fetches: with the phone battery slot
// it also holds back the status sends, so its text speaks of sending.
test('the Battery saver has its own hours and says it stops sending', () => {
  const on = byKey('sleepNightEnabled');
  assert.equal(on.label, 'Battery saver');
  assert.equal(on.defaultValue, true);
  assert.equal(on.hint, 'Stop sending updates to your watch between the hours below to save battery.');
  assert.equal(on.hintFrom.resolver, 'nightFeatureHint');
  assert.equal(nightHours.nightFeatureHint({ nightHoursSeparate: false }, basaltEnv, on.hintFrom.args),
    'Stop sending updates to your watch during Night hours to save battery.');
  assert.equal(nightHours.nightFeatureHint({ nightHoursSeparate: true }, basaltEnv, on.hintFrom.args), null,
    'with Separate hours the row\'s own hint stands');
  const from = byKey('sleepStartHour'), to = byKey('sleepEndHour');
  assert.deepEqual([from.label, to.label, from.groupLabel], ['From', 'To', 'From – To']);
  assert.deepEqual([from.defaultValue, to.defaultValue], ['0', '7']);
  assert.equal(from.options.length, 24);
  assert.equal(from.inline, to.inline, 'one From/To row');
  [from, to].forEach((it) =>
    assert.deepEqual(it.showWhen, { all: [{ key: 'sleepNightEnabled', eq: true }, NIGHT_SEPARATE] }));
});

test('Dim backlight is emery-only, on by default, and carries a dim-red RGB colour', () => {
  const on = byKey('backlightDim');
  assert.equal(on.defaultValue, true);
  // The LED fact, not capabilities: ['COLOR'], which is true on basalt with its white backlight.
  assert.deepEqual(on.showWhen, { env: 'colorBacklight' });
  assert.equal(on.capabilities, undefined);
  const from = byKey('backlightDimStartHour'), to = byKey('backlightDimEndHour');
  // night-light.js falls back to the same hours, so a fresh install and the page agree.
  assert.deepEqual([from.defaultValue, to.defaultValue], ['0', '7']);
  assert.equal(from.inline, to.inline, 'one From/To row');
  assert.equal(from.options.length, 24);
  const colour = style.sections.find((s) => s.sheetId === 'backlightColor').items[0];
  assert.equal(colour.messageKey, 'backlightDimColor');
  assert.equal(colour.type, 'rgb', 'three channel sliders storing one "r,g,b" string');
  assert.equal(colour.defaultValue, '40,10,0', 'a dim red: the driver scales each channel by the watch brightness');
  const rows = ['backlightDim', 'backlightDimStartHour', 'backlightDimEndHour'].map(byKey)
    .concat(night.items.filter((i) => i.sheetId === 'backlightColor'));
  assert.equal(rows.length, 4);
  rows.forEach((row) => {
    const name = row.messageKey || row.sheetId;
    assert.equal(visIn(emeryEnv)(row, { backlightDim: true, nightHoursSeparate: true }), true, name + ' on emery');
    assert.equal(visIn(basaltEnv)(row, { backlightDim: true, nightHoursSeparate: true }), false, name + ' on basalt');
    assert.equal(visIn(emeryEnv)(row, { backlightDim: false, nightHoursSeparate: true }), row === on,
      name + ': off, only the switch is left');
  });
  assert.equal(visIn(emeryEnv)(from, { backlightDim: true, nightHoursSeparate: false }), false,
    'the shared Night hours row stands for its pair');
});
