// scripts/preview-config-page.js — repo-root wrapper: renders a browser-openable preview of
// WarnWeather's config page (real schema + blocks + onBuild hooks injected) so the settings UI
// can be eyeballed in a desktop browser without the emulator. The output IS the live page —
// tabs, toggles, selects, and the color picker all work. Reads shell.html + lib + app files fresh
// each run, so it always reflects the current source (no need to regenerate page.generated.js).
// Usage: node scripts/preview-config-page.js [out] [platform]
//   platform: any of package.template.json's targetPlatforms   (default basalt)
'use strict';
var fs = require('fs');
var path = require('path');
var build = require('../src/pkjs/config-ui/scripts/build-page.js');

var ROOT = path.join(__dirname, '..');
var platformLib = require(path.join(ROOT, 'src/pkjs/config-ui/lib/platform.js'));
var schema = require(path.join(ROOT, 'src/pkjs/page/settings/schema.js'));
var previewPalette = require(path.join(ROOT, 'src/pkjs/theme/domain/preview-palette.js'));
var notices = require(path.join(ROOT, 'src/pkjs/notices/adapter/notices.js'));
var warnings = require(path.join(ROOT, 'src/pkjs/notices/domain/warnings.js'));
var featureTips = require(path.join(ROOT, 'src/pkjs/notices/domain/feature-tips.js'));
var gpsFailure = require(path.join(ROOT, 'src/pkjs/weather/adapter/location.js')).gpsFailure;
var pluginValueList = require(path.join(ROOT, 'src/pkjs/status-bars/domain/plugin-value-list.js'));
var pluginReads = require(path.join(ROOT, 'src/pkjs/status-bars/domain/plugin-reads.js'));
var pluginValues = require(path.join(ROOT, 'src/pkjs/status-bars/domain/plugin-values.js'));
var statusLineCatalog = require(path.join(ROOT, 'src/pkjs/status-bars/domain/status-line-catalog.js'));
var presetsDomain = require(path.join(ROOT, 'src/pkjs/settings/domain/saved-presets.js'));
var appPresets = require(path.join(ROOT, 'src/pkjs/settings/domain/app-presets.js'));
// The bundle IS the build's bundle: same files, same order. It used to be a
// second copy of the list, which is exactly how the preview came to load the
// Weather tab's stylesheet before the module whose settle curve it bakes in.
var APP_FILES = require('./build-config-page.js').APP_FILES;
var DEFAULT_OUT = path.join(ROOT, 'build/config-ui-preview.html');
var PACKAGE = require(path.join(ROOT, 'package.template.json'));
// The watches the app builds for: a bare name among them picks the platform.
var PLATFORMS = PACKAGE.pebble.targetPlatforms;

// Parse CLI positionals into { out, platform } order-independently. A bare platform
// name (e.g. `mise preview-config aplite`) selects the platform and keeps the default
// output path — otherwise the arg would be taken as a filename and written as a stray
// extensionless "aplite" file rendered in the default (basalt) colors.
function parseArgs(args) {
  args = args || [];
  var out = null;
  var platform = null;
  for (var i = 0; i < args.length; i++) {
    var a = args[i];
    if (platform === null && PLATFORMS.indexOf(a) !== -1) {
      platform = a;
    } else if (out === null) {
      out = a;
    }
  }
  return { out: out || DEFAULT_OUT, platform: platform || 'basalt' };
}

