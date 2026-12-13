// src/pkjs/config-ui/index.js (library entry)
var color    = require('../lib/color.js');     // intToHex, hexToInt, PALETTE
var platform = require('../config-ui/lib/platform.js');  // isColorPlatform, computeEnv
var defaults = require('./lib/defaults.js');  // deriveDefaults(schema), deriveColorKeys(schema)
require('../lib/polyfills.js');                    // Object.assign / Array.find on aplite
// How the page's inline <script> writes a value (inlineScriptLiteral, which a saved preset's size
// counts on the page too; inlineScriptShared and inlineScriptJson, which only this line needs): the
// writer of the injected line below.
var inlineScriptLiteral = require('../lib/script-literal.js').inlineScriptLiteral;
var inlineScript = require('./lib/inline-script.js');
var inlineScriptJson = inlineScript.inlineScriptJson;
var inlineScriptShared = inlineScript.inlineScriptShared;

/**
 * A page with its injected line filled in: the five variables the shell declares
 * (shell.html INJECTED_*), assigned where its marker stands. The one writer of that line,
 * for the page a phone opens (generateUrl) and for the desktop preview (build-page.js
 * fillPreview). The return target stays JSON text: the emulator helper finds its
 * placeholder there, and it is a few characters either way.
 *
 * @param {string} pageStr The built page, with its marker.
 * @param {{schemaText: string, cfg: *, env: *, userData: *, returnTo: string}} parts What each
 *   variable holds: the schema as inlineScriptShared writes it, which its caller writes once and
 *   keeps (createConfig for its instance, the tests' page harness for every boot), and the values
 *   of the others.
 * @returns {string} The page.
 */
function injectPage(pageStr, parts) {
  if (typeof parts.schemaText !== 'string') { throw new Error('injectPage: no schemaText (inlineScriptShared(schema))'); }
  var snippet =
    'INJECTED_SCHEMA='   + parts.schemaText                    + ';' +
    'INJECTED_CFG='      + inlineScriptLiteral(parts.cfg)      + ';' +
    'INJECTED_ENV='      + inlineScriptLiteral(parts.env)      + ';' +
    'INJECTED_USERDATA=' + inlineScriptLiteral(parts.userData) + ';' +
    'INJECTED_RETURN='   + inlineScriptJson(parts.returnTo)    + ';';
  return pageStr.replace('/*__PCONF_INJECT__*/', function () { return snippet; });
}

