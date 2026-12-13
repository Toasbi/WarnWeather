// test/page/settings/saved-presets-page.test.js
// The presets (page/settings/saved-presets-page.js) on the real generated page, on every watch: the
// switcher under the watch (its arrows, its dots, Your settings and New preset), the All presets
// window (its rows and their pictures, Apply, Copy, rename, Delete, Import, Restore and their Undo),
// the app's presets a list with nothing stored starts with, and what Save then hands the phone. What
// a preset holds and what Apply and Import make of the settings is
// test/page/settings/saved-presets-look.test.js's; the text and the stored list
// test/settings/domain/saved-presets.test.js's, the app's presets and Restore's rules
// test/settings/domain/app-presets.test.js's; the phone's side test/shell/index-presets.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { APP_FILES } = require('../../../scripts/build-config-page.js');
const { bootGeneratedPage, unescHtml } = require('../../helpers/page-harness.js');
const { TEST_APP_PRESET, handOver } = require('../../helpers/app-presets.js');
const { OLD_PRECIP, NEW_PRECIP, PICKED, darkPrecipOf, rainPreset, graphsOf } = require('../../helpers/precip-presets.js');
const { heavySettings } = require('../../helpers/heavy-look.js');
const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');

// What index.js adds to a watch's env on a phone with plugins and a readable battery, on a dev build.
const PHONE = { plugins: true, phoneBattery: true, buildProfile: 'dev' };
// Each status slot's Countdown date (status-line-catalog.js countdownKey).
const COUNTDOWN_DATES = catalog.everySlotKey().map(catalog.countdownKey);

test('the page loads the presets\' files after the modules they read', () => {
  // APP_FILES holds absolute paths.
  const at = (f) => APP_FILES.findIndex((p) => p.endsWith('/' + f));
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/settings/domain/saved-presets.js',
    'src/pkjs/config-ui/lib/platform.js',
    'src/pkjs/settings/domain/migrations/precip-colors.js', 'src/pkjs/settings/domain/migrations/saved-presets.js',
    'src/pkjs/page/settings/saved-presets-look.js', 'src/pkjs/page/settings/saved-presets-page.js']
    .forEach((f) => assert.ok(at(f) !== -1, f + ' is on the page'));
  // The app's presets stay on the phone, which hands the page those it needs (userData).
  assert.equal(at('src/pkjs/settings/domain/app-presets.js'), -1, 'the app\'s presets\' texts are not on the page');
  // What a preset costs the URL (saved-presets.js sizeOf): the page carries the literal writer alone
  // (lib/script-literal.js inlineScriptLiteral), not the schema's or the return target's.
  assert.ok(at('src/pkjs/lib/script-literal.js') !== -1
    && at('src/pkjs/lib/script-literal.js') < at('src/pkjs/settings/domain/saved-presets.js'), 'the writer, before its reader');
  assert.equal(at('src/pkjs/config-ui/lib/inline-script.js'), -1, 'the schema\'s writer stays on the phone');
  assert.equal(require('../../../src/pkjs/settings/page.generated.js').indexOf('inlineScriptShared'), -1,
    'nor any of it in the page');
  // The migrations a preset's values take, after what their bodies read (lib/color.js, PConf.color,
  // is one of the library files ahead of every app file).
  ['src/pkjs/forecast-graphs/domain/line-style.js', 'src/pkjs/forecast-graphs/domain/graph-styles.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/settings/domain/migrations/precip-colors.js'),
      f + ' before migrations/precip-colors.js'));
  assert.ok(at('src/pkjs/settings/domain/migrations/precip-colors.js')
    < at('src/pkjs/settings/domain/migrations/saved-presets.js'), 'the bodies before the list that runs them');
  ['src/pkjs/status-bars/domain/status-line-catalog.js', 'src/pkjs/status-bars/domain/plugin-value-slots.js',
    'src/pkjs/weather/domain/weather-tab-model.js', 'src/pkjs/alerts/domain/countdown-plugins.js',
    'src/pkjs/alerts/domain/countdown-settings.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/settings/domain/private-settings.js'),
      f + ' before private-settings.js'));
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/status-bars/domain/plugin-values.js']
    .forEach((f) => assert.ok(at(f) < at('src/pkjs/settings/domain/saved-presets.js'), f + ' before saved-presets.js'));
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/settings/domain/saved-presets.js',
    'src/pkjs/config-ui/lib/platform.js', 'src/pkjs/status-bars/domain/status-line-catalog.js',
    'src/pkjs/alerts/domain/status-thresholds.js', 'src/pkjs/settings/domain/migrations/saved-presets.js']
    .forEach((f) => assert.ok(at(f) < at('src/pkjs/page/settings/saved-presets-look.js'),
      f + ' before saved-presets-look.js'));
  // The switcher's and the window's: the screens, their names and their pictures' frame.
  ['src/pkjs/page/settings/saved-presets-look.js',
    'src/pkjs/layout/domain/view-cycle.js', 'src/pkjs/layout/domain/screens.js', 'src/pkjs/page/layout/screen-frame.js',
    'src/pkjs/page/layout/screens-page.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/page/settings/saved-presets-page.js'),
      f + ' before saved-presets-page.js'));
});

// ── The presets on the real page ──────────────────────────────────────────

const SAVED = [
  { name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev', values: { layoutPreset: 'custom',
    viewCount: '2', viewBody1: 'radar', radarColor: 'white', statusTopLeft: 'uv' } },
  { name: 'Daylight', watch: 'basalt', version: '3.6.0', build: 'dev', values: { theme: 'light', timeFont: 'bitham' } }
];

/** The tests whose timers page() put on a clock of their own: once a test. */
const MOCKED = new WeakSet();

/**
 * The real page, on emery unless asked, on a dev build, with the presets the phone handed over. Its
 * timers run on the test's clock, so the Undo toast's 8 s never hold the test, and the window's
 * pictures after its first rows wait for fill(); Save moves the clock past the page's own wait.
 * @param {Object} t The test. @param {Object} [opts] {cfg, userData (presets: the stored list, null
 *   for none), env, platform, apps: the app's presets (none unless given), beforeBoot}.
 * @returns {Object} The harness, with `html()` (#scroll's markup), `win()` (the window's) and
 *   `fill()` (the clock moved on until every picture of the window is drawn).
 */
function page(t, opts) {
  opts = opts || {};
  if (!MOCKED.has(t)) {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    MOCKED.add(t);
  }
  // The presets as the phone hands them over (saved-presets-store.js forPage): the stored list
  // cleaned, or with none stored the app's presets; and the app's presets for Restore.
  const given = Object.assign({ appVersion: '3.6.0', presets: SAVED }, opts.userData || {});
  const userData = Object.assign({}, given, handOver(opts.apps || [], given.presets));
  const h = bootGeneratedPage(opts.cfg || { provider: 'dwd' }, opts.platform || 'emery',
    { env: Object.assign({}, PHONE, opts.env || {}), userData: userData, beforeBoot: opts.beforeBoot });
  const save = h.save;
  h.save = () => {
    const saved = save();
    t.mock.timers.tick(350);
    return saved;
  };
  h.html = () => h.scroll.innerHTML;
  h.win = () => h.modal.innerHTML;
  h.fill = () => { for (let i = 0; i < 2 * presets.MAX_PRESETS; i += 1) { t.mock.timers.tick(16); } };
  landPictures(h.modal);
  return h;
}

/**
 * Let the pictures the window draws after it opened land in its markup, as the page puts them in
 * their row's place (saved-presets-page.js fillLater): #modal answers a row's pictures, while its
 * markup holds them, with an element whose innerHTML is theirs.
 * @param {Object} modal The harness's #modal.
 * @returns {void}
 */
function landPictures(modal) {
  const own = modal.querySelector;
  modal.querySelector = (sel) => {
    const tag = /^\[data-pr-pics="([^"]+)"\]$/.exec(sel);
    if (!tag) { return own.call(modal, sel); }
    const at = modal.innerHTML.indexOf('data-pr-pics="' + tag[1] + '"');
    if (at === -1) { return null; }
    return {
      set innerHTML(v) {
        const html = modal.innerHTML;
        const from = html.indexOf('>', at) + 1;
        modal.innerHTML = html.slice(0, from) + v + html.slice(html.indexOf('</div>', from));
      }
    };
  };
}

