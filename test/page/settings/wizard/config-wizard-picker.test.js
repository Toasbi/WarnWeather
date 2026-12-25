// test/page/settings/wizard/config-wizard-picker.test.js
//
// The onboarding wizard's screens (src/pkjs/page/settings/wizard/wizard.js), driven through its real event
// handlers on a fake DOM (test/helpers/wizard-dom.js): the picker that the layout and theme steps
// share (tap, arrow keys, swipe; a highlight that never writes), the Screens step (the watch's own
// screens, + and ✕, the flick), the forecast step's looks, the progress bar and title focus, the
// in-place re-render after a country pick, the last step's summary and folded Tomorrow.io card, the
// page behind the dialog and where focus goes when it closes. The finishing defaults are covered in
// config-wizard.test.js.
'use strict';
const test = require('node:test');
const { mock } = require('node:test');
const assert = require('node:assert/strict');

global.PConf = {};
require('../../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../../src/pkjs/lib/color.js');
require('../../../../src/pkjs/config-ui/lib/engine.js');
require('../../../../src/pkjs/page/settings/blocks.js');
require('../../../../src/pkjs/page/status-bars/reset-status-defaults.js');
// The Theme row's real conversion: the looks' defaults follow it (the bars' colour a theme starts on).
require('../../../../src/pkjs/page/theme/theme-convert.js');
require('../../../../src/pkjs/page/settings/wizard/wizard.js');
const FORECAST = require('../../../../src/pkjs/page/settings/wizard/wizard-forecast.js');
const SCREENS = require('../../../../src/pkjs/page/settings/wizard/wizard-screens.js');
const PRESETS = require('../../../../src/pkjs/page/layout/screen-presets.js');
const SPAGE = require('../../../../src/pkjs/page/layout/screens-page.js');
const M = require('../../../../src/pkjs/layout/domain/screens.js');
const VC = require('../../../../src/pkjs/layout/domain/view-cycle.js');
const PW = require('../../../../src/pkjs/page/layout/preview-watch.js');
const GS = require('../../../../src/pkjs/forecast-graphs/domain/graph-styles.js');
const platform = require('../../../../src/pkjs/config-ui/lib/platform.js');
const { openSetup } = require('../../../helpers/wizard-dom.js');
const { blankBar, slotsOf } = require('../../../helpers/status-slots.js');
const PConf = global.PConf;

/**
 * The layout the Default screen reads as (the Layout picker's value on a watch with screens).
 * @param {Object} ctx The wizard's ctx.
 * @returns {string}
 */
const defaultLayout = (ctx) => SCREENS.layoutOf(M.screensOf(ctx.S, ctx.ENV)[0]);
/**
 * What each screen is: the Default, the screen setup offers that it is (wizard-screens.js
 * templateOf: its id), or '' for one of the user's own. The step calls each by its place.
 * @param {Object} ctx The wizard's ctx.
 * @returns {string[]}
 */
const screenKinds = (ctx) => M.screensOf(ctx.S, ctx.ENV).map((l, i) => {
  const t = i > 0 ? SCREENS.templateOf(l) : null;
  return i === 0 ? 'Default' : t ? t.id : '';
});
// The Forecast length a screen draws (docs/adr/0016): its own, else the one its graph stores.
const lengthOn = (ctx, i) => GS.screenLength(ctx.S, i || 0);
/**
 * A screen's rows with its forecast graph, your first graph, at a Forecast length of its own.
 * @param {Array<Object>} list A screen.
 * @param {string} len Its Forecast length.
 * @returns {Array<Object>} a copy
 */
const fcOn = (list, len) => list.map((x) => (x.k === 'fc' ? Object.assign({}, x, { len }) : x));
const GDISPLAY = require('../../../../src/pkjs/forecast-graphs/domain/graph-display.js');
/**
 * A screen's rows without its graph display (docs/adr/0017: graph-display.js, the screen's own
 * values on its forecast graph row), for a check of its rows alone.
 * @param {Array<Object>} list A screen.
 * @returns {Array<Object>} a copy
 */
const rowsOf = (list) => list.map((x) => (x.k === 'fc' ? GDISPLAY.onBlock(Object.assign({}, x), null) : x));
const FAXIS = require('../../../../src/pkjs/forecast-graphs/domain/forecast-axis.js');
const SPANH = require('../../../../src/pkjs/weather/domain/forecast-span-hours.js');
/**
 * Where screen i's graph puts its grid line values, as the phone packs them for the watch
 * (graph-style-wire.js packRecord).
 * @param {Object} ctx Setup's context.
 * @param {number} i A screen.
 * @returns {string} 'left', 'right', 'both', 'off', or 'none' without grid lines
 */
const gridSideOn = (ctx, i) => {
  const Sk = SPANH.axisDrawn(GS.graphSettings(ctx.S, VC.screensCycle(ctx.S, ctx.ENV)[i]), ctx.ENV);
  return FAXIS.gridDrawn(Sk, ctx.ENV) ? FAXIS.gridValues(Sk) : 'none';
};
/**
 * Walk forward to the step titled `title`.
 * @param {Object} dom Fake DOM.
 * @param {string} title The step's title.
 * @returns {void}
 */
function walkToTitle(dom, title) {
  for (let i = 0; i < 10 && dom.body.innerHTML.indexOf('>' + title + '</h2>') === -1; i += 1) { dom.nav('next'); }
  assert.ok(dom.body.innerHTML.indexOf('>' + title + '</h2>') !== -1, 'a step titled ' + title);
}
const addScreen = (dom, id) => dom.fire('click', { '[data-wiz-scr-add]': { 'data-wiz-scr-add': id } });
const removeScreen = (dom, i) => dom.fire('click', { '[data-wiz-scr-rm]': { 'data-wiz-scr-rm': String(i) } });

/**
 * Walk forward to the step whose picker is `group`.
 * @param {Object} dom Fake DOM.
 * @param {string} group 'layoutPreset' | 'theme' | 'forecastLook'.
 * @returns {void}
 */
const walkTo = (dom, group) => dom.walkTo(group);

test('the Layout picker shows what the Default screen reads as, and never writes it', () => {
  const { ctx, dom } = openSetup({ saved: { layoutPreset: 'weatherOnly', healthMode: 'slot' } });
  walkTo(dom, 'layoutPreset');
  // In the order of Add a screen's 24-hour cards (the owner's, 11 Dec: "no calendar options should
  // come last... first compact").
  assert.deepEqual(dom.picker().options, ['compactCal', 'fullCal', 'noCal']);
  assert.equal(dom.picker().selected, 'noCal', 'Weather only has no calendar either: No calendar is the nearest');
  assert.equal(ctx.S.layoutPreset, 'weatherOnly');
  assert.equal(ctx.S.healthMode, 'slot');
  // aplite keeps a preset: one the picker lacks shows as its nearest.
  const aplite = openSetup({ platform: 'aplite', saved: { layoutPreset: 'compactDense' } });
  walkTo(aplite.dom, 'layoutPreset');
  assert.equal(aplite.dom.picker().selected, 'compactCal');
  assert.equal(aplite.ctx.S.layoutPreset, 'compactDense');
});

test('a tap writes the option; a theme pick converts the colours like the Theme setting does', () => {
  const converted = [];
  const real = PConf.onChange.get('themeConvert');
  PConf.onChange.register('themeConvert', (S, from, to) => { converted.push([S, from + '>' + to]); real(S, from, to); });
  try {
    const { ctx, dom } = openSetup({ saved: { theme: 'dark' } });
    walkTo(dom, 'theme');
    assert.deepEqual(dom.picker().options, ['dark', 'light', 'bw', 'bw-light'], 'a colour watch gets four themes');
    dom.pick('theme', 'light');
    assert.equal(ctx.S.theme, 'light');
    // The live settings convert once (the forecast looks' defaults convert on their own blob).
    assert.deepEqual(converted.filter((c) => c[0] === ctx.S).map((c) => c[1]), ['dark>light']);
  } finally {
    PConf.onChange.register('themeConvert', real);
  }
});

test('a black-and-white watch offers only dark and light', () => {
  const { dom } = openSetup({ platform: 'diorite' });
  walkTo(dom, 'theme');
  assert.deepEqual(dom.picker().options, ['dark', 'light']);
});

test('arrow keys move the selection and wrap; Home and End jump to the ends', () => {
  const { ctx, dom } = openSetup({ saved: { layoutPreset: 'compactCal' } });
  walkTo(dom, 'layoutPreset');
  dom.key('layoutPreset', 'compactCal', 'ArrowRight');
  assert.equal(defaultLayout(ctx), 'fullCal');
  dom.key('layoutPreset', 'fullCal', 'ArrowDown');
  assert.equal(defaultLayout(ctx), 'noCal');
  dom.key('layoutPreset', 'noCal', 'Right');   // an older WebView's name for the arrow
  assert.equal(defaultLayout(ctx), 'compactCal', 'wraps past the last');
  dom.key('layoutPreset', 'compactCal', 'ArrowLeft');
  assert.equal(defaultLayout(ctx), 'noCal', 'wraps past the first');
  dom.key('layoutPreset', 'noCal', 'Home');
  assert.equal(defaultLayout(ctx), 'compactCal');
  dom.key('layoutPreset', 'compactCal', 'End');
  assert.equal(defaultLayout(ctx), 'noCal');
  dom.key('layoutPreset', 'noCal', 'a');
  assert.equal(defaultLayout(ctx), 'noCal', 'other keys do nothing');
});

test('a sideways swipe on the watch steps to the neighbour without wrapping; a vertical drag scrolls', () => {
  const { ctx, dom } = openSetup({ saved: { layoutPreset: 'compactCal' } });
  walkTo(dom, 'layoutPreset');
  dom.swipe('layoutPreset', -80, 6);
  assert.equal(defaultLayout(ctx), 'fullCal', 'swiping left shows the next option');
  dom.swipe('layoutPreset', -80, 6);
  assert.equal(defaultLayout(ctx), 'noCal');
  dom.swipe('layoutPreset', -80, 6);
  assert.equal(defaultLayout(ctx), 'noCal', 'no wrap past the last');
  dom.swipe('layoutPreset', 90, -4);
  assert.equal(defaultLayout(ctx), 'fullCal', 'swiping right goes back');
  dom.swipe('layoutPreset', -25, 0);
  assert.equal(defaultLayout(ctx), 'fullCal', 'too short to count');
  dom.swipe('layoutPreset', -70, 120);
  assert.equal(defaultLayout(ctx), 'fullCal', 'mostly vertical: a scroll');
});

