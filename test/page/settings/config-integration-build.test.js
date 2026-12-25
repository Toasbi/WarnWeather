// test/page/settings/config-integration-build.test.js — integration: build pipeline + createConfig instance
'use strict';
const test   = require('node:test');
const assert = require('node:assert/strict');

// Step 1: require the repo-root build wrapper and run it to emit page.generated.js
const build = require('../../../scripts/build-config-page.js');
const { injectedOf } = require('../../helpers/settings-url.js');
build.run();

// Step 2: require the WarnWeather settings instance (which requires page.generated.js)
const settings = require('../../../src/pkjs/page/settings/index.js');

// The instance now carries an emulatorConfigUrl, and in Node (no Pebble global) generateUrl
// would read as "emulator" and emit the hosted-helper URL. This suite verifies the device
// data:-URL build output, so simulate a real basalt watch. isEmulator() reads Pebble at
// generateUrl call time (not at createConfig time), so setting this after the require is
// fine. (node:test isolates files in separate processes, so the global does not leak.)
global.Pebble = { platform: 'basalt' };

test('decoded HTML contains schema injected with defaults-as-hex', function () {
    var url = settings.generateUrl({ values: settings.getDefaults(), watchInfo: { platform: 'basalt' }, userData: {} });
    var decoded = decodeURIComponent(url.slice('data:text/html;charset=utf-8,'.length));
    // The schema and the values go in as JavaScript literals (config-ui inlineScriptLiteral), the
    // schema with each text it repeats written once (inlineScriptShared).
    var schema = JSON.stringify(injectedOf(url).INJECTED_SCHEMA);
    assert.ok(schema.indexOf('"messageKey":"provider"') !== -1, 'schema injected');
    // color defaults must be hex strings, not raw integers
    assert.ok(decoded.indexOf("colorTime:'#FFFFFF'") !== -1, 'colorTime as hex');
    assert.ok(decoded.indexOf("colorSunday:'#FF0055'") !== -1, 'colorSunday as hex');
});

test('decoded HTML contains app blocks (blocks.js) and PConf.engine.boot()', function () {
    var url = settings.generateUrl({ values: settings.getDefaults(), watchInfo: { platform: 'basalt' }, userData: {} });
    var decoded = decodeURIComponent(url.slice('data:text/html;charset=utf-8,'.length));
    assert.ok(decoded.indexOf('forecastPreview') !== -1, 'blocks.js forecastPreview present');
    assert.ok(decoded.indexOf('PConf.engine.boot();') !== -1, 'boot call present');
});

// Regression: the generated page concatenates view-cycle.js + blocks.js + onbuild.js into
// ONE plain <script> (no CommonJS `require` in that context — see build-page.js). A block
// that only worked via blocks.js's `require('../view-cycle.js')` branch would pass every
// test that loads blocks.js as its own Node module (require() exists there) while silently
// throwing in the real webview the moment a user opened the Watchface tab. Execute the ACTUAL
// generated script in a sandbox with no `require`, the way the webview runs it, and drive
// the Watchface tab's watch preview, the Screens card and the clock's Font pictures for real.
test('generated page renders the Watchface tab preview without require() (webview has none)', function () {
    var vm = require('vm');
    var url = settings.generateUrl({ values: settings.getDefaults(), watchInfo: { platform: 'basalt' }, userData: {} });
    var decoded = decodeURIComponent(url.slice('data:text/html;charset=utf-8,'.length));
    var scriptMatch = decoded.match(/<script>([\s\S]*)<\/script>/);
    assert.ok(scriptMatch, 'page contains a <script> block');
    // Strip the auto-appended boot() call — this test only needs the block registry, and
    // boot() reaches into live DOM APIs this sandbox doesn't stub.
    var src = scriptMatch[1].replace(/PConf\.engine\.boot\(\);\s*$/, '');
    var sandbox = { console: console };
    sandbox.window = sandbox;
    sandbox.document = { getElementById: function () { return { addEventListener: function () {} }; }, querySelector: function () { return null; }, addEventListener: function () {} };
    sandbox.navigator = {};
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox, { filename: 'generated-page.js' });
    var fn = sandbox.PConf.blocks.get('watchPreview');
    assert.ok(fn, 'watchPreview is registered');
    var S = { layoutPreset: 'compactCal', healthMode: 'all', radarMode: 'graph' };
    var out = fn(S, { platform: 'basalt', color: true }, {});
    assert.equal((out.match(/class="wpv-v wpv-btn" data-action="openScreen"/g) || []).length, 3,
      'one card per screen, each opening its editor: Default and two flicks');
    assert.ok(out.indexOf('<svg') >= 0, 'renders real SVG content, not a thrown error');
    // The Screens card (screens-page.js, reading window.Screens and window.VIEW_CYCLE).
    var card = sandbox.PConf.blocks.get('screensCard');
    assert.ok(card, 'screensCard is registered');
    var rows = card(S, { platform: 'basalt', color: true });
    assert.deepEqual((rows.match(/<span class="ui-n">[^<]*<\/span>/g) || []).map(function (t) {
      return t.replace(/<[^>]*>/g, '');
    }), ['Default', 'Flick 1', 'Flick 2'], 'one row per screen');
    assert.equal(rows.indexOf('data-action="addScreen"'), -1, 'three screens: no more to add');
    var pic = sandbox.PConf.pictureResolvers.get('timeFontPicture');
    assert.ok(pic, 'timeFontPicture is registered');
    assert.ok(pic(S, { platform: 'basalt', color: true }, { value: 'bitham' }, {}).indexOf('<svg') === 0,
      'a clock font picture renders');
});