/** @param {Object} h The harness. @param {string} field data-preset-field. @param {string} value What's typed. */
function type(h, field, value) {
  h.docDispatch('input', { target: { getAttribute: (n) => (n === 'data-preset-field' ? field : null), value: value } });
}

/**
 * The switcher as it shows: the name, the line under it ('' for none), its dots in order ('◇' Your
 * settings, '○' a preset; '◆' and '●' where it is), and what a screen reader was told last.
 * @param {Object} h The harness.
 * @returns {{name: string, sub: string, dots: string, said: string}}
 */
function switcher(h) {
  const html = h.html();
  const name = /<div class="prs-name">([^<]*)<\/div>/.exec(html);
  const sub = /<div class="prs-sub">([^<]*)<\/div>/.exec(html);
  const dots = Array.from(html.matchAll(/<span class="prs-dot( yours)?( on)?"><\/span>/g),
    (m) => (m[1] ? (m[2] ? '◆' : '◇') : (m[2] ? '●' : '○'))).join('');
  return { name: name ? unescHtml(name[1]) : null, sub: sub ? unescHtml(sub[1]) : '', dots: dots,
    said: h.window.document.getElementById('pr-live').textContent };
}

/** @param {Object} h The harness. Opens the All presets window, as its button does. */
function openWindow(h) {
  assert.ok(h.html().indexOf('data-action="presetsAll"') !== -1, 'All presets is on the page');
  h.tapAction('presetsAll');
  assert.ok(h.win().indexOf('id="esheet-ttl-presetsAll"') !== -1, 'the window is open');
}

/**
 * The window's rows, in its order: each one's name (null while renamed), whether it is marked On,
 * the line under its pictures, its pictures' captions, and whether it offers Apply.
 * @param {Object} h The harness.
 * @returns {Array<{name: ?string, on: boolean, line: string, caps: string[], apply: boolean}>}
 */
function rows(h) {
  return h.win().split('role="listitem"').slice(1).map((r) => {
    const name = /<div class="pr-head"><span class="ui-n">([^<]*)<\/span>(<span class="pr-on">On<\/span>)?/.exec(r);
    const line = /<div class="ui-d pr-line">([^<]*)<\/div>/.exec(r);
    return { name: name ? unescHtml(name[1]) : null, on: Boolean(name && name[2]), line: line ? unescHtml(line[1]) : '',
      caps: Array.from(r.matchAll(/<span class="pr-cap">([^<]*)<\/span>/g), (m) => m[1]),
      apply: r.indexOf('aria-label="Apply ') !== -1 };
  });
}

/** @param {Object} h The harness. @returns {string[]} The window's rows' names, in its order. */
const namesIn = (h) => rows(h).map((r) => r.name);

/** The Restore link in the window's header, as the engine draws a dialog's labelAction. */
const RESTORE = '<button type="button" class="lbl-act" data-action="presetRestore" data-action-arg="" '
  + 'aria-label="Restore deleted presets">Restore</button>';

test('the switcher is the first card under the watch on every build and every watch, and its arrows apply there',
  async (t) => {
    for (const watch of ['aplite', 'basalt', 'chalk', 'diorite', 'flint', 'emery']) {
      const h = page(t, { platform: watch, env: { buildProfile: 'release' }, userData: { presets: null },
        apps: [TEST_APP_PRESET] });
      const html = h.html();
      const card = html.indexOf('<div class="card nohdr" data-sec="presets">');
      assert.ok(card !== -1, watch + ': the switcher\'s card, with no title');
      assert.ok(card > html.indexOf('class="pin'), watch + ': under the pinned watch');
      assert.ok(card < html.indexOf(watch === 'aplite' ? 'data-sec="layout"' : 'data-sec="screens"'),
        watch + ': first of the cards under it');
      assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', dots: '◆○', said: '' },
        watch + ': a new install\'s look is no preset');
      h.tapAction('presetNext');
      assert.deepEqual(switcher(h), { name: 'Rain test', sub: '', dots: '◇●', said: 'Rain test, preset 1 of 1' },
        watch + ': › goes to the app\'s preset');
      assert.equal(h.S.timeFont, 'bitham', watch + ': and puts its look on the page at once');
      h.tapAction('presetSave', 'switcher');
      h.tapAction('presetNameOk');
      const blob = await h.save();
      assert.deepEqual(blob.presets.map((p) => [p.id, p.name, p.watch]),
        [['test-rain', 'Rain test', 'emery'], ['', 'Preset 2', watch]], watch + ': Save hands the list over');
      assert.equal(blob.presets[1].values.timeFont, 'bitham', watch + ': the new preset holds the look');
      assert.equal(blob.timeFont, 'bitham', watch + ': and the page saves the look');
    }
  });

test('the arrows go round the presets, each on the page at once, and the dots and a screen reader say where', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', location: '52.52,13.40', owmApiKey: 'OWM_SECRET' } });
  const opened = h.stored();
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', dots: '◆○○', said: '' });
  assert.equal(h.html().indexOf(' of 2</span>'), -1, 'no place in the list for Your settings');
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Rain focus', sub: '', dots: '◇●○', said: 'Rain focus, preset 1 of 2' });
  assert.ok(h.html().indexOf('<span class="sr-only">Preset 1 of 2</span>') !== -1, 'the dots\' words');
  assert.equal(h.S.viewBody1, 'radar');
  assert.equal(h.S.radarColor, 'white');
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Daylight', sub: '', dots: '◇○●', said: 'Daylight, preset 2 of 2' });
  assert.equal(h.S.theme, 'light');
  assert.notEqual(h.S.radarColor, 'white', 'Daylight\'s look leaves Rain focus\'s out');
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', dots: '◆○○',
    said: 'Your settings, not saved as a preset' }, 'round to the first stop');
  assert.deepEqual(h.stored(), opened, 'the look the page opened on');
  h.tapAction('presetPrev');
  assert.equal(switcher(h).name, 'Daylight', '‹ goes round the other way');
  ['provider', 'location', 'owmApiKey'].forEach((k) => assert.equal(h.stored()[k], opened[k], k + ' stays'));
});

test('with one stop the arrows have nowhere to go', (t) => {
  const h = page(t, { userData: { presets: [] } });
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', dots: '◆', said: '' });
  assert.match(h.html(), /data-action="presetPrev" aria-label="Previous preset" disabled/);
  assert.match(h.html(), /data-action="presetNext" aria-label="Next preset" disabled/);
});

test('the presets put their styles in the document\'s head once, as every page module does (ui.js style)', (t) => {
  const added = [];
  const h = page(t, { beforeBoot: (w) => {
    const own = w.document.getElementById;
    w.document.head = { appendChild: (el) => { added.push(el); } };
    w.document.getElementById = (id) => (id === 'pr-style' ? added.find((el) => el.id === id) || null : own(id));
  } });
  h.tapAction('presetNext');
  openWindow(h);
  assert.deepEqual(added.map((el) => el.id), ['pr-style'], 'the switcher\'s and the window\'s, once');
  assert.match(added[0].textContent, /^\.prs\{/);
});

test('Your settings stay a stop once an arrow leaves them, and the next look left that is no preset takes their place', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light', statusTopLeft: 'uv' } });
  h.tapAction('presetNext');
  assert.equal(h.S.theme, 'dark', 'Rain focus leaves the theme at its default');
  h.tapAction('presetNext');
  assert.equal(switcher(h).dots, '◇○●', 'Your settings is still the first stop');
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', dots: '◆○○',
    said: 'Your settings, not saved as a preset' });
  assert.deepEqual([h.S.theme, h.S.statusTopLeft], ['light', 'uv'], 'their look back on the page');
  // A look of their own once more: the next arrow away keeps it in their place.
  h.S.statusTopLeft = 'humidity';
  h.ctx.render();
  assert.equal(switcher(h).name, 'Your settings');
  h.tapAction('presetPrev');
  assert.equal(switcher(h).name, 'Daylight');
  h.tapAction('presetNext');
  assert.equal(switcher(h).name, 'Your settings');
  assert.deepEqual([h.S.theme, h.S.statusTopLeft], ['light', 'humidity'], 'the look the arrow left last');
});