test('the progress bar has a segment per step and marks the current one; Back shows after the first', () => {
  const { dom } = openSetup();
  const segments = () => (dom.top.innerHTML.match(/class="wiz-seg/g) || []).length;
  assert.equal(segments(), 6, 'basalt: welcome, layout, screens, theme, forecast, done');
  assert.match(dom.top.innerHTML, /aria-valuenow="1"/);
  assert.doesNotMatch(dom.top.innerHTML, /data-wiz-nav="back"/);
  dom.nav('next');
  assert.match(dom.top.innerHTML, /aria-valuenow="2"[^>]*aria-valuetext="Step 2 of 6"/);
  assert.equal((dom.top.innerHTML.match(/wiz-seg done/g) || []).length, 1);
  assert.match(dom.top.innerHTML, /wiz-seg on/);
  assert.match(dom.top.innerHTML, /data-wiz-nav="back"/);
  dom.nav('back');
  assert.match(dom.top.innerHTML, /aria-valuenow="1"/);
  assert.match(dom.body.innerHTML, /class="wiz-step back"/, 'going back slides in from the left');

  const aplite = openSetup({ platform: 'aplite' });
  assert.equal((aplite.dom.top.innerHTML.match(/class="wiz-seg/g) || []).length, 3, 'aplite: welcome, layout, done');
});

test('the dialog is named by its step title, which takes focus on every step', () => {
  const { dom } = openSetup();
  assert.deepEqual(dom.overlay.attributes, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'wiz-title' });
  assert.match(dom.body.innerHTML, /<h2 class="wiz-title" id="wiz-title" data-wiz-title tabindex="-1">Welcome to WarnWeather<\/h2>/);
  const opened = dom.titleFocus;
  assert.ok(opened >= 1, 'focused when the wizard opens');
  dom.nav('next');
  assert.equal(dom.titleFocus, opened + 1);
});

test('picking a country re-renders the welcome step in place, with the country\'s defaults', () => {
  const { ctx, dom } = openSetup({ saved: { holidayCountry: 'DE', holidayRegion: 'BY' } });
  const focused = dom.titleFocus;
  ctx.openSheet = (key, onClose) => { ctx.S.holidayCountry = 'GB'; onClose(); };
  dom.fire('click', { '[data-select]': { 'data-select': 'holidayCountry' } });
  assert.equal(ctx.S.holidayRegion, 'all', 'a new country resets the region');
  assert.equal(ctx.S.provider, 'openmeteo', 'and derives its weather provider');
  assert.match(dom.body.innerHTML, /class="wiz-step still"/, 'no slide-in for an in-place update');
  assert.equal(dom.titleFocus, focused, 'focus stays with the country row, not the title');
  assert.equal(document.activeElement, dom.find('[data-select="holidayCountry"]'), 'it goes back to the country row');
});

test('the last step sums up the picks as their pickers named them; Change goes back to that step', () => {
  const { dom } = openSetup({ saved: { holidayCountry: 'DE', layoutPreset: 'noCal', healthMode: 'status', theme: 'light' } });
  while (!/data-wiz-nav="save"/.test(dom.foot.innerHTML)) { dom.nav('next'); }
  const body = dom.body.innerHTML;
  const row = (k) => (new RegExp('<span class="k">' + k + '</span><span class="v"[^>]*>([^<]*)</span>').exec(body) || [])[1];
  assert.equal(row('Country'), 'Germany');
  assert.equal(row('Layout'), 'No calendar');
  assert.equal(row('Screens'), 'Default, Flick 1', 'No calendar with the Health bar: a flick screen of its own');
  assert.equal(row('Theme'), 'Light');
  assert.ok(row('Weather'), 'the weather provider setup picked is named');
  assert.match(body, /data-wiz-goto="screens" aria-label="Change screens"/);
  assert.doesNotMatch(body, /<span class="k">Health<\/span>/, 'no Health step any more');
  dom.goto('layout');
  assert.equal(dom.picker().group, 'layoutPreset');
  assert.equal(dom.picker().selected, 'noCal');

  const aplite = openSetup({ platform: 'aplite' });
  while (!/data-wiz-nav="save"/.test(aplite.dom.foot.innerHTML)) { aplite.dom.nav('next'); }
  assert.doesNotMatch(aplite.dom.body.innerHTML, /<span class="k">(Screens|Theme|Forecast)<\/span>/,
    'aplite has none of those steps');
});

test('the Tomorrow.io card stays folded until asked for, and opens by itself when a key is stored', () => {
  const folded = openSetup({ saved: { holidayCountry: 'US' } });
  while (!/data-wiz-nav="save"/.test(folded.dom.foot.innerHTML)) { folded.dom.nav('next'); }
  assert.match(folded.dom.body.innerHTML, /data-wiz-tio-open/);
  assert.match(folded.dom.body.innerHTML, /data-wiz-tio-field hidden>/);

  const keyed = openSetup({ saved: { holidayCountry: 'US', tomorrowioApiKey: 'abc' } });
  while (!/data-wiz-nav="save"/.test(keyed.dom.foot.innerHTML)) { keyed.dom.nav('next'); }
  assert.doesNotMatch(keyed.dom.body.innerHTML, /data-wiz-tio-open/);
  assert.match(keyed.dom.body.innerHTML, /data-wiz-tio-field>/);
});

test('Save to watch saves; Skip setup and Keep customizing close onto the settings page', () => {
  const saved = openSetup();
  while (!/data-wiz-nav="save"/.test(saved.dom.foot.innerHTML)) { saved.dom.nav('next'); }
  assert.match(saved.dom.foot.innerHTML, />Save to watch</);
  saved.dom.nav('save');
  assert.deepEqual(saved.calls, { save: 1, render: 0 });
  assert.equal(saved.ctx.S.onboardingDone, true);

  const skipped = openSetup();
  assert.match(skipped.dom.foot.innerHTML, />Skip setup</);
  skipped.dom.nav('skip');
  assert.deepEqual(skipped.calls, { save: 0, render: 1 });
  assert.equal(skipped.ctx.S.onboardingDone, true);
});

test('the summary names every theme on a colour watch, B&W ones included', () => {
  [['dark', 'Dark'], ['light', 'Light'], ['bw', 'B&amp;W'], ['bw-light', 'B&amp;W inverted']].forEach(([theme, label]) => {
    const { dom } = openSetup({ saved: { theme } });
    while (!/data-wiz-nav="save"/.test(dom.foot.innerHTML)) { dom.nav('next'); }
    assert.match(dom.body.innerHTML, new RegExp('<span class="k">Theme</span><span class="v">' + label + '</span>'), theme);
  });
});

test('the theme step offers the themes of the settings page\'s Theme row on this watch, in its words', () => {
  const schema = require('../../../../src/pkjs/page/settings/schema.js');
  ['basalt', 'diorite'].forEach((name) => {
    const env = platform.computeEnv({ platform: name });
    let row = null;
    PConf.schemaWalk.eachItem(schema, (it) => { if (it.messageKey === 'theme' && PConf.showWhen.isVisible(it, { env })) { row = it; } });
    const { dom } = openSetup({ platform: name });
    walkTo(dom, 'theme');
    assert.deepEqual([dom.picker().labels, dom.picker().options], [row.options.map((o) => o[0]), row.options.map((o) => o[1])], name);
    row.options.forEach((o) => {
      dom.pick('theme', o[1]);
      assert.equal(dom.find('[data-wiz-desc="theme"]').textContent, row.hintByValue[o[1]], name + ' ' + o[1]);
    });
  });
});

/**
 * The Default screen as the Watchface tab's screen editor draws it from the live settings, in the
 * wizard's frame class: what the Layout and Theme pickers' watch shows.
 * @param {Object} ctx The page's ctx.
 * @returns {string} SVG markup.
 */
function defaultScreen(ctx) {
  return SPAGE.screenPicture(ctx.S, 0, ctx.ENV, ctx.USERDATA, 'wd-').svg.replace('class="wpv-scr"', 'class="wiz-scr"');
}

test('a pick updates the segments, the description and the watch in place', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { ctx, dom } = openSetup({ saved: { layoutPreset: 'compactCal' } });
    walkTo(dom, 'layoutPreset');
    const watch = dom.find('[data-wiz-watch]');
    const compact = watch.innerHTML;
    assert.equal(compact, defaultScreen(ctx), 'the Default screen, drawn as the screen editor draws it');
    dom.pick('layoutPreset', 'fullCal');
    assert.deepEqual(dom.picker().selected, 'fullCal');
    const segs = dom.findAll('[data-wiz-opt]');
    assert.deepEqual(segs.map((x) => [x.getAttribute('aria-checked'), x.getAttribute('tabindex'), x.className]),
      [['false', '-1', 'wiz-opt'], ['true', '0', 'wiz-opt on'], ['false', '-1', 'wiz-opt']], 'Full calendar, the second');
    assert.match(dom.find('[data-wiz-desc="layoutPreset"]').textContent, /calendar with 3 rows/);
    assert.equal(watch.querySelector('.wiz-scr').getAttribute('class'), 'wiz-scr fade', 'the old picture fades out first');
    assert.equal(watch.innerHTML, compact, 'and stays until it has');
    mock.timers.tick(150);
    assert.equal(watch.innerHTML, defaultScreen(ctx), 'then the screen the pick made');
    assert.notEqual(watch.innerHTML, compact);
    assert.equal(watch.getAttribute('aria-label'), 'Full calendar preview');
  } finally {
    mock.timers.reset();
  }
});

test('the watch is the Default screen in the screen pictures\' frame, on the picked theme\'s ground', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { ctx, dom } = openSetup({ saved: { theme: 'dark' } });
    walkTo(dom, 'theme');
    const watch = dom.find('[data-wiz-watch]');
    const ground = () => (/^<svg [^>]*><rect x="-9" y="-9" width="162" height="186" fill="([^"]*)">/.exec(watch.innerHTML) || [])[1];
    assert.match(watch.innerHTML, /^<svg class="wiz-scr" viewBox="-9 -9 162 186" aria-hidden="true" focusable="false">/,
      'the 144 x 168 screen with a 9 px margin, as the Watchface tab frames it');
    assert.equal(ground(), '#000000', 'Dark draws on black');
    assert.equal(watch.getAttribute('role'), 'img');
    dom.pick('theme', 'light');
    mock.timers.tick(150);
    assert.equal(ground(), '#FFFFFF', 'Light on white, and its margin with it');
    assert.equal(watch.innerHTML, defaultScreen(ctx), 'drawn from the settings the pick wrote');
    dom.pick('theme', 'dark');
    mock.timers.tick(150);
    assert.equal(ground(), '#000000');
  } finally {
    mock.timers.reset();
  }
});

test('two quick picks end on the second one\'s watch (A, B, back to A before the fade lands)', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { ctx, dom } = openSetup({ saved: { layoutPreset: 'compactCal' } });
    walkTo(dom, 'layoutPreset');
    const watch = dom.find('[data-wiz-watch]');
    dom.pick('layoutPreset', 'fullCal');
    mock.timers.tick(60);
    dom.pick('layoutPreset', 'compactCal');
    mock.timers.tick(200);
    assert.equal(dom.picker().selected, 'compactCal');
    assert.equal(watch.innerHTML, defaultScreen(ctx), 'the watch shows the selected option');
    assert.equal(watch.getAttribute('aria-label'), 'Compact preview');
  } finally {
    mock.timers.reset();
  }
});

test('the welcome shows the Default screen too; emery\'s at its own width', () => {
  const { ctx, dom } = openSetup({});
  assert.equal(dom.find('[data-wiz-watch]').innerHTML, defaultScreen(ctx), 'the watch as it starts');
  assert.equal(dom.find('[data-wiz-watch]').getAttribute('aria-label'), 'WarnWeather on your watch');
  const emery = openSetup({ platform: 'emery' });
  assert.match(emery.dom.find('[data-wiz-watch]').innerHTML, /^<svg class="wiz-scr" viewBox="-12 -12 224 252"/);
  assert.equal(emery.dom.overlay.className, 'w200', 'the CSS sizes it by its 200 px screen');
});

test('opening the Tomorrow.io card shows its field and starts at its instructions; a key names it in the summary', () => {
  const { ctx, dom } = openSetup({ saved: { holidayCountry: 'US' } });
  while (!/data-wiz-nav="save"/.test(dom.foot.innerHTML)) { dom.nav('next'); }
  const field = dom.find('[data-wiz-tio-field]');
  assert.equal(field.hidden, true);
  const button = dom.openUpsell();
  assert.equal(field.hidden, false);
  assert.equal(button.removed, true, 'the "Add a key" button makes way');
  const label = field.querySelector('.lbl');
  assert.ok(label, 'the settings row\'s label');
  assert.equal(document.activeElement, label, 'focus on the label, so the instructions come first');
  assert.equal(label.getAttribute('tabindex'), '-1');
  assert.notEqual(document.activeElement, field.querySelector('input[type=text]'), 'and no keyboard until the field is tapped');

  dom.type('tomorrowioApiKey', 'my-key');
  assert.equal(ctx.S.provider, 'tomorrowio');
  assert.equal(dom.find('[data-wiz-sum-weather]').textContent, 'Tomorrow.io');
});

test('a key typed in this run keeps Tomorrow.io through a later country change; a DWD country takes DWD', () => {
  [['GB', 'tomorrowio'], ['DE', 'dwd']].forEach(([country, provider]) => {
    const { ctx, dom } = openSetup({ saved: { holidayCountry: 'US' } });
    while (!/data-wiz-nav="save"/.test(dom.foot.innerHTML)) { dom.nav('next'); }
    dom.type('tomorrowioApiKey', 'my-key');
    dom.goto('welcome');
    ctx.openSheet = (key, onClose) => { ctx.S.holidayCountry = country; onClose(); };
    dom.fire('click', { '[data-select]': { 'data-select': 'holidayCountry' } });
    assert.equal(ctx.S.provider, provider, country);
  });
  // A key stored before this run is left to the country, as before.
  const { ctx, dom } = openSetup({ saved: { holidayCountry: 'US', provider: 'tomorrowio', tomorrowioApiKey: 'old' } });
  ctx.openSheet = (key, onClose) => { ctx.S.holidayCountry = 'GB'; onClose(); };
  dom.fire('click', { '[data-select]': { 'data-select': 'holidayCountry' } });
  assert.equal(ctx.S.provider, 'openmeteo');
});

test('after the summary, one tap goes back to it, and Skip is gone', () => {
  const { ctx, dom } = openSetup({ saved: { holidayCountry: 'US' } });
  while (!/data-wiz-nav="save"/.test(dom.foot.innerHTML)) { dom.nav('next'); }
  dom.goto('welcome');
  assert.equal(dom.foot.innerHTML, '<button type="button" class="wiz-cta" data-wiz-nav="summary">Back to summary</button>');
  dom.nav('summary');
  assert.match(dom.foot.innerHTML, /data-wiz-nav="save"/, 'straight back to the summary');
  dom.goto('layout');
  dom.pick('layoutPreset', 'noCal');
  dom.nav('back');
  assert.match(dom.foot.innerHTML, /Back to summary/, 'stepping back from a Change keeps the way home');
  assert.doesNotMatch(dom.foot.innerHTML, /data-wiz-nav="skip"/);
  dom.nav('summary');
  assert.match(dom.body.innerHTML, /<span class="k">Layout<\/span><span class="v">No calendar<\/span>/, 'the new pick shows');
  assert.equal(defaultLayout(ctx), 'noCal');
});

test('the page behind is hidden while setup is up, and shown again when it closes', () => {
  const { dom } = openSetup();
  [dom.page.topbar, dom.page.scroll].forEach((el) => {
    assert.equal(el.getAttribute('aria-hidden'), 'true');
    assert.equal(el.inert, true);
  });
  dom.nav('skip');
  [dom.page.topbar, dom.page.scroll].forEach((el) => {
    assert.equal(el.getAttribute('aria-hidden'), null);
    assert.equal(el.inert, false);
  });
});

test('closing returns focus: to "Run setup again" after a re-run, to the active tab after the first run', () => {
  const rerun = openSetup();
  rerun.dom.nav('skip');
  assert.equal(document.activeElement, rerun.dom.page.setupRow);

  const { dom } = openSetup({ fresh: true });   // a fresh install: the wizard opens by itself
  dom.walkToSummary();
  dom.nav('tweak');
  assert.equal(document.activeElement, dom.page.activeTab);
});

test('starting setup again while it is open replaces it: one overlay, one set of listeners', () => {
  const { dom } = openSetup();
  const first = dom.overlay;
  PConf.actions.startWizard();
  assert.notEqual(dom.overlay, first);
  assert.equal(first.removed, true, 'the first overlay is gone');
  assert.equal(dom.overlays.filter((o) => !o.removed).length, 1);
  assert.equal(dom.overlay.listeners.click.length, 1);
});

test('the copy follows the watch: no radar promise on aplite', () => {
  const aplite = openSetup({ platform: 'aplite' });
  assert.match(aplite.dom.body.innerHTML, /Your country sets the weather provider for your area/);
  assert.doesNotMatch(aplite.dom.body.innerHTML, /radar/);
  const basalt = openSetup({ platform: 'basalt' });
  assert.match(basalt.dom.body.innerHTML, /Your country sets the weather and radar providers for your area/);
});

// --- the Screens step: the watch's own screens, + and ✕, the flick ---

