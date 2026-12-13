// test/page/settings/saved-presets-page.test.js
// The presets (page/settings/saved-presets-page.js) on the real generated page, on every watch: the
// switcher over the pinned watch (its arrows and swipes, the name and the line under it, Your settings,
// and what stays put as the arrows step), the hint under the watch, the Presets card (My presets with
// its count, Discover presets, and New preset with the room it counts), Discover presets' Apply (a
// preset tried), the list (Apply and rename in My presets), a new install's empty list, and what Save
// then hands the phone, packed. The windows' rows, pictures, Copy, Delete, Import and Add to My presets
// are test/page/settings/saved-presets-window.test.js's; which preset is on saved-presets-on.test.js's.
// What a preset holds and what Apply and Import make of the settings is
// test/page/settings/saved-presets-look.test.js's; the text and the stored list
// test/settings/domain/saved-presets.test.js's, the app's presets test/settings/domain/app-presets.test.js's;
// the phone's side test/shell/index-presets.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { APP_FILES } = require('../../../scripts/build-config-page.js');
const { TEST_APP_PRESET, listLeaving } = require('../../helpers/app-presets.js');
const { page, type, switcher, said, presetsCard, openMine, openDiscover, rows, namesIn, savedList } =
  require('../../helpers/presets-page.js');
const { unescHtml } = require('../../helpers/page-harness.js');
const { rulesAt, declOf, shellCss } = require('../../helpers/css-rules.js');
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
  // Which preset is on: what a preset holds.
  ['src/pkjs/settings/domain/private-settings.js', 'src/pkjs/settings/domain/saved-presets.js',
    'src/pkjs/page/settings/saved-presets-look.js']
    .forEach((f) => assert.ok(at(f) < at('src/pkjs/page/settings/saved-presets-on.js'), f + ' before saved-presets-on.js'));
  // The window's: the screens, their names and their pictures' frame.
  ['src/pkjs/settings/domain/saved-presets.js', 'src/pkjs/layout/domain/view-cycle.js',
    'src/pkjs/layout/domain/screens.js', 'src/pkjs/page/layout/screen-frame.js', 'src/pkjs/page/layout/screens-page.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/page/settings/saved-presets-window.js'),
      f + ' before saved-presets-window.js'));
  // The switcher's and the card's: what a preset holds, which is on, the windows, the screens' page,
  // and the watch pinned under the switcher (its hint, which says a swipe changes the preset).
  ['src/pkjs/page/settings/saved-presets-look.js', 'src/pkjs/page/settings/saved-presets-on.js',
    'src/pkjs/page/settings/saved-presets-window.js', 'src/pkjs/page/layout/screens-page.js',
    'src/pkjs/page/layout/preview-watch.js']
    .forEach((f) => assert.ok(at(f) !== -1 && at(f) < at('src/pkjs/page/settings/saved-presets-page.js'),
      f + ' before saved-presets-page.js'));
});

// ── The presets on the real page ──────────────────────────────────────────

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

// Where a finger lands: a screen of the pinned watch, the switcher's line, a field (none is in it, and
// none would take a swipe), another card of the tab (the Presets card), and a picture of the watch
// outside the tab (a dialog or an overlay over it).
const PICTURE = ['#scroll', '.wpv', '[data-action]'];
const SWITCHER = ['#scroll', '.prs'];
const NAME_FIELD = ['#scroll', '.prs', 'input,textarea'];
const ELSEWHERE = ['#scroll', '[data-sec="presets"]'];
const OVER = ['.wpv', '[data-action]'];


/**
 * The hint under the pinned watch (preview-watch.js hintText), null for none.
 * @param {Object} h The harness.
 * @returns {?string}
 */
function hintOf(h) {
  const m = /<span class="wpv-tap">([^<]*)<\/span>/.exec(h.html());
  return m ? unescHtml(m[1]) : null;
}

test('the switcher is over the pinned watch on every build and every watch, scrolling away with the page, and its '
  + 'arrows apply there', async (t) => {
  for (const watch of ['aplite', 'basalt', 'chalk', 'diorite', 'flint', 'emery']) {
    const mine = { name: 'Mine', watch: watch, version: '3.7.0', build: 'release', values: { timeFont: 'bitham' } };
    const h = page(t, { platform: watch, env: { buildProfile: 'release' }, userData: { presets: [mine] },
      apps: [TEST_APP_PRESET] });
    // The owner, 13 Dec: "What about moving it above the screens?" Right over the scope the pinned
    // block keeps to, and out of it: it scrolls away, the watch stays.
    assert.match(h.html(), /<div data-sec="presetSwitcher"><div class="prs" role="group" aria-label="Presets">[\s\S]*?<\/div><\/div><div class="pin-scope"><div class="pin">/,
      watch + ': right over the pinned watch, not in it');
    assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', live: true, said: '' },
      watch + ': a new install\'s look is no preset');
    h.tapAction('presetNext');
    assert.deepEqual(switcher(h), { name: 'Mine', sub: '1 of 1', live: true, said: 'Mine, preset 1 of 1' },
      watch + ': › goes to the preset');
    assert.equal(h.S.timeFont, 'bitham', watch + ': and puts its look on the page at once');
    h.tapAction('presetSave', 'card');
    h.tapAction('presetNameOk');
    const blob = await h.save();
    assert.deepEqual(savedList(blob).map((p) => [p.id, p.name, p.watch]),
      [['', 'Mine', watch], ['', 'Preset 2', watch]], watch + ': Save hands the list over');
    assert.equal(savedList(blob)[1].values.timeFont, 'bitham', watch + ': the new preset holds the look');
    assert.equal(blob.timeFont, 'bitham', watch + ': and the page saves the look');
  }
});