// Delegate to the platform SoT (platform.js) so color/round/health env-gates
// render exactly as they would on-watch — no duplicated platform table here.
//
// computeEnv() answers only what the PLATFORM determines. Phone-runtime
// capabilities are overlaid by index.js at generateUrl() time (env:
// {phoneBattery: ...}), which this script bypasses — so without this overlay the
// preview silently omits every phone-gated item and cannot be used to review them.
// Default on, because the preview exists to eyeball items that exist; set
// PREVIEW_PHONE_BATTERY=0 to see the slot dropdown of a phone that cannot tell its charge.
function envFor(platform) {
  var env = platformLib.computeEnv({ platform: platform });
  env.phoneBattery = process.env.PREVIEW_PHONE_BATTERY !== '0';
  // Likewise whether the Pebble app can read plugins (the watch battery's days left);
  // PREVIEW_PLUGINS=0 shows the page of a Pebble app without them.
  env.plugins = process.env.PREVIEW_PLUGINS !== '0';
  // And the build's profile, as index.js hands it over (package.json's buildProfile): a preset
  // saved on the page names it. PREVIEW_BUILD_PROFILE=release shows a release build's page.
  env.buildProfile = process.env.PREVIEW_BUILD_PROFILE || buildProfile();
  return env;
}

/**
 * The build profile of the package the page is built from (package.json, which
 * prepare-package.sh writes from the template and a profile), 'release' without one.
 * @returns {string}
 */
function buildProfile() {
  try {
    return require(path.join(ROOT, 'package.json')).buildProfile || 'release';
  } catch (e) {
    return 'release';
  }
}

// PREVIEW_PRESETS=1: two saved presets in the presets (the switcher under the Watchface tab's watch
// and All presets), as a phone that holds them hands them over: cleaned, with the app's presets for
// Restore (userData.presets and userData.appPresets; settings/adapter/saved-presets-store.js
// forPage). Without it the presets are what a new install sees: the app's presets
// (settings/domain/app-presets.js).
function previewPresets() {
  var version = process.env.NEWS_PREVIEW_VERSION || '9.9.9';
  var list = process.env.PREVIEW_PRESETS !== '1' ? appPresets.startList() : presetsDomain.cleanList([
    { name: 'Rain focus', watch: 'emery', version: version, build: 'dev', values: {
      layoutPreset: 'custom', viewCount: '2', viewUpper0: 'weather', viewLower0: 'radar', viewBody1: 'radar',
      radarColor: 'white', statusTopLeft: 'uv' } },
    { name: 'Daylight', watch: 'basalt', version: version, build: 'dev', values: {
      layoutPreset: 'custom', theme: 'light', timeFont: 'bitham', colorTime: '#0000AA' } }
  ]);
  return { presets: list, appPresets: appPresets.forRestore(list) };
}

// PREVIEW_TIPS=1: the card of new features to try (Watchface tab), as an install from
// before the tips sees it after an update: every tip this watch and phone can use
// (feature-tips.js). Off by default, as on a fresh install.
function previewTips(env) {
  if (process.env.PREVIEW_TIPS !== '1') { return {}; }
  return { featureTips: featureTips.forPage(featureTips.pending([], env)) };
}

// PREVIEW_NOTICES=1: the fetch-error notices as the header's warnings (warnings-panel.js) and
// the Advanced tab's last-attempt line as a failing install sees them. The notices come from
// notices.js's own noticeForFailure and become warnings through warnings.js, so the copy is
// the phone's and the page's, not a mock-up. The three location readings share one key, as on a
// phone: the list shows the first.
function previewFailureData() {
  if (process.env.PREVIEW_NOTICES !== '1') { return {}; }
  var now = Date.now();
  var gps = gpsFailure({ code: 1, message: 'Location permission not granted' });
  var list = [
    notices.noticeForFailure({ stage: 'provider_data', code: 'owm_status_401' }, 'OpenWeatherMap', now - 3 * 3600 * 1000),
    notices.noticeForFailure(gpsFailure({ code: 3, message: '' }), 'Met.no', now - 3 * 3600 * 1000),
    notices.noticeForFailure(gpsFailure({ code: 1, message: 'Location not available' }), 'Met.no', now - 2 * 3600 * 1000),
    notices.noticeForFailure(gps, 'Met.no', now - 20 * 60 * 1000)
  ];
  var facts = { settings: {}, watchInfo: null, notices: list, providerName: 'OpenWeatherMap', keyResults: null,
    keySources: null, place: null, plugins: { available: true, list: [] }, pluginReads: {},
    countdownReads: {}, countdownWaits: {}, countdownUnheard: [], notifications: null };
  return {
    warnings: warnings.track(warnings.derive(facts), {}, now).list,
    lastFetchSuccess: JSON.stringify({ time: new Date(now - 26 * 3600 * 1000), id: 'metno', name: 'Met.no' }),
    lastFetchAttempt: JSON.stringify({ time: new Date(now - 20 * 60 * 1000), id: 'metno', name: 'Met.no', error: gps })
  };
}

