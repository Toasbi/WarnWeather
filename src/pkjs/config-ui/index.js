// src/pkjs/config-ui/index.js (library entry)
var color    = require('../lib/color.js');     // intToHex, hexToInt, PALETTE
var platform = require('../config-ui/lib/platform.js');  // isColorPlatform, computeEnv
var defaults = require('./lib/defaults.js');  // deriveDefaults(schema), deriveColorKeys(schema)
require('../lib/polyfills.js');                    // Object.assign / Array.find on aplite

/**
 * JSON for splicing into the page's only inline <script>. Plain JSON.stringify
 * escapes neither '<' nor U+2028/U+2029, so a stored or third-party string holding
 * '</script' ends the element mid-literal and an unclosed '<!--' derails the HTML
 * tokenizer past the real '</script>' -- either way boot() never runs, on every open,
 * and the page that could fix the value is the one that is dead. A raw U+2028/2029
 * inside a string literal is a SyntaxError before ES2019 (old Android WebViews).
 * '<' and both separators can only occur inside JSON strings, where the \uXXXX
 * escapes decode to the identical value, so the result stays valid JSON and JS.
 * Keep the regexes as escapes: a literal U+2028 in a regex is a SyntaxError that
 * would kill the whole PKJS bundle.
 *
 * @param {*} value Any JSON-serialisable value.
 * @returns {string} JSON text safe inside an HTML <script> element.
 */
function inlineScriptJson(value) {
  return scriptSafe(String(JSON.stringify(value)));
}

/**
 * Escape what may not stand raw in the page's inline <script>: '<' and the two line
 * separators (inlineScriptJson says why). All three can only stand inside a string of JSON
 * or of a literal made from it, where the escape reads as the same character.
 *
 * @param {string} text JSON text, or inlineScriptLiteral's.
 * @returns {string} The text, safe inside an HTML <script> element.
 */
