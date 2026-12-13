// src/pkjs/lib/script-literal.js — ES5. How the settings page's inline <script> writes a value: as the
// JavaScript literal that costs the page's data: URL the fewest characters (inlineScriptLiteral).
// config-ui/index.js writes the page's injected line with it (injectPage; the schema with each
// string it repeats written once, and the return target as JSON: config-ui/lib/inline-script.js,
// which builds on the pieces exported here); a saved preset counts what it costs that line with it
// (settings/domain/saved-presets.js sizeOf), on the phone and on the page.
// One function scope: the settings page loads this file as a plain script
// (scripts/build-config-page.js APP_FILES, window.ScriptLiteral), so its names stay out of the
// page's globals.
(function () {
  /**
   * Escape what may not stand raw in the page's inline <script>: '<' and the two line
   * separators (config-ui/lib/inline-script.js inlineScriptJson says why). All three can only stand inside a string of JSON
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
   * U+2028/2029 are escaped (scriptSafe).
   *
   * @param {*} value Any JSON-serialisable value.
   * @returns {string} JavaScript source for the value, safe inside an HTML <script> element.
   */
  function inlineScriptLiteral(value) {
    return writeLiteral(String(JSON.stringify(value)));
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
   * name where it can be one, a string in the quotes that cost the fewest URL characters, or as
   * stringOf writes it.
   *
   * @param {string} json JSON.stringify's text.
   * @param {function(string): string} [stringOf] What a string that isn't a key is written as, by its
   *   text between its quotes, still JSON-escaped: leanString's literal by default, or a name
   *   (config-ui/lib/inline-script.js inlineScriptShared).
   * @returns {string} JavaScript source for the value, safe inside an HTML <script> element.
   */
  function writeLiteral(json, stringOf) {
    var out = [];
    var rest = scanStrings(json, function (at, open, close) {
      var body = json.slice(open + 1, close);
      out.push(json.slice(at, open));
      // JSON.stringify writes no blanks, so a key is the string a ':' follows.
      if (json.charAt(close + 1) === ':') {
        out.push(leanKey(body));
      } else {
        out.push(stringOf ? stringOf(body) : leanString(body));
      }
    });
    out.push(json.slice(rest));
    return scriptSafe(out.join(''));
  }

  var api = {
    inlineScriptLiteral: inlineScriptLiteral,
    // The pieces config-ui/lib/inline-script.js writes the schema and the return target with.
    scriptSafe: scriptSafe,
    leanString: leanString,
    scanStrings: scanStrings,
    writeLiteral: writeLiteral
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (typeof window !== 'undefined') { window.ScriptLiteral = api; }
})();