function createConfig(cfg) {
  var schema    = cfg.schema;
  var options   = cfg.options || {};
  var storage   = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  var storeKey  = options.storageKey || 'clay-settings';  // Clay's key by default (drop-in)
  var emulatorConfigUrl = options.emulatorConfigUrl || null;  // hosted helper for emulator testing
  var colorKeys = defaults.deriveColorKeys(schema);     // schema items with type 'color'
  // The schema as the page's injected line writes it (inlineScriptShared): this instance's schema
  // is one object for good, so it is written at the first open only (it takes some 13 ms).
  var schemaText = null;
  function isColorKey(k) { return colorKeys.indexOf(k) >= 0; }

  var instance = { meta: { userData: {} } };  // meta.userData: Clay-compatible

  function readStore()  { return storage ? JSON.parse(storage.getItem(storeKey) || '{}') : {}; }
  function writeStore(b) { if (storage) { storage.setItem(storeKey, JSON.stringify(b)); } }

  function getDefaults() { return defaults.deriveDefaults(schema); }   // colors as ints

  function parseResponse(responseStr) {                  // raw response -> blob (colors hex->int)
    // Clay's guard: some hosts hand webviewclosed an already-decoded response (Core
    // Devices' app runs decodeURLPart on the pebblejs://close# fragment). Decoding that
    // again throws on a lone '%' ("Rain 0%") -- the whole save is lost -- or silently
    // rewrites a '%41' in user text. The page's encoded blob always starts '%7B', the
    // decoded one '{', so the check cannot misfire.
    var json = /^\s*\{/.test(responseStr) ? responseStr : decodeURIComponent(responseStr);
    var raw = JSON.parse(json), out = {}, k;
    for (k in raw) { if (Object.prototype.hasOwnProperty.call(raw, k)) {
      // '' passes through: it is an app-level "no color" sentinel, and
      // hexToInt('') is NaN — which JSON persistence would turn into null.
      out[k] = isColorKey(k) && raw[k] !== '' ? color.hexToInt(raw[k]) : raw[k]; } }
    return out;
  }

  function injectIntoPage(pageStr, opts) {               // pure; colors int->hex; fills markers
    var valuesHex = Object.assign({}, opts.values), i, ck;
    for (i = 0; i < colorKeys.length; i += 1) { ck = colorKeys[i];
      if (typeof valuesHex[ck] === 'number') { valuesHex[ck] = color.intToHex(valuesHex[ck]); } }
    if (schemaText === null) { schemaText = inlineScriptShared(schema); }
    return injectPage(pageStr, { schemaText: schemaText, cfg: valuesHex, env: opts.env || null,
      userData: opts.userData || null, returnTo: opts.returnTo || 'pebblejs://close#' });
  }

  function isEmulator() {                                 // matches Clay's pypkjs check
    return typeof Pebble === 'undefined' || Pebble.platform === 'pypkjs';
  }

  function generateUrl(opts) {                            // Clay.generateUrl analog (opts optional)
    opts = opts || {};
    var watchInfo = opts.watchInfo ||
      (typeof Pebble !== 'undefined' && Pebble.getActiveWatchInfo ? Pebble.getActiveWatchInfo() : null);
    // In the emulator a desktop browser blocks navigating the top frame to a data: URL, so
    // (when the app supplies a hosted helper) route through it: the page goes in the #hash and
    // its return target is the $$RETURN_TO$$ placeholder the helper substitutes. Real devices
    // keep the offline data: URL + pebblejs://close#.
    var useEmulatorHelper = Boolean(emulatorConfigUrl) && isEmulator();
    var returnTo = typeof opts.returnTo !== 'undefined' ? opts.returnTo
      : (useEmulatorHelper ? '$$RETURN_TO$$' : 'pebblejs://close#');
    var html = injectIntoPage(cfg.page, {
      values:   typeof opts.values !== 'undefined' ? opts.values : readStore(),
      // opts.env is an OVERLAY, not a replacement: the library owns every fact it can
      // derive from watchInfo, and the app contributes the ones it can't. Some env
      // facts are properties of the PHONE, not of the watch -- e.g. whether this PKJS
      // host exposes the Battery Status API (Android's Chromium WebView only) -- and
      // the library must not go looking for them itself (no inbound app coupling; see
      // README "Packaging"). Merging keeps the app's line to a single key instead of a
      // hand-assembled full env that would silently rot as platform.js grows facts.
      env:      Object.assign(platform.computeEnv(watchInfo), opts.env || {}),
      userData: typeof opts.userData !== 'undefined' ? opts.userData : instance.meta.userData,
      returnTo: returnTo });
    if (useEmulatorHelper) {
      return emulatorConfigUrl + '#' + encodeURIComponent(html);
    }
    return 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
  }

  // --- Layer-1 Clay-compatible methods (drop-in host wiring; see §17) ---
  function getSettings(responseStr) {                    // Clay.getSettings: parse + persist + return
    var blob = parseResponse(responseStr); writeStore(blob); return blob;
  }
  function setSettings(keyOrObj, val) {                   // Clay.setSettings(key,val) | (obj)
    var blob = readStore(), k;
    if (typeof keyOrObj === 'string') { blob[keyOrObj] = val; }
    else { for (k in keyOrObj) { if (Object.prototype.hasOwnProperty.call(keyOrObj, k)) { blob[k] = keyOrObj[k]; } } }
    writeStore(blob); return blob;
  }

  instance.generateUrl = generateUrl; instance.parseResponse = parseResponse;
  instance.getDefaults = getDefaults; instance.isColorKey = isColorKey;
  instance.getSettings = getSettings; instance.setSettings = setSettings;
  return instance;
}

module.exports = {                                        // factory + reusable pure helpers
  createConfig: createConfig,
  isColorPlatform: platform.isColorPlatform, computeEnv: platform.computeEnv,
  isThemePolarityPlatform: platform.isThemePolarityPlatform,
  // telemetry-settings.js gates the Dim backlight fields on this: the LED is emery's alone.
  isColorBacklightPlatform: platform.isColorBacklightPlatform,
  // forecast-series.js gates the fourth-line trend key on this: aplite has no
  // SERIES_FOURTH (WW_LINE_STYLE).
  isLineStylePlatform: platform.isLineStylePlatform,
  intToHex: color.intToHex, hexToInt: color.hexToInt,
  deriveDefaults: defaults.deriveDefaults, deriveColorKeys: defaults.deriveColorKeys,
  // scripts/build-page.js fillPreview fills the same marker for the dev preview.
  injectPage: injectPage,
  inlineScriptJson: inlineScriptJson, inlineScriptLiteral: inlineScriptLiteral,
  inlineScriptShared: inlineScriptShared
};