function scriptSafe(text) {
  return text.replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// The names inlineScriptLiteral never writes bare: ES3's keywords and future reserved words
// (an ES3 engine, as the oldest Android WebViews have, takes none of them as a bare property
// name), ES5's additions and the three literals.
var RESERVED_NAMES = {};
('abstract boolean break byte case catch char class const continue debugger' +
  ' default delete do double else enum export extends false final finally float for function' +
  ' goto if implements import in instanceof int interface let long native new null package' +
  ' private protected public return short static super switch synchronized this throw throws' +
  ' transient true try typeof var void volatile while with yield').split(' ')
  .forEach(function (name) { RESERVED_NAMES[name] = true; });

/**
 * One JSON string token as the JavaScript string literal that costs the fewest URL
 * characters. Single quotes cost one character each in the page's URL where a double quote
 * costs three ('%22'), so the token is requoted with them; a string with more apostrophes
 * than that pays for stays as JSON wrote it.
 *
 * @param {string} body The token's text between its quotes, still JSON-escaped.
 * @returns {string} A string literal of the same value.
 */
function leanString(body) {
  var hasApostrophe = body.indexOf("'") !== -1;
  // Every '"' inside a token is one JSON escaped ('\"'): a bare one would have ended it.
  var hasQuote = body.indexOf('"') !== -1;
  if (!hasApostrophe && !hasQuote) { return "'" + body + "'"; }   // most tokens: nothing to count
  var apostrophes = hasApostrophe ? body.split("'").length - 1 : 0;
  var quotes = hasQuote ? body.split('"').length - 1 : 0;
  // In the URL a single-quoted literal costs 2, plus 4 per apostrophe (it needs a backslash)
  // and 3 per quote; a double-quoted one costs 6, plus 1 per apostrophe and 6 per quote.
  if (apostrophes > quotes + 1) { return '"' + body + '"'; }
  return "'" + body.split('\\"').join('"').split("'").join("\\'") + "'";
}

/**
 * One JSON object key as a property name: bare where it is a plain identifier (no quotes
 * to pay for), a string literal otherwise.
 *
 * @param {string} body The key's text between its quotes, still JSON-escaped.
 * @returns {string} The property name.
 */
function leanKey(body) {
  // `=== true`: a name Object.prototype has (constructor, toString) is not a reserved one.
  var bare = RESERVED_NAMES[body] !== true && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(body);
  return bare ? body : leanString(body);
}

/**
 * A value as a JavaScript literal for the page's inline <script>, written to cost as few URL
 * characters as it can. The page travels as one data: URL that Android's WebView refuses
 * past 2 MiB, and in it every '"' of JSON costs three characters: the schema alone holds
 * 28,000 of them. This is JSON.stringify's own text (so what it leaves out, how it prints a
 * number and what toJSON answers are all its doing) with only its string tokens rewritten:
 * a key becomes a bare name, a string takes single quotes. The page assigns the text to a
 * variable and never parses it as JSON, and it evaluates to the same value. '<' and
 * U+2028/2029 are escaped as inlineScriptJson escapes them (scriptSafe).
 *
 * @param {*} value Any JSON-serialisable value.
 * @returns {string} JavaScript source for the value, safe inside an HTML <script> element.
 */
function inlineScriptLiteral(value) {
  return writeLiteral(String(JSON.stringify(value)), null);
}

/**
 * Walk the string tokens of JSON.stringify's text. The scan is by indexOf, not by a regex over
 * each token: a stored string can be tens of thousands of characters long (the news cache),
 * which a repeated group does not survive on every engine.
 *
 * @param {string} json JSON.stringify's text.
 * @param {function(number, number, number)} visit Called for each token in order, with where
 *   the text since the last token starts, the token's opening quote and its closing quote.
 * @returns {number} Where the text after the last token starts.
 */
function scanStrings(json, visit) {
  var at = 0;
  var open = json.indexOf('"');
  // The next backslash from where the scan stands (-1: none is left). Looked up again only
  // once the scan has passed it, so the whole text is searched for them once, not per token.
  var slash = json.indexOf('\\');
  var close, from, quote;
  while (open !== -1) {
    // The token's closing quote: the first '"' no backslash escapes.
    from = open + 1;
    for (;;) {
      quote = json.indexOf('"', from);
      if (slash !== -1 && slash < from) { slash = json.indexOf('\\', from); }
      if (quote === -1 || slash === -1 || slash > quote) { break; }
      from = slash + 2;
    }
    close = quote;
    if (close === -1) { break; }                          // not JSON.stringify's text: left as it is
    visit(at, open, close);
    at = close + 1;
    open = json.indexOf('"', at);
  }
  return at;
}

/**
 * JSON.stringify's text with its string tokens rewritten (inlineScriptLiteral): a key as a bare
 * name where it can be one, a string in the quotes that cost the fewest URL characters, or by the
 * name it was given.
 *
 * @param {string} json JSON.stringify's text.
 * @param {?Object<string, string>} names The name of each string written by one, by '$' and its
 *   text between its quotes, still JSON-escaped; null for none.
 * @returns {string} JavaScript source for the value, safe inside an HTML <script> element.
 */
function writeLiteral(json, names) {
  var out = [];
  var rest = scanStrings(json, function (at, open, close) {
    var body = json.slice(open + 1, close);
    out.push(json.slice(at, open));
    // JSON.stringify writes no blanks, so a key is the string a ':' follows.
    if (json.charAt(close + 1) === ':') {
      out.push(leanKey(body));
    } else {
      out.push(names !== null && names.hasOwnProperty('$' + body) ? names['$' + body] : leanString(body));
    }
  });
  out.push(json.slice(rest));
  return scriptSafe(out.join(''));
}

// What a name costs the URL where a string is shared (inlineScriptShared): '_' and up to two
// more characters, none of which the URL escapes, for the first 1,332 strings.
var SHARED_NAME_COST = 3;

/**
 * A value as JavaScript source for the page's inline <script>, as inlineScriptLiteral writes it
 * but with each string it repeats written once: the source calls a function with those strings
 * as its arguments, and the literal the function returns names them by its parameters ('_0',
 * '_1', ...), which only that literal reads. A string is shared where its copies cost the URL
 * more than a name in each of them and the string once in the call, with the two commas (three
 * characters each) its parameter and its argument take. Where nothing is worth sharing, the
 * source is inlineScriptLiteral's. The schema holds a few hundred texts many times over (each
 * slot's, each bar's and each dialog's), which this writes once each.
 *
 * @param {*} value Any JSON-serialisable value.
 * @returns {string} JavaScript source for an expression of the same value, safe inside an HTML
 *   <script> element.
 */
function inlineScriptShared(value) {
  var json = String(JSON.stringify(value));
  var counts = {};
  var bodies = [];
  scanStrings(json, function (at, open, close) {
    if (json.charAt(close + 1) === ':') { return; }
    var body = json.slice(open + 1, close);
    if (!counts.hasOwnProperty('$' + body)) {
      counts['$' + body] = 0;
      bodies.push(body);
    }
    counts['$' + body] += 1;
  });
  var shared = [];
  bodies.forEach(function (body, at) {
    var copies = counts['$' + body];
    if (copies < 2) { return; }
    var cost = encodeURIComponent(scriptSafe(leanString(body))).length;
    var gain = (copies - 1) * cost - (copies + 1) * SHARED_NAME_COST - 6;
    if (gain > 0) { shared.push({ body: body, gain: gain, at: at }); }
  });
  if (shared.length === 0) { return writeLiteral(json, null); }
  // The strings that save the most take the shortest names; the first seen goes first on a tie.
  shared.sort(function (a, b) { return b.gain - a.gain || a.at - b.at; });
  var names = {};
  var params = [];
  var args = [];
  shared.forEach(function (string, n) {
    var name = '_' + n.toString(36);
    names['$' + string.body] = name;
    params.push(name);
    args.push(leanString(string.body));
  });
  return '(function(' + params.join(',') + '){return ' + writeLiteral(json, names) + ';}('
    + scriptSafe(args.join(',')) + '))';
}

/**
 * A page with its injected line filled in: the five variables the shell declares
 * (shell.html INJECTED_*), assigned where its marker stands. The one writer of that line,
 * for the page a phone opens (generateUrl) and for the desktop preview (build-page.js
 * previewPage). The return target stays JSON text: the emulator helper finds its
 * placeholder there, and it is a few characters either way.
 *
 * @param {string} pageStr The built page, with its marker.
 * @param {{schema: *, cfg: *, env: *, userData: *, returnTo: string}} parts What each
 *   variable holds.
 * @returns {string} The page.
 */
function injectPage(pageStr, parts) {
  var snippet =
    'INJECTED_SCHEMA='   + inlineScriptShared(parts.schema)    + ';' +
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
    return injectPage(pageStr, { schema: schema, cfg: valuesHex, env: opts.env || null,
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
  // scripts/build-page.js previewPage fills the same marker for the dev preview.
  injectPage: injectPage,
  inlineScriptJson: inlineScriptJson, inlineScriptLiteral: inlineScriptLiteral,
  inlineScriptShared: inlineScriptShared
};