test('Your settings come back as the arrows left them, the look alone: what changed outside it since stays', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light', statusTopLeft: 'uv', owmApiKey: 'OLD_KEY' } });
  const left = h.stored();
  h.tapAction('presetNext');
  assert.equal(h.S.theme, 'dark', 'premise: Rain focus\'s look');
  // Outside the look: a key, and a preset New preset adds.
  h.S.owmApiKey = 'NEW_KEY';
  h.tapAction('presetSave', 'switcher');
  h.tapAction('presetNameOk');
  assert.equal(switcher(h).name, 'Preset 3', 'premise: the last stop');
  h.tapAction('presetNext');
  assert.equal(switcher(h).name, 'Your settings');
  const back = Object.assign({}, h.stored(), { owmApiKey: 'OLD_KEY' });
  assert.deepEqual(back.presets.map((p) => p.name), ['Rain focus', 'Daylight', 'Preset 3'], 'the list stays as it is now');
  delete back.presets;
  assert.deepEqual(back, left, 'their look, as it was, to the setting');
  assert.equal(h.S.owmApiKey, 'NEW_KEY', 'and so does a setting outside the look');
});

test('a look two presets share shows the one the arrows went to, while it is on', (t) => {
  const twins = [{ name: 'Light', watch: 'emery', values: { theme: 'light' } },
    { name: 'Light too', watch: 'emery', values: { theme: 'light' } }];
  const h = page(t, { userData: { presets: twins } });
  h.tapAction('presetNext');
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Light too', sub: '', dots: '◇○●', said: 'Light too, preset 2 of 2' });
  h.S.location = '52.52,13.40';
  h.ctx.render();
  assert.equal(switcher(h).name, 'Light too', 'a change to what isn\'t the look keeps it');
  h.S.theme = 'dark';
  h.ctx.render();
  assert.deepEqual([switcher(h).name, switcher(h).dots], ['Your settings', '◆○○'], 'a look of its own');
  h.S.theme = 'light';
  h.ctx.render();
  assert.deepEqual([switcher(h).name, switcher(h).dots], ['Light too', '◇○●'], 'on again: still the one picked');
});

test('a preset renamed while the switcher is on it stays the one shown, though another holds the same look', (t) => {
  const twins = [{ name: 'Light', watch: 'emery', values: { theme: 'light' } },
    { name: 'Light too', watch: 'emery', values: { theme: 'light' } }];
  const h = page(t, { userData: { presets: twins } });
  h.tapAction('presetNext');
  h.tapAction('presetNext');
  assert.deepEqual([switcher(h).name, switcher(h).dots], ['Light too', '◇○●'], 'premise: the second of two alike');
  openWindow(h);
  h.tapAction('presetRename', 1, 'modal');
  type(h, 'name', 'Bright');
  h.tapAction('presetNameOk', null, 'modal');
  assert.deepEqual(rows(h).map((r) => [r.name, r.on]), [['Bright', true], ['Light', false]], 'the window: on, first');
  h.backDialog();
  assert.deepEqual([switcher(h).name, switcher(h).dots], ['Bright', '◇○●'], 'the switcher stays on it');
});

test('Your settings\' look shows as a preset once one holds it, and New preset of it leaves no Your settings', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' } });
  h.tapAction('presetNext');
  h.tapAction('presetPrev');
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', dots: '◆○○',
    said: 'Your settings, not saved as a preset' });
  h.tapAction('presetSave', 'switcher');
  h.tapAction('presetNameOk');
  assert.deepEqual(switcher(h), { name: 'Preset 3', sub: '', dots: '○○●', said: 'Preset 3, preset 3 of 3' },
    'saved: the arrows need Your settings no more, and a screen reader hears where the look went');
  // A preset that holds the look Your settings kept, added after an arrow left them: back there, it is on.
  const later = page(t, { cfg: { provider: 'dwd', theme: 'light' } });
  later.tapAction('presetNext');
  openWindow(later);
  later.tapAction('presetImport', null, 'modal');
  type(later, 'text', presets.toText({ name: 'Mine', watch: 'emery', version: '3.6.0', values: { theme: 'light' } }));
  later.tapAction('presetImportAdd', null, 'modal');
  later.backDialog();
  later.tapAction('presetPrev');
  assert.deepEqual(switcher(later), { name: 'Mine', sub: '', dots: '◇○○●', said: 'Mine, preset 3 of 3' },
    'not "not saved": a preset holds it');
});

test('a preset the settings are reads on as the page opens; New preset of a look makes it the one on', (t) => {
  const on = page(t, { cfg: { provider: 'dwd', theme: 'light', timeFont: 'bitham' } });
  assert.deepEqual(switcher(on), { name: 'Daylight', sub: '', dots: '○●', said: '' }, 'Daylight\'s look: no Your settings');
  on.tapAction('presetSave', 'switcher');
  on.tapAction('presetNameOk');
  assert.deepEqual(switcher(on), { name: 'Preset 3', sub: '', dots: '○○●', said: 'Preset 3, preset 3 of 3' },
    'a look a preset holds already: the switcher shows the one New preset made');
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' } });
  assert.equal(switcher(h).name, 'Your settings');
  h.tapAction('presetSave', 'switcher');
  const html = h.html();
  assert.ok(html.indexOf('placeholder="Preset 3"') !== -1, 'the name field in its place, on the next free name');
  assert.ok(html.indexOf('data-preset-field="name"') < html.indexOf('data-sec="screens"'), 'in the switcher');
  assert.equal(html.indexOf('data-action="presetsAll"'), -1, 'in the buttons\' place');
  type(h, 'name', 'Night owl');
  h.tapAction('presetNameOk');
  assert.deepEqual(switcher(h), { name: 'Night owl', sub: '', dots: '○○●', said: 'Night owl, preset 3 of 3' },
    'on, and Your settings are saved');
  h.tapAction('presetSave', 'switcher');
  h.tapAction('presetCancel');
  assert.equal(h.html().indexOf('data-preset-field="name"'), -1, 'Cancel closes the field');
  assert.ok(h.html().indexOf('data-action="presetsAll"') !== -1);
});

test('a graph stored before Grid lines joined it keeps them as it draws them in a preset of it, which reads on', async (t) => {
  // Graph 2 from before Grid lines and Grid line values rode a graph (4ce2ee15): it holds neither,
  // so it draws the first graph's (graph-styles.js settingsFor), here off their default.
  const graphs = { names: ['', 'Week'], styles: [null, { secondaryLine: 'feels', forecastHours: '72' }] };
  const cfg = { provider: 'dwd', layoutPreset: 'custom', viewCount: '2', viewBody1: 'forecast', viewStyle1: '2',
    gridLines: true, gridValues: 'right', graphStyles: JSON.stringify(graphs) };
  const grid = (S) => [GS.valuesOf(S, 1).gridLines, GS.valuesOf(S, 1).gridValues];
  const plain = { name: 'Plain', watch: 'emery', values: {} };
  const h = page(t, { cfg: cfg, userData: { presets: [plain] } });
  assert.deepEqual(grid(h.S), [true, 'right'], 'premise: graph 2 draws the first graph\'s');
  h.tapAction('presetSave', 'switcher');
  h.tapAction('presetNameOk');
  h.tapAction('presetPrev');
  assert.equal(switcher(h).name, 'Plain');
  h.tapAction('presetNext');
  assert.equal(switcher(h).name, 'Preset 2');
  assert.deepEqual(grid(h.S), [true, 'right'], 'Apply draws graph 2 as it drew');
  // The settings and the list as Save hands them over: the preset reads on as the page opens again.
  const saved = await h.save();
  const again = page(t, { cfg: Object.assign({}, saved, { presets: undefined }), userData: { presets: saved.presets } });
  assert.equal(switcher(again).name, 'Preset 2', 'on');
});