test('the Screens step on a new install: the Default alone, Try a flick off, Health and Rain radar to add', () => {
  const { ctx, dom } = openSetup();
  walkToTitle(dom, 'Flick to switch screens');
  const body = dom.body.innerHTML;
  assert.match(body, /<p class="wiz-lead">Add the screens you want to flick to\. The watch goes back to the Default screen by itself\.<\/p>/);
  assert.equal(dom.find('[data-wiz-flick-label]').textContent, 'Default');
  assert.match(body, /<button type="button" class="wiz-try" data-wiz-flick disabled>/, 'nothing to flick to yet');
  assert.deepEqual(dom.findAll('[data-wiz-scr-add]').map((b) => b.getAttribute('data-wiz-scr-add')), ['health', 'radar']);
  assert.equal(dom.findAll('[data-wiz-scr-rm]').length, 0, 'the Default screen has no ✕');
  assert.match(body, /aria-label="Add the Health screen"/);
  assert.match(body, /<p class="wiz-fine">Rain alerts stay on the Watch bar whichever screens you add\. You can change the screens later in Watchface › Screens\.<\/p>/);
  // The big screen is the watch's own Default, drawn as the Watchface tab draws it.
  const pic = PW.screenSvg(VC.screensCycle(ctx.S, ctx.ENV)[0], 0, ctx.S, ctx.ENV, {}, 0, new Date(), 'wz0-');
  assert.equal(dom.find('[data-wiz-screen]').getAttribute('aria-label'), 'Default: ' + pic.label);
  assert.deepEqual(screenKinds(ctx), ['Default']);
});

test('+ puts a screen in where it goes and shows it big; ✕ takes it out again', () => {
  const { ctx, dom } = openSetup();
  walkToTitle(dom, 'Flick to switch screens');
  addScreen(dom, 'radar');
  assert.deepEqual(screenKinds(ctx), ['Default', 'radar']);
  assert.equal(dom.find('[data-wiz-flick-label]').textContent, 'Flick 1', 'shown big, called by its place');
  assert.doesNotMatch(dom.body.innerHTML, /data-wiz-flick disabled/, 'a screen to flick to');
  assert.equal(ctx.S.radarMode, 'graph', 'the modes follow the screens');
  // Health goes in before the Rain radar screen, whatever the order of the taps.
  addScreen(dom, 'health');
  assert.deepEqual(screenKinds(ctx), ['Default', 'health', 'radar']);
  assert.equal(dom.find('[data-wiz-flick-label]').textContent, 'Flick 1', 'the Health screen shown big, in its place');
  assert.match(dom.find('[data-wiz-screen]').getAttribute('aria-label'), /^Flick 1: .*Health/);
  assert.match(dom.body.innerHTML, /aria-label="Remove the Flick 2 screen"/, 'the Rain radar screen, Flick 2 now');
  assert.equal(ctx.S.healthMode, 'all');
  assert.equal(dom.findAll('[data-wiz-scr-add]').length, 0, 'three screens: nothing more to add');
  assert.deepEqual(dom.findAll('[data-wiz-scr-rm]').map((b) => b.getAttribute('data-wiz-scr-rm')), ['1', '2']);
  // Each on the Default screen's calendar (the Layout's, Compact on a new install: the owner's ask,
  // 2026-11-09), Add a screen's screens.
  assert.deepEqual(M.screensOf(ctx.S, ctx.ENV).slice(1), [SCREENS.listOf(SCREENS.byId('health'), '2'),
    SCREENS.listOf(SCREENS.byId('radar'), '2')]);
  removeScreen(dom, 1);
  assert.deepEqual(screenKinds(ctx), ['Default', 'radar']);
  assert.equal(ctx.S.healthMode, 'off', 'no screen shows health');
  assert.deepEqual(dom.findAll('[data-wiz-scr-add]').map((b) => b.getAttribute('data-wiz-scr-add')), ['health'],
    'its + is back');
  removeScreen(dom, 1);
  assert.deepEqual(screenKinds(ctx), ['Default']);
  assert.equal(ctx.S.radarMode, 'countdown', 'the rain alert on the Watch bar still fetches the radar');
  assert.equal(ctx.S.viewCount, '1');
});

test('the screens setup offers show the Layout\'s calendar; a layout picked later moves the ones it added', () => {
  const { ctx, dom } = openSetup();
  walkTo(dom, 'layoutPreset');
  dom.pick('layoutPreset', 'noCal');
  walkToTitle(dom, 'Flick to switch screens');
  const offeredPic = dom.find('[data-wiz-scr-add="health"]').getAttribute('aria-label');
  assert.equal(offeredPic, 'Add the Health screen');
  addScreen(dom, 'health');
  assert.deepEqual(M.screensOf(ctx.S, ctx.ENV)[1], SCREENS.listOf(SCREENS.byId('health'), ''), 'no calendar, as the Default');
  dom.nav('back');
  dom.pick('layoutPreset', 'fullCal');
  assert.deepEqual(M.screensOf(ctx.S, ctx.ENV)[1], SCREENS.listOf(SCREENS.byId('health'), '3'), 'the full calendar now');
  dom.pick('layoutPreset', 'compactCal');
  assert.deepEqual(M.screensOf(ctx.S, ctx.ENV)[1], SCREENS.listOf(SCREENS.byId('health'), '2'));
  // A screen of the user's own is left as it is.
  const own = openSetup({ saved: Object.assign({ layoutPreset: 'custom', customLayoutSeeded: true, viewCount: '2' },
    M.compileKeys(M.screensOf(ctx.S, ctx.ENV)[0], 0), M.compileKeys(SCREENS.listOf(SCREENS.byId('health'), ''), 1)) });
  walkTo(own.dom, 'layoutPreset');
  own.dom.pick('layoutPreset', 'fullCal');
  assert.deepEqual(M.screensOf(own.ctx.S, own.ctx.ENV)[1], SCREENS.listOf(SCREENS.byId('health'), ''),
    'a Health screen setup did not add keeps its calendar');
});

test('on emery the second forecast beside 24 hours is the 5-day graph with Daily summary over it; beside 3 or 5 days, 24 hours', () => {
  const { ctx, dom } = openSetup({ platform: 'emery', fresh: true });
  assert.equal(lengthOn(ctx), '24', 'premise: setup starts a new install\'s Default on 24 hours');
  walkToTitle(dom, 'Flick to switch screens');
  assert.deepEqual(dom.findAll('[data-wiz-scr-add]').map((b) => b.getAttribute('data-wiz-scr-add')),
    ['forecast2', 'health', 'radar']);
  // The owner's, 11 Dec: the 5-day graph with Daily summary, in place of the 66-hour one.
  assert.equal(dom.find('[data-wiz-scr-add="forecast2"]').getAttribute('aria-label'), 'Add the 5-day forecast screen',
    'offered by the screen it adds');
  const styles = ctx.S.graphStyles;
  addScreen(dom, 'forecast2');
  assert.deepEqual(screenKinds(ctx), ['Default', 'forecast2']);
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[1]), fcOn(PRESETS.dailyListOf('over', '5'), '120'),
    'Daily summary over the graph, the Forecast bar at the bottom: Add a screen\'s 5-day card\'s rows');
  // The Default's display (docs/adr/0017), setup's grid lines with their values Auto: on the right
  // of the Default's 24 hours, on both sides of the second's 5 days (the owner's, 18 Dec).
  assert.deepEqual(GDISPLAY.ofScreen(ctx.S, 1), GDISPLAY.ofScreen(ctx.S, 0), 'the Default\'s display (docs/adr/0017)');
  assert.deepEqual([gridSideOn(ctx, 0), gridSideOn(ctx, 1)], ['right', 'both'], 'its grid line values');
  // The length is the screen's (docs/adr/0016): the same graph, no copy of it at another length.
  assert.equal(ctx.S.graphStyles, styles, 'no graph made');
  assert.deepEqual([lengthOn(ctx, 1), ctx.S.viewLength1], ['120', '120'], 'over the next 5 days, its own');
  assert.equal(lengthOn(ctx, 0), '24', 'the Default keeps the length it draws');
  assert.deepEqual([ctx.S.viewDailyDays1, ctx.S.viewDailyBold1], ['5', false]);
  // Health goes in after it.
  addScreen(dom, 'health');
  assert.deepEqual(screenKinds(ctx), ['Default', 'forecast2', 'health']);
  // Back on the forecast step: a look shows on both (one graph); a days length on the Default turns
  // the second to 24 hours, on the Default's calendar.
  const lookOf = (id) => FORECAST.looks(ctx.S, ctx.ENV, PConf.engine.themedDefaults(ctx.schema, ctx.S, ctx.ENV), null)
    .filter((r) => r.id === id)[0];
  dom.goto('forecast');
  dom.pick('forecastLook', 'stripes');
  assert.ok(FORECAST.same(GS.settingsFor(ctx.S, 0), lookOf('stripes').values, ctx.ENV), 'the graph draws Stripes');
  assert.equal(ctx.S.viewStyle1, '1', 'the second draws it too');
  assert.deepEqual([lengthOn(ctx, 0), lengthOn(ctx, 1)], ['24', '120']);
  dom.pick('forecastHours', '120');
  assert.deepEqual([lengthOn(ctx, 0), lengthOn(ctx, 1)], ['120', '24']);
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[1]), fcOn(PRESETS.listOf('fc', '2'), '24'),
    'the 24-hour forecast on the Default\'s calendar, the compact one');
  dom.pick('forecastHours', '72');
  assert.deepEqual([lengthOn(ctx, 0), lengthOn(ctx, 1)], ['72', '24'], 'beside 3 days too');
  dom.pick('forecastHours', '24');
  assert.equal(lengthOn(ctx, 1), '120', 'and back');
  assert.equal(PRESETS.placeOf(M.screensOf(ctx.S, ctx.ENV)[1]), 'over');
  // A layout picked after leaves Daily summary's screen as it is: it has no calendar.
  dom.goto('layout');
  dom.pick('layoutPreset', 'fullCal');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[1]), fcOn(PRESETS.dailyListOf('over', '5'), '120'));
  dom.goto('forecast');
  dom.pick('forecastHours', '120');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[1]), fcOn(PRESETS.listOf('fc', '3'), '24'), 'beside it the full calendar');
  dom.goto('layout');
  dom.pick('layoutPreset', 'compactCal');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[1]), fcOn(PRESETS.listOf('fc', '2'), '24'), 'a calendar picked moves it along');
  // Taken out again: nothing else goes with it.
  dom.goto('screens');
  removeScreen(dom, 1);
  assert.deepEqual(screenKinds(ctx), ['Default', 'health']);
  assert.equal(GS.count(ctx.S), 1, 'one graph all along');
  assert.equal(lengthOn(ctx), '120');
});

test('on emery a Default of your own gets the second forecast at the other length: 5 days beside hours, 24 hours beside days', () => {
  [['12', '120', '5-day forecast'], ['24', '120', '5-day forecast'], ['48', '120', '5-day forecast'],
    ['72', '24', '24 h forecast'], ['120', '24', '24 h forecast']].forEach(([span, other, name]) => {
    const { ctx, dom } = openSetup({ platform: 'emery', saved: { forecastHours: span } });
    walkToTitle(dom, 'Flick to switch screens');
    assert.equal(dom.find('[data-wiz-scr-add="forecast2"]').getAttribute('aria-label'), 'Add the ' + name + ' screen', span);
    addScreen(dom, 'forecast2');
    assert.deepEqual(screenKinds(ctx), ['Default', 'forecast2'], span);
    assert.deepEqual([lengthOn(ctx, 0), ctx.S.forecastHours], [span, span], span + ': the Default as it was');
    assert.equal(lengthOn(ctx, 1), other, span);
    removeScreen(dom, 1);
    assert.deepEqual([lengthOn(ctx, 0), ctx.S.forecastHours], [span, span]);
  });
  // Not on a watch with one graph.
  const basalt = openSetup();
  walkToTitle(basalt.dom, 'Flick to switch screens');
  assert.equal(basalt.dom.findAll('[data-wiz-scr-add="forecast2"]').length, 0);
});

test('on emery a 3- or 5-day Default comes with Daily summary or a calendar: the Layout step offers them (the owner\'s, 11 Dec)', () => {
  const { ctx, dom } = openSetup({ platform: 'emery', fresh: true });
  const desc = () => dom.find('[data-wiz-desc="layoutPreset"]').textContent;
  const legend = () => /<div class="wiz-legend">([\s\S]*?)<\/div>/.exec(dom.body.innerHTML)[1];
  walkTo(dom, 'layoutPreset');
  assert.deepEqual(dom.picker().options, ['compactCal', 'fullCal', 'noCal'], 'over 24 hours, the calendars, Compact first');
  assert.match(legend(), /graph shows the temperature, rain, and more, hour by hour\.<\/p>$/);
  dom.goto('forecast');
  dom.pick('forecastHours', '120');
  walkTo(dom, 'layoutPreset');
  // "the 5 day with the daily summary or with a calendar": no layout without either; in the order of
  // Add a screen's 5-day cards ("first compact and then daily summary").
  assert.deepEqual([dom.picker().options, dom.picker().labels], [['compactCal', 'daily', 'dailyTop', 'fullCal'],
    ['Compact', 'Daily summary', 'Summary on top', 'Full calendar']]);
  assert.equal(dom.picker().selected, 'compactCal', 'the calendar the Default has');
  assert.equal(legend(), '<p>The <b>Forecast bar</b> shows the temperature, your location, and the next sunset or sunrise.</p>'
    + '<p>The <b>Forecast</b> graph shows the temperature, rain, and more over 5 days, in 3-hour steps.</p>'
    + '<p>The <b>Daily summary</b> shows each day’s weather and its high and low.</p>');
  dom.pick('layoutPreset', 'daily');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[0]), fcOn(PRESETS.dailyListOf('over', '5'), '120'),
    'over a 5-day graph, the Forecast bar at the bottom: Add a screen\'s 5-day card');
  assert.equal(dom.picker().selected, 'daily');
  assert.equal(desc(), 'Shows each day’s weather and high and low over the graph, lined up with its days.');
  dom.pick('layoutPreset', 'dailyTop');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[0]), fcOn(PRESETS.dailyListOf('top', '5'), '120'));
  assert.equal(desc(), 'Shows each day’s weather and high and low above the clock, in place of the calendar.');
  // 3 days: Daily summary follows the graph's days, bold (the owner's 3-day cards), under the graph.
  dom.goto('forecast');
  dom.pick('forecastHours', '72');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[0]), fcOn(PRESETS.dailyListOf('top', '3'), '72'), 'above the clock still');
  dom.goto('layout');
  dom.pick('layoutPreset', 'daily');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[0]), fcOn(PRESETS.dailyListOf('under', '3'), '72'));
  assert.equal(desc(), 'Shows each day’s weather and high and low under the graph, lined up with its days.');
  assert.match(legend(), /over 3 days, in 3-hour steps\./);
  dom.goto('forecast');
  dom.pick('forecastHours', '120');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[0]), fcOn(PRESETS.dailyListOf('over', '5'), '120'), 'over 5 days, beside it');
  // Back to 24 hours: Daily summary goes with the days, No calendar in its place.
  dom.pick('forecastHours', '24');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[0]), fcOn(PRESETS.listOf('fc', ''), '24'));
  dom.goto('layout');
  assert.deepEqual([dom.picker().options, dom.picker().selected], [['compactCal', 'fullCal', 'noCal'], 'noCal']);
  // No calendar takes Daily summary at a days length; a calendar stays through the lengths.
  dom.goto('forecast');
  dom.pick('forecastHours', '120');
  assert.equal(defaultLayout(ctx), 'daily');
  dom.goto('layout');
  dom.pick('layoutPreset', 'fullCal');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[0]), fcOn(PRESETS.listOf('fc', '3'), '120'), 'the graph keeps its 5 days');
  dom.goto('forecast');
  dom.pick('forecastHours', '24');
  assert.deepEqual(rowsOf(M.screensOf(ctx.S, ctx.ENV)[0]), fcOn(PRESETS.listOf('fc', '3'), '24'));
  assert.equal(GS.count(ctx.S), 1, 'one graph all along');
});

