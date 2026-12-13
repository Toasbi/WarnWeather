// src/pkjs/config-ui/lib/inline-script.js — ES5, PKJS only. How config-ui/index.js writes the parts
// of the page's injected line that lib/script-literal.js inlineScriptLiteral doesn't: the schema,
// with each string it repeats written once (inlineScriptShared), and the return target as JSON made
// safe inside the element (inlineScriptJson). The settings page never loads this file
// (scripts/build-config-page.js APP_FILES): it counts what a value costs with inlineScriptLiteral
// alone.
var scriptLiteral = require('../../lib/script-literal.js');
var scriptSafe = scriptLiteral.scriptSafe;
var leanString = scriptLiteral.leanString;
var scanStrings = scriptLiteral.scanStrings;
var writeLiteral = scriptLiteral.writeLiteral;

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
  if (shared.length === 0) { return writeLiteral(json); }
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
  return '(function(' + params.join(',') + '){return ' + writeLiteral(json, function (body) {
    return names.hasOwnProperty('$' + body) ? names['$' + body] : leanString(body);
  }) + ';}(' + scriptSafe(args.join(',')) + '))';
}

module.exports = {
  inlineScriptJson: inlineScriptJson,
  inlineScriptShared: inlineScriptShared
};
