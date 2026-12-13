// test/page/settings/saved-presets-page.test.js
// The presets (page/settings/saved-presets-page.js) on the real generated page, on every watch: the
// switcher under the watch (its arrows, its dots or past DOTS_MAX its words, Your settings and New
// preset with the room it counts, and the height it and the watch keep as the arrows step), the list
// (Apply, rename, Restore and their Undo in the window), the app's presets a list with nothing stored
// starts with, and what Save then hands the phone, packed. The All presets window's rows, pictures, Copy, Delete and Import are
// test/page/settings/saved-presets-window.test.js's; which preset is on
// saved-presets-on.test.js's. What a preset holds and what Apply and Import make of the settings is
// test/page/settings/saved-presets-look.test.js's; the text and the stored list
// test/settings/domain/saved-presets.test.js's, the app's presets and Restore's rules
// test/settings/domain/app-presets.test.js's; the phone's side test/shell/index-presets.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { APP_FILES } = require('../../../scripts/build-config-page.js');
const { TEST_APP_PRESET, handOver, listLeaving } = require('../../helpers/app-presets.js');
const { page, type, switcher, openWindow, rows, namesIn, RESTORE, savedList } = require('../../helpers/presets-page.js');
const { unescHtml } = require('../../helpers/page-harness.js');
const { rulesAt, declOf } = require('../../helpers/css-rules.js');
const { OLD_PRECIP, NEW_PRECIP, PICKED, darkPrecipOf, rainPreset, graphsOf } = require('../../helpers/precip-presets.js');
const { heavySettings } = require('../../helpers/heavy-look.js');
const GS = require('../../../src/pkjs/forecast-graphs/domain/graph-styles.js');

const COUNTDOWN_DATES = catalog.everySlotKey().map(catalog.countdownKey);

test('the page loads the presets\' files after the modules they read', () => {
  // APP_FILES holds absolute paths.
  const at = (f) => APP_FILES.findIndex((p) => p.endsWith('/' + f));
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/settings/domain/saved-presets.js',
    'src/pkjs/config-ui/lib/platform.js',
    'src/pkjs/settings/domain/migrations/precip-colors.js', 'src/pkjs/settings/domain/migrations/saved-presets.js',
    'src/pkjs/page/settings/saved-presets-look.js', 'src/pkjs/page/settings/saved-presets-on.js',
    'src/pkjs/page/settings/saved-presets-window.js', 'src/pkjs/page/settings/saved-presets-page.js']
    .forEach((f) => assert.ok(at(f) !== -1, f + ' is on the page'));
  // The app's presets stay on the phone, which hands the page those it needs (userData).
  assert.equal(at('src/pkjs/settings/domain/app-presets.js'), -1, 'the app\'s presets\' texts are not on the page');
  // The packer the list comes in and leaves in, and the room counts it by (lib/text-pack.js), before
  // its reader; how the phone writes the page's script stays there (config-ui/index.js).
  assert.ok(at('src/pkjs/lib/text-pack.js') !== -1
    && at('src/pkjs/lib/text-pack.js') < at('src/pkjs/settings/domain/saved-presets.js'), 'the packer, before its reader');
  ['src/pkjs/lib/script-literal.js', 'src/pkjs/config-ui/lib/inline-script.js']
    .forEach((f) => assert.equal(at(f), -1, f + ' stays on the phone'));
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
  // Which preset is on: what a preset holds, and the screens it leaves.
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/settings/domain/saved-presets.js',
    'src/pkjs/page/settings/saved-presets-look.js', 'src/pkjs/layout/domain/view-cycle.js']
    .forEach((f) => assert.ok(at(f) < at('src/pkjs/page/settings/saved-presets-on.js'), f + ' before saved-presets-on.js'));
  // The window's: the screens, their names and their pictures' frame.
  ['src/pkjs/settings/domain/saved-presets.js', 'src/pkjs/layout/domain/view-cycle.js',
    'src/pkjs/layout/domain/screens.js', 'src/pkjs/page/layout/screen-frame.js', 'src/pkjs/page/layout/screens-page.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/page/settings/saved-presets-window.js'),
      f + ' before saved-presets-window.js'));
  // The switcher's: what a preset holds, which is on, the window, the screens' page, and the watch
  // pinned over it (the room it keeps for the switcher's stops).
  ['src/pkjs/page/settings/saved-presets-look.js', 'src/pkjs/page/settings/saved-presets-on.js',
    'src/pkjs/page/settings/saved-presets-window.js', 'src/pkjs/page/layout/screens-page.js',
    'src/pkjs/page/layout/preview-watch.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/page/settings/saved-presets-page.js'),
      f + ' before saved-presets-page.js'));
});

