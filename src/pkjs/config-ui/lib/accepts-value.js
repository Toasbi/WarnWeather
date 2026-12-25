// src/pkjs/config-ui/lib/accepts-value.js — whether a row takes a value that comes from somewhere
// other than its control (an app's saved look, a text the user pasted): the rules each control
// reads a stored value by, in one place. ES5 (README "ES5 constraint").
//
// A row takes its default always (engine.js storedDefault), and else, by its type:
//  - toggle: a boolean, or one of its own two values (item.values);
//  - color: one of the swatches its picker offers (engine.js palette, without its excludeColors),
//    '#RRGGBB' as the picker stores it;
//  - select, searchSelect, radio, segmented: one of its options over the settings the value lands
//    in (engine.js resolveOptionsFrom, optionHasValue; a group's header is no option), or a value
//    it keeps without offering it (dormantValues); a row with no options at all, a value of its
//    default's kind (as hidden, below);
//  - range, within the bounds the row resolves to over those settings (engine.js
//    resolveRangeItem): a two-thumb range's "lo-hi" as its slider reads it, inside the bounds and
//    at least minSpan apart (range-control.js parseRange, which shows a value off the step grid as
//    it is); a one-thumb range's whole number on its step grid (parseSingle); a threshold's number
//    inside the bounds (thresholdNumber);
//  - rgb: "r,g,b", each channel 0 to 255 (rgb-control.js parseRgb);
//  - date: YYYY-MM-DD, a day the calendar has (date-picker.js readDateParts);
//  - text: a string no longer than its field takes (attributes.maxlength), of any length where it
//    names none.
// A hidden item, which no control reads, and a type none of these names take a value of their
// default's kind (a string, a number or a boolean; any of the three without a default): only the
// value's type is checked.
//
// A leaf: loaded before engine.js in the page concat (build-page.js LIB_PAGE_FILES), it reads the
// engine (PConf.engine) when asked; required under Node, where the engine must have loaded first.
var PConf = (typeof PConf !== 'undefined') ? PConf
  : (typeof global !== 'undefined') ? (global.PConf = global.PConf || {}) : {};
(function () {
  var node = typeof require !== 'undefined';
  var rangeControl = node ? require('./range-control.js') : PConf.rangeControl;
  var rgbControl = node ? require('./rgb-control.js') : PConf.rgbControl;
  var datePicker = node ? require('./date-picker.js') : PConf.datePicker;

  /** @returns {Object} The engine's functions (PConf.engine), read when needed. */
  function engine() {
    return PConf.engine;
  }

  /**
   * Whether a value is of its default's kind, for a row that says nothing more about its values.
   * @param {*} v The value. @param {*} d The default (undefined or null for none).
   * @returns {boolean} A string, a number or a boolean, of the default's type where it has one.
   */
  function sameKind(v, d) {
    if (['string', 'number', 'boolean'].indexOf(typeof v) === -1) { return false; }
    return d === undefined || d === null || typeof v === typeof d;
  }

  /**
   * @param {Object} item A color row. @param {*} v The value.
   * @returns {boolean} Whether its picker offers the value.
   */
  function colorTakes(item, v) {
    var excluded = (item.excludeColors || []).map(function (c) { return String(c).toUpperCase(); });
    return engine().palette.indexOf(v) !== -1 && excluded.indexOf(v) === -1;
  }

  /**
   * @param {Object} item A row of choices. @param {*} v The value. @param {Object} S The settings.
   * @param {Object} env The watch's env. @param {*} d The row's default.
   * @returns {boolean} Whether it is one of the row's options or dormant values.
   */
  function choiceTakes(item, v, S, env, d) {
    var options = engine().resolveOptionsFrom(item, S, env);
    if (!options.length) { return sameKind(v, d); }
    options = options.filter(function (o) { return !(o[2] && o[2].groupHeader); });
    return engine().optionHasValue(options, v) || (item.dormantValues || []).indexOf(v) !== -1;
  }

  /**
   * @param {Object} item A range row. @param {*} v The value. @param {Object} S The settings.
   * @param {Object} env The watch's env.
   * @returns {boolean} Whether its slider reads the value as it is stored.
   */
  function rangeTakes(item, v, S, env) {
    var r = engine().resolveRangeItem(item, S, env);
    var n;
    if (typeof v !== 'string') { return false; }
    if (r.rangeFrom) {
      n = rangeControl.thresholdNumber(v);
      return isFinite(n) && n >= Number(r.min) && n <= Number(r.max);
    }
    if (rangeControl.isSingleItem(r)) { return String(rangeControl.parseSingle(v, r)) === v; }
    return rangeControl.formatRange(rangeControl.parseRange(v, r)) === v;
  }

  /**
   * @param {Object} item A text row. @param {*} v The value.
   * @returns {boolean} Whether its field takes the value.
   */
  function textTakes(item, v) {
    var max = Number(item.attributes && item.attributes.maxlength) || 0;
    return typeof v === 'string' && (!max || v.length <= max);
  }

  var BY_TYPE = {
    toggle: function (item, v) { return (item.values || [true, false]).indexOf(v) !== -1; },
    color: colorTakes,
    select: choiceTakes,
    searchSelect: choiceTakes,
    radio: choiceTakes,
    segmented: choiceTakes,
    range: rangeTakes,
    rgb: function (item, v) { return rgbControl.formatRgb(rgbControl.parseRgb(v, item)) === v; },
    date: function (item, v) { return datePicker.readDateParts(v) !== null; },
    text: textTakes
  };

  /**
   * Whether a row takes a value (the module's header).
   * @param {Object} item The row (a schema item with a messageKey).
   * @param {*} v The value.
   * @param {Object} S The settings the value lands in: a row's options and bounds may follow them.
   * @param {Object} env The watch's env.
   * @returns {boolean}
   */
  function acceptsValue(item, v, S, env) {
    var d = engine().storedDefault(item, env);
    var takes = BY_TYPE[item.type];
    if (v === d) { return true; }
    return takes ? takes(item, v, S, env, d) : sameKind(v, d);
  }

  /**
   * Whether acceptsValue's answer for a row may follow the settings it is given: a row of choices
   * whose options come from optionsFrom, or a range whose bounds come from rangeFrom. Every other
   * row takes or refuses a value whatever the settings hold.
   * @param {Object} item The row.
   * @returns {boolean}
   */
  function readsSettings(item) {
    if (BY_TYPE[item.type] === choiceTakes) { return !item.options && Boolean(item.optionsFrom); }
    return BY_TYPE[item.type] === rangeTakes && Boolean(item.rangeFrom);
  }

  PConf.acceptsValue = acceptsValue;
  PConf.acceptsValueReadsSettings = readsSettings;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { acceptsValue: acceptsValue, readsSettings: readsSettings };
  }
})();