test('setup\'s 5 days with Daily summary, as the owner asked: saved as Add a screen\'s 5-day card draws it', () => {
  const { ctx, dom, calls } = openSetup({ platform: 'emery', fresh: true });
  walkTo(dom, 'forecastLook');
  dom.pick('forecastHours', '120');
  walkTo(dom, 'layoutPreset');
  dom.pick('layoutPreset', 'daily');
  walkToTitle(dom, 'Flick to switch screens');
  assert.equal(dom.find('[data-wiz-scr-add="forecast2"]').getAttribute('aria-label'), 'Add the 24 h forecast screen');
  addScreen(dom, 'forecast2');
  dom.walkToSummary();
  assert.deepEqual(['Forecast', 'Layout', 'Screens'].map(dom.summaryRow), ['Clean, 5 days', 'Daily summary', 'Default, Flick 1'],
    'each screen by its place');
  dom.nav('save');
  assert.equal(calls.save, 1);
  const lists = M.screensOf(ctx.S, ctx.ENV);
  assert.deepEqual(lists.map(rowsOf), [fcOn(PRESETS.dailyListOf('over', '5'), '120'), fcOn(PRESETS.listOf('fc', ''), '24')]);
  assert.deepEqual([ctx.S.viewDailyDays0, ctx.S.viewDailyIcons0, ctx.S.viewDailyWeekdays0, ctx.S.viewDailyBold0],
    ['5', true, true, false]);
  lists.forEach((l, i) => assert.ok(M.fits(l, i, 'emery', null, true), 'screen ' + i + ' fits, its forecast graph 3 rows'));
  assert.equal(VC.resolveViewCycle(ctx.S, ctx.ENV).length, 2, 'the watch flicks to the 24 hours');
});

test('a Default of your own keeps its rows through the lengths setup picks; a finished setup is left as it is', () => {
  // A Default no layout of setup's makes: the Forecast bar and the radar bar over the graph.
  const own = [{ k: 'strip' }, { k: 'clock' }, { k: 'fcbar' }, { k: 'radarbar' }, { k: 'fc', size: 'fill' }];
  const { ctx, dom } = openSetup({ platform: 'emery', saved: Object.assign({ provider: 'dwd', layoutPreset: 'custom',
    customLayoutSeeded: true, viewCount: '1' }, M.compileKeys(own, 0)) });
  walkTo(dom, 'forecastLook');
  dom.pick('forecastHours', '120');
  assert.deepEqual(M.screensOf(ctx.S, ctx.ENV)[0], fcOn(own, '120'), 'its length alone');
  dom.pick('forecastHours', '24');
  assert.deepEqual(M.screensOf(ctx.S, ctx.ENV)[0], fcOn(own, '24'));
  // Setup run again over a Default of 66 hours, walked through without a pick: nothing changes.
  const again = openSetup({ platform: 'emery', saved: { provider: 'dwd' } });
  const before = JSON.stringify(again.ctx.S);
  again.dom.walkToSummary();
  assert.equal(JSON.stringify(again.ctx.S), before);
  assert.equal(lengthOn(again.ctx), '48', 'its 66 hours kept');
});

test('a screen setup adds brings its bar with the bar\'s default readings, not an empty row', () => {
  // A Health bar never set up: its slots stored Empty.
  const { ctx, dom } = openSetup({ saved: blankBar('health') });
  walkToTitle(dom, 'Flick to switch screens');
  assert.match(dom.find('[data-wiz-scr-add="health"]').innerHTML, />6\.2k</, 'the Health screen offered draws them');
  assert.equal(ctx.S.statusHealthLeft, 'empty', 'drawing it writes nothing');
  addScreen(dom, 'health');
  assert.deepEqual(slotsOf(ctx.S, 'health'), ['steps', 'empty', 'sleep']);
  assert.match(dom.find('[data-wiz-screen]').innerHTML, />6\.2k</, 'shown big with them');
});

test('a layout that puts the Forecast bar back gives it its readings when it has none', () => {
  const { ctx, dom } = openSetup({
    saved: blankBar('forecast'),
    // A Default screen without the Forecast bar.
    prepare: (c) => {
      const list = M.screensOf(c.S, c.ENV)[0];
      SPAGE.writeScreen(c.S, 0, M.remove(list, M.idxOf(list, 'fcbar')), c.ENV);
    }
  });
  assert.equal(M.idxOf(M.screensOf(ctx.S, ctx.ENV)[0], 'fcbar'), -1, 'premise: no Forecast bar');
  walkTo(dom, 'layoutPreset');
  dom.pick('layoutPreset', 'fullCal');
  assert.ok(M.idxOf(M.screensOf(ctx.S, ctx.ENV)[0], 'fcbar') >= 0, 'the layout\'s Default screen has it');
  assert.deepEqual(slotsOf(ctx.S, 'forecast'), ['temp', 'city', 'sun']);
});

test('Try a flick steps through the screens and back to Default', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { dom } = openSetup({ saved: { layoutPreset: 'compactCal', healthMode: 'all', radarMode: 'graph' } });
    walkToTitle(dom, 'Flick to switch screens');
    const label = () => dom.find('[data-wiz-flick-label]').textContent;
    assert.equal(label(), 'Default', 'an upgraded install: its three screens, the Default shown');
    assert.equal(dom.findAll('[data-wiz-scr-add]').length, 0, 'Health and Rain radar are its flick screens');
    dom.flick();
    mock.timers.tick(160);
    assert.equal(label(), 'Flick 1', 'the Health screen, by its place');
    assert.match(dom.find('[data-wiz-screen]').getAttribute('aria-label'), /^Flick 1: .*Health/);
    dom.flick();
    mock.timers.tick(160);
    assert.equal(label(), 'Flick 2', 'the Rain radar screen');
    dom.flick();
    mock.timers.tick(160);
    assert.equal(label(), 'Default', 'back to the Default');
    assert.equal((dom.find('[data-wiz-flick-dots]').innerHTML.match(/wiz-dot on/g) || []).length, 1);
  } finally {
    mock.timers.reset();
  }
});

test('adding the Rain radar screen turns the rain radar on, its source kept', () => {
  const { ctx, dom } = openSetup({ saved: { radarEnabled: false, radarProvider: 'dwd' } });
  walkToTitle(dom, 'Flick to switch screens');
  addScreen(dom, 'radar');
  assert.equal(ctx.S.radarEnabled, true);
  assert.equal(ctx.S.radarProvider, 'dwd');
  assert.equal(ctx.S.radarSource, 'dwd', 'Setup\'s Rain radar picker reads it');
  assert.equal(ctx.S.radarMode, 'graph');
});

test('taking out the Rain radar screen setup added with the radar off turns the radar off again', () => {
  const { ctx, dom } = openSetup({ saved: { radarEnabled: false, radarProvider: 'dwd' } });
  walkToTitle(dom, 'Flick to switch screens');
  addScreen(dom, 'radar');
  assert.equal(ctx.S.radarEnabled, true);
  removeScreen(dom, 1);
  assert.deepEqual(screenKinds(ctx), ['Default']);
  assert.equal(ctx.S.radarEnabled, false, 'as it was');
  assert.equal(ctx.S.radarSource, 'off', 'Setup\'s Rain radar picker reads Off');
  assert.equal(ctx.S.radarProvider, 'dwd', 'the source kept');
  assert.equal(ctx.S.radarMode, 'off');
  // A Rain radar screen the radar was already on for leaves it on.
  addScreen(dom, 'radar');
  const own = openSetup({ saved: Object.assign({}, ctx.S, { radarEnabled: true, radarSource: 'dwd' }) });
  walkToTitle(own.dom, 'Flick to switch screens');
  removeScreen(own.dom, 1);
  assert.equal(own.ctx.S.radarEnabled, true);
});

test('with the rain radar off, a Rain radar screen is drawn as the watch draws it: the screen editor\'s picture', () => {
  const SP = require('../../../../src/pkjs/page/layout/screens-page.js');
  const base = openSetup().ctx;
  const saved = Object.assign({ layoutPreset: 'custom', viewCount: '2', radarEnabled: false, radarProvider: 'dwd' },
    M.compileKeys(M.screensOf(base.S, base.ENV)[0], 0), M.compileKeys(SCREENS.listOf(SCREENS.byId('radar'), ''), 1));
  const { ctx, dom } = openSetup({ saved });
  walkToTitle(dom, 'Flick to switch screens');
  assert.deepEqual(screenKinds(ctx), ['Default', 'radar']);
  const drawn = SP.screenPicture(ctx.S, 1, ctx.ENV, ctx.USERDATA, 'x').label;
  assert.equal(drawn, 'Watch bar, Clock, Radar bar, Forecast', 'the radar graph folds to the forecast');
  assert.ok(dom.body.innerHTML.indexOf('aria-label="Flick 1: ' + drawn + '"') >= 0, 'the small screen is that picture');
  assert.equal(ctx.S.radarEnabled, false, 'drawing it turns nothing on');
});

test('a screen of the user\'s own is called by its place, as every screen, and only what fits is offered', () => {
  const own = { layoutPreset: 'custom', customLayoutSeeded: true, viewCount: '2', viewTop0: 'cal', viewTopSize0: '2',
    viewBody0: 'forecast', viewUpper0: 'weather', viewLower0: 'off', viewTop1: 'none', viewBody1: 'forecast',
    viewUpper1: 'weather', viewLower1: 'off', viewClockOff1: false, viewStripOff1: false };
  const { ctx, dom } = openSetup({ saved: own });
  walkToTitle(dom, 'Flick to switch screens');
  assert.deepEqual(screenKinds(ctx), ['Default', '']);
  assert.match(dom.body.innerHTML, /aria-label="Remove the Flick 1 screen"/);
  assert.deepEqual(dom.findAll('[data-wiz-scr-add]').map((b) => b.getAttribute('data-wiz-scr-add')), ['health', 'radar'],
    'room for one more: either');
  addScreen(dom, 'radar');
  assert.deepEqual(screenKinds(ctx), ['Default', '', 'radar']);
  assert.match(dom.body.innerHTML, /aria-label="Remove the Flick 2 screen"/, 'the Rain radar screen by its place');
  assert.equal(dom.findAll('[data-wiz-scr-add]').length, 0);
});

test('the Health screen added in setup keeps steps in the Health bar: the Watch bar keeps its own', () => {
  const finish = (add) => {
    const { ctx, dom } = openSetup();
    walkToTitle(dom, 'Flick to switch screens');
    if (add) { addScreen(dom, 'health'); }
    dom.walkToSummary();
    dom.nav('tweak');
    return ctx.S;
  };
  const withHealth = finish(true);
  assert.equal(withHealth.statusTopLeft, 'aqi', 'health on: the Watch bar keeps air quality');
  assert.equal(withHealth.statusHealthLeft, 'steps', 'and the Health bar its steps');
  assert.equal(finish(false).statusTopLeft, 'aqi', 'a new install without it: the same Watch bar');
});

// --- the forecast step: the graph's look, previewed live on the Default screen ---

// The graph settings a look governs on a basalt (wizard-forecast.js governed: no Left axis values).
const LOOK_KEYS = FORECAST.governed(platform.computeEnv({ platform: 'basalt' }));
/**
 * The graph settings of a state, by LOOK_KEYS.
 * @param {Object} S Settings.
 * @returns {Object} messageKey -> value.
 */
const graphOf = (S) => LOOK_KEYS.reduce((o, k) => Object.assign(o, { [k]: S[k] }), {});
/**
 * A look's values, as LOOKS defines them (wizard-forecast.js, the templates' one definition), by
 * LOOK_KEYS.
 * @param {string} id A look's id.
 * @returns {Object} messageKey -> value.
 */
const lookOver = (id) => {
  const over = FORECAST.lookOf(id).over;
  return LOOK_KEYS.filter((k) => k in over).reduce((o, k) => Object.assign(o, { [k]: over[k] }), {});
};
// The looks, in the picker's order.
const LOOK_IDS = ['classic', 'clean', 'stripes'];
// An emery graph that reads as Classic: the defaults with the high and low beside the axis.
const EMERY_CLASSIC = { provider: 'dwd', forecastAxisNumbers: 'axis' };