test('the arrows go round My presets, each on the page at once, and the line under the name and a screen reader say '
  + 'where', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', location: '52.52,13.40', owmApiKey: 'OWM_SECRET' } });
  const opened = h.stored();
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', live: true, said: '' });
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Rain focus', sub: '1 of 2', live: true, said: 'Rain focus, preset 1 of 2' });
  assert.equal(h.S.viewBody1, 'radar');
  assert.equal(h.S.radarColor, 'white');
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Daylight', sub: '2 of 2', live: true, said: 'Daylight, preset 2 of 2' });
  assert.equal(h.S.theme, 'light');
  assert.notEqual(h.S.radarColor, 'white', 'Daylight\'s look leaves Rain focus\'s out');
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', live: true,
    said: 'Your settings, not saved as a preset' }, 'round to the first stop');
  assert.deepEqual(h.stored(), opened, 'the look the page opened on');
  h.tapAction('presetPrev');
  assert.equal(switcher(h).name, 'Daylight', '‹ goes round the other way');
  ['provider', 'location', 'owmApiKey'].forEach((k) => assert.equal(h.stored()[k], opened[k], k + ' stays'));
  // No dots (the owner's pick, 13 Dec): where it is, in words, under the name.
  assert.doesNotMatch(h.html(), /prs-dot|class="sr-only">Preset/);
});

test('the arrows step through as many presets as My presets holds, every stop once', (t) => {
  const n = presets.MAX_PRESETS;
  const named = Array.from({ length: n }, (_, i) => ({ name: 'P' + (i + 1), watch: 'emery', values: {} }));
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' }, userData: { presets: named } });
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Your settings', 'Not saved as a preset']);
  h.tapAction('presetPrev');
  assert.deepEqual(switcher(h), { name: 'P' + n, sub: n + ' of ' + n, live: true, said: 'P' + n + ', preset ' + n + ' of ' + n },
    '‹ from Your settings goes round to the last');
  const seen = [];
  for (let i = 0; i <= n; i += 1) {
    h.tapAction('presetNext');
    seen.push(switcher(h).sub);
  }
  assert.deepEqual(seen, ['Not saved as a preset'].concat(named.map((p, i) => (i + 1) + ' of ' + n)),
    '› goes through every stop and round');
});

test('with one stop the arrows have nowhere to go', (t) => {
  const h = page(t, { userData: { presets: [{ name: 'Fresh', watch: 'emery', values: {} }] } });
  assert.deepEqual(switcher(h), { name: 'Fresh', sub: '1 of 1', live: false, said: '' }, 'a new install\'s look: on');
  assert.match(h.html(), /data-action="presetPrev" aria-label="Previous preset" disabled/);
  assert.match(h.html(), /data-action="presetNext" aria-label="Next preset" disabled/);
});