test('generated page registers PConf.actions.startWizard (wizard.js concatenated + shimmed)', function () {
    var vm = require('vm');
    var url = settings.generateUrl({ values: settings.getDefaults(), watchInfo: { platform: 'basalt' }, userData: {} });
    var decoded = decodeURIComponent(url.slice('data:text/html;charset=utf-8,'.length));
    var scriptMatch = decoded.match(/<script>([\s\S]*)<\/script>/);
    assert.ok(scriptMatch, 'page contains a <script> block');
    // Strip the auto-appended boot() call — it reaches into live DOM APIs the sandbox lacks.
    var src = scriptMatch[1].replace(/PConf\.engine\.boot\(\);\s*$/, '');
    var sandbox = { console: console };
    sandbox.window = sandbox;
    sandbox.document = { getElementById: function () { return { addEventListener: function () {} }; }, querySelector: function () { return null; }, addEventListener: function () {} };
    sandbox.navigator = {};
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox, { filename: 'generated-page.js' });
    assert.equal(typeof sandbox.PConf.actions.startWizard, 'function', 'startWizard action registered');
});

/**
 * Build the device page for `platform` through generateUrl (the shipping path: env is
 * computed from watchInfo) and run its inline script in a DOM-less sandbox, boot() stripped.
 *
 * @param {string} platform Watch platform name, e.g. 'emery'.
 * @returns {Object} The sandbox: PConf plus the page's INJECTED_SCHEMA/_CFG/_ENV globals.
 */
function loadDevicePage(platform) {
    var vm = require('vm');
    var url = settings.generateUrl({ values: settings.getDefaults(), watchInfo: { platform: platform }, userData: {} });
    var decoded = decodeURIComponent(url.slice('data:text/html;charset=utf-8,'.length));
    var scriptMatch = decoded.match(/<script>([\s\S]*)<\/script>/);
    assert.ok(scriptMatch, 'page contains a <script> block');
    var src = scriptMatch[1].replace(/PConf\.engine\.boot\(\);\s*$/, '');
    var sandbox = { console: console };
    sandbox.window = sandbox;
    sandbox.document = { getElementById: function () { return { addEventListener: function () {} }; }, querySelector: function () { return null; }, addEventListener: function () {} };
    sandbox.navigator = {};
    vm.createContext(sandbox);
    vm.runInContext(src, sandbox, { filename: 'generated-page.js' });
    return sandbox;
}

/**
 * Open `key`'s select sheet through the page's own engine, on the page's injected schema,
 * stored values and env, and list the option values a user can tap.
 *
 * @param {Object} page Sandbox from loadDevicePage.
 * @param {string} key The select's messageKey.
 * @returns {{picks: string[], visible: boolean}} Tappable values, and whether the row shows.
 */
function openSheet(page, key) {
    var schema = page.INJECTED_SCHEMA, env = page.INJECTED_ENV;
    var S = page.PConf.engine.hydrate(schema, page.INJECTED_CFG || {});
    var evalCtx = Object.assign({}, S, { env: env });
    var item = null;
    schema.tabs.forEach(function (t) {
        t.sections.forEach(function (sec) {
            sec.items.forEach(function (it) { if (it.messageKey === key) { item = it; } });
        });
    });
    assert.ok(item, key + ' is in the injected schema');
    var html = page.PConf.engine.renderSelectModal(schema, {
        S: S, ENV: env, USERDATA: {}, openSelect: key, selectQuery: '', evalCtx: evalCtx
    });
    var picks = [];
    html.replace(/data-select-pick="([^"]+)"/g, function (all, v) { picks.push(v); return all; });
    assert.ok(picks.length > 0, key + ' sheet renders options');
    return { picks: picks, visible: page.PConf.showWhen.isVisible(item, evalCtx) };
}

// Regression ("I can't select dew or feels-like as third or fourth metric"): the Third
// (fourthLine) and Fourth (fifthLine) metric pickers are resolved at render time by the
// forecastMetric resolver from the schema item's optionsFrom.args. The resolver's own tests
// load blocks.js as a Node module; this drives the ACTUAL generated page, so a build step
// that drops blocks.js, a schema arg that re-bans temperature-axis metrics, or a resolver
// regression all fail here. aplite has no curve inset and no Third/Fourth line at all: its
// rows stay hidden, and even the Main/Second sheets never offer feels or dew.
test('generated page offers feels and dew on the Third and Fourth metric pickers off aplite, never on aplite', function () {
    ['basalt', 'emery'].forEach(function (platform) {
        var page = loadDevicePage(platform);
        assert.equal(page.INJECTED_ENV.platform, platform, 'env computed for ' + platform);
        ['fourthLine', 'fifthLine'].forEach(function (key) {
            var sheet = openSheet(page, key);
            assert.ok(sheet.visible, key + ' row shows on ' + platform);
            assert.ok(sheet.picks.indexOf('feels') !== -1, key + ' offers feels on ' + platform);
            assert.ok(sheet.picks.indexOf('dew') !== -1, key + ' offers dew on ' + platform);
        });
    });
    var aplite = loadDevicePage('aplite');
    assert.equal(aplite.INJECTED_ENV.platform, 'aplite', 'env computed for aplite');
    ['fourthLine', 'fifthLine'].forEach(function (key) {
        assert.equal(openSheet(aplite, key).visible, false, key + ' row hidden on aplite');
    });
    ['secondaryLine', 'thirdLine', 'fourthLine', 'fifthLine'].forEach(function (key) {
        var picks = openSheet(aplite, key).picks;
        assert.equal(picks.indexOf('feels'), -1, key + ' never offers feels on aplite');
        assert.equal(picks.indexOf('dew'), -1, key + ' never offers dew on aplite');
    });
});