test('a preset of a new install\'s look reads on as a new install opens, on every watch', (t) => {
  // What the page's load leaves (the Daily summaries' Bold values on the Pebble Time 2, the
  // Classic's modes) is what an Apply of it leaves too.
  for (const watch of ['aplite', 'basalt', 'chalk', 'diorite', 'flint', 'emery']) {
    const h = page(t, { platform: watch, userData: { presets: [{ name: 'Fresh', watch: watch, values: {} }] } });
    assert.deepEqual(switcher(h), { name: 'Fresh', sub: '', dots: '●', said: '' }, watch);
  }
});

test('on every watch the page\'s heals write only the keys they name, and run as it opens', (t) => {
  // The on check leaves what they name to the settle (saved-presets-page.js settles).
  for (const watch of ['aplite', 'basalt', 'chalk', 'diorite', 'flint', 'emery']) {
    const h = page(t, { platform: watch, userData: { presets: [] } });
    const hooks = h.window.PConf.hooks;
    // Settings stored before the heals' rules: colours left to the theme, a list out of its order, the
    // modes the Classic doesn't draw, a graph stored before Grid lines were a graph's, its keys turned,
    // and no Daily summary's own Bold values.
    const stale = Object.assign({}, h.S, { theme: 'light', threshAqiWarnColor: '#FFFFFF', threshStepsWarnColor: '',
      statusTopOnDemandLeftItems: 'snooze,bt,bt', radarMode: 'graph', healthMode: 'all',
      graphStyles: JSON.stringify({ styles: [null, { thirdLine: 'cloud', secondaryLine: 'temp' }], names: ['', 'Old'] }) });
    delete stale.viewDailyBold0;
    const healed = Object.assign({}, stale);
    hooks.runHeal(healed, h.ctx.ENV);
    const moved = Object.keys(healed).filter((k) => healed[k] !== stale[k]);
    assert.ok(moved.length >= (watch === 'emery' ? 5 : 3), watch + ': premise, the heals moved ' + moved.join(', '));
    moved.forEach((k) => assert.ok(hooks.healKeys().indexOf(k) !== -1, watch + ': ' + k + ' is named'));
    const again = Object.assign({}, healed);
    hooks.runHeal(again, h.ctx.ENV);
    assert.deepEqual(again, healed, watch + ': idempotent');
    // As the page opens: the stored settings come back healed.
    const opened = page(t, { platform: watch, userData: { presets: [] }, cfg: h.window.PConf.engine.serialize(h.ctx.schema,
      stale, h.ctx.ENV) });
    ['threshAqiWarnColor', 'statusTopOnDemandLeftItems', 'graphStyles', 'radarMode']
      .forEach((k) => assert.deepEqual(opened.S[k], healed[k], watch + ': ' + k + ' healed as the page opens'));
  }
});

test('a heal a page module adds leaves what it names to the settle: a preset of the look it heals reads on', (t) => {
  // A rule the page doesn't have, registered as a page module registers its heal: Roboto is stored as Bitham.
  const heal = (w) => {
    w.PConf.hooks.onHeal(['timeFont'], (S) => { if (S.timeFont === 'roboto') { S.timeFont = 'bitham'; } });
  };
  const h = page(t, { beforeBoot: heal, userData: { presets: [{ name: 'Fresh', watch: 'emery', values: {} }] } });
  assert.equal(h.S.timeFont, 'bitham', 'premise: healed as the page opens, off its default');
  assert.deepEqual(switcher(h), { name: 'Fresh', sub: '', dots: '●', said: '' },
    'Apply puts the default back, which the heal moves as the page holds it: it is on');
});

test('New preset says in its place when the list is full, or has no room for the look', (t) => {
  const ten = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) { ten.push({ name: 'P' + i, watch: 'emery', values: {} }); }
  const full = page(t, { userData: { presets: ten } });
  assert.equal(full.html().indexOf('data-action="presetSave"'), -1);
  assert.ok(full.html().indexOf('<div class="prs-note">You have 10 presets, the most there can be. To save or add '
    + 'another, delete one first.</div>') !== -1);
  assert.ok(full.html().indexOf('data-action="presetsAll"') !== -1, 'All presets stays');
  openWindow(full);
  assert.equal(full.win().indexOf('data-action="presetSave"'), -1);
  assert.equal(full.win().indexOf('data-action="presetImport"'), -1);
  assert.ok(full.win().indexOf('You have 10 presets, the most there can be.') !== -1);
  // Room for less than the look: one preset from a text fills the room but for half of what the
  // look costs ('€' costs the URL nine).
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const cost = presets.sizeOf(look.makePreset(schema, stored, env, '', ''));
  const fill = Math.ceil((presets.ROOM - cost / 2 - presets.sizeOf({ values: { radarNoRainText: '' } })) / 9);
  const big = { name: 'Big', watch: 'emery', values: { radarNoRainText: '€'.repeat(fill) } };
  assert.ok(presets.usedRoom([big]) <= presets.ROOM, 'premise: it fits');
  assert.ok(presets.ROOM - presets.usedRoom([big]) < cost, 'premise: room for less than the look');
  const h = page(t, { cfg: stored, userData: { presets: [big] } });
  assert.equal(h.html().indexOf('data-action="presetSave"'), -1, 'no New preset that would fail');
  assert.match(h.html(), /There(&#39;|')s no room to save how the watch looks as a preset\. To make room, delete a preset\./);
  openWindow(h);
  assert.equal(h.win().indexOf('data-action="presetSave"'), -1);
  assert.ok(h.win().indexOf('data-action="presetImport"') !== -1, 'a smaller text may still fit');
  h.tapAction('presetDelete', 0, 'modal');
  assert.ok(h.win().indexOf('0 of 10 presets') !== -1, 'room again: New preset is back');
  assert.ok(h.win().indexOf('data-action="presetSave"') !== -1);
  assert.equal(h.html().indexOf('no room to save'), -1, 'in the switcher too');
});

test('the window lists the preset on first, marked On, then the rest in the list\'s order', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light', timeFont: 'bitham' } });
  openWindow(h);
  assert.ok(h.win().indexOf('A preset saves how the watch looks: its screens, graphs, status bars, and colors. '
    + 'It leaves out how the watch behaves and your own settings, such as your location, API keys, and goals.') !== -1);
  assert.deepEqual(rows(h).map((r) => [r.name, r.on, r.line]),
    [['Daylight', true, 'Pebble Time'], ['Rain focus', false, 'Pebble Time 2 · 2 screens']],
    'a preset of a built-in layout: the watch alone');
  assert.ok(h.win().indexOf('2 of 10 presets') !== -1);
  assert.ok(h.win().indexOf('aria-label="Apply Rain focus"') !== -1 && h.win().indexOf('aria-label="Copy Daylight"') !== -1);
  h.tapAction('presetApply', 0, 'modal');
  assert.equal(h.win().indexOf('presetsAll'), -1, 'Apply closes the window');
  assert.deepEqual(switcher(h), { name: 'Rain focus', sub: '', dots: '●○', said: 'Rain focus, preset 1 of 2' },
    'on the page, and no Your settings: the look it left was a preset');
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Rain focus', 'Daylight'], 'the one on now first');
  const more = page(t, { userData: { presets: [{ name: 'Flicks', watch: 'emery', values: { theme: 'light' } },
    { name: 'Classic', watch: 'aplite', values: { layoutPreset: 'custom' } }, { name: 'Anywhere', watch: '', values: { timeFont: 'bitham' } }] } });
  openWindow(more);
  assert.deepEqual(rows(more).map((r) => [r.name, r.line, r.apply]),
    [['Your settings', 'Not saved as a preset', false], ['Flicks', 'Pebble Time 2', true],
      ['Classic', 'Pebble Classic', true], ['Anywhere', '', true]],
    'none on: Your settings first; a built-in layout\'s flicks follow other settings, the Classic\'s are its layout\'s');
  assert.ok(more.win().indexOf('data-action="presetSave" data-action-arg="yours"') !== -1,
    'Your settings offer New preset, and nothing else');
});