test('the forecast step offers Classic, Clean and Stripes; a 144 px watch\'s new graph is Classic', () => {
  const { ctx, dom } = openSetup();
  walkTo(dom, 'forecastLook');
  assert.match(dom.body.innerHTML, />Choose a forecast graph</);
  assert.deepEqual(dom.picker().options, LOOK_IDS);
  assert.deepEqual(dom.picker().labels, ['Classic', 'Clean', 'Stripes']);
  assert.equal(dom.picker().selected, 'classic', 'Classic preselected: the defaults on a 144 px watch');
  assert.equal(dom.picker('forecastHours'), null, 'only emery picks a length');
  // The whole Default screen, as the Watchface tab draws it, the look applied.
  const graph = dom.find('[data-wiz-graph]');
  assert.match(graph.innerHTML, /^<svg class="wiz-scr" viewBox="-9 -9 162 186" /, 'the screen in its frame');
  const pic = PW.screenSvg(VC.screensCycle(ctx.S, ctx.ENV)[0], 0, ctx.S, ctx.ENV, {}, 0, new Date(), 'wf0-');
  assert.equal(graph.innerHTML, pic.svg.replace('class="wpv-scr"', 'class="wiz-scr"'));
  assert.equal(graph.getAttribute('aria-label'), 'Forecast preview: Classic, on the Default screen');
  assert.equal(dom.find('[data-wiz-desc="forecastLook"]').textContent,
    'Draws the graph the way ForecasWatch2 does: the temperature, the rain chance as a shaded area, and rain bars.');
  assert.match(dom.body.innerHTML, /<p class="wiz-fine">You can change the graph's lines later in Watchface › Graphs\.<\/p>/);
  // A new install opens on it too, its graph left as it was.
  const fresh = openSetup({ fresh: true });
  walkTo(fresh.dom, 'forecastLook');
  assert.equal(fresh.dom.picker().selected, 'classic');
  assert.deepEqual(graphOf(fresh.ctx.S), graphOf(ctx.S));
});

test('the looks as the owner set them, pinned as written: each one\'s values, length and words', () => {
  // Literal, not read back from LOOKS: a wrong value there fails here.
  const pinned = {
    classic: { span: '24', like: 'ForecasWatch2', over: { secondaryLine: 'precip_prob', secondaryLineStyle: 'line',
      secondaryLineFill: true, thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', barSource: 'rain',
      dayNightShading: true, forecastAxisNumbers: 'axis' } },
    // The owner's, 2026-11-09: no cloud cover (a user adds it).
    clean: { span: '48', like: undefined, over: { secondaryLine: 'precip_prob', secondaryLineStyle: 'line',
      secondaryLineFill: true, thirdLine: 'off', fourthLine: 'off', fifthLine: 'off',
      barSource: 'rain', rainBarColor: 'white', dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // The owner's, 2026-11-09: the feels-like temperature as a thin line, the high and low on the graph.
    stripes: { span: '24', like: undefined, over: { secondaryLine: 'cloud', secondaryLineStyle: 'stripeTop',
      secondaryLineFill: true, thirdLine: 'precip_prob', thirdLineStyle: 'stripeTop', fourthLine: 'feels',
      fourthLineStyle: 'line', fifthLine: 'off', barSource: 'rain', rainBarColor: 'white', rainBarFrom: 'top',
      dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // The owner's, 2026-11-10: better too many presets than too few. The plainest graph: the rain
    // chance as a thin line, no bars, no shaded area.
    simple: { span: '24', like: undefined, over: { secondaryLine: 'precip_prob', secondaryLineStyle: 'line',
      secondaryLineFill: false, thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', barSource: 'off',
      dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // The next 12 hours of rain: the rain chance as a stripe along the top over the rain bars.
    rain: { span: '12', like: undefined, over: { secondaryLine: 'precip_prob', secondaryLineStyle: 'stripeTop',
      secondaryLineFill: true, thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', barSource: 'rain',
      dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // The owner's, 2026-11-10: only the rain chance fills its area (the watch paints it solid).
    // The day's sky: the clouds as a stripe along the top over the rain chance's thin line.
    sky: { span: '24', like: undefined, over: { secondaryLine: 'cloud', secondaryLineStyle: 'stripeTop',
      secondaryLineFill: false, thirdLine: 'precip_prob', thirdLineStyle: 'line', fourthLine: 'off', fifthLine: 'off',
      barSource: 'rain', rainBarColor: 'white', dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // Whether the next nights stay clear, as stargazing forecasts show it: the clouds as a thick line.
    clouds: { span: '48', like: undefined, over: { secondaryLine: 'cloud', secondaryLineStyle: 'bold', secondaryLineFill: false,
      thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', barSource: 'rain', rainBarColor: 'white', dayNightShading: true,
      forecastAxisNumbers: 'graph' } },
    // The owner's, 2026-11-09: Clean with its bars from the top and the UV index as a thin line,
    // and on 12 and 24 hours the feels-like temperature too.
    outdoor: { span: '48', like: undefined, short: { fourthLine: 'feels', fourthLineStyle: 'line' },
      over: { secondaryLine: 'precip_prob', secondaryLineStyle: 'line', secondaryLineFill: true, thirdLine: 'uv',
        thirdLineStyle: 'line', fourthLine: 'off', fifthLine: 'off', barSource: 'rain', rainBarColor: 'white',
        rainBarFrom: 'top', dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // When the sun is strong: the UV index as a thick line, the clouds as a stripe along the top.
    sun: { span: '24', like: undefined, over: { secondaryLine: 'uv', secondaryLineStyle: 'bold', secondaryLineFill: false,
      thirdLine: 'cloud', thirdLineStyle: 'stripeTop', fourthLine: 'off', fifthLine: 'off', barSource: 'rain',
      rainBarColor: 'white', dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // The owner's, 2026-11-10: presets from the common ways to show the weather.
    comfort: { span: '24', like: undefined, over: { secondaryLine: 'precip_prob', secondaryLineStyle: 'line',
      secondaryLineFill: true, thirdLine: 'feels', thirdLineStyle: 'line', fourthLine: 'dew', fourthLineStyle: 'x',
      fifthLine: 'off', barSource: 'rain', dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // The wind speed as a thick line and its gusts as dots, as wind forecasts chart them.
    wind: { span: '24', like: undefined, over: { secondaryLine: 'wind', secondaryLineStyle: 'bold', secondaryLineFill: false,
      thirdLine: 'gust', thirdLineStyle: 'dots', fourthLine: 'off', fifthLine: 'off', barSource: 'rain',
      dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // A storm coming in: the gusts as a thick line, the air pressure as a thin line, the rain
    // chance as a stripe along the top.
    storm: { span: '24', like: undefined, over: { secondaryLine: 'gust', secondaryLineStyle: 'bold', secondaryLineFill: false,
      thirdLine: 'pressure', thirdLineStyle: 'line', fourthLine: 'precip_prob', fourthLineStyle: 'stripeTop',
      fifthLine: 'off', barSource: 'rain', dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // A front coming in: Clean with the air pressure as a thin line over the long span.
    pressure: { span: '48', like: undefined, over: { secondaryLine: 'precip_prob', secondaryLineStyle: 'line',
      secondaryLineFill: true, thirdLine: 'pressure', thirdLineStyle: 'line', fourthLine: 'off', fifthLine: 'off',
      barSource: 'rain', rainBarColor: 'white', dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // A meteogram as weather services draw one (Yr, meteoblue, Windy).
    meteogram: { span: '48', like: undefined, over: { secondaryLine: 'cloud', secondaryLineStyle: 'stripeTop',
      secondaryLineFill: true, thirdLine: 'pressure', thirdLineStyle: 'line', fourthLine: 'wind', fourthLineStyle: 'dots',
      fifthLine: 'off', barSource: 'rain', dayNightShading: true, forecastAxisNumbers: 'graph' } },
    // The days graph (ADR 0014, emery only): 5 days with the grid lines on and no high and low.
    days: { span: '120', like: undefined, over: { secondaryLine: 'precip_prob', secondaryLineStyle: 'line',
      secondaryLineFill: true, thirdLine: 'off', fourthLine: 'off', fifthLine: 'off', barSource: 'rain',
      dayNightShading: true, forecastAxisNumbers: 'off' } }
  };
  assert.deepEqual(FORECAST.LOOKS.map((look) => look.id), Object.keys(pinned));
  FORECAST.LOOKS.forEach((look) => {
    assert.deepEqual({ span: look.span, like: look.like, short: look.short, over: look.over },
      Object.assign({ short: undefined }, pinned[look.id]), look.id);
    assert.equal(Boolean(look.setup), LOOK_IDS.indexOf(look.id) !== -1, look.id + ': setup offers the first three');
  });
  // Outdoor's feels-like line: on 12 and 24 hours, not over the long span.
  ['12', '24', '48'].forEach((span) => assert.equal(FORECAST.valuesAt('outdoor', {}, null, {}, span).fourthLine,
    span === '48' ? 'off' : 'feels', span));
  assert.equal(FORECAST.valuesAt('outdoor', {}, null, {}).fourthLine, 'off', 'its own length is the long span');
  assert.equal(FORECAST.valuesAt('meteogram', {}, null, {}, '24').fourthLine, 'wind', 'a look without short values');
  assert.equal(FORECAST.valuesAt('nothing', {}, null, {}, '24'), null);
  // The short lines New graph's sheet shows under them, on a colour watch and on aplite, which
  // draws neither stripes nor a third line and fills the Main metric's line.
  const APLITE = platform.computeEnv({ platform: 'aplite' });
  const EMERY = platform.computeEnv({ platform: 'emery' });
  assert.deepEqual(LOOK_IDS.map((id) => FORECAST.summary(id, EMERY)), [
    'Rain chance as a shaded area, rain bars',
    'Rain chance as a shaded area, solid rain bars',
    'Feels-like temperature as a line, clouds and rain chance as stripes, solid rain bars from the top']);
  assert.deepEqual(LOOK_IDS.map((id) => FORECAST.summary(id, APLITE)), [
    'Rain chance as a shaded area, rain bars',
    'Rain chance as a shaded area, rain bars',
    'Rain chance as a line, clouds as a shaded area, rain bars']);
  assert.deepEqual(FORECAST.LOOKS.slice(3).map((look) => FORECAST.summary(look.id, EMERY)), [
    'Rain chance as a line',
    'Rain chance as a stripe, rain bars',
    'Rain chance as a line, clouds as a stripe, solid rain bars',
    'Clouds as a thick line, solid rain bars',
    'UV index as a line, rain chance as a shaded area, solid rain bars from the top',
    'UV index as a thick line, clouds as a stripe, solid rain bars',
    'Feels-like temperature as a line, rain chance as a shaded area, dew point as \u00d7 marks, rain bars',
    'Wind as a thick line, gusts as dots, rain bars',
    'Air pressure as a line, gusts as a thick line, rain chance as a stripe, rain bars',
    'Air pressure as a line, rain chance as a shaded area, solid rain bars',
    'Air pressure as a line, wind as dots, clouds as a stripe, rain bars',
    'Rain chance as a shaded area, rain bars, grid lines']);
});

test('the Days template: a days graph of 5 days with grid lines, offered on emery alone, never in setup', () => {
  const EMERY = platform.computeEnv({ platform: 'emery' });
  const BASALT = platform.computeEnv({ platform: 'basalt' });
  const days = FORECAST.lookOf('days');
  assert.equal(days.label, 'Days');
  assert.equal(days.days, true);
  assert.ok(!days.setup, 'setup offers its three');
  // New graph and Add a screen offer it where the watch draws a days graph (env.forecastSpan).
  assert.deepEqual(FORECAST.templates(EMERY).map((l) => l.id), FORECAST.LOOKS.map((l) => l.id));
  assert.deepEqual(FORECAST.templates(BASALT).map((l) => l.id), FORECAST.LOOKS.filter((l) => l.id !== 'days').map((l) => l.id));
  assert.equal(FORECAST.templates(null).indexOf(days), -1, 'an unknown watch: none');
  // Its values carry Grid lines on (ADR 0013, emery's), which the other looks leave as they are.
  const values = FORECAST.valuesAt('days', {}, EMERY, {}, '120');
  assert.equal(values.gridLines, true);
  assert.equal(values.forecastAxisNumbers, 'off', 'High and low off');
  assert.equal(FORECAST.valuesAt('clean', {}, EMERY, {}, '48').gridLines, undefined);
  // Its lengths are 3 days and 5 days; every other template's the hourly ones.
  assert.deepEqual(FORECAST.lookSpanOptions('days', EMERY, {}), [['3 days', '72'], ['5 days', '120']]);
  assert.deepEqual(FORECAST.lookSpanOptions('clean', EMERY, {}).map((o) => o[1]), ['12', '24', '48']);
  assert.equal(FORECAST.spanLabel('days', EMERY, {}), '5 days');
  assert.equal(FORECAST.spanLabel('days', EMERY, {}, '72'), '3 days');
  assert.equal(FORECAST.describe('days', EMERY),
    'Shows the temperature, the rain chance as a shaded area, rain bars, and grid lines. The graph shows no high and low.');
});

test('only the rain chance fills its area in a look: the watch paints an area solid', () => {
  // The owner's, 2026-11-10: the watch has no alpha, so the clouds', gusts' or UV index's area,
  // high for hours, covered the whole graph. Their looks draw a thick line or a stripe instead.
  // The colour watches; a black-and-white one dithers its area at half strength (chart.c).
  const lineStyle = require('../../../../src/pkjs/forecast-graphs/domain/line-style.js');
  ['emery', 'basalt'].forEach((p) => {
    const env = platform.computeEnv({ platform: p });
    FORECAST.LOOKS.forEach((look) => {
      [look.over, Object.assign({}, look.over, look.short)].forEach((over) => {
        if (lineStyle.mainLineFills(over, env)) {
          assert.equal(over.secondaryLine, 'precip_prob', p + ' ' + look.id + ' fills ' + over.secondaryLine);
        }
      });
    });
  });
  const EMERY = platform.computeEnv({ platform: 'emery' });
  assert.equal(FORECAST.summary('clouds', EMERY), 'Clouds as a thick line, solid rain bars', 'a thick line says so');
});

test('every look draws at most two metrics the same way, so a list inside its sentence reads apart from it', () => {
  // A third metric drawn alike would put a list ("the wind, the gusts, and the UV index as lines")
  // inside the sentence's own series ("..., the rain chance as a shaded area, and solid rain bars"),
  // and the two would read as one list. A look that needs three: join the phrases with semicolons
  // (wizard-forecast.js drawnList and summary).
  ['emery', 'basalt', 'diorite'].forEach((p) => {
    const env = platform.computeEnv({ platform: p });
    FORECAST.LOOKS.forEach((look) => {
      const sentence = FORECAST.describe(look.id, env);
      assert.ok(sentence.split(', and ').length <= 2, p + ' ' + look.id + ': ' + sentence);
      assert.equal(FORECAST.summary(look.id, env).indexOf(', and '), -1, p + ' ' + look.id);
    });
  });
});

test('every look has the night shading on, and the looks are the graph styles\' presets', () => {
  FORECAST.LOOKS.forEach((look) => assert.equal(look.over.dayNightShading, true, look.id));
  assert.deepEqual(FORECAST.LOOKS.filter((look) => look.setup).map((look) => look.id), LOOK_IDS, 'setup\'s three');
  assert.deepEqual(FORECAST.LOOKS.map((look) => look.span),
    ['24', '48', '24', '24', '12', '24', '48', '48', '24', '24', '24', '24', '48', '48', '120']);
  assert.equal(FORECAST.FIRST_RUN, 'clean');
  const { ctx, dom } = openSetup({ saved: { dayNightShading: false } });
  walkTo(dom, 'forecastLook');
  assert.equal(dom.picker().selected, 'own', 'a graph without the shading is none of the looks');
  dom.pick('forecastLook', 'classic');
  assert.equal(ctx.S.dayNightShading, true);
});

test('a look leaves Color by temperature as it is, as it does the graph\'s colors: a graph with it off still reads as '
  + 'its look', () => {
  FORECAST.LOOKS.forEach((look) => assert.equal(
    'colorByTemp' in FORECAST.valuesAt(look.id, {}, null, { colorByTemp: true }), false, look.id));
  const { ctx, dom } = openSetup({ saved: { colorByTemp: false } });
  walkTo(dom, 'forecastLook');
  assert.equal(dom.picker().selected, 'classic', 'not "Your own"');
  dom.pick('forecastLook', 'stripes');
  assert.equal(ctx.S.secondaryLine, 'cloud', 'the look is laid on');
  assert.equal(ctx.S.colorByTemp, false, 'the switch as it was');
});

test('each look\'s copy: the high and low on the graph only where the watch draws them there', () => {
  const desc = (p, look) => {
    const { dom } = openSetup({ platform: p });
    walkTo(dom, 'forecastLook');
    dom.pick('forecastLook', look);
    return dom.find('[data-wiz-desc="forecastLook"]').textContent;
  };
  assert.equal(desc('basalt', 'classic'),
    'Draws the graph the way ForecasWatch2 does: the temperature, the rain chance as a shaded area, and rain bars.');
  assert.equal(desc('basalt', 'clean'),
    'Shows the temperature, the rain chance as a shaded area, and solid rain bars.');
  assert.equal(desc('basalt', 'stripes'), 'Shows the temperature and the feels-like temperature as lines, the clouds and'
    + ' the rain chance as stripes along the top, and solid rain bars that hang from the top.');
  assert.equal(desc('diorite', 'clean'),
    'Shows the temperature, the rain chance as a shaded area, and rain bars.',
    'a black-and-white watch outlines its bars');
  assert.equal(desc('diorite', 'stripes'), 'Shows the temperature and the feels-like temperature as lines, the clouds and'
    + ' the rain chance as stripes along the top, and rain bars that hang from the top.');
  // emery's say where the high and low go, and name the grid lines setup lays on (wizard-forecast.js
  // SETUP'S GRID LINES), which only it draws.
  assert.equal(desc('emery', 'classic'), 'Draws the graph the way ForecasWatch2 does: the temperature, the rain'
    + ' chance as a shaded area, rain bars, and grid lines. The high and low go beside the axis.');
  assert.equal(desc('emery', 'clean'),
    'Shows the temperature, the rain chance as a shaded area, solid rain bars, and grid lines. The high and low go on the graph.');
  assert.equal(desc('emery', 'stripes'), 'Shows the temperature and the feels-like temperature as lines, the clouds and'
    + ' the rain chance as stripes along the top, solid rain bars that hang from the top, and grid lines. The high and'
    + ' low go on the graph.');
});

test('a look writes the whole graph it stands for and redraws the preview in place', () => {
  const { ctx, dom } = openSetup();
  const defaults = graphOf(ctx.S);
  walkTo(dom, 'forecastLook');
  const graph = dom.find('[data-wiz-graph]');
  const classic = graph.innerHTML;
  dom.pick('forecastLook', 'stripes');
  assert.deepEqual(graphOf(ctx.S), Object.assign({}, defaults, lookOver('stripes')), 'its values over the defaults');
  assert.equal(ctx.S.secondaryLine, 'cloud', 'the rain chance\'s line moved into its stripe: a metric shows once');
  assert.equal(dom.find('[data-wiz-graph]'), graph, 'redrawn in place, not re-rendered');
  assert.notEqual(graph.innerHTML, classic);
  assert.equal(graph.getAttribute('aria-label'), 'Forecast preview: Stripes, on the Default screen');
  assert.equal(dom.picker().selected, 'stripes');
  dom.pick('forecastLook', 'clean');
  assert.deepEqual(graphOf(ctx.S), Object.assign({}, defaults, lookOver('clean')));
  assert.equal(ctx.S.rainBarColor, 'white', 'Solid bars in the dark theme too');
  dom.pick('forecastLook', 'classic');
  assert.deepEqual(graphOf(ctx.S), defaults, 'Classic is the defaults again');
  assert.equal(graph.innerHTML, classic);
  // Off emery the Left axis values and the length stay as they are (dormant).
  assert.equal(ctx.S.forecastAxisNumbers, 'graph', 'a 144 px watch keeps its axis whatever the key holds');
  assert.equal(ctx.S.forecastHours, '48', 'and draws 24 hours whatever the key holds');
});

test('the looks step with a swipe across the screen and with the arrow keys', () => {
  const { ctx, dom } = openSetup();
  walkTo(dom, 'forecastLook');
  dom.swipe('forecastLook', -80, 4);
  assert.equal(dom.picker().selected, 'clean');
  assert.equal(ctx.S.rainBarColor, 'white');
  dom.key('forecastLook', 'clean', 'ArrowRight');
  assert.equal(dom.picker().selected, 'stripes');
  dom.key('forecastLook', 'stripes', 'ArrowRight');
  assert.equal(dom.picker().selected, 'classic', 'wraps past the last');
  dom.key('forecastLook', 'classic', 'End');
  assert.equal(dom.picker().selected, 'stripes');
  dom.key('forecastLook', 'stripes', 'Home');
  assert.equal(dom.picker().selected, 'classic');
});

test('on emery Clean and Stripes put the high and low on the graph, Classic beside the axis', () => {
  const { ctx, dom } = openSetup({ platform: 'emery', saved: EMERY_CLASSIC });
  walkTo(dom, 'forecastLook');
  assert.equal(dom.picker().selected, 'classic');
  const graph = dom.find('[data-wiz-graph]');
  assert.match(graph.innerHTML, /^<svg class="wiz-scr" viewBox="-12 -12 224 252" /, 'emery\'s own screen');
  dom.pick('forecastLook', 'clean');
  assert.equal(ctx.S.forecastAxisNumbers, 'graph');
  dom.pick('forecastLook', 'classic');
  assert.equal(ctx.S.forecastAxisNumbers, 'axis');
  dom.pick('forecastLook', 'stripes');
  assert.equal(ctx.S.forecastAxisNumbers, 'graph', 'Stripes too (the owner\'s, 2026-11-09)');
  dom.pick('forecastLook', 'classic');
  assert.equal(ctx.S.forecastAxisNumbers, 'axis');
});

test('on emery Forecast length offers 24 hours, 3 days and 5 days; a look picked anew keeps one of them, else starts on 24 hours', () => {
  const { ctx, dom } = openSetup({ platform: 'emery', saved: EMERY_CLASSIC });
  walkTo(dom, 'forecastLook');
  const span = () => dom.picker('forecastHours');
  const graph = dom.find('[data-wiz-graph]');
  const desc = () => dom.find('[data-wiz-desc="forecastHours"]').textContent;
  // The Default screen's length (docs/adr/0016: its own once picked) and the preview's name.
  const drawn = () => [lengthOn(ctx), graph.getAttribute('aria-label')];
  assert.match(dom.body.innerHTML, /<h3 class="wiz-sub" id="wiz-span">Forecast length<\/h3>/);
  assert.match(dom.body.innerHTML, /role="radiogroup" aria-labelledby="wiz-span" data-wiz-pick="forecastHours"/);
  // The owner's, 11 Dec: "only the 24h graph or the 5 day with the daily summary or with a
  // calendar, instead of showing the version with 66h graph", then "also add the 3 days".
  assert.deepEqual(span().options, ['24', '72', '120']);
  assert.deepEqual(span().labels, ['24 h', '3 days', '5 days']);
  assert.deepEqual(FORECAST.SETUP_SPANS, ['24', '72', '120']);
  assert.equal(span().selected, null, 'the long span it was set up with is none of them');
  assert.deepEqual(drawn(), ['48', 'Forecast preview: Classic, 58 h, on the Default screen'],
    'named as the screen editor names it, the hours beside the axis');
  assert.equal(desc(), SPAGE.LENGTH_DESC['48'], 'and said in its words');
  // A look picked anew over a length setup doesn't offer starts on its own, 24 hours for each here.
  dom.pick('forecastLook', 'clean');
  assert.deepEqual(drawn(), ['24', 'Forecast preview: Clean, 24 h, on the Default screen'], 'Clean too, whose own is the long span');
  assert.equal(span().selected, '24');
  assert.equal(desc(), 'The next 24 hours.');
  dom.pick('forecastLook', 'classic');
  assert.deepEqual(drawn(), ['24', 'Forecast preview: Classic, 24 h, on the Default screen']);
  // A length picked under a look is kept: the look stays, and a look picked after keeps it.
  dom.pick('forecastHours', '120');
  assert.deepEqual(drawn(), ['120', 'Forecast preview: Classic, 5 days, on the Default screen']);
  assert.equal(desc(), 'Today and the next 4 days, in 3-hour steps, each day named under it.');
  assert.equal(dom.picker('forecastLook').selected, 'classic', 'still Classic');
  dom.pick('forecastLook', 'stripes');
  assert.deepEqual(drawn(), ['120', 'Forecast preview: Stripes, 5 days, on the Default screen'], 'still 5 days');
  dom.pick('forecastHours', '72');
  assert.deepEqual(drawn(), ['72', 'Forecast preview: Stripes, 3 days, on the Default screen']);
  assert.equal(desc(), 'Today and the next 2 days, in 3-hour steps, each day named under it.');
  dom.key('forecastHours', '72', 'Home');
  assert.equal(lengthOn(ctx), '24', 'the arrow keys step through the lengths');
  dom.key('forecastHours', '24', 'End');
  assert.equal(lengthOn(ctx), '120');
  // Each a length of the Default screen's own: the graph keeps the one it stores.
  assert.deepEqual([ctx.S.viewLength0, ctx.S.forecastHours], ['120', '48']);
  assert.match(dom.body.innerHTML, /<p class="wiz-fine">You can change the graph's lines later in Watchface › Graphs, and its length in Watchface › Screens\.<\/p>/);
  // A new install's graph, the defaults, is none of the looks here (the long span and the high and
  // low on the graph, no clouds' stripe): setup starts it on Clean's, at 24 hours.
  const fresh = openSetup({ platform: 'emery', fresh: true });
  walkTo(fresh.dom, 'forecastLook');
  assert.deepEqual(fresh.dom.picker().options, LOOK_IDS);
  assert.equal(fresh.dom.picker().selected, 'clean');
  assert.equal(fresh.dom.picker('forecastHours').selected, '24');
  assert.equal(lengthOn(fresh.ctx), '24');
  const clean = lookOver('clean');
  Object.keys(clean).forEach((k) => assert.equal(fresh.ctx.S[k], clean[k], 'Clean\'s ' + k));
  // Setup's looks each start on their own length where setup offers it, else on 24 hours; the
  // Graphs pane's and Add a screen's keep theirs.
  const records = FORECAST.setupLooks(fresh.ctx.S, fresh.ctx.ENV,
    PConf.engine.themedDefaults(fresh.ctx.schema, fresh.ctx.S, fresh.ctx.ENV), null);
  assert.deepEqual(records.map((r) => [r.id, r.span]), [['classic', '24'], ['clean', '24'], ['stripes', '24']]);
  assert.equal(FORECAST.lookOf('clean').span, '48');
  assert.deepEqual(FORECAST.setupSpanOptions(fresh.ctx.S, platform.computeEnv({ platform: 'basalt' })).map((o) => o[1]), ['24'],
    'a watch without a Forecast length: its one');
});

test('on emery a days graph keeps its days through setup: marked, kept by a look picked, and "Your own" gone back to keeps them', () => {
  // Setup's looks are hourly graphs (the Days template is New graph's and Add a screen's); a days
  // graph set up on the Graphs pane is "Your own", at a length setup offers.
  const { ctx, dom } = openSetup({ platform: 'emery',
    saved: { provider: 'dwd', secondaryLine: 'wind', forecastHours: '120' } });
  walkTo(dom, 'forecastLook');
  assert.equal(dom.picker().selected, 'own');
  const span = () => dom.picker('forecastHours');
  assert.deepEqual(span().options, ['24', '72', '120']);
  assert.equal(span().selected, '120', 'its 5 days');
  assert.equal(dom.find('[data-wiz-desc="forecastHours"]').textContent,
    'Today and the next 4 days, in 3-hour steps, each day named under it.');
  dom.pick('forecastLook', 'stripes');
  assert.equal(lengthOn(ctx), '120', 'a look picked keeps a length setup offers');
  assert.equal(span().selected, '120');
  dom.pick('forecastHours', '24');
  dom.pick('forecastLook', 'own');
  assert.equal(lengthOn(ctx), '120', '"Your own" goes back to its 5 days');
  assert.equal(span().selected, '120');
  assert.equal(ctx.S.forecastHours, '120', 'the graph\'s own all along');
});

test('a graph set up in Settings is kept as "Your own", first, and can be gone back to', () => {
  const { ctx, dom } = openSetup({ saved: { secondaryLine: 'wind', thirdLine: 'gust', thirdLineStyle: 'line' } });
  const own = graphOf(ctx.S);
  walkTo(dom, 'forecastLook');
  assert.deepEqual(dom.picker().options, ['own'].concat(LOOK_IDS));
  assert.equal(dom.picker().labels[0], 'Your own');
  assert.equal(dom.picker().selected, 'own');
  assert.equal(dom.find('[data-wiz-desc="forecastLook"]').textContent, 'Keeps your graph as it is now.');
  dom.pick('forecastLook', 'stripes');
  assert.equal(ctx.S.secondaryLine, 'cloud');
  dom.pick('forecastLook', 'own');
  assert.deepEqual(graphOf(ctx.S), own);
  // The style of a line that is Off is no part of the graph: still Classic.
  const offStyle = openSetup({ saved: { fourthLineStyle: 'dots', fifthLineStyle: 'bold' } });
  walkTo(offStyle.dom, 'forecastLook');
  assert.deepEqual(offStyle.dom.picker().options, LOOK_IDS);
  assert.equal(offStyle.dom.picker().selected, 'classic');
  // An upgraded install's graph (2.5's UV dots, the high and low beside the axis) is its own:
  // Classic draws no UV.
  const upgraded = openSetup({ platform: 'emery',
    saved: { provider: 'dwd', thirdLine: 'uv', forecastAxisNumbers: 'axis', forecastHours: '24' } });
  walkTo(upgraded.dom, 'forecastLook');
  assert.deepEqual(upgraded.dom.picker().options, ['own'].concat(LOOK_IDS));
  assert.equal(upgraded.dom.picker().selected, 'own');
  // So is 2.6's new-install graph on emery, when setup runs again: setup changes no graph by itself.
  const twoSix = openSetup({ platform: 'emery', saved: { provider: 'dwd' } });
  walkTo(twoSix.dom, 'forecastLook');
  assert.equal(twoSix.dom.picker().selected, 'own');
  assert.deepEqual([twoSix.ctx.S.thirdLine, twoSix.ctx.S.forecastAxisNumbers], ['off', 'graph']);
  // Classic at any length: the length is no part of a look.
  const long = openSetup({ platform: 'emery', saved: Object.assign({ forecastHours: '48' }, EMERY_CLASSIC) });
  walkTo(long.dom, 'forecastLook');
  assert.deepEqual(long.dom.picker().options, LOOK_IDS);
  assert.equal(long.dom.picker().selected, 'classic');
  assert.deepEqual([long.dom.picker('forecastHours').selected, lengthOn(long.ctx)], [null, '48'],
    'its long span kept, though setup offers it no more');
  long.dom.pick('forecastLook', 'clean');
  assert.equal(lengthOn(long.ctx), '24', 'a look picked anew starts on 24 hours');
  long.dom.pick('forecastLook', 'classic');
  assert.equal(lengthOn(long.ctx), '24', 'Classic picked anew keeps it');
  // "Your own" goes back to the length it was set up with too.
  const ownLength = openSetup({ platform: 'emery', saved: { secondaryLine: 'wind', forecastHours: '12' } });
  walkTo(ownLength.dom, 'forecastLook');
  assert.equal(ownLength.dom.picker().selected, 'own');
  ownLength.dom.pick('forecastLook', 'clean');
  assert.equal(lengthOn(ownLength.ctx), '24');
  ownLength.dom.pick('forecastLook', 'own');
  assert.equal(lengthOn(ownLength.ctx), '12');
});

test('on emery the forecast step sets the graph the Default screen shows, also one of your other graphs', () => {
  // The Default shows your second graph, Stripes at 24 hours; the first graph is Classic at 66.
  const second = Object.assign({}, FORECAST.lookOf('stripes').over, { forecastHours: '24' });
  const saved = Object.assign({ forecastHours: '48', layoutPreset: 'custom', viewCount: '1', viewTop0: 'none',
    viewBody0: 'forecast', viewUpper0: 'weather', viewLower0: 'off', viewOrder0: 'TACB', viewStyle0: '2',
    graphStyles: JSON.stringify({ names: ['', 'Stripes', ''], styles: [null, second, null] }) }, EMERY_CLASSIC);
  const { ctx, dom } = openSetup({ platform: 'emery', saved });
  const first = graphOf(ctx.S);
  const label = () => dom.find('[data-wiz-graph]').getAttribute('aria-label');
  const secondGraph = () => GS.parse(ctx.S).styles[1];
  walkTo(dom, 'forecastLook');
  assert.equal(dom.picker().selected, 'stripes', 'the look of the graph the Default shows');
  assert.equal(dom.picker('forecastHours').selected, '24', 'and its length');
  assert.equal(label(), 'Forecast preview: Stripes, 24 h, on the Default screen');
  dom.pick('forecastLook', 'classic');
  assert.deepEqual([secondGraph().secondaryLine, secondGraph().thirdLine], ['precip_prob', 'off'],
    'the pick lands in the graph the screen shows');
  assert.equal(label(), 'Forecast preview: Classic, 24 h, on the Default screen');
  dom.pick('forecastHours', '72');
  assert.deepEqual([ctx.S.viewLength0, lengthOn(ctx)], ['72', '72'], 'a length lands on the screen (docs/adr/0016)');
  assert.equal(secondGraph().forecastHours, '24', 'the graph keeps the length it stores');
  assert.equal(label(), 'Forecast preview: Classic, 3 days, on the Default screen');
  assert.deepEqual(graphOf(ctx.S), first, 'the first graph, which no screen shows, is left as it was');
  assert.equal(ctx.S.viewStyle0, '2');
  assert.equal(defaultLayout(ctx), 'daily', 'No calendar takes Daily summary beside the 3 days, the graph kept');
  // A screen that shows the first graph sets the first graph, as before.
  const plain = openSetup({ platform: 'emery', saved: Object.assign({}, saved, { viewStyle0: '1' }) });
  walkTo(plain.dom, 'forecastLook');
  assert.equal(plain.dom.picker().selected, 'classic');
  plain.dom.pick('forecastLook', 'stripes');
  assert.equal(plain.ctx.S.secondaryLine, 'cloud');
  assert.deepEqual(GS.parse(plain.ctx.S).styles[1], second, 'your second graph untouched');
});

test('on emery a look\'s High and low and shading go onto the forecast step\'s screen, as its length does (docs/adr/0017)', () => {
  const GD = require('../../../../src/pkjs/forecast-graphs/domain/graph-display.js');
  // The Default screen shows a display of its own (the high and low Off, grid lines) over its graph,
  // which stores Classic's.
  const base = openSetup({ platform: 'emery', saved: EMERY_CLASSIC });
  const list = M.screensOf(base.ctx.S, base.ctx.ENV)[0];
  GD.onBlock(list[M.idxOf(list, 'fc')], { forecastAxisNumbers: 'off', gridLines: true });
  const saved = Object.assign({ layoutPreset: 'custom', customLayoutSeeded: true, viewCount: '1' }, EMERY_CLASSIC,
    M.compileKeys(list, 0));
  const { ctx, dom } = openSetup({ platform: 'emery', saved });
  const label = () => dom.find('[data-wiz-graph]').getAttribute('aria-label');
  walkTo(dom, 'forecastLook');
  assert.equal(dom.picker().selected, 'own', 'what the screen shows is none of the looks');
  dom.pick('forecastLook', 'clean');
  assert.deepEqual(GD.ofScreen(ctx.S, 0), { forecastAxisNumbers: 'graph', gridLines: true, gridValues: 'auto',
    dayNightShading: true }, 'Clean\'s High and low and shading the screen\'s own, and setup\'s grid lines');
  assert.deepEqual([ctx.S.forecastAxisNumbers, ctx.S.dayNightShading], ['graph', true], 'and the graph\'s, as before');
  assert.equal(label(), 'Forecast preview: Clean, 24 h, on the Default screen', 'a look picked anew starts on 24 hours');
  dom.pick('forecastLook', 'classic');
  assert.equal(GD.ofScreen(ctx.S, 0).forecastAxisNumbers, 'axis');
  assert.equal(dom.picker().selected, 'classic');
  assert.equal(label(), 'Forecast preview: Classic, 24 h, on the Default screen');
  // "Your own" brings back what the screen showed, and what the graph stored.
  dom.pick('forecastLook', 'own');
  assert.deepEqual(GD.ofScreen(ctx.S, 0), { forecastAxisNumbers: 'off', gridLines: true }, 'the screen\'s own, no more');
  assert.deepEqual([ctx.S.forecastAxisNumbers, ctx.S.dayNightShading], ['axis', true], 'the graph\'s own, not the screen\'s');
  assert.equal(dom.picker().selected, 'own');
  // A layout picked after keeps it, as it keeps the length.
  dom.goto('layout');
  dom.pick('layoutPreset', 'fullCal');
  assert.deepEqual(GD.ofScreen(ctx.S, 0), { forecastAxisNumbers: 'off', gridLines: true });
  // So does Daily summary beside a 5-day graph, which lays the screen anew (wizard.js keepGraph).
  dom.goto('forecast');
  dom.pick('forecastHours', '120');
  dom.goto('layout');
  dom.pick('layoutPreset', 'daily');
  assert.equal(SCREENS.layoutOf(M.screensOf(ctx.S, ctx.ENV)[0]), 'daily', 'premise: Daily summary\'s screen');
  assert.deepEqual(GD.ofScreen(ctx.S, 0), { forecastAxisNumbers: 'off', gridLines: true }, 'its display kept');
  // The second forecast screen setup adds shows the Default's display, at the other length.
  const fresh = openSetup({ platform: 'emery', fresh: true });
  walkToTitle(fresh.dom, 'Flick to switch screens');
  addScreen(fresh.dom, 'forecast2');
  fresh.dom.goto('forecast');
  fresh.dom.pick('forecastLook', 'classic');
  assert.deepEqual([GD.ofScreen(fresh.ctx.S, 0), GD.ofScreen(fresh.ctx.S, 1)].map((d) => d && d.forecastAxisNumbers),
    ['axis', 'axis']);
  assert.deepEqual([lengthOn(fresh.ctx, 0), lengthOn(fresh.ctx, 1)], ['24', '120'], 'beside 24 hours, 5 days');
  // Beside a 5-day Default the second is 24 hours on the Default's calendar: a layout picked after
  // puts it on that calendar, its display kept.
  fresh.dom.pick('forecastHours', '120');
  assert.deepEqual([lengthOn(fresh.ctx, 0), lengthOn(fresh.ctx, 1)], ['120', '24']);
  fresh.dom.goto('layout');
  fresh.dom.pick('layoutPreset', 'fullCal');
  assert.equal(PRESETS.calOf(M.screensOf(fresh.ctx.S, fresh.ctx.ENV)[1]), '3', 'premise: the second on the Full calendar');
  assert.deepEqual([GD.ofScreen(fresh.ctx.S, 0), GD.ofScreen(fresh.ctx.S, 1)].map((d) => d && d.forecastAxisNumbers),
    ['axis', 'axis']);
  // Every other watch: no screen's own, the graph's alone.
  const basalt = openSetup({ saved: { provider: 'dwd' } });
  walkTo(basalt.dom, 'forecastLook');
  basalt.dom.pick('forecastLook', 'clean');
  assert.equal(GD.ofScreen(basalt.ctx.S, 0), null);
  assert.equal(basalt.ctx.S.gridLines, false, 'nor setup\'s grid lines (wizard-forecast.js SETUP\'S GRID LINES)');
});

// The owner, 18 Dec: "the on-boarding wizard should show the grid line values on both sides for time
// ranges of 3 and 5 days. For lower ranges only in the right" (wizard-forecast.js SETUP'S GRID LINES).
test('on emery setup\'s graphs draw grid lines, their values on both sides at 3 and 5 days, on the right at 24 hours',
  () => {
    const SIDE = { '24': 'right', '72': 'both', '120': 'both' };
    // Grid lines on, their values Auto: Both on every 3- and 5-day graph (the owner, 19 Dec), Right
    // beside setup's looks' High and low at 24 hours.
    assert.deepEqual(FORECAST.setupGrid(), { gridLines: true, gridValues: 'auto' });
    // A new install's Default before any pick: setup starts it on Clean over 24 hours.
    const first = openSetup({ platform: 'emery', fresh: true });
    assert.equal(gridSideOn(first.ctx, 0), 'right');
    // A look On axis (Classic) and one On graph (Clean; Stripes too), at hours and at days, the
    // length picked before the look or after, on the Default and on the second forecast screen
    // setup adds, at the other length.
    ['classic', 'clean'].forEach((look) => {
      ['24', '120'].forEach((len) => {
        [true, false].forEach((lengthFirst) => {
          const { ctx, dom } = openSetup({ platform: 'emery', fresh: true });
          walkToTitle(dom, 'Flick to switch screens');
          addScreen(dom, 'forecast2');
          dom.goto('forecast');
          if (lengthFirst) { dom.pick('forecastHours', len); }
          dom.pick('forecastLook', look);
          if (!lengthFirst) { dom.pick('forecastHours', len); }
          const at = look + ' at ' + len + (lengthFirst ? ', the length picked first' : '');
          assert.equal(lengthOn(ctx, 0), len, 'premise: ' + at);
          assert.equal(gridSideOn(ctx, 0), SIDE[len], 'the Default, ' + at);
          assert.equal(gridSideOn(ctx, 1), SIDE[lengthOn(ctx, 1)], 'the second forecast, ' + at);
        });
      });
    });
    // "Your own" keeps its own: its values on the left stay through a length, a look picked lays
    // setup's on, and "Your own" picked again brings its own back.
    const own = openSetup({ platform: 'emery', saved: { provider: 'dwd', dayNightShading: false, gridLines: true,
      gridValues: 'left' } });
    walkTo(own.dom, 'forecastLook');
    assert.equal(own.dom.picker().selected, 'own', 'premise: none of the looks');
    own.dom.pick('forecastHours', '120');
    assert.equal(gridSideOn(own.ctx, 0), 'left', 'a length keeps your own');
    own.dom.pick('forecastLook', 'clean');
    assert.equal(gridSideOn(own.ctx, 0), 'both');
    own.dom.pick('forecastLook', 'own');
    assert.equal(gridSideOn(own.ctx, 0), 'left');
    // Setup opened on a graph that draws Classic, without grid lines: the picker marks Classic, and a
    // length picked alone lays setup's on (the owner, 19 Dec).
    const marked = openSetup({ platform: 'emery', saved: EMERY_CLASSIC });
    walkTo(marked.dom, 'forecastLook');
    assert.deepEqual([marked.dom.picker().selected, gridSideOn(marked.ctx, 0)], ['classic', 'none'], 'premise');
    marked.dom.pick('forecastHours', '72');
    assert.equal(gridSideOn(marked.ctx, 0), 'both', 'a length picked under the look the picker marks');
  });

// The owner, 11 Dec: "so when the high low is shown on the axis, then the gridline values should
// only [offer] none or right, because it would clash with the values on the graph on the left side".
test('on emery a look picked lays setup\'s Auto over the step\'s screen\'s own side: on the right beside On axis or On '
  + 'graph at 24 hours, on both sides at 5 days', () => {
    const GD = require('../../../../src/pkjs/forecast-graphs/domain/graph-display.js');
    // The Default screen shows grid lines of its own, their values on the left, beside its High
    // and low On graph.
    const base = openSetup({ platform: 'emery', saved: EMERY_CLASSIC });
    const list = M.screensOf(base.ctx.S, base.ctx.ENV)[0];
    GD.onBlock(list[M.idxOf(list, 'fc')], { forecastAxisNumbers: 'graph', gridLines: true, gridValues: 'left' });
    const saved = Object.assign({ layoutPreset: 'custom', customLayoutSeeded: true, viewCount: '1' }, EMERY_CLASSIC,
      M.compileKeys(list, 0));
    const { ctx, dom } = openSetup({ platform: 'emery', saved });
    walkTo(dom, 'forecastLook');
    dom.pick('forecastLook', 'classic');
    assert.deepEqual(GD.ofScreen(ctx.S, 0), { forecastAxisNumbers: 'axis', gridLines: true, gridValues: 'auto',
      dayNightShading: true }, 'Classic\'s High and low On axis, setup\'s Auto in place of Left');
    assert.equal(gridSideOn(ctx, 0), 'right', 'Auto beside On axis: Right');
    dom.pick('forecastLook', 'clean');
    assert.equal(gridSideOn(ctx, 0), 'right', 'Right beside On graph');
    // At 5 days Classic's On axis draws On graph (ADR 0014), and Auto Both.
    const days = openSetup({ platform: 'emery', saved });
    walkTo(days.dom, 'forecastLook');
    days.dom.pick('forecastHours', '120');
    days.dom.pick('forecastLook', 'classic');
    assert.equal(lengthOn(days.ctx), '120', 'premise: 5 days');
    assert.equal(gridSideOn(days.ctx, 0), 'both');
  });

test('a graph changed under setup: the look the picker marks keeps the length picked under it', () => {
  const { ctx, dom } = openSetup({ platform: 'emery', saved: EMERY_CLASSIC });
  walkTo(dom, 'forecastLook');
  dom.pick('forecastHours', '72');
  // A graph none of the looks draws, and no "Your own" (setup opened on Classic): the picker
  // marks the first look.
  ctx.S.thirdLine = 'gust';
  dom.nav('back');
  dom.nav('next');
  assert.equal(dom.picker().selected, 'classic');
  dom.pick('forecastLook', 'classic');
  assert.equal(ctx.S.thirdLine, 'off', 'the look drawn again');
  assert.equal(lengthOn(ctx), '72', 'the look the picker marked keeps the length');
  dom.pick('forecastLook', 'clean');
  assert.equal(lengthOn(ctx), '72', 'another look keeps it too: setup offers it');
});

test('a theme picked after the length keeps it: the look laid on again brings no length', () => {
  const { ctx, dom } = openSetup({ platform: 'emery', saved: { provider: 'dwd', theme: 'light' } });
  walkTo(dom, 'forecastLook');
  dom.pick('forecastLook', 'clean');
  dom.pick('forecastHours', '72');
  dom.nav('back');
  dom.pick('theme', 'dark');
  assert.deepEqual([ctx.S.rainBarColor, ctx.S.forecastAxisNumbers], ['white', 'graph'], 'Clean laid on again');
  assert.equal(lengthOn(ctx), '72');
  dom.nav('next');
  assert.equal(dom.picker('forecastHours').selected, '72');
});

test('the summary names the forecast look, and on emery its length; Change goes back to it', () => {
  const row = (body, k) => (new RegExp('<span class="k">' + k + '</span><span class="v"[^>]*>([^<]*)</span>').exec(body) || [])[1];
  const basalt = openSetup();
  walkTo(basalt.dom, 'forecastLook');
  basalt.dom.pick('forecastLook', 'stripes');
  basalt.dom.walkToSummary();
  assert.equal(row(basalt.dom.body.innerHTML, 'Forecast'), 'Stripes');
  basalt.dom.goto('forecast');
  assert.equal(basalt.dom.picker().group, 'forecastLook');
  assert.equal(basalt.dom.picker().selected, 'stripes');

  const emery = openSetup({ platform: 'emery', saved: { provider: 'dwd' } });
  emery.dom.walkToSummary();
  assert.equal(row(emery.dom.body.innerHTML, 'Forecast'), 'Your own, 66 h', 'a length setup doesn\'t offer, by its hours');
  emery.dom.goto('forecast');
  emery.dom.pick('forecastLook', 'clean');
  emery.dom.nav('summary');
  assert.equal(row(emery.dom.body.innerHTML, 'Forecast'), 'Clean, 24 h');
  emery.dom.goto('forecast');
  emery.dom.pick('forecastLook', 'stripes');
  emery.dom.nav('summary');
  assert.equal(row(emery.dom.body.innerHTML, 'Forecast'), 'Stripes, 24 h');
  emery.dom.goto('forecast');
  emery.dom.pick('forecastHours', '120');
  emery.dom.nav('summary');
  assert.equal(row(emery.dom.body.innerHTML, 'Forecast'), 'Stripes, 5 days');
});

test('the preview draws in the watch\'s temperature unit', () => {
  const temps = (unit) => {
    const { dom } = openSetup({ saved: { temperatureUnits: unit } });
    walkTo(dom, 'forecastLook');
    // The forecast graph's own drawing (its 200-wide frame), whose high and low print as the
    // watch prints them: Gothic 18, no degree sign (the hours under it are Gothic 14).
    const graph = /<svg x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*" viewBox="0 0 200 [\s\S]*?<\/svg>/
      .exec(dom.find('[data-wiz-graph]').innerHTML)[0];
    return (graph.match(/font-size="18"[^>]*>-?\d+</g) || []).map((t) => Number(/>(-?\d+)</.exec(t)[1]));
  };
  const c = temps('c'), f = temps('f');
  assert.ok(c.length > 0, 'the graph names its temperatures');
  assert.deepEqual(f, c.map((v) => Math.round(v * 9 / 5 + 32)), 'each in °F');
});

test('a light theme draws the screen\'s whole card white', () => {
  ['light', 'bw-light'].forEach((theme) => {
    const { dom } = openSetup({ saved: { theme } });
    walkTo(dom, 'forecastLook');
    assert.match(dom.find('[data-wiz-graph]').innerHTML, /^<svg[^>]*><rect x="-9" y="-9" width="162" height="186" fill="#FFFFFF">/, theme);
  });
});

test('Clean and Stripes hang Solid bars in every theme; Classic gives them back the colour the theme starts on', () => {
  [['dark', 'multicolor'], ['light', 'white'], ['bw', 'multicolor'], ['bw-light', 'white']].forEach(([theme, start]) => {
    const { ctx, dom } = openSetup({ saved: { theme, rainBarColor: start } });
    walkTo(dom, 'forecastLook');
    assert.equal(dom.picker().selected, 'classic', theme + ': its own starting colour is Classic');
    dom.pick('forecastLook', 'clean');
    assert.equal(ctx.S.rainBarColor, 'white', theme);
    dom.pick('forecastLook', 'classic');
    assert.equal(ctx.S.rainBarColor, start, theme);
    dom.pick('forecastLook', 'stripes');
    assert.deepEqual([ctx.S.rainBarColor, ctx.S.rainBarFrom], ['white', 'top'], theme + ': Stripes hangs them from the top');
    dom.pick('forecastLook', 'classic');
    assert.deepEqual([ctx.S.rainBarColor, ctx.S.rainBarFrom], [start, 'bottom'], theme);
  });
  // Solid bars on a dark theme are Clean, not Classic: off emery Clean is the rain chance and
  // Solid bars (the owner's, 2026-11-09: no cloud cover).
  const solid = openSetup({ saved: { theme: 'dark', rainBarColor: 'white' } });
  walkTo(solid.dom, 'forecastLook');
  assert.equal(solid.dom.picker().selected, 'clean');
  // A black-and-white watch outlines its bars whatever the colour says: it is no part of a look there.
  const bw = openSetup({ platform: 'diorite', saved: { theme: 'dark', rainBarColor: 'white' } });
  walkTo(bw.dom, 'forecastLook');
  assert.equal(bw.dom.picker().selected, 'classic');
  const bwMulti = openSetup({ platform: 'diorite', saved: { theme: 'dark', rainBarColor: 'multicolor' } });
  walkTo(bwMulti.dom, 'forecastLook');
  bwMulti.dom.pick('forecastLook', 'clean');
  assert.equal(bwMulti.ctx.S.rainBarColor, 'multicolor', 'left as it was');
  // Clean draws as Classic there: the pick names which (the picker keeps the one picked).
  assert.equal(bwMulti.dom.picker().selected, 'clean');
});

test('a look holds through a theme picked after it, the bars converted as the theme converts them', () => {
  const { ctx, dom } = openSetup({ saved: { theme: 'light', rainBarColor: 'white' } });
  walkTo(dom, 'forecastLook');
  dom.pick('forecastLook', 'clean');
  walkTo(dom, 'theme');
  dom.pick('theme', 'dark');
  assert.equal(ctx.S.rainBarColor, 'white', 'still Solid: still Clean, though Classic drew alike on the light theme');
  dom.goto('forecast');
  assert.equal(dom.picker().selected, 'clean');
  dom.pick('forecastLook', 'classic');
  assert.equal(ctx.S.rainBarColor, 'multicolor', 'Classic in the dark theme');
  walkTo(dom, 'theme');
  dom.pick('theme', 'light');
  assert.equal(ctx.S.rainBarColor, 'white', 'the theme converted Classic\'s bars to the light start');
  dom.goto('forecast');
  assert.equal(dom.picker().selected, 'classic');
});

test('a Tomorrow.io key renames the summary\'s weather provider and its long span; the look stays', () => {
  const { dom } = openSetup({ platform: 'emery', saved: { holidayCountry: 'US', provider: 'openweathermap',
    rainBarColor: 'white' } });
  dom.walkToSummary();
  const row = dom.find('[data-wiz-sum-forecast]');
  assert.equal(row.textContent, 'Clean, 40 h', 'OpenWeatherMap\'s 48-hour feed at a whole 5 px');
  dom.type('tomorrowioApiKey', 'key');
  assert.equal(dom.find('[data-wiz-sum-weather]').textContent, 'Tomorrow.io');
  assert.equal(row.textContent, 'Clean, 66 h', 'Tomorrow.io\'s full feed');
});

test('"Your own" follows a theme picked after it, as the settings do', () => {
  const { ctx, dom } = openSetup({ saved: { theme: 'dark', secondaryLine: 'wind' } });
  dom.walkTo('theme');
  dom.pick('theme', 'light');
  assert.equal(ctx.S.rainBarColor, 'white', 'guard: the theme moved the bars to its own start');
  dom.goto('forecast');
  assert.equal(dom.picker().selected, 'own', 'still the user\'s own graph');
  dom.pick('forecastLook', 'clean');
  dom.pick('forecastLook', 'own');
  assert.equal(ctx.S.secondaryLine, 'wind');
  assert.equal(ctx.S.rainBarColor, 'white', 'in the light theme\'s colour, not the dark one it opened with');
});

test('a dormant Draw from or a junk style is no part of the graph: it still reads as its look, and stays', () => {
  [{ cloudLineFrom: 'top' }, { uvLineFrom: 'top', thirdLine: 'off' }, { secondaryLineStyle: 'junk' }].forEach((saved) => {
    const { ctx, dom } = openSetup({ saved });
    dom.walkTo('forecastLook');
    assert.deepEqual(dom.picker().options, LOOK_IDS, JSON.stringify(saved) + ': no "Your own"');
    dom.pick('forecastLook', 'stripes');
    dom.pick('forecastLook', 'clean');
    dom.pick('forecastLook', 'classic');
    if (saved.cloudLineFrom) { assert.equal(ctx.S.cloudLineFrom, 'top', 'a dormant Top waits for its line: a stripe reads none'); }
  });
});

test('a pick that changes nothing redraws nothing', () => {
  const { dom } = openSetup();
  dom.walkTo('forecastLook');
  const graph = dom.find('[data-wiz-graph]');
  graph.innerHTML = 'untouched';
  dom.pick('forecastLook', 'classic');
  assert.equal(graph.innerHTML, 'untouched');
  dom.pick('forecastLook', 'clean');
  assert.match(graph.innerHTML, /^<svg/);
});