test('with My presets empty there is no switcher at all, on every watch, and nothing to swipe', (t) => {
  for (const watch of ['aplite', 'basalt', 'emery']) {
    const h = page(t, { platform: watch, userData: { presets: null }, apps: [TEST_APP_PRESET] });
    const opened = h.stored();
    assert.equal(switcher(h), null, watch + ': a new install');
    assert.doesNotMatch(h.html(), /class="prs/, watch + ': nothing of it, no line kept for it');
    assert.equal(presetsCard(h).count, '0', watch + ': My presets is empty');
    assert.equal(hintOf(h), watch === 'aplite' ? null : 'Tap a screen to edit it.', watch + ': nothing of swiping');
    finger(h, PICTURE, -80, 0);
    assert.deepEqual(h.stored(), opened, watch + ': a swipe steps nothing');
    assert.equal(switcher(page(t, { platform: watch, userData: { presets: [] } })), null, watch + ': an emptied list');
  }
});

test('the hint under the watch says a swipe changes the preset wherever the arrows go somewhere, and nothing else does',
  (t) => {
    // The owner, 13 Dec: "extend the info tip below the preview where it says to press a screen to
    // edit: Or swipe to change the preset", and no other words of swiping.
    [['emery', 'Tap a screen to edit it, or swipe to change the preset.', 'Tap a screen to edit it.'],
      ['aplite', 'Swipe to change the preset.', null]].forEach(([watch, swipes, still]) => {
      assert.equal(hintOf(page(t, { platform: watch })), swipes, watch + ': Your settings and 2 presets');
      assert.equal(hintOf(page(t, { platform: watch, userData: { presets: [{ name: 'Fresh', watch: watch, values: {} }] } })),
        still, watch + ': one stop');
      assert.equal(hintOf(page(t, { platform: watch, userData: { presets: [] } })), still, watch + ': no presets');
    });
    const h = page(t);
    assert.equal((h.html().match(/swipe/gi) || []).length, 1, 'the hint alone speaks of swiping');
    assert.doesNotMatch(presetsCard(h).html, /swipe|ui-foot/i, 'the Presets card says nothing of it, and has no footer');
  });

test('the switcher and what is over it keep their height through every stop: one line for the name, however long, '
  + 'and one under it', (t) => {
  // The owner, 13 Dec: "when cycling through the presets with different screen count the screen jumps
  // because of different heights", then "moving it above the screens? The jumping wouldn't matter so
  // much and you don't need to add so much padding". Over the switcher nothing changes; in it, a name
  // and a line under it, each one line (saved-presets-window.js: cut to fit), so its arrows stay where
  // they are; the pictures under it draw each stop's screens.
  const custom = (n) => ({ layoutPreset: 'custom', viewCount: String(n) });
  const LONG = 'A preset with a name long enough to take two lines under the watch';
  const list = [['Two screens', 2], ['Three screens', 3], ['One screen', 1], [LONG, 2]]
    .map(([name, n]) => ({ name: name, watch: 'emery', version: '3.7.0', build: 'dev', values: custom(n) }));
  for (const watch of ['emery', 'basalt', 'aplite']) {
    const h = page(t, { platform: watch, userData: { presets: list }, apps: [TEST_APP_PRESET] });
    const at = () => {
      const html = h.html();
      const from = html.indexOf('<div class="prs"');
      const bar = /<div class="prs"[\s\S]*?<\/div><\/div><div class="pin-scope">/.exec(html)[0];
      return { over: html.slice(0, from), lines: (bar.match(/<div class="prs-(?:name|sub)">[^<]+<\/div>/g) || []).length,
        arrows: (bar.match(/class="prs-arrow"/g) || []).length,
        screens: (html.match(/class="wpv-v wpv-btn"|class="wpv-v" role="img"/g) || []).length };
    };
    const stops = [at()];
    list.forEach(() => { h.tapAction('presetNext'); stops.push(at()); });
    openDiscover(h);
    h.tapAction('presetTry', 'app/0', 'modal');
    stops.push(at());
    assert.deepEqual(stops.map((s) => s.screens), watch === 'aplite' ? [1, 1, 1, 1, 1, 1] : [1, 2, 3, 1, 2, 2],
      watch + ': premise, the pictures under it draw these screens');
    stops.forEach((s, i) => {
      assert.equal(s.over, stops[0].over, watch + ', stop ' + i + ': nothing over it changes');
      assert.deepEqual([s.lines, s.arrows], [2, 2], watch + ', stop ' + i + ': a name, the line under it, two arrows');
    });
  }
});

test('Revert, which shows as the arrows leave the look the page opened on, adds no height to the header', () => {
  // The page under the header moves by what the header grows: Revert beside Save at the arrows'
  // first step, and gone at their step back, would move the switcher with it. The header's actions
  // sit in a row of a fixed height that holds Save; Revert, a little taller, draws over its edges
  // inside the header's padding, with no margins that make up for Save's height.
  const css = shellCss();
  // Save: its padding over and under a line of its 14 px Inter, the page's own font, at Inter's
  // normal line height (its ascender and descender: 1.21 em).
  const LINE = 14 * 1.21;
  [320, 360, 390, 430].forEach((width) => {
    const rules = rulesAt(css, width);
    const px = (sel, prop) => parseFloat(declOf(rules, sel, prop)) || 0;
    const row = px('.hdr-acts', 'height');
    const [padTop] = declOf(rules, '.hdr', 'padding').split(/\s+/).map(parseFloat);
    assert.ok(row > 0, width + ' px: the actions\' row has a height of its own');
    assert.ok(2 * px('.saveBtn', 'padding') + LINE <= row, width + ' px: Save fits it');
    assert.equal(px('.revertBtn', 'height'), 38, width + ' px: Revert keeps its look');
    assert.deepEqual([declOf(rules, '.revertBtn', 'margin-top'), declOf(rules, '.revertBtn', 'margin-bottom'),
      declOf(rules, '.revertBtn', 'margin')], [null, null, null], width + ' px: and takes no room over or under it');
    assert.ok((px('.revertBtn', 'height') - row) / 2 <= padTop, width + ' px: over the row\'s edges, inside the header');
  });
});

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
    const one = page(t, { userData: { presets: [{ name: 'Fresh', watch: 'emery', values: {} }] } });
    const opened = one.stored();
    finger(one, PICTURE, -80, 0);
    finger(one, SWITCHER, 80, 0);
    assert.deepEqual([switcher(one).name, switcher(one).said], ['Fresh', ''], 'one stop: nothing said');
    assert.deepEqual(one.stored(), opened);
  });

test('Your settings stay a stop once an arrow leaves them, and the next look left that is no preset takes their place', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light', statusTopLeft: 'uv' } });
  h.tapAction('presetNext');
  assert.equal(h.S.theme, 'dark', 'Rain focus leaves the theme at its default');
  h.tapAction('presetNext');
  assert.equal(switcher(h).sub, '2 of 2', 'premise: Daylight, the last preset');
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', live: true,
    said: 'Your settings, not saved as a preset' }, 'Your settings is still the first stop');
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
  h.tapAction('presetSave', 'card');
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
  assert.deepEqual(switcher(h), { name: 'Light too', sub: '2 of 2', live: true, said: 'Light too, preset 2 of 2' });
  h.S.location = '52.52,13.40';
  h.ctx.render();
  assert.equal(switcher(h).name, 'Light too', 'a change to what isn\'t the look keeps it');
  h.S.theme = 'dark';
  h.ctx.render();
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Your settings', 'Not saved as a preset'], 'a look of its own');
  h.S.theme = 'light';
  h.ctx.render();
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Light too', '2 of 2'], 'on again: still the one picked');
});

test('a preset renamed while the switcher is on it stays the one shown, though another holds the same look', (t) => {
  const twins = [{ name: 'Light', watch: 'emery', values: { theme: 'light' } },
    { name: 'Light too', watch: 'emery', values: { theme: 'light' } }];
  const h = page(t, { userData: { presets: twins } });
  h.tapAction('presetNext');
  h.tapAction('presetNext');
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Light too', '2 of 2'], 'premise: the second of two alike');
  openMine(h);
  h.tapAction('presetRename', 1, 'modal');
  type(h, 'name', 'Bright');
  h.tapAction('presetNameOk', null, 'modal');
  assert.deepEqual(rows(h).map((r) => [r.name, r.on]), [['Bright', true], ['Light', false]], 'My presets: on, first');
  h.backDialog();
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Bright', '2 of 2'], 'the switcher stays on it');
});