test('a tap on a row\'s pictures applies it too; the window\'s × keeps what was changed in it, and it has no Done', (t) => {
  const h = page(t);
  openWindow(h);
  assert.match(h.win(), /<div class="pr-pics" data-action="presetApply" data-action-arg="1" data-pr-pics="pr\d+" aria-hidden="true">/,
    'Daylight\'s pictures apply it (Apply says the same to a screen reader)');
  assert.ok(h.win().indexOf('<button type="button" class="dlg-x" data-dlg-back aria-label="Close">&#215;</button>') !== -1);
  assert.equal(h.win().indexOf('data-dlg-done'), -1, 'no Done');
  assert.equal(h.win().indexOf('data-dlg-close'), -1, 'no × that puts the settings back');
  h.tapAction('presetRename', 1, 'modal');
  type(h, 'name', 'Bright');
  h.tapAction('presetNameOk', null, 'modal');
  h.backDialog();
  assert.equal(h.win().indexOf('presetsAll'), -1, '× closes the window');
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Your settings', 'Rain focus', 'Bright'], 'the rename kept');
});

test('a Delete\'s Undo goes with the window', (t) => {
  const h = page(t);
  openWindow(h);
  h.tapAction('presetDelete', 1, 'modal');
  assert.ok(h.win().indexOf('data-action="presetUndo"') !== -1, 'the Undo');
  h.backDialog();
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Your settings', 'Rain focus']);
  assert.equal(h.win().indexOf('data-action="presetUndo"'), -1, 'no Undo of a Delete from before');
});

test('a preset of the page\'s own look reads on, five graphs and all, in whatever order their text holds them', (t) => {
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const list = [look.makePreset(schema, stored, env, 'Heavy', '3.7.0')];
  const h = page(t, { cfg: stored, userData: { presets: list } });
  assert.deepEqual(switcher(h), { name: 'Heavy', sub: '', dots: '●', said: '' });
  // The graphs as settings stored before may hold them: the same, each object's keys the other way round.
  const turned = (v) => (Array.isArray(v) ? v.map(turned) : v && typeof v === 'object'
    ? Object.keys(v).reverse().reduce((o, k) => { o[k] = turned(v[k]); return o; }, {}) : v);
  const older = Object.assign({}, stored, { graphStyles: JSON.stringify(turned(JSON.parse(stored.graphStyles))) });
  assert.notEqual(older.graphStyles, stored.graphStyles, 'premise: another text');
  assert.equal(switcher(page(t, { cfg: older, userData: { presets: list } })).name, 'Heavy');
});

test('the window draws each row\'s screens as the editor does, named by their place: the first rows at once, a row a frame after', (t) => {
  const h = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET,
    { id: 'test-calm', text: presets.toText({ name: 'Calm test', watch: 'basalt', values: { theme: 'light' } }) },
    { id: 'test-three', text: presets.toText({ name: 'Three', watch: 'emery', values: { layoutPreset: 'custom',
      viewCount: '3', viewBody1: 'radar', viewBody2: 'forecast' } }) }] });
  openWindow(h);
  const blank = ['&#160;'];
  assert.deepEqual(rows(h).map((r) => [r.name, r.caps]),
    [['Your settings', ['Default']], ['Rain test', ['Default', 'Flick 1']], ['Calm test', blank], ['Three', blank]],
    'the rows after the first two hold a place for theirs');
  h.fill();
  assert.deepEqual(rows(h).map((r) => [r.name, r.caps]),
    [['Your settings', ['Default']], ['Rain test', ['Default', 'Flick 1']], ['Calm test', ['Default']],
      ['Three', ['Default', 'Flick 1', 'Flick 2']]], 'up to 3 a row');
  h.backDialog();
  openWindow(h);
  assert.equal(h.win().indexOf('&#160;</span>'), -1, 'open again: every picture at once');
  assert.equal((h.win().match(/class="pr-pic"/g) || []).length, 7);
  // The Classic draws the screens its watch runs, as the watch above does.
  const classic = page(t, { platform: 'aplite', userData: { presets: null }, apps: [TEST_APP_PRESET] });
  openWindow(classic);
  classic.fill();
  assert.deepEqual(rows(classic).map((r) => [r.name, r.caps.length]), [['Your settings', 1], ['Rain test', 1]]);
});

test('the window\'s first render, on the heaviest list of presets there can be', (t) => {
  // 10 presets of the heavy look (test/helpers/heavy-look.js): three screens of their own and five
  // graphs each, every one a preset of its own.
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const list = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) {
    list.push(look.makePreset(schema, Object.assign({}, stored, { radarNoRainText: 'Dry ' + i,
      theme: i % 2 ? 'dark' : 'light' }), env, 'Heavy ' + i, '3.7.0'));
  }
  assert.ok(presets.usedRoom(list) <= presets.ROOM, 'premise: the list keeps them all');
  const h = page(t, { cfg: stored, userData: { presets: list } });
  const ms = (fn) => { const t0 = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t0) / 1e6; };
  const first = ms(() => openWindow(h));
  assert.equal(rows(h).length, presets.MAX_PRESETS + 1, 'Your settings and every preset');
  const rest = ms(() => h.fill());
  assert.equal((h.win().match(/<span class="pr-cap">Flick 2<\/span>/g) || []).length, presets.MAX_PRESETS + 1,
    'three screens a row');
  h.backDialog();
  const again = ms(() => openWindow(h));
  h.backDialog();
  const arrow = ms(() => h.tapAction('presetNext'));
  t.diagnostic('the window opens in ' + first.toFixed(1) + ' ms (its first 2 rows drawn), the other '
    + (presets.MAX_PRESETS - 1) + ' rows draw in ' + rest.toFixed(1) + ' ms, a frame apart; it opens again in '
    + again.toFixed(1) + ' ms; an arrow takes ' + arrow.toFixed(1) + ' ms');
  // Generous bounds, for a slow runner: what Node takes here is a tenth of them.
  assert.ok(first < 1000, 'opens in ' + first + ' ms');
  assert.ok(again < first, 'the pictures kept');
});

test('the window draws a preset from the Apply its on check worked out, and the switcher sizes a list once', (t) => {
  const h = page(t);
  const applies = t.mock.method(h.window.SavedPresetsLook, 'applyPlan');
  const sized = t.mock.method(h.window.SavedPresets, 'usedRoom');
  openWindow(h);
  h.fill();
  assert.deepEqual(namesIn(h), ['Your settings', 'Rain focus', 'Daylight'], 'premise: no preset on');
  assert.equal(applies.mock.callCount(), 0, 'the on check worked out both as the page opened');
  h.backDialog();
  h.tapAction('presetNext');
  h.tapAction('presetNext');
  assert.equal(sized.mock.callCount(), 0, 'a look of its own each, beside the same list');
  h.tapAction('presetSave', 'switcher');
  h.tapAction('presetNameOk');
  assert.equal(switcher(h).name, 'Preset 3', 'premise: saved');
  assert.equal(sized.mock.callCount(), 1, 'the list with the new preset, once');
});

test('a list with nothing stored starts with the app\'s presets; a stored list, even an empty one, doesn\'t', async (t) => {
  const fresh = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] });
  openWindow(fresh);
  assert.deepEqual(namesIn(fresh), ['Your settings', 'Rain test']);
  assert.deepEqual(rows(fresh)[1].line, 'Pebble Time 2 · 2 screens', 'shown as any preset');
  assert.ok(fresh.win().indexOf('1 of 10 presets') !== -1, 'counted as any preset');
  assert.equal('presets' in await fresh.save(), false, 'a Save that didn\'t touch the list stores none');
  const emptied = page(t, { userData: { presets: [] }, apps: [TEST_APP_PRESET] });
  openWindow(emptied);
  assert.deepEqual(namesIn(emptied), ['Your settings'], 'emptied');
  const stored = page(t, { apps: [TEST_APP_PRESET] });
  openWindow(stored);
  assert.deepEqual(namesIn(stored), ['Your settings', 'Rain focus', 'Daylight'], 'stored');
});