/**
 * The Plugin value slot's dialog (plugin-value-page.js): what a phone with the Phone plugin,
 * Muninn and the Pebble app's Weather, Calendar and Preferences plugins lists
 * (plugin-value-list.js listOf, from what Pebble.enumeratePlugins() would hand over and what
 * package.template.json declares, keyed as index.js declaredPermissions keys it), with the
 * Pebble app's own four complications and the time of Muninn's last estimate in the fifth
 * place. The value read last, five minutes ago, is that time, which the dialog's last line and
 * the bars' pictures show once a slot picks the fifth complication: handed under that place's
 * key, as the phone hands a complication's value (plugin-value-source.js forPage). Left out
 * where the status lists leave the item out, as the phone leaves them out (index.js): on
 * aplite, and with PREVIEW_PLUGINS=0.
 * @param {Object} env The preview's env (envFor).
 * @returns {{plugins: (Array<Object>|undefined), pluginValues: (Object|undefined)}} userData's
 *   plugins and pluginValues, or neither.
 */
function previewPlugins(env) {
  if (!statusLineCatalog.itemAvailable(statusLineCatalog.byCode('pluginValue'), null, env)) { return {}; }
  var prefs = pluginValues.PREFERENCES;
  var plugins = [
    { uuid: '00000000-0000-0000-0001-000000000001', name: 'Phone', sources: [{ category: 'phone',
      items: ['phone_state'], properties: { battery_level: ['numericValue', 'shortText'], cell: ['shortText'],
        wifi: ['boolean', 'shortText'], mobile_data: ['boolean', 'shortText'] } }] },
    { uuid: 'd008a08a-6e34-4cc4-98dc-bae02ce5e087', name: 'Muninn', sources: [{ category: 'muninn',
      items: ['stats'], properties: { daysRemaining: ['numericValue', 'shortText'],
        batteryLife: ['numericValue', 'shortText'], updatedAt: ['numericValue'] } }] },
    { uuid: '00000000-0000-0000-0001-000000000002', name: 'Weather', sources: [{ category: 'weather',
      items: ['location'], properties: { temperature: ['shortText'], condition: ['shortText'],
        sunrise: ['timestamp'] }, supportsMultiple: true, callerPermissions: [{ name: 'Location' }] }] },
    { uuid: '00000000-0000-0000-0001-000000000004', name: 'Calendar', sources: [{ category: 'calendar',
      items: ['event'], properties: { starts_at: ['shortText', 'timestamp'] }, supportsMultiple: true,
      callerPermissions: [{ name: 'Calendar' }] }] },
    { uuid: prefs, name: 'Preferences', sources: [{ category: 'preferences', items: ['complications'],
      properties: { category: ['shortText'], item: ['shortText'], index: ['numericValue'],
        property: ['shortText'] }, supportsMultiple: true }] }];
  var known = [['weather', 'location', 'temperature'], ['phone', 'phone_state', 'battery_level'],
    ['calendar', 'event', 'starts_at'], ['weather', 'location', 'condition'], ['muninn', 'stats', 'updatedAt']]
    .map(function (c, i) { return { position: i, category: c[0], item: c[1], index: 0, property: c[2] }; });
  var estimated = Date.now() - 2 * 60 * 60 * 1000;
  var place = prefs + '/preferences/complications/4';
  var values = {};
  values[place] = { source: place + '/muninn/stats/0/updatedAt', at: Date.now() - 5 * 60 * 1000, validUntil: null,
    reading: { short: null, time: estimated, number: estimated, unit: null, state: null, long: null } };
  return {
    // The build adds to what the template declares only its own endpoints' hosts
    // (scripts/lib/uses-permissions.js), which no plugin here asks for.
    plugins: pluginValueList.listOf(plugins, pluginReads.declaredKeys(PACKAGE.pebble.usesPermissions), '', known),
    pluginValues: values
  };
}