test('Your settings\' look shows as a preset once one holds it, and New preset of it leaves no Your settings', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' } });
  h.tapAction('presetNext');
  h.tapAction('presetPrev');
  assert.deepEqual(switcher(h), { name: 'Your settings', sub: 'Not saved as a preset', live: true,
    said: 'Your settings, not saved as a preset' });
  h.tapAction('presetSave', 'card');
  h.tapAction('presetNameOk');
  assert.deepEqual(switcher(h), { name: 'Preset 3', sub: '3 of 3', live: true, said: 'Preset 3, preset 3 of 3' },
    'saved: a screen reader hears where the look went');
  h.tapAction('presetNext');
  assert.equal(switcher(h).name, 'Rain focus', 'the arrows need Your settings no more');
  // A preset that holds the look Your settings kept, added after an arrow left them: back there, it is on.
  const later = page(t, { cfg: { provider: 'dwd', theme: 'light' } });
  later.tapAction('presetNext');
  openMine(later);
  later.tapAction('presetImport', null, 'modal');
  type(later, 'text', presets.toText({ name: 'Mine', watch: 'emery', version: '3.6.0', values: { theme: 'light' } }));
  later.tapAction('presetImportAdd', null, 'modal');
  later.backDialog();
  later.tapAction('presetPrev');
  assert.deepEqual(switcher(later), { name: 'Mine', sub: '3 of 3', live: true, said: 'Mine, preset 3 of 3' },
    'not "not saved": a preset holds it');
});

test('a preset the settings are reads on as the page opens; New preset of a look makes it the one on', (t) => {
  const on = page(t, { cfg: { provider: 'dwd', theme: 'light', timeFont: 'bitham' } });
  assert.deepEqual(switcher(on), { name: 'Daylight', sub: '2 of 2', live: true, said: '' }, 'Daylight\'s look');
  on.tapAction('presetSave', 'card');
  on.tapAction('presetNameOk');
  assert.deepEqual(switcher(on), { name: 'Preset 3', sub: '3 of 3', live: true, said: 'Preset 3, preset 3 of 3' },
    'a look a preset holds already: the switcher shows the one New preset made');
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' } });
  assert.equal(switcher(h).name, 'Your settings');
  assert.deepEqual([presetsCard(h).count, presetsCard(h).add], ['2', true]);
  // The Presets card's New preset, as the Screens card's Add screen is a list's New row (ui.js newRow).
  assert.match(presetsCard(h).html, /<div class="blockrow"><div class="ui-list"><button type="button" class="ui-row ui-new" data-action="presetSave" data-action-arg="card"><svg class="ui-ic"[^>]*><path d="M12 5v14M5 12h14"\/><\/svg><span class="ui-n">New preset<\/span><\/button><\/div><\/div>/);
  h.tapAction('presetSave', 'card');
  const card = presetsCard(h);
  assert.ok(card.html.indexOf('<div class="ui-row pr-form-row"><div class="pr-form"><div class="pr-name">') !== -1
    && card.html.indexOf('placeholder="Preset 3"') !== -1, 'the name field in the card, on the next free name');
  assert.equal(card.add, false, 'in New preset\'s place');
  type(h, 'name', 'Night owl');
  h.tapAction('presetNameOk');
  assert.deepEqual(switcher(h), { name: 'Night owl', sub: '3 of 3', live: true, said: 'Night owl, preset 3 of 3' },
    'on, and Your settings are saved');
  assert.deepEqual([presetsCard(h).count, presetsCard(h).add], ['3', true], 'counted, and New preset is back');
  h.tapAction('presetSave', 'card');
  h.tapAction('presetCancel');
  assert.equal(h.html().indexOf('data-preset-field="name"'), -1, 'Cancel closes the field');
  assert.equal(presetsCard(h).add, true);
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
  h.tapAction('presetSave', 'card');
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
  assert.deepEqual([presetsCard(most).foot, presetsCard(most).count], ['You have ' + presets.MAX_PRESETS + ' presets, the '
    + 'most there can be. To save or add another, delete one first.', String(presets.MAX_PRESETS)],
  'the card says so in New preset\'s place, as a list\'s last word (ui.js .ui-foot)');
  openMine(most);
  assert.equal(most.win().indexOf('data-action="presetSave"'), -1);
  assert.equal(most.win().indexOf('data-action="presetImport"'), -1);
  assert.ok(most.win().indexOf('You have ' + presets.MAX_PRESETS + ' presets, the most there can be.') !== -1);
  // Room for less than the look: one preset of characters no packer shortens fills the room, as the
  // phone would hand the list next time, but for half of what the look packs to (and SPARE, which an
  // addition leaves free).
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const cost = presets.packList([look.makePreset(schema, stored, env, 'Preset 2', '3.6.0')]).length;
  const big = listLeaving(presets.SPARE + Math.floor(cost / 2));
  assert.ok(presets.fits(big), 'premise: it fits');
  assert.ok(presets.ROOM - presets.SPARE - presets.packedSize(big) < cost, 'premise: room for less than the look');
  const h = page(t, { cfg: stored, userData: { presets: big } });
  assert.equal(h.html().indexOf('data-action="presetSave"'), -1, 'no New preset that would fail');
  assert.equal(presetsCard(h).foot, 'There\'s no room to save how the watch looks as a preset. To make room, delete a preset.');
  openMine(h);
  assert.equal(h.win().indexOf('data-action="presetSave"'), -1);
  assert.ok(h.win().indexOf('data-action="presetImport"') !== -1, 'a smaller text may still fit');
  h.tapAction('presetDelete', 0, 'modal');
  assert.ok(h.win().indexOf('0 of ' + presets.MAX_PRESETS + ' presets') !== -1, 'room again: New preset is back');
  assert.ok(h.win().indexOf('data-action="presetSave"') !== -1);
  assert.deepEqual([presetsCard(h).foot, presetsCard(h).add], ['', true], 'in the Presets card too');
  // A look that packs to little still fits beside the big one.
  const plain = page(t, { userData: { presets: big } });
  assert.ok(plain.html().indexOf('data-action="presetSave"') !== -1, 'a look of a few settings fits');
});

