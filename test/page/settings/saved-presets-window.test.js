'use strict';
// test/page/settings/saved-presets-window.test.js
// The All presets window (page/settings/saved-presets-window.js) on the real generated page: its rows
// in their order, the one on first and marked On, each row's pictures (drawn as the screen editor
// draws them, the first rows at once and a row a frame after, kept for the settings they were drawn
// over), its top (New preset, Import preset and how many there are), and Copy, Delete and Import in
// it; and the presets' one stylesheet. The taps' rules and the list are
// test/page/settings/saved-presets-page.test.js's, which preset is on saved-presets-on.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const { TEST_APP_PRESET } = require('../../helpers/app-presets.js');
const { heavySettings } = require('../../helpers/heavy-look.js');
const { SAVED, page, type, switcher, openWindow, rows, namesIn } = require('../../helpers/presets-page.js');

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

test('the window draws a preset from the Apply its on check worked out', (t) => {
  const h = page(t);
  const applies = t.mock.method(h.window.SavedPresetsLook, 'applyPlan');
  openWindow(h);
  h.fill();
  assert.deepEqual(namesIn(h), ['Your settings', 'Rain focus', 'Daylight'], 'premise: no preset on');
  assert.equal(applies.mock.callCount(), 0, 'the on check worked out both as the page opened');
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