// ── The presets on the real page ──────────────────────────────────────────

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
      assert.deepEqual(savedList(blob).map((p) => [p.id, p.name, p.watch]),
        [['test-rain', 'Rain test', 'emery'], ['', 'Preset 2', watch]], watch + ': Save hands the list over');
      assert.equal(savedList(blob)[1].values.timeFont, 'bitham', watch + ': the new preset holds the look');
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

test('past DOTS_MAX stops the switcher says where it is in words, in the dots\' place; the arrows still go through every stop',
  (t) => {
    // A list as long as the dots can show, beside Your settings: a dot a stop.
    const named = (n) => Array.from({ length: n }, (_, i) => ({ name: 'P' + (i + 1), watch: 'emery', values: {} }));
    const light = { provider: 'dwd', theme: 'light' };
    const DOTS_MAX = page(t).window.SavedPresetsPage.DOTS_MAX;
    const most = page(t, { cfg: light, userData: { presets: named(DOTS_MAX - 1) } });
    assert.equal(switcher(most).dots, '◆' + '○'.repeat(DOTS_MAX - 1), 'DOTS_MAX stops: a dot each');
    // One stop more: words, as a screen reader hears them, and Your settings' as how many there are.
    const n = presets.MAX_PRESETS;
    const h = page(t, { cfg: light, userData: { presets: named(n) } });
    assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', dots: n + ' presets', said: '' });
    assert.doesNotMatch(h.html(), /<span class="prs-dot/, 'no dots');
    h.tapAction('presetNext');
    assert.deepEqual(switcher(h), { name: 'P1', sub: '', dots: '1 of ' + n, said: 'P1, preset 1 of ' + n });
    assert.ok(h.html().indexOf('<span class="sr-only">Preset 1 of ' + n + '</span>') !== -1, 'the words\' words');
    h.tapAction('presetPrev');
    h.tapAction('presetPrev');
    assert.deepEqual(switcher(h), { name: 'P' + n, sub: '', dots: n + ' of ' + n, said: 'P' + n + ', preset ' + n + ' of ' + n },
      '‹ from Your settings goes round to the last');
    const seen = [];
    for (let i = 0; i <= n; i += 1) {
      h.tapAction('presetNext');
      seen.push(switcher(h).dots);
    }
    assert.deepEqual(seen, [n + ' presets'].concat(named(n).map((p, i) => (i + 1) + ' of ' + n)),
      '› goes through every stop and round');
    assert.equal(seen.length, new Set(seen).size, 'each stop once');
  });

test('with one stop the arrows have nowhere to go', (t) => {
  const h = page(t, { userData: { presets: [] } });
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', dots: '◆', said: '' });
  assert.match(h.html(), /data-action="presetPrev" aria-label="Previous preset" disabled/);
  assert.match(h.html(), /data-action="presetNext" aria-label="Next preset" disabled/);
});

/**
 * What the height over and beside the switcher's arrows follows at a stop: the screens the pinned
 * watch draws and the room it keeps (an empty row of fewer screens, hidden in the row's place:
 * preview-watch.js keepRoom), and what the switcher's head holds (the stop's name, and every other
 * stop's hidden in its place, each with Your settings' line under theirs: saved-presets-page.js
 * switcher).
 * @param {Object} h The harness.
 * @returns {{screens: number, tallest: number, head: string[]}} The screens drawn; the screens of the
 *   pin's tallest row (its own, or the room's: the fewer screens, the taller the row); the head's
 *   names, each with the line under it, sorted.
 */
function heightsAt(h) {
  const html = h.html();
  const pin = html.slice(html.indexOf('class="pin'), html.indexOf('data-sec="presets"'));
  const screens = (pin.match(/class="wpv-v wpv-btn"|class="wpv-v" role="img"/g) || []).length;
  const room = (pin.match(/<div class="wpv-v"><div class="wpv-card">/g) || []).length;
  const head = /<div class="prs-mid">([\s\S]*?)<div class="prs-dots"/.exec(html)[1];
  return { screens: screens, tallest: room && room < screens ? room : screens,
    head: Array.from(head.matchAll(/<div class="prs-(?:name|gn)">([^<]*)<\/div>(?:<div class="prs-(?:sub|gs)">([^<]*)<\/div>)?/g),
      (m) => unescHtml(m[1]) + (m[2] ? ' / ' + unescHtml(m[2]) : '')).sort() };
}

test('the arrows stay where they are through 1, 2 and 3 screens and a name of two lines: what is over and beside them keeps its height',
  (t) => {
    // The owner, 13 Dec: "when cycling through the presets with different screen count the screen
    // jumps because of different heights". The pinned watch keeps the height of the fewest screens a
    // stop draws, the widest pictures; the switcher's head holds every stop's name, the longest's
    // lines with it, and Your settings' line under theirs.
    const custom = (n) => ({ layoutPreset: 'custom', viewCount: String(n) });
    const LONG = 'A preset with a name long enough to wrap';
    const list = [['Two screens', 2], ['Three screens', 3], ['One screen', 1], [LONG, 2]]
      .map(([name, n]) => ({ name: name, watch: 'emery', version: '3.7.0', build: 'dev', values: custom(n) }));
    const HEAD = [LONG, 'One screen', 'Three screens', 'Two screens', 'Your settings / Not saved as a preset'];
    for (const watch of ['emery', 'basalt', 'aplite']) {
      const h = page(t, { platform: watch, userData: { presets: list } });
      const stops = [heightsAt(h)];
      list.forEach(() => { h.tapAction('presetNext'); stops.push(heightsAt(h)); });
      assert.deepEqual(stops.map((s) => s.screens), watch === 'aplite' ? [1, 1, 1, 1, 1] : [1, 2, 3, 1, 2],
        watch + ': premise: Your settings and the presets draw these screens');
      assert.deepEqual(stops.map((s) => s.tallest), [1, 1, 1, 1, 1],
        watch + ': the pinned watch as tall as 1 screen at each stop');
      stops.forEach((s, i) => assert.deepEqual(s.head, HEAD, watch + ', stop ' + i + ': every stop\'s name in the head'));
      if (watch === 'aplite') { assert.equal(h.html().indexOf('wpv-room'), -1, 'aplite: its one screen, as before'); }
    }
  });

test('Revert, which shows as the arrows leave the look the page opened on, adds no height to the header', () => {
  // The page under the header moves by what the header grows: Revert beside Save at the arrows'
  // first step, and gone at their step back, would move the switcher with it.
  const shell = fs.readFileSync(path.join(__dirname, '../../../src/pkjs/config-ui/lib/shell.html'), 'utf8');
  const css = /<style>([\s\S]*?)<\/style>/.exec(shell)[1];
  // Save: its padding over and under a line of its 14 px Inter, the page's own font, at Inter's
  // normal line height (its ascender and descender: 1.21 em).
  const LINE = 14 * 1.21;
  [320, 360, 390, 430].forEach((width) => {
    const rules = rulesAt(css, width);
    const px = (sel, prop) => parseFloat(declOf(rules, sel, prop)) || 0;
    const revert = px('.revertBtn', 'height') + px('.revertBtn', 'margin-top') + px('.revertBtn', 'margin-bottom');
    const save = 2 * px('.saveBtn', 'padding') + LINE;
    assert.equal(px('.revertBtn', 'height'), 38, width + ' px: Revert keeps its look');
    assert.ok(revert <= save, width + ' px: Revert takes ' + revert + ' px of the header\'s line, Save ' + save.toFixed(1));
  });
});

/**
 * A finger on the page as a phone moves it, through the document's listeners: down on an element,
 * moved dx and dy in two steps, and lifted there (or cancelled by the phone).
 * @param {Object} h The harness.
 * @param {string[]} on What it lands on: the selectors that element and those around it answer
 *   (closest).
 * @param {number} dx Sideways, in px: to the left below 0. @param {number} dy Up or down, in px.
 * @param {{fingers: number, cancel: boolean}} [how] Two fingers down; cancelled, not lifted.
 * @returns {void}
 */
function finger(h, on, dx, dy, how) {
  const target = { closest: (sel) => (on.indexOf(sel) !== -1 ? target : null) };
  const at = (x, y) => [{ clientX: 160 + x, clientY: 300 + y }];
  const down = how && how.fingers === 2 ? at(0, 0).concat(at(40, 0)) : at(0, 0);
  h.docDispatch('touchstart', { target, touches: down, changedTouches: at(0, 0) });
  h.docDispatch('touchmove', { target, touches: at(dx / 2, dy / 2), changedTouches: at(dx / 2, dy / 2) });
  h.docDispatch('touchmove', { target, touches: at(dx, dy), changedTouches: at(dx, dy) });
  h.docDispatch(how && how.cancel ? 'touchcancel' : 'touchend', { target, touches: [], changedTouches: at(dx, dy) });
}

// Where a finger lands: a screen of the pinned watch, the switcher's card, its name field, another
// card of the tab, and a picture of the watch outside the tab (a dialog or an overlay over it).
const PICTURE = ['#scroll', '.wpv', '[data-action]'];
const SWITCHER = ['#scroll', '[data-sec="presets"]'];
const NAME_FIELD = ['#scroll', '[data-sec="presets"]', 'input,textarea'];
const ELSEWHERE = ['#scroll'];
const OVER = ['.wpv', '[data-action]'];

test('a swipe on the pinned watch or the switcher steps as the arrows do: to the left as ›, to the right as ‹', (t) => {
  // The owner, 13 Dec: "I also want to be able to swipe through the presets". Next to it, the same
  // page stepped by its arrows: the same stop, said the same, and the same look on the page at once.
  for (const watch of ['emery', 'basalt', 'aplite']) {
    const h = page(t, { platform: watch });
    const arrows = page(t, { platform: watch });
    const opened = h.stored();
    [[PICTURE, -80, 6, 'presetNext'], [SWITCHER, -64, -20, 'presetNext'], [PICTURE, 90, 0, 'presetPrev'],
      [SWITCHER, 70, 40, 'presetPrev'], [SWITCHER, 41, 0, 'presetPrev']].forEach(([on, dx, dy, arrow], i) => {
      finger(h, on, dx, dy);
      arrows.tapAction(arrow);
      assert.deepEqual(switcher(h), switcher(arrows), watch + ', swipe ' + (i + 1) + ': as ' + arrow);
      assert.deepEqual(h.stored(), arrows.stored(), watch + ', swipe ' + (i + 1) + ': its look on the page');
      if (i === 3) { assert.deepEqual(h.stored(), opened, watch + ': back at Your settings, the look the page opened on'); }
    });
    assert.equal(switcher(h).name, 'Daylight', watch + ': round from the first stop to the last');
  }
});

test('a scroll, a short move, a tap, two fingers or a touch elsewhere steps nothing; a tap on a screen opens its editor',
  (t) => {
    for (const watch of ['emery', 'aplite']) {
      const h = page(t, { platform: watch });
      const still = () => ({ at: switcher(h), look: h.stored() });
      const before = still();
      [[PICTURE, 8, -120, 'an up or down move, a scroll'], [PICTURE, -39, 0, 'a move shorter than 40 px'],
        [SWITCHER, -60, -41, 'one not half again as far sideways as up'], [PICTURE, 0, 0, 'a tap'],
        [ELSEWHERE, -80, 0, 'one on another card'], [NAME_FIELD, -80, 0, 'one in the name field'],
        [OVER, -80, 0, 'one over the tab']].forEach(([on, dx, dy, what]) => {
        finger(h, on, dx, dy);
        assert.deepEqual(still(), before, watch + ': ' + what);
      });
      finger(h, PICTURE, -80, 0, { fingers: 2 });
      assert.deepEqual(still(), before, watch + ': two fingers');
      finger(h, PICTURE, -80, 0, { cancel: true });
      finger(h, PICTURE, 0, 0);
      assert.deepEqual(still(), before, watch + ': a touch the phone cancelled, and a tap after it');
      if (watch !== 'aplite') {
        h.tapAction('openScreen', 0);
        assert.ok(h.editor(), watch + ': the tap on a screen opens its editor');
      }
    }
    // With one stop the arrows are off, and a swipe does nothing either.
    const one = page(t, { userData: { presets: [] } });
    const opened = one.stored();
    finger(one, PICTURE, -80, 0);
    finger(one, SWITCHER, 80, 0);
    assert.deepEqual([switcher(one).name, switcher(one).said], ['Your settings', ''], 'one stop: nothing said');
    assert.deepEqual(one.stored(), opened);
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

test('New preset says in its place when the list is full, or has no room for the look', (t) => {
  const full = [];
  for (let i = 0; i < presets.MAX_PRESETS; i += 1) { full.push({ name: 'P' + i, watch: 'emery', values: {} }); }
  const most = page(t, { userData: { presets: full } });
  assert.equal(most.html().indexOf('data-action="presetSave"'), -1);
  assert.ok(most.html().indexOf('<div class="prs-note">You have ' + presets.MAX_PRESETS + ' presets, the most there '
    + 'can be. To save or add another, delete one first.</div>') !== -1);
  assert.ok(most.html().indexOf('data-action="presetsAll"') !== -1, 'All presets stays');
  openWindow(most);
  assert.equal(most.win().indexOf('data-action="presetSave"'), -1);
  assert.equal(most.win().indexOf('data-action="presetImport"'), -1);
  assert.ok(most.win().indexOf('You have ' + presets.MAX_PRESETS + ' presets, the most there can be.') !== -1);
  // Room for less than the look: one preset of characters no packer shortens fills the room, as the
  // phone would hand the list next time, but for half of what the look packs to (and SPARE, which an
  // addition leaves free).
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const cost = presets.packList([look.makePreset(schema, stored, env, 'Preset 2', '3.6.0')]).length;
  const big = listLeaving(presets.SPARE + Math.floor(cost / 2), []);
  assert.ok(presets.fits(big, []), 'premise: it fits');
  assert.ok(presets.ROOM - presets.SPARE - presets.packedSize(big, []) < cost, 'premise: room for less than the look');
  const h = page(t, { cfg: stored, userData: { presets: big } });
  assert.equal(h.html().indexOf('data-action="presetSave"'), -1, 'no New preset that would fail');
  assert.match(h.html(), /There(&#39;|')s no room to save how the watch looks as a preset\. To make room, delete a preset\./);
  openWindow(h);
  assert.equal(h.win().indexOf('data-action="presetSave"'), -1);
  assert.ok(h.win().indexOf('data-action="presetImport"') !== -1, 'a smaller text may still fit');
  h.tapAction('presetDelete', 0, 'modal');
  assert.ok(h.win().indexOf('0 of ' + presets.MAX_PRESETS + ' presets') !== -1, 'room again: New preset is back');
  assert.ok(h.win().indexOf('data-action="presetSave"') !== -1);
  assert.equal(h.html().indexOf('no room to save'), -1, 'in the switcher too');
  // A look that packs to little still fits beside the big one.
  const plain = page(t, { userData: { presets: big } });
  assert.ok(plain.html().indexOf('data-action="presetSave"') !== -1, 'a look of a few settings fits');
});

test('New preset\'s room counts what the list costs once a list: the one the page opened on by the text it came in', (t) => {
  // A list of a hundred costs a packing of it all (saved-presets.js packedSize): the switcher asks for
  // its room at every change of the look (saved-presets-page.js roomToAdd).
  const h = page(t);
  const sized = t.mock.method(h.window.SavedPresets, 'packedSize');
  ['light', 'dark'].forEach((theme) => {
    h.S.theme = theme;
    h.ctx.render();
  });
  assert.ok(h.html().indexOf('data-action="presetSave"') !== -1, 'premise: New preset has room');
  assert.equal(sized.mock.callCount(), 0, 'the list the page opened on: the length of the text it came in');
  h.tapAction('presetSave', 'switcher');
  h.tapAction('presetNameOk');
  assert.equal(sized.mock.callCount(), 1, 'a new list: counted');
  ['bitham', 'leco'].forEach((font) => {
    h.S.timeFont = font;
    h.ctx.render();
  });
  assert.equal(sized.mock.callCount(), 1, 'once, whatever the look');
});

test('a rename that would take the list past ROOM, where the phone would cut it, keeps the name; a shorter one is taken',
  async (t) => {
    // A list as the phone may hand one: past what an addition may fill, within ROOM (a Delete since
    // changed how the presets after it pack).
    const big = listLeaving(20, [], [{ name: 'Small', watch: 'emery', version: '3.7.0', build: 'dev', values: {} }]);
    assert.ok(!presets.fits(big, []) && presets.packedSize(big, []) <= presets.ROOM, 'premise: within ROOM, no room to add');
    const h = page(t, { userData: { presets: big } });
    openWindow(h);
    h.tapAction('presetRename', 0, 'modal');
    type(h, 'name', 'A name of wide characters: 日本語の名前です');
    h.tapAction('presetNameOk', null, 'modal');
    assert.match(h.win(), /There(&#39;|')s no room for this name\. To make room, delete a preset, or enter a shorter name\./);
    assert.ok(h.win().indexOf('data-preset-field="name"') !== -1, 'the name field stays open');
    h.tapAction('presetCancel', null, 'modal');
    assert.deepEqual(namesIn(h), ['Small', 'Big'], 'the name stays as it was');
    h.tapAction('presetRename', 0, 'modal');
    type(h, 'name', 'Sm');
    h.tapAction('presetNameOk', null, 'modal');
    assert.deepEqual(namesIn(h), ['Sm', 'Big'], 'a shorter one is taken');
    assert.doesNotMatch(h.win(), /no room for this name/);
    const blob = await h.save();
    assert.ok(presets.packedSize(savedList(blob), []) <= presets.ROOM, 'the phone keeps the list whole');
    assert.equal(presets.cleanList(savedList(blob), []).length, 2);
  });

test('a list with nothing stored starts with the app\'s presets; a stored list, even an empty one, doesn\'t', async (t) => {
  const fresh = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] });
  openWindow(fresh);
  assert.deepEqual(namesIn(fresh), ['Your settings', 'Rain test']);
  assert.deepEqual(rows(fresh)[1].line, 'Pebble Time 2 · 2 screens', 'shown as any preset');
  assert.ok(fresh.win().indexOf('1 of ' + presets.MAX_PRESETS + ' presets') !== -1, 'counted as any preset');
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
  assert.deepEqual(savedList(blob).map((p) => [p.id, p.name]), [['test-rain', 'Rain test'], ['', 'Preset 2']], 'at its place');
  assert.equal(savedList(blob)[0].values.viewLower0, 'radar', 'whole');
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
  assert.deepEqual(savedList(blob).map((p) => [p.id, p.name]), [['test-rain', 'My rain']], 'its id goes with it');
});

test('one of the app\'s deleted during the visit comes back as the page opened it, under the app\'s name', async (t) => {
  // Renamed at an earlier visit, and stored from an earlier text of the app's: the phone hands the
  // page the app's copy as it is now, and the page keeps the copy it opened with.
  const app = presets.pageLists(handOver([TEST_APP_PRESET], null).presets).list[0];
  const mine = Object.assign({}, app, { name: 'My rain', values: Object.assign({}, app.values, { timeFont: 'leco' }) });
  assert.deepEqual(presets.pageLists(handOver([TEST_APP_PRESET], [mine]).presets).app, [app],
    'premise: the app\'s copy, whole');
  const h = page(t, { userData: { presets: [mine] }, apps: [TEST_APP_PRESET] });
  openWindow(h);
  assert.deepEqual(namesIn(h), ['Your settings', 'My rain']);
  h.tapAction('presetDelete', 0, 'modal');
  assert.ok(h.win().indexOf(RESTORE) !== -1, 'Restore shows once it is gone');
  h.tapAction('presetRestore', null, 'modal');
  assert.ok(h.win().indexOf('Rain test restored.') !== -1, 'under the app\'s name');
  const blob = await h.save();
  assert.deepEqual(savedList(blob), [Object.assign({}, mine, { name: 'Rain test' })], 'the copy the page opened with');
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
  assert.equal(savedList(blob).length, 3);
  assert.equal(savedList(blob)[2].name, 'Night owl');
  assert.equal(savedList(blob)[2].watch, 'emery');
  assert.equal(savedList(blob)[2].version, '3.6.0');
  assert.equal(savedList(blob)[2].values.theme, 'light');
  assert.equal(JSON.stringify(savedList(blob)).indexOf('OWM_SECRET'), -1, 'no API key in a preset');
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
  assert.equal(savedList(blob).length, 1);
  assert.deepEqual(Object.keys(savedList(blob)[0].values).filter((k) => COUNTDOWN_DATES.indexOf(k) !== -1), [],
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
  assert.ok(h.win().indexOf('1 of ' + presets.MAX_PRESETS + ' presets') !== -1);
});

// ── Heavy presets ──────────────────────────────────────────────────────────────
// A look with five graphs (test/helpers/heavy-look.js): the page stores each graph whole. A preset
// saved before held that store's text, so 4 of them filled the list's room while the list said
// "4 of 10 presets"; a preset now holds each graph's values off their default (saved-presets-look.js),
// and the list rides packed (saved-presets.js packList), each preset like the one before it costing
// a few characters.

test('4 heavy presets saved before leave room for the rest: the last saves, and then the switcher says the list is full',
  async (t) => {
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
  assert.ok(h.win().indexOf('4 of ' + presets.MAX_PRESETS + ' presets') !== -1);
  const copied = [];
  h.window.PConf.copyText = (text) => { copied.push(text); };
  h.tapAction('presetCopy', 0, 'modal');
  h.tapAction('presetCopyClose', null, 'modal');
  assert.deepEqual(copied, [presets.toText(Object.assign({}, lean, { name: 'One' }))],
    'Copy of one saved before gives the text a preset saved now would');
  h.backDialog();
  const DOTS_MAX = h.window.SavedPresetsPage.DOTS_MAX;
  for (let n = 5; n <= presets.MAX_PRESETS; n += 1) {
    h.tapAction('presetSave', 'switcher');
    h.tapAction('presetNameOk');
    assert.equal(switcher(h).dots, n <= DOTS_MAX ? '○'.repeat(n - 1) + '●' : n + ' of ' + n, 'preset ' + n + ' saved');
    assert.equal(h.html().indexOf('no room'), -1, 'preset ' + n + ': no word of room');
  }
  assert.ok(h.html().indexOf('You have ' + presets.MAX_PRESETS + ' presets, the most there can be. To save or add '
    + 'another, delete one first.') !== -1, 'the switcher says the list is full');
  const blob = await h.save();
  assert.equal(savedList(blob).length, presets.MAX_PRESETS);
  assert.ok(presets.fits(savedList(blob), []), 'the phone keeps them all: ' + presets.packedSize(savedList(blob), [])
    + ' characters of ' + presets.ROOM);
  // Apply of one saved before and of the last, on a page of another look: the graphs as the page stored them.
  const other = page(t, { userData: { presets: blob.presets } });
  assert.notEqual(other.stored().graphStyles, h.stored().graphStyles, 'premise: another look');
  [0, presets.MAX_PRESETS - 1].forEach((i) => {
    other.tapAction('presetApply', 1);
    other.tapAction('presetApply', i);
    assert.equal(other.stored().graphStyles, h.stored().graphStyles, savedList(blob)[i].name + ': the graphs as they were');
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
  assert.deepEqual(savedList(blob).map((p) => p.name), ['Rain', 'Rain 2']);
  assert.deepEqual(darkPrecipOf(savedList(blob)[1].values), expected, 'Import: the flat keys');
  // A preset holds each graph's values off their default: the graphs as Apply sets them.
  assert.deepEqual(graphsOf(h.window.SavedPresetsLook.givenValues(h.ctx.schema, savedList(blob)[1], h.ctx.ENV)),
    [expected, expected], 'Import: graph 2 and the template graph');
  assert.deepEqual(darkPrecipOf(savedList(blob)[0].values), Object.assign({}, OLD_PRECIP, PICKED),
    'the stored preset stays as it was saved: Apply takes it anew each time');
});

test('the app\'s presets take the same re-tune as they are applied', (t) => {
  const expected = Object.assign({}, NEW_PRECIP, PICKED);
  const h = page(t, { userData: { presets: null }, apps: [{ id: 'old-rain', text: presets.toText(rainPreset('3.6.1', 'emery')) }] });
  h.tapAction('presetNext');
  assert.deepEqual(darkPrecipOf(h.S), expected, 'the flat keys');
  assert.deepEqual(graphsOf(h.S), [expected, expected], 'graph 2 and the template graph');
});
