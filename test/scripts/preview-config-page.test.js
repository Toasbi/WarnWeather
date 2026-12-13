// test/scripts/preview-config-page.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const preview = require('../../scripts/preview-config-page.js');
const build = require('../../scripts/build-config-page.js');
const { installFakeStorage } = require('../helpers/clay-harness.js');

test('dev preview page injects the preview palette into userData', () => {
  const html = preview.run({ platform: 'basalt' });
  // Assert the injected userData itself (only present when the palette is injected), NOT a
  // bare substring that also matches the CSS class or the blocks.js fallback source. It is
  // written as a JavaScript literal (config-ui inlineScriptLiteral): bare keys, no blanks.
  const from = html.indexOf('INJECTED_USERDATA={palette:{');
  assert.ok(from >= 0, 'palette object is injected into INJECTED_USERDATA');
  const injected = html.slice(from, html.indexOf(';INJECTED_RETURN=', from));
  // The graph's line/fill colours are NOT in here any more — preview-forecast.js resolves
  // those live from `state` through line-style.js. The rain-tier ramp still is, and it
  // comes from rain-tier.buildPalette, so pin one of its bands.
  assert.ok(injected.indexOf('rainTiers:[{from:0,') >= 0,
    'injected palette carries the watch rain-tier ramp (not the source fallback literal)');
});

test('parseArgs treats a lone platform name as the platform, not the output path', () => {
  // The foot-gun: `mise preview-config aplite` used to write a file named "aplite"
  // rendered as basalt. A bare platform name should select the platform and keep the
  // default output path.
  const r = preview.parseArgs(['aplite']);
  assert.equal(r.platform, 'aplite');
  assert.equal(r.out, preview.DEFAULT_OUT);
});

test('parseArgs treats a lone non-platform arg as the output path (basalt default)', () => {
  const r = preview.parseArgs(['preview.html']);
  assert.equal(r.out, 'preview.html');
  assert.equal(r.platform, 'basalt');
});

test('parseArgs accepts the documented [out] [platform] order', () => {
  const r = preview.parseArgs(['preview.html', 'aplite']);
  assert.equal(r.out, 'preview.html');
  assert.equal(r.platform, 'aplite');
});

test('parseArgs is order-independent for [platform] [out]', () => {
  const r = preview.parseArgs(['aplite', 'preview.html']);
  assert.equal(r.out, 'preview.html');
  assert.equal(r.platform, 'aplite');
});

test('parseArgs knows every platform the app builds for', () => {
  const targets = require('../../package.template.json').pebble.targetPlatforms;
  targets.forEach((p) => assert.equal(preview.parseArgs([p]).platform, p, p));
});

test('parseArgs with no args uses defaults', () => {
  const r = preview.parseArgs([]);
  assert.equal(r.out, preview.DEFAULT_OUT);
  assert.equal(r.platform, 'basalt');
});

// Regression: these two entrypoints build the SAME page (dev preview vs. the
// real shipped page), and they used to do it from two hand-kept lists. A file
// added to one and forgotten in the other rendered fine through whichever
// entrypoint got the fix and silently threw in the webview through the other —
// exactly how the Layout tab broke, and later how the preview came to load the
// Weather tab's stylesheet before the module whose settle curve it bakes in.
// The preview now READS the build's list, so the fix is structural and the
// assertion is identity: comparing contents would pass against a re-introduced
// copy that merely happens to match today.
test('preview-config-page.js bundles the build\'s own app-file list, not a copy of it', () => {
  assert.ok(Array.isArray(build.APP_FILES) && build.APP_FILES.length > 30,
    'the build has a list to share');
  assert.equal(preview.APP_FILES, build.APP_FILES,
    'the preview re-exports the build\'s array itself — a second list cannot drift '
    + 'because there is no second list');
});

test('the preview\'s Plugin value dialog shows the value read last for a slot on the fifth complication', (t) => {
  const page = require('../../src/pkjs/page/status-bars/plugin-value-page.js');
  const env = preview.envFor('basalt');
  global.INJECTED_USERDATA = preview.previewPlugins(env);
  t.after(() => { delete global.INJECTED_USERDATA; });
  const S = { statusTopLeft: 'pluginValue', statusTopLeftPluginValueValues: 'c4', statusTopLeftPluginValueText: '{1}' };
  const shown = page.cardOf(S, 'statusTopLeft').rows[0].shown;
  assert.ok(shown && shown !== '--', 'the value\'s row shows it, handed as the phone hands it: ' + shown);
  assert.notEqual(page.barText(S, 19, 'statusTopLeft'), '--', 'and in the bars\' pictures');
  assert.deepEqual(preview.previewPlugins(preview.envFor('aplite')), {}, 'none on aplite');
});

test('the preview hands the page the build\'s profile, the app\'s presets, and PREVIEW_PRESETS=1 two saved presets', (t) => {
  const keep = { PREVIEW_BUILD_PROFILE: process.env.PREVIEW_BUILD_PROFILE, PREVIEW_PRESETS: process.env.PREVIEW_PRESETS };
  t.after(() => {
    Object.keys(keep).forEach((k) => {
      if (keep[k] === undefined) { delete process.env[k]; } else { process.env[k] = keep[k]; }
    });
  });
  delete process.env.PREVIEW_BUILD_PROFILE;
  let pkgProfile = 'release';
  try { pkgProfile = require('../../package.json').buildProfile || 'release'; } catch (e) { /* no package.json */ }
  assert.equal(preview.envFor('emery').buildProfile, pkgProfile, 'package.json\'s profile by default');
  process.env.PREVIEW_BUILD_PROFILE = 'dev';
  assert.equal(preview.envFor('emery').buildProfile, 'dev');
  delete process.env.PREVIEW_PRESETS;
  // What the phone hands over (saved-presets-store.js forPage), with nothing stored: a new install's.
  installFakeStorage();
  t.after(() => { delete global.localStorage; });
  const store = require('../../src/pkjs/settings/adapter/saved-presets-store.js');
  const presets = require('../../src/pkjs/settings/domain/saved-presets.js');
  assert.deepEqual(preview.previewPresets('emery'), store.forPage('emery'), 'by default what a new install gets');
  assert.deepEqual(presets.pageLists(preview.previewPresets('emery').presets).list, [], 'none of its own');
  process.env.PREVIEW_PRESETS = '1';
  const handed = presets.pageLists(preview.previewPresets('emery').presets);
  assert.deepEqual(handed.app, presets.pageLists(store.forPage('emery').presets).app,
    'the watch\'s app\'s presets beside them, for Discover presets');
  assert.notDeepEqual(handed.app, presets.pageLists(preview.previewPresets('basalt').presets).app,
    'each watch\'s own');
  assert.deepEqual(handed.list.map((p) => [p.id, p.name]), [['', 'Rain focus'], ['', 'Daylight']],
    'cleaned as the phone hands them over');
  const html = preview.run({ platform: 'emery', cfg: { onboardingDone: true } });
  assert.ok(html.indexOf("presets:'" + preview.previewPresets('emery').presets + "'") !== -1,
    'the presets ride userData, packed as the phone hands them over, the watch\'s');
  const basalt = preview.run({ platform: 'basalt', cfg: { onboardingDone: true } });
  assert.ok(basalt.indexOf("presets:'" + preview.previewPresets('basalt').presets + "'") !== -1,
    'a Pebble Time\'s page gets its own');
});