/**
 * The preview page.
 * @param {{platform: ?string, cfg: ?Object, userData: ?Object}} [opts] The watch (basalt by
 *   default); the stored settings the page opens on, as the page holds them (colors '#RRGGBB'; a
 *   fresh install's by default, which opens setup); more userData, over the preview's own.
 * @returns {string} The page's HTML.
 */
function run(opts) {
  opts = opts || {};
  var env = envFor(opts.platform || 'basalt');
  return build.previewPage({
    appFiles: APP_FILES,
    schema: schema,
    env: env,
    cfg: opts.cfg || {},
    userData: Object.assign({
      palette: previewPalette.buildPreviewPalette(),
      // Weather-tab "Current" chip seed (Berlin). The graphs themselves fetch
      // live from the desktop browser — file:// pages get real CORS answers
      // from Open-Meteo/Brightsky, so the tab is fully reviewable here.
      graphsSeed: { lat: 52.52, lon: 13.405, name: 'Berlin', gps: true },
      newsEndpoint: process.env.NEWS_ENDPOINT || '',
      // The Rainbow key Test button's proxy (key-check mode). Unset = the button says
      // the test isn't available; point it at a local `supabase functions serve` stack.
      rainbowEndpoint: process.env.RAINBOW_PROXY_ENDPOINT || '',
      appVersion: process.env.NEWS_PREVIEW_VERSION || '9.9.9',
      // WARNING: pointing NEWS_ENDPOINT at the PRODUCTION news function makes the
      // preview write real news_seen / news_replies / news_votes rows under this
      // dummy 'preview-account-token'. Preview against the LOCAL Supabase stack.
      // (Without NEWS_ENDPOINT the token only unlocks the reply/poll UI; sends
      // fail locally with the connection message.)
      accountToken: 'preview-account-token',
      // Sample of the phone-side 1h cache the page renders from (the page never
      // sends the list request itself); gives the pill an unread badge of 1.
      newsCache: JSON.stringify({
        items: [
          { id: 2, title: 'Sample poll', created_at: '2026-07-17T00:00:00Z',
            body_md: 'Which **format** do you prefer?',
            choices: ['Compact', 'Detailed'], myChoice: null },
          { id: 1, title: 'Welcome', created_at: '2026-07-01T00:00:00Z',
            body_md: 'Preview item with a [link](https://example.com) and\n- a bullet\n- another' }
        ],
        lastSeenId: 1
      })
    }, previewFailureData(), previewTips(env), previewPlugins(env), previewPresets(), opts.userData || {}),
    returnTo: '#'
  });
}

if (require.main === module) {
  var parsed = parseArgs(process.argv.slice(2));
  fs.mkdirSync(path.dirname(parsed.out), { recursive: true });
  fs.writeFileSync(parsed.out, run({ platform: parsed.platform }));
  console.log('wrote ' + parsed.out + ' (' + parsed.platform + ')'
    + (build.minifies() ? '' : ' (PCONF_MINIFY=0: the page\'s script is not minified)'));
}

module.exports = { run: run, parseArgs: parseArgs, envFor: envFor, previewPlugins: previewPlugins,
  previewPresets: previewPresets, DEFAULT_OUT: DEFAULT_OUT, PLATFORMS: PLATFORMS, APP_FILES: APP_FILES };