/**
 * Count the page's packings of whole lists from now on (saved-presets.js packedSize: a preset alone is
 * no list here).
 * @param {Object} t The test. @param {Object} h The harness.
 * @returns {function(number): number} The packings of a list of n presets so far.
 */
function listPacks(t, h) {
  const packs = t.mock.method(h.window.TextPack, 'pack');
  return (n) => packs.mock.calls.filter((c) => {
    const v = JSON.parse(c.arguments[0]);
    return Array.isArray(v) && v.length === n;
  }).length;
}

test('New preset\'s room counts what the list costs once a list: the one the page opened on by the text it came in', (t) => {
  // A list of a hundred costs a packing of it all (saved-presets.js packedSize): the switcher asks for
  // its room at every change of the look (saved-presets-page.js roomNow).
  const h = page(t);
  const listsOf = listPacks(t, h);
  ['light', 'dark'].forEach((theme) => {
    h.S.theme = theme;
    h.ctx.render();
  });
  assert.ok(h.html().indexOf('data-action="presetSave"') !== -1, 'premise: New preset has room');
  assert.equal(listsOf(2), 0, 'the list the page opened on: the length of the text it came in');
});

test('New preset\'s room is asked once a state of the settings and a list: the look it would save, under the name it '
  + 'starts with, beside the list; never for a full list', (t) => {
  /**
   * @param {Object} [userData] The page's.
   * @returns {{h: Object, asked: Array<Object>}} The page, and each ask of saved-presets.js roomBeside.
   */
  const counted = (userData) => {
    const asked = [];
    const h = page(t, { userData: userData, beforeBoot: (w) => {
      const own = w.SavedPresets.roomBeside;
      w.SavedPresets.roomBeside = (list, used, preset) => {
        asked.push({ list: list, used: used, preset: preset });
        return own(list, used, preset);
      };
    } });
    return { h: h, asked: asked };
  };
  const { h, asked } = counted();
  assert.deepEqual(asked.map((a) => [a.list.length, a.preset.name]), [[2, 'Preset 3']], 'as the page opens');
  h.ctx.render();
  openMine(h);
  assert.equal(asked.length, 1, 'kept: for another render, and for My presets\' top');
  h.S.theme = h.S.theme === 'light' ? 'dark' : 'light';
  h.ctx.render();
  assert.equal(asked.length, 2, 'another look');
  h.tapAction('presetDelete', 0, 'modal');
  assert.deepEqual(asked.map((a) => a.list.length), [2, 2, 1], 'another list');
  const most = counted({ presets: Array.from({ length: presets.MAX_PRESETS }, (_, i) => ({ name: 'P' + i, values: {} })) });
  openMine(most.h);
  assert.equal(most.asked.length, 0, 'a full list: never');
});

test('an edit packs the list it makes once: the tap counts it, and the page keeps that count for the list it stores', (t) => {
  const h = page(t, { apps: [TEST_APP_PRESET] });
  const listsOf = listPacks(t, h);
  h.tapAction('presetSave', 'card');
  h.tapAction('presetNameOk');
  assert.equal(listsOf(3), 1, 'New preset: the list of three');
  openMine(h);
  h.tapAction('presetRename', 0, 'modal');
  type(h, 'name', 'Renamed');
  h.tapAction('presetNameOk', null, 'modal');
  assert.ok(namesIn(h).indexOf('Renamed') !== -1, 'premise: renamed');
  assert.equal(listsOf(3), 2, 'a rename: the list renamed');
  h.backDialog();
  openDiscover(h);
  h.tapAction('presetAdd', 'app/0', 'modal');
  assert.equal(listsOf(4), 1, 'Add to My presets');
  h.backDialog();
  openMine(h);
  h.tapAction('presetImport', null, 'modal');
  type(h, 'text', presets.toText({ name: 'Mine', watch: 'emery', version: '3.6.0', values: { theme: 'light' } }));
  h.tapAction('presetImportAdd', null, 'modal');
  assert.equal(listsOf(5), 1, 'Import');
  ['dark', 'light'].forEach((theme) => {
    h.S.theme = theme;
    h.ctx.render();
  });
  assert.deepEqual([3, 4, 5].map(listsOf), [2, 1, 1], 'nor at a change of the look');
});

test('a screen reader hears where New preset in My presets took the switcher from inside the window, the rest of the '
  + 'page inert under it', (t) => {
  const h = page(t);
  openMine(h);
  h.modal.open = true;   // the native <dialog> after showModal()
  h.modal.appendChild = (c) => { c.parentNode = h.modal; return c; };
  h.tapAction('presetSave', 'window', 'modal');
  h.tapAction('presetNameOk', null, 'modal');
  assert.equal(said(h), 'Preset 3, preset 3 of 3');
  assert.equal(h.window.document.getElementById('ui-live').parentNode, h.modal, 'said from the window');
});