test('Restore shows in the window\'s header only while one of the app\'s presets is missing', (t) => {
  const all = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] });
  openWindow(all);
  assert.equal(all.win().indexOf('data-action="presetRestore"'), -1, 'the list starts with them all');
  const none = page(t, { apps: [] });
  openWindow(none);
  assert.equal(none.win().indexOf('data-action="presetRestore"'), -1, 'the app has none');
  const h = page(t, { apps: [TEST_APP_PRESET] });
  assert.equal(h.html().indexOf('data-action="presetRestore"'), -1, 'not in the switcher');
  openWindow(h);
  assert.ok(h.win().indexOf('id="esheet-ttl-presetsAll">Presets</span>' + RESTORE) !== -1, 'beside the title');
});

test('Restore puts back a deleted preset of the app\'s, at its place, with an Undo, until Save', async (t) => {
  const h = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] });
  h.tapAction('presetSave', 'switcher');
  h.tapAction('presetNameOk');
  openWindow(h);
  h.tapAction('presetDelete', 0, 'modal');
  assert.deepEqual(namesIn(h), ['Preset 2']);
  assert.ok(h.win().indexOf(RESTORE) !== -1, 'Restore shows once it is gone');
  h.tapAction('presetRestore', null, 'modal');
  assert.deepEqual(namesIn(h), ['Preset 2', 'Rain test'], 'back in the list, after the one on');
  assert.ok(h.win().indexOf('Rain test restored.') !== -1);
  assert.equal(h.win().indexOf(RESTORE), -1, 'nothing left to restore');
  h.tapAction('presetUndo', null, 'modal');
  assert.deepEqual(namesIn(h), ['Preset 2'], 'Undo takes it out again');
  h.tapAction('presetRestore', null, 'modal');
  const blob = await h.save();
  assert.deepEqual(blob.presets.map((p) => [p.id, p.name]), [['test-rain', 'Rain test'], ['', 'Preset 2']], 'at its place');
  assert.equal(blob.presets[0].values.viewLower0, 'radar', 'whole');
});

test('a renamed preset of the app\'s still counts: Restore adds nothing', async (t) => {
  const h = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] });
  openWindow(h);
  h.tapAction('presetRename', 0, 'modal');
  assert.equal(rows(h)[1].name, null, 'its name field in its name\'s place');
  type(h, 'name', 'My rain');
  h.tapAction('presetNameOk', null, 'modal');
  assert.deepEqual(namesIn(h), ['Your settings', 'My rain']);
  assert.equal(h.win().indexOf(RESTORE), -1, 'no Restore');
  h.tapAction('presetRestore', null, 'modal');
  assert.deepEqual(namesIn(h), ['Your settings', 'My rain'], 'Restore adds nothing');
  const blob = await h.save();
  assert.deepEqual(blob.presets.map((p) => [p.id, p.name]), [['test-rain', 'My rain']], 'its id goes with it');
});

test('one of the app\'s deleted during the visit comes back as the page opened it, under the app\'s name', async (t) => {
  // Renamed at an earlier visit, and stored from an earlier text of the app's: the phone hands the
  // page the app's copy as it is now, and the page keeps the copy it opened with.
  const app = handOver([TEST_APP_PRESET], null).presets[0];
  const mine = Object.assign({}, app, { name: 'My rain', values: Object.assign({}, app.values, { timeFont: 'leco' }) });
  assert.deepEqual(handOver([TEST_APP_PRESET], [mine]).appPresets, [app], 'premise: the app\'s copy, whole');
  const h = page(t, { userData: { presets: [mine] }, apps: [TEST_APP_PRESET] });
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Your settings', 'My rain']);
  h.tapAction('presetDelete', 0, 'modal');
  assert.ok(h.win().indexOf(RESTORE) !== -1, 'Restore shows once it is gone');
  h.tapAction('presetRestore', null, 'modal');
  assert.ok(h.win().indexOf('Rain test restored.') !== -1, 'under the app\'s name');
  const blob = await h.save();
  assert.deepEqual(blob.presets, [Object.assign({}, mine, { name: 'Rain test' })], 'the copy the page opened with');
});

test('Restore with no room for a preset says which, and how to make room', (t) => {
  const ten = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) { ten.push({ name: 'P' + i, watch: 'emery', values: { theme: 'light' } }); }
  const h = page(t, { userData: { presets: ten }, apps: [TEST_APP_PRESET] });
  openWindow(h);
  assert.ok(h.win().indexOf(RESTORE) !== -1, 'it shows: one is missing');
  h.tapAction('presetRestore', null, 'modal');
  assert.equal(rows(h).length, presets.MAX_PRESETS + 1, 'nothing added');
  assert.match(h.win(), /There(&#39;|')s no room to restore Rain test\. To make room, delete a preset, and then tap Restore\./);
  h.tapAction('presetDelete', 9, 'modal');
  assert.equal(h.win().indexOf('no room to restore'), -1, 'gone with the next tap');
  h.tapAction('presetRestore', null, 'modal');
  assert.deepEqual(namesIn(h).slice(0, 3), ['Your settings', 'Rain test', 'P0'], 'now it fits');
  // Room for one of two: the first goes back, the window names the other, and Undo forgets both.
  const calm = { id: 'test-calm', text: presets.toText({ name: 'Calm test', watch: 'basalt', values: { theme: 'light' } }) };
  const two = page(t, { userData: { presets: ten.slice(1) }, apps: [TEST_APP_PRESET, calm] });
  openWindow(two);
  two.tapAction('presetRestore', null, 'modal');
  assert.deepEqual(namesIn(two).slice(0, 3), ['Your settings', 'Rain test', 'P1']);
  assert.ok(two.win().indexOf('Rain test restored.') !== -1);
  assert.match(two.win(), /There(&#39;|')s no room to restore Calm test\./);
  two.tapAction('presetUndo', null, 'modal');
  assert.equal(rows(two).length, presets.MAX_PRESETS);
  assert.equal(two.win().indexOf('no room to restore'), -1, 'Undo takes the note too');
});

test('New preset keeps the page\'s look under a name, from the window too, and Save hands the list to the phone', async (t) => {
  const h = page(t);
  h.S.theme = 'light';
  h.S.owmApiKey = 'OWM_SECRET';
  h.ctx.render();
  openWindow(h);
  h.tapAction('presetSave', 'window', 'modal');
  assert.ok(h.win().indexOf('placeholder="Preset 3"') !== -1, 'the name field, on the next free name');
  assert.equal(h.win().indexOf('data-action="presetImport"'), -1, 'in the top\'s place');
  type(h, 'name', '  Night\n owl ');
  h.tapAction('presetNameOk', null, 'modal');
  assert.deepEqual(rows(h).map((r) => [r.name, r.on]), [['Night owl', true], ['Rain focus', false], ['Daylight', false]]);
  const blob = await h.save();
  assert.equal(blob.presets.length, 3);
  assert.equal(blob.presets[2].name, 'Night owl');
  assert.equal(blob.presets[2].watch, 'emery');
  assert.equal(blob.presets[2].version, '3.6.0');
  assert.equal(blob.presets[2].values.theme, 'light');
  assert.equal(JSON.stringify(blob.presets).indexOf('OWM_SECRET'), -1, 'no API key in a preset');
});

/**
 * Enter in one of the presets' fields, as the document hears it: the field sits beside its OK
 * (ui.js renameField), whose click the engine takes as a tap on it in the host it is in.
 * @param {Object} h The harness. @param {string} field data-preset-field. @param {string} host 'scroll' or 'modal'.
 * @returns {boolean} Whether the page kept the key from the field (preventDefault).
 */
function pressEnter(h, field, host) {
  const ok = { click: () => h.tapAction('presetNameOk', undefined, host) };
  const target = { getAttribute: (n) => (n === 'data-preset-field' ? field : null),
    parentNode: { querySelector: (sel) => (sel === '[data-action="presetNameOk"]' ? ok : null) } };
  let kept = false;
  h.docDispatch('keydown', { key: 'Enter', target: target, preventDefault: () => { kept = true; } });
  return kept;
}

test('Enter in the name field is OK: in the switcher, in the window, and as a preset is renamed', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' } });
  h.tapAction('presetSave', 'switcher');
  type(h, 'name', 'Day');
  assert.equal(pressEnter(h, 'name', 'scroll'), true);
  assert.equal(switcher(h).name, 'Day', 'saved, the one on');
  openWindow(h);
  h.tapAction('presetRename', 0, 'modal');
  type(h, 'name', 'Rain');
  assert.equal(pressEnter(h, 'name', 'modal'), true);
  assert.deepEqual(namesIn(h), ['Day', 'Rain', 'Daylight']);
  h.tapAction('presetImport', null, 'modal');
  assert.equal(pressEnter(h, 'text', 'modal'), false, 'Enter in the import box is a line break');
  assert.ok(h.win().indexOf('data-preset-field="text"') !== -1, 'the box stays open');
});

test('a preset saved on settings saved on an earlier day holds no countdown date', async (t) => {
  // Each slot's Countdown date starts on the day the page opens (its default), and a Save stores
  // it: settings saved on an earlier day hold that day in every slot.
  const fresh = await page(t, { userData: { presets: [] } }).save();
  COUNTDOWN_DATES.forEach((k) => assert.match(String(fresh[k]), /^\d{4}-\d{2}-\d{2}$/, k + ' is stored'));
  const earlier = Object.assign({}, fresh);
  COUNTDOWN_DATES.forEach((k) => { earlier[k] = '2026-01-01'; });
  const h = page(t, { cfg: earlier, userData: { presets: [] } });
  h.tapAction('presetSave', 'switcher');
  h.tapAction('presetNameOk');
  const blob = await h.save();
  assert.equal(blob.presets.length, 1);
  assert.deepEqual(Object.keys(blob.presets[0].values).filter((k) => COUNTDOWN_DATES.indexOf(k) !== -1), [],
    'no slot\'s date: it is the day of the user\'s own event');
  assert.equal(blob.statusTopLeftCountdown, '2026-01-01', 'the settings keep theirs');
});

test('Apply of a preset that holds countdown dates leaves the user\'s own', async (t) => {
  const older = { name: 'Older', watch: 'emery', version: '3.7.0', build: 'dev',
    values: { theme: 'light', statusTopLeftCountdown: '2027-05-01' } };
  const h = page(t, { cfg: { provider: 'dwd', statusTopLeftCountdown: '2026-12-24' }, userData: { presets: [older] } });
  h.tapAction('presetNext');
  assert.equal(h.S.theme, 'light');
  assert.equal(h.S.statusTopLeftCountdown, '2026-12-24');
  assert.equal((await h.save()).statusTopLeftCountdown, '2026-12-24');
});

test('a Save that didn\'t touch the list hands the phone none, so the stored list stays', async (t) => {
  const h = page(t);
  h.tapAction('presetNext');
  const blob = await h.save();
  assert.equal('presets' in blob, false, 'an arrow doesn\'t change the list');
  assert.equal(blob.radarColor, 'white', 'the look it put on the page');
});

test('Apply puts a preset\'s look on the page until Save; nothing else changes', async (t) => {
  const h = page(t, { cfg: { provider: 'dwd', location: '52.52,13.40', owmApiKey: 'OWM_SECRET', theme: 'light' } });
  // The new-features card's Got it, tapped at this visit: the page's load would put it back, an Apply doesn't.
  h.S.featureTipsAck = true;
  openWindow(h);
  h.tapAction('presetApply', 0, 'modal');
  assert.equal(h.S.featureTipsAck, true, 'what the visit answered stays');
  assert.equal(h.S.viewBody1, 'radar');
  assert.equal(h.S.radarColor, 'white');
  assert.equal(h.S.theme, 'dark', 'the theme the preset left out is back at its default');
  assert.equal(h.S.provider, 'dwd');
  assert.equal(h.S.location, '52.52,13.40');
  openWindow(h);
  h.tapAction('presetApply', 1, 'modal');
  const blob = await h.save();
  assert.equal(blob.theme, 'light');
  assert.equal(blob.timeFont, 'bitham');
  assert.equal(blob.owmApiKey, 'OWM_SECRET', 'the key stays as it was');
  assert.equal('presets' in blob, false, 'Apply doesn\'t change the list');
});

test('an Apply that fails on the way leaves the page\'s settings as they were', (t) => {
  const h = page(t);
  const opened = h.stored();
  h.window.ScreensPage.applyModes = () => { throw new Error('the modes failed'); };
  assert.throws(() => h.tapAction('presetNext'), /the modes failed/);
  assert.deepEqual(h.stored(), opened, 'nothing half-applied');
});

test('an arrow takes a deleted screen\'s Undo with it: a tap on that Undo then writes back nothing', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', radarMode: 'graph', healthMode: 'all' } });
  h.tapAction('deleteScreen', 1);
  assert.ok(h.html().indexOf('data-action="undoDeleteScreen"') !== -1, 'the screen\'s Undo shows');
  h.tapAction('presetNext');
  const applied = h.stored();
  assert.equal(h.html().indexOf('data-action="undoDeleteScreen"'), -1, 'the arrow takes it');
  h.tapAction('undoDeleteScreen');
  assert.deepEqual(h.stored(), applied, 'an Undo tapped anyway changes nothing');
});

test('Revert puts back the look the arrows changed, and the arrows come back to Your settings after it', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' } });
  const opened = h.stored();
  h.tapAction('presetNext');
  h.tapAction('presetNext');
  h.revert();
  assert.deepEqual(h.stored(), opened, 'every setting back');
  assert.equal(switcher(h).dots, '◆○○', 'Your settings');
  h.tapAction('presetNext');
  h.tapAction('presetPrev');
  assert.deepEqual(h.stored(), opened, 'and back to them');
});

test('Copy hands the preset\'s text to the clipboard and shows it in a box to select', (t) => {
  const h = page(t);
  const copied = [];
  h.window.PConf.copyText = (text) => { copied.push(text); };
  openWindow(h);
  h.tapAction('presetCopy', 1, 'modal');
  assert.deepEqual(copied, [presets.toText(SAVED[1])]);
  const html = h.win();
  assert.ok(html.indexOf('<textarea class="pr-box" readonly') !== -1);
  assert.ok(html.indexOf('WarnWeather preset, format 1, v3.6.0 dev, watch basalt') !== -1);
  assert.ok(html.indexOf('The preset is copied. To share it, paste it where you want it.') !== -1);
  h.tapAction('presetCopyClose', null, 'modal');
  assert.equal(h.win().indexOf('readonly'), -1);
});

test('Delete takes a preset off the list, with an Undo where its row was', async (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light', timeFont: 'bitham' } });
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Daylight', 'Rain focus']);
  h.tapAction('presetDelete', 1, 'modal');
  assert.deepEqual(namesIn(h), ['Your settings', 'Rain focus'], 'Daylight was on: the look is no preset now');
  assert.ok(h.win().indexOf('Daylight deleted.') < h.win().indexOf('role="listitem"'), 'its Undo in its row\'s place');
  assert.equal(switcher(h).name, 'Your settings');
  h.tapAction('presetUndo', null, 'modal');
  assert.deepEqual(namesIn(h), ['Daylight', 'Rain focus']);
  h.tapAction('presetDelete', 0, 'modal');
  assert.ok(h.win().indexOf('Rain focus deleted.') > h.win().indexOf('>Daylight<'), 'under the row above it');
  const blob = await h.save();
  assert.deepEqual(blob.presets.map((p) => p.name), ['Daylight']);
});