test('a rename is held to the room an addition leaves, as New preset is: a longer name past it keeps the old one; a shorter one is taken',
  async (t) => {
    const small = { name: 'Small', watch: 'emery', version: '3.7.0', build: 'dev', values: {} };
    /**
     * Rename the list's first preset to a name of wide characters, which packs to many more.
     * @param {Object} h The harness, My presets open.
     * @returns {void}
     */
    const renameLong = (h) => {
      h.tapAction('presetRename', 0, 'modal');
      type(h, 'name', 'A name of wide characters: 日本語の名前です');
      h.tapAction('presetNameOk', null, 'modal');
    };
    const refused = /There(&#39;|')s no room for this name\. To make room, delete a preset, or enter a shorter name\./;
    // A list an addition could still fill, but for a few characters: a longer name is held to the
    // same room, never to all of ROOM (saved-presets.js editFits), so the list the page hands back
    // has the room a Delete may take on every watch.
    const near = listLeaving(presets.SPARE + 10, [small]);
    assert.ok(presets.fits(near) && presets.ROOM - presets.SPARE - presets.packedSize(near) < 20,
      'premise: room for a few characters more');
    const g = page(t, { userData: { presets: near } });
    openMine(g);
    renameLong(g);
    assert.match(g.win(), refused);
    g.tapAction('presetCancel', null, 'modal');
    assert.deepEqual(namesIn(g), ['Small', 'Big'], 'the name stays as it was');
    // A list as the phone may hand one: past what an addition may fill, within ROOM (a Delete since
    // changed how the presets after it pack).
    const big = listLeaving(presets.SPARE / 2, [small]);
    assert.ok(!presets.fits(big) && presets.packedSize(big) <= presets.ROOM, 'premise: within ROOM, no room to add');
    const h = page(t, { userData: { presets: big } });
    openMine(h);
    renameLong(h);
    assert.match(h.win(), refused);
    assert.ok(h.win().indexOf('data-preset-field="name"') !== -1, 'the name field stays open');
    h.tapAction('presetCancel', null, 'modal');
    assert.deepEqual(namesIn(h), ['Small', 'Big'], 'the name stays as it was');
    h.tapAction('presetRename', 0, 'modal');
    type(h, 'name', 'Sm');
    h.tapAction('presetNameOk', null, 'modal');
    assert.deepEqual(namesIn(h), ['Sm', 'Big'], 'a shorter one is taken');
    assert.doesNotMatch(h.win(), /no room for this name/);
    const blob = await h.save();
    assert.ok(presets.packedSize(savedList(blob)) <= presets.ROOM, 'the phone keeps the list whole');
    assert.equal(presets.cleanList(savedList(blob)).length, 2);
  });

test('a new install\'s My presets starts empty, and Discover presets holds the app\'s; a stored list stays as it is',
  async (t) => {
    // The owner, 13 Dec: "the all becomes my presets", the user's own; "Then I can add many to the discover".
    const fresh = page(t, { userData: { presets: null }, apps: [TEST_APP_PRESET] });
    assert.equal(presetsCard(fresh).count, '0');
    openMine(fresh);
    assert.deepEqual(rows(fresh), [], 'no preset');
    assert.ok(fresh.win().indexOf('0 of ' + presets.MAX_PRESETS + ' presets') !== -1, 'New preset counts none');
    ['presetSave', 'presetImport'].forEach((a) => assert.ok(fresh.win().indexOf('data-action="' + a + '"') !== -1, a));
    fresh.backDialog();
    openDiscover(fresh);
    assert.deepEqual(rows(fresh).map((r) => [r.name, r.line, r.mine]), [['Rain test', 'Pebble Time 2 · 2 screens', false]],
      'shown as any preset');
    fresh.backDialog();
    assert.equal('presets' in await fresh.save(), false, 'a Save that didn\'t touch the list stores none');
    const stored = page(t, { apps: [TEST_APP_PRESET] });
    openMine(stored);
    assert.deepEqual(namesIn(stored), ['Rain focus', 'Daylight'], 'stored');
  });

test('New preset keeps the page\'s look under a name, from the window too, and Save hands the list to the phone', async (t) => {
  const h = page(t);
  h.S.theme = 'light';
  h.S.owmApiKey = 'OWM_SECRET';
  h.ctx.render();
  openMine(h);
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

test('Enter in the name field is OK: in the Presets card, in My presets, and as a preset is renamed', (t) => {
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' } });
  h.tapAction('presetSave', 'card');
  type(h, 'name', 'Day');
  assert.equal(pressEnter(h, 'name', 'scroll'), true);
  assert.equal(switcher(h).name, 'Day', 'saved, the one on');
  openMine(h);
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
  h.tapAction('presetSave', 'card');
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
  openMine(h);
  h.tapAction('presetApply', 0, 'modal');
  assert.equal(h.S.featureTipsAck, true, 'what the visit answered stays');
  assert.equal(h.S.viewBody1, 'radar');
  assert.equal(h.S.radarColor, 'white');
  assert.equal(h.S.theme, 'dark', 'the theme the preset left out is back at its default');
  assert.equal(h.S.provider, 'dwd');
  assert.equal(h.S.location, '52.52,13.40');
  openMine(h);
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
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Your settings', 'Not saved as a preset']);
  h.tapAction('presetNext');
  h.tapAction('presetPrev');
  assert.deepEqual(h.stored(), opened, 'and back to them');
});

test('a hostile name the phone hands over is escaped in the switcher and in My presets', (t) => {
  // The phone cleans the stored list as it reads it (test/settings/adapter/saved-presets-store.test.js): a
  // name is any text.
  const h = page(t, { cfg: { provider: 'dwd', theme: 'light' }, userData: { presets: [{ name: '<img src=x onerror=alert(1)>',
    watch: 'emery', values: { theme: 'light' } }] } });
  assert.equal(h.html().indexOf('<img src=x'), -1, 'the name is escaped');
  assert.ok(h.html().indexOf('<div class="prs-name">&lt;img src=x onerror=alert(1)&gt;</div>') !== -1, 'it is on');
  openMine(h);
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

test('4 heavy presets saved before leave room for the rest: the last saves, and then the Presets card says the list is full',
  async (t) => {
  const look = require('../../../src/pkjs/page/settings/saved-presets-look.js');
  const { stored, schema, env } = heavySettings();
  const lean = look.makePreset(schema, stored, env, '', '3.7.0');
  // As the phone stored them before: the graphs' JSON text, every value of each.
  const old = ['One', 'Two', 'Three', 'Four'].map((name) => Object.assign({}, lean, { name: name,
    values: Object.assign({}, lean.values, { graphStyles: stored.graphStyles }) }));
  const h = page(t, { cfg: stored, userData: { presets: old } });
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['One', '1 of 4'], 'the look the page opened on is theirs');
  openMine(h);
  assert.deepEqual(namesIn(h), ['One', 'Two', 'Three', 'Four'], 'the phone hands over every one');
  assert.ok(h.win().indexOf('4 of ' + presets.MAX_PRESETS + ' presets') !== -1);
  const copied = [];
  h.window.PConf.copyText = (text) => { copied.push(text); };
  h.tapAction('presetCopy', 0, 'modal');
  h.tapAction('presetCopyClose', null, 'modal');
  assert.deepEqual(copied, [presets.toText(Object.assign({}, lean, { name: 'One' }))],
    'Copy of one saved before gives the text a preset saved now would');
  h.backDialog();
  for (let n = 5; n <= presets.MAX_PRESETS; n += 1) {
    h.tapAction('presetSave', 'card');
    h.tapAction('presetNameOk');
    assert.equal(switcher(h).sub, n + ' of ' + n, 'preset ' + n + ' saved');
    assert.equal(h.html().indexOf('no room'), -1, 'preset ' + n + ': no word of room');
  }
  assert.equal(presetsCard(h).foot, 'You have ' + presets.MAX_PRESETS + ' presets, the most there can be. To save or add '
    + 'another, delete one first.', 'the Presets card says the list is full');
  const blob = await h.save();
  assert.equal(savedList(blob).length, presets.MAX_PRESETS);
  assert.ok(presets.fits(savedList(blob)), 'the phone keeps them all: ' + presets.packedSize(savedList(blob))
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
  openMine(h);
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

test('the app\'s presets take the same re-tune as Discover presets\' Apply tries them, and as one added is applied',
  (t) => {
    const expected = Object.assign({}, NEW_PRECIP, PICKED);
    const h = page(t, { userData: { presets: null },
      apps: [{ id: 'old-rain', text: presets.toText(rainPreset('3.6.1', 'emery')) }] });
    openDiscover(h);
    h.tapAction('presetTry', 'app/0', 'modal');
    assert.deepEqual(darkPrecipOf(h.S), expected, 'the flat keys');
    assert.deepEqual(graphsOf(h.S), [expected, expected], 'graph 2 and the template graph');
    h.revert();
    openDiscover(h);
    h.tapAction('presetAdd', 'app/0', 'modal');
    h.backDialog();
    h.tapAction('presetNext');
    assert.equal(switcher(h).sub, '1 of 1', 'premise: the copy in My presets');
    assert.deepEqual(darkPrecipOf(h.S), expected, 'the copy too');
  });

// ── Discover presets: a preset tried ───────────────────────────────────────────
// Discover presets' Apply puts a preset's look on the page at once, as an arrow does, and saves nothing
// to My presets (saved-presets-page.js presetTry; saved-presets-on.js triedTo). The switcher shows it
// while no preset of My presets is on; it is no stop of the arrows.

test('Discover presets\' Apply tries a preset on the page at once, nothing saved: the switcher names it, not in My presets',
  async (t) => {
    const h = page(t, { cfg: { provider: 'dwd', theme: 'light' }, apps: [TEST_APP_PRESET] });
    openDiscover(h);
    assert.deepEqual(rows(h).map((r) => [r.name, r.on, r.apply, r.mine]), [['Rain test', false, true, false]]);
    h.tapAction('presetTry', 'app/0', 'modal');
    assert.equal(h.win().indexOf('esheet-ttl-discoverPresets'), -1, 'Apply closes the window');
    assert.deepEqual(switcher(h), { name: 'Rain test', sub: 'Not in My presets', live: true,
      said: 'Rain test, not in My presets' });
    assert.deepEqual([h.S.timeFont, h.S.radarColor, h.S.viewLower0], ['bitham', 'white', 'radar'], 'its look on the page');
    assert.equal(h.S.theme, 'dark', 'the theme it leaves out at its default');
    assert.equal(hintOf(h), 'Tap a screen to edit it, or swipe to change the preset.');
    assert.equal(presetsCard(h).count, '2', 'My presets as it was');
    openDiscover(h);
    assert.deepEqual(rows(h).map((r) => [r.name, r.on]), [['Rain test', true]], 'on, in the window');
    h.backDialog();
    const blob = await h.save();
    assert.equal('presets' in blob, false, 'nothing saved to My presets');
    assert.equal(blob.timeFont, 'bitham', 'Save keeps the look, as it keeps any change');
  });

test('the next arrow or swipe leaves a preset tried, which is no stop, and goes on from Your settings\' place', (t) => {
  /** @returns {Object} A page with the two saved presets, Rain test tried from Your settings. */
  const tried = () => {
    const h = page(t, { cfg: { provider: 'dwd', theme: 'light' }, apps: [TEST_APP_PRESET] });
    h.opened = h.stored();
    openDiscover(h);
    h.tapAction('presetTry', 'app/0', 'modal');
    assert.equal(switcher(h).name, 'Rain test', 'premise: tried');
    return h;
  };
  const h = tried();
  h.tapAction('presetNext');
  assert.deepEqual(switcher(h), { name: 'Rain focus', sub: '1 of 2', live: true, said: 'Rain focus, preset 1 of 2' },
    '›: the stop after Your settings');
  h.tapAction('presetNext');
  h.tapAction('presetNext');
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Your settings', 'Not saved as a preset'], 'round');
  assert.deepEqual(h.stored(), h.opened, 'the look the page opened on, kept as the Apply left it');
  h.tapAction('presetNext');
  h.tapAction('presetNext');
  h.tapAction('presetNext');
  assert.equal(switcher(h).name, 'Your settings', 'Rain test is no stop');
  const back = tried();
  back.tapAction('presetPrev');
  assert.deepEqual([switcher(back).name, switcher(back).sub], ['Daylight', '2 of 2'], '‹: the last stop');
  const swiped = tried();
  finger(swiped, SWITCHER, -80, 0);
  assert.equal(switcher(swiped).name, 'Rain focus', 'a swipe to the left: as ›');
});

test('a preset tried after another, or from a preset of My presets, keeps Your settings as they were', (t) => {
  const calm = { id: 'test-calm', text: presets.toText({ name: 'Calm test', watch: 'emery', values: { theme: 'light' } }) };
  const h = page(t, { cfg: { provider: 'dwd', statusTopLeft: 'humidity' }, apps: [TEST_APP_PRESET, calm] });
  const opened = h.stored();
  openDiscover(h);
  h.tapAction('presetTry', 'app/0', 'modal');
  openDiscover(h);
  h.tapAction('presetTry', 'app/1', 'modal');
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Calm test', 'Not in My presets'], 'the second tried');
  h.tapAction('presetPrev');
  assert.equal(switcher(h).name, 'Daylight', '‹: the last stop');
  h.tapAction('presetNext');
  assert.equal(switcher(h).name, 'Your settings');
  assert.deepEqual(h.stored(), opened, 'Your settings as the first Apply left them, not as the preset tried before');
  // From a preset of My presets, which keeps no Your settings: ‹ still goes to the last stop, › to the first.
  for (const [step, name] of [['presetPrev', 'Daylight'], ['presetNext', 'Rain focus']]) {
    const on = page(t, { cfg: { provider: 'dwd', theme: 'light', timeFont: 'bitham' }, apps: [TEST_APP_PRESET] });
    assert.equal(switcher(on).name, 'Daylight', 'premise: a preset on');
    openDiscover(on);
    on.tapAction('presetTry', 'app/0', 'modal');
    on.tapAction(step);
    assert.equal(switcher(on).name, name, step);
  }
});

test('with My presets empty, a preset tried takes the switcher; an arrow goes back to Your settings, and the switcher '
  + 'with it', (t) => {
  for (const watch of ['emery', 'aplite']) {
    const h = page(t, { platform: watch, userData: { presets: null }, apps: [TEST_APP_PRESET] });
    const opened = h.stored();
    assert.equal(switcher(h), null, watch + ': premise, no switcher');
    openDiscover(h);
    h.tapAction('presetTry', 'app/0', 'modal');
    assert.deepEqual(switcher(h), { name: 'Rain test', sub: 'Not in My presets', live: true,
      said: 'Rain test, not in My presets' }, watch);
    assert.equal(hintOf(h), watch === 'aplite' ? 'Swipe to change the preset.'
      : 'Tap a screen to edit it, or swipe to change the preset.', watch);
    finger(h, PICTURE, -80, 0);
    assert.equal(switcher(h), null, watch + ': a swipe, as ›: back to Your settings, and no switcher');
    assert.deepEqual(h.stored(), opened, watch + ': the look the page opened on');
    assert.equal(said(h), 'Your settings, not saved as a preset', watch + ': a screen reader hears where it went');
    assert.equal(hintOf(h), watch === 'aplite' ? null : 'Tap a screen to edit it.', watch);
  }
});

test('a preset tried shows while the settings are as it left them or it is on; one My presets holds shows as that one',
  (t) => {
    const h = page(t, { apps: [TEST_APP_PRESET] });
    openDiscover(h);
    h.tapAction('presetTry', 'app/0', 'modal');
    h.S.location = '52.52,13.40';
    h.ctx.render();
    assert.equal(switcher(h).name, 'Rain test', 'a change outside the look keeps it');
    h.S.timeFont = 'leco';
    h.ctx.render();
    assert.deepEqual([switcher(h).name, switcher(h).sub], ['Your settings', 'Not saved as a preset'], 'a look of its own');
    h.S.timeFont = 'bitham';
    h.ctx.render();
    assert.deepEqual([switcher(h).name, switcher(h).sub], ['Rain test', 'Not in My presets'], 'on again');
    // Added to My presets: its copy is on, and the switcher shows where it is there.
    openDiscover(h);
    h.tapAction('presetAdd', 'app/0', 'modal');
    h.tapAction('presetTry', 'app/0', 'modal');
    assert.deepEqual(switcher(h), { name: 'Rain test', sub: '3 of 3', live: true, said: 'Rain test, preset 3 of 3' });
  });

test('Discover presets\' Apply, My presets\' Apply and an arrow each leave the last one\'s preset behind', (t) => {
  const h = page(t, { apps: [TEST_APP_PRESET] });
  openDiscover(h);
  h.tapAction('presetTry', 'app/0', 'modal');
  openMine(h);
  h.tapAction('presetApply', 1, 'modal');
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Daylight', '2 of 2'], 'My presets\' Apply');
  openDiscover(h);
  h.tapAction('presetTry', 'app/0', 'modal');
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Rain test', 'Not in My presets'], 'tried after it');
  h.revert();
  assert.deepEqual([switcher(h).name, switcher(h).sub], ['Your settings', 'Not saved as a preset'],
    'Revert puts the look back, and the preset tried goes with it');
});