test('Import adds a pasted preset, and says why it can\'t where it can\'t', async (t) => {
  const h = page(t);
  openWindow(h);
  h.tapAction('presetImport', null, 'modal');
  assert.ok(h.win().indexOf('Paste the text of a preset that you copied, and then tap Add.') !== -1);
  type(h, 'text', 'WarnWeather preset, format 1\n{"name": "Broken"');
  h.tapAction('presetImportAdd', null, 'modal');
  assert.match(h.win(), /WarnWeather couldn(&#39;|')t read this preset\. Copy the whole text of the preset, including its first line, and paste it again\./);
  type(h, 'text', '{"format": 2, "values": {}}');
  h.tapAction('presetImportAdd', null, 'modal');
  assert.match(h.win(), /This preset is from a newer version of WarnWeather/);
  type(h, 'text', 'From a friend:\n' + presets.toText({ name: 'Daylight', watch: 'basalt', version: '3.6.0', build: 'dev',
    values: { theme: 'light', owmApiKey: 'THEIR_KEY', location: '48.1,11.5', provider: 'owm' } }));
  h.tapAction('presetImportAdd', null, 'modal');
  assert.ok(h.win().indexOf('3 of 10 presets') !== -1, 'the box closes, the count grows');
  const blob = await h.save();
  assert.deepEqual(blob.presets.map((p) => p.name), ['Rain focus', 'Daylight', 'Daylight 2'], 'a name no other has');
  assert.deepEqual(blob.presets[2].values, { theme: 'light' }, 'only the look, nothing private');
});

test('an error the page has no words for fails loudly, not as a box that says nothing', (t) => {
  const h = page(t);
  h.window.SavedPresetsLook.fromText = () => ({ preset: null, error: 'bogus' });
  openWindow(h);
  h.tapAction('presetImport', null, 'modal');
  type(h, 'text', 'WarnWeather preset, format 1\n{"format": 1, "values": {}}');
  assert.throws(() => h.tapAction('presetImportAdd', null, 'modal'), /no words for the error bogus/);
});

test('a hostile name the phone hands over is escaped in the switcher and the window', (t) => {
  // The phone cleans the stored list as it reads it (test/settings/adapter/saved-presets-store.test.js): a
  // name is any text.
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' }, userData: { presets: [{ name: '<img src=x onerror=alert(1)>',
    watch: 'emery', values: { theme: 'light' } }] } });
  assert.equal(h.html().indexOf('<img src=x'), -1, 'the name is escaped');
  assert.ok(h.html().indexOf('<div class="prs-name">&lt;img src=x onerror=alert(1)&gt;</div>') !== -1, 'it is on');
  openWindow(h);
  assert.equal(h.win().indexOf('<img src=x'), -1);
  assert.ok(h.win().indexOf('&lt;img src=x onerror=alert(1)&gt;') !== -1);
  assert.ok(h.win().indexOf('1 of 10 presets') !== -1);
});

// ── Heavy presets ──────────────────────────────────────────────────────────────
// A look with five graphs (test/helpers/heavy-look.js): the page stores each graph whole. A preset
// saved before held that store's text, so 4 of them filled the list's room while the list said
// "4 of 10 presets"; a preset now holds each graph's values off their default (saved-presets-look.js).

test('4 heavy presets saved before leave room for 6 more: the 10th saves, and then the switcher says the list is full', async (t) => {
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const lean = look.makePreset(schema, stored, env, '', '3.7.0');
  // As the phone stored them before: the graphs' JSON text, every value of each.
  const old = ['One', 'Two', 'Three', 'Four'].map((name) => Object.assign({}, lean, { name: name,
    values: Object.assign({}, lean.values, { graphStyles: stored.graphStyles }) }));
  const h = page(t, { cfg: stored, userData: { presets: old } });
  assert.deepEqual([switcher(h).name, switcher(h).dots], ['One', '●○○○'], 'the look the page opened on is theirs');
  openWindow(h);
  assert.deepEqual(namesIn(h), ['One', 'Two', 'Three', 'Four'], 'the phone hands over every one');
  assert.ok(h.win().indexOf('4 of 10 presets') !== -1);
  const copied = [];
  h.window.PConf.copyText = (text) => { copied.push(text); };
  h.tapAction('presetCopy', 0, 'modal');
  h.tapAction('presetCopyClose', null, 'modal');
  assert.deepEqual(copied, [presets.toText(Object.assign({}, lean, { name: 'One' }))],
    'Copy of one saved before gives the text a preset saved now would');
  h.backDialog();
  for (let n = 5; n <= presets.MAX_PRESETS; n += 1) {
    h.tapAction('presetSave', 'switcher');
    h.tapAction('presetNameOk');
    assert.equal(switcher(h).dots.length, n, 'preset ' + n + ' saved');
    assert.equal(h.html().indexOf('no room'), -1, 'preset ' + n + ': no word of room');
  }
  assert.ok(h.html().indexOf('You have 10 presets, the most there can be. To save or add another, delete one first.')
    !== -1, 'the switcher says the list is full');
  const blob = await h.save();
  assert.equal(blob.presets.length, presets.MAX_PRESETS);
  assert.ok(presets.usedRoom(presets.cleanList(blob.presets)) <= presets.ROOM, 'the phone keeps them all');
  // Apply of one saved before and of the last, on a page of another look: the graphs as the page stored them.
  const other = page(t, { userData: { presets: blob.presets } });
  assert.notEqual(other.stored().graphStyles, h.stored().graphStyles, 'premise: another look');
  [0, presets.MAX_PRESETS - 1].forEach((i) => {
    other.tapAction('presetApply', 1);
    other.tapAction('presetApply', i);
    assert.equal(other.stored().graphStyles, h.stored().graphStyles, blob.presets[i].name + ': the graphs as they were');
  });
});

// ── A colour re-tuned since the preset was saved ───────────────────────────────
// A preset saved before 3.7.0 holds Chance of rain's old dark built-ins (test/helpers/precip-presets.js);
// the stored settings moved off them at boot (settings/domain/migrations/precip-colors.js).

test('Apply and Import of a preset saved before 3.7.0 put the new dark Chance of rain colours on the page, in every graph', async (t) => {
  const expected = Object.assign({}, NEW_PRECIP, PICKED);
  const old = rainPreset('3.6.1', 'emery');
  const h = page(t, { userData: { presets: [old] } });
  h.tapAction('presetNext');
  assert.deepEqual(darkPrecipOf(h.S), expected, 'Apply: the flat keys; the picked night stays');
  assert.deepEqual(graphsOf(h.S), [expected, expected], 'Apply: graph 2 and the template graph');
  openWindow(h);
  h.tapAction('presetImport', null, 'modal');
  type(h, 'text', presets.toText(old));
  h.tapAction('presetImportAdd', null, 'modal');
  const blob = await h.save();
  assert.deepEqual(darkPrecipOf(blob), expected, 'Save hands the phone the new colours');
  assert.deepEqual(graphsOf(blob), [expected, expected]);
  assert.deepEqual(blob.presets.map((p) => p.name), ['Rain', 'Rain 2']);
  assert.deepEqual(darkPrecipOf(blob.presets[1].values), expected, 'Import: the flat keys');
  // A preset holds each graph's values off their default: the graphs as Apply sets them.
  assert.deepEqual(graphsOf(h.window.SavedPresetsLook.givenValues(h.ctx.schema, blob.presets[1], h.ctx.ENV)),
    [expected, expected], 'Import: graph 2 and the template graph');
  assert.deepEqual(darkPrecipOf(blob.presets[0].values), Object.assign({}, OLD_PRECIP, PICKED),
    'the stored preset stays as it was saved: Apply takes it anew each time');
});

test('the app\'s presets take the same re-tune as they are applied', (t) => {
  const expected = Object.assign({}, NEW_PRECIP, PICKED);
  const h = page(t, { userData: { presets: null }, apps: [{ id: 'old-rain', text: presets.toText(rainPreset('3.6.1', 'emery')) }] });
  h.tapAction('presetNext');
  assert.deepEqual(darkPrecipOf(h.S), expected, 'the flat keys');
  assert.deepEqual(graphsOf(h.S), [expected, expected], 'graph 2 and the template graph');
});
