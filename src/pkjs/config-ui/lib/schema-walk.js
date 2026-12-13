// src/pkjs/config-ui/lib/schema-walk.js — ES5. Single-source schema traversal, dual-use.
// In the built page, all lib files share one concatenated PConf; in Node unit tests, dual-use
// modules attach to global.PConf so a test can require them in any order and share state.
var PConf = (typeof PConf !== 'undefined') ? PConf
  : (typeof global !== 'undefined') ? (global.PConf = global.PConf || {}) : {};

/**
 * A dialog with an argument: one sheetOnly section that several things open, each for itself
 * (a status slot's Plugin value dialog, for each slot). The section lists the arguments it
 * opens with (sheetArgs) and is written once; each argument opens it under its own sheet id,
 * the section's followed by a colon and the argument ('threshPluginValue:statusTopLeft').
 * Wherever the section holds a string that starts with ARG (a messageKey, a showWhen key, a
 * resolver's or a hook's args), the argument takes the mark's place: '@PluginValueLook' is
 * 'statusTopLeftPluginValueLook' in that slot's dialog, and '@' alone the slot itself.
 */
var ARG = '@';

/**
 * A copy of a value with each string that starts with ARG bound to an argument, through
 * objects and arrays.
 * @param {*} v The value.
 * @param {string} arg The argument.
 * @returns {*} The bound copy (a string, number or boolean as it is).
 */
function bindValue(v, arg) {
  var out, k;
  if (typeof v === 'string') { return v.charAt(0) === ARG ? arg + v.slice(1) : v; }
  if (Array.isArray(v)) { return v.map(function (x) { return bindValue(x, arg); }); }
  if (v && typeof v === 'object') {
    out = {};
    for (k in v) { if (Object.prototype.hasOwnProperty.call(v, k)) { out[k] = bindValue(v[k], arg); } }
    return out;
  }
  return v;
}

// Each dialog with an argument's sections, bound once per argument (boundSections), by the
// section written in the schema. Kept here, never on the section, so a schema stays the data it
// was (PKJS writes it into the page's URL after walking it).
var bound = [];

/**
 * A dialog with an argument's section for each of its arguments, in their order: the section
 * with every ARG string bound (bindValue), its sheet id the section's and the argument's,
 * sheetArg the argument, and no sheetArgs.
 * @param {Object} sec A section with sheetArgs.
 * @returns {Object[]} The bound sections, the same objects at each call.
 */
function boundSections(sec) {
  var i;
  for (i = 0; i < bound.length; i++) { if (bound[i].sec === sec) { return bound[i].list; } }
  var list = sec.sheetArgs.map(function (arg) {
    var one = bindValue(sec, arg);
    delete one.sheetArgs;
    one.sheetId = sec.sheetId + ':' + arg;
    one.sheetArg = arg;
    return one;
  });
  bound.push({ sec: sec, list: list });
  return list;
}

/**
 * A tab's sections, each dialog with an argument as one section per argument (boundSections).
 * What every walk that reads a row's settings key goes through.
 * @param {Object} tab A schema tab.
 * @returns {Object[]} Its sections.
 */
function sectionsOf(tab) {
  var out = [];
  (tab.sections || []).forEach(function (sec) {
    if (Array.isArray(sec.sheetArgs)) { out.push.apply(out, boundSections(sec)); } else { out.push(sec); }
  });
  return out;
}

/**
 * The pane of a tab a section shows in: the tab's pane (tab.panes) its pane names.
 * @param {Object} tab A schema tab.
 * @param {Object} sec One of its sections.
 * @returns {?Object} The pane, or null for a section in no pane.
 */
function paneOf(tab, sec) {
  var panes = sec.pane ? (tab.panes || []).filter(function (p) { return p.id === sec.pane; }) : [];
  return panes.length ? panes[0] : null;
}

/**
 * Visit every item in the schema, walking tabs -> sections (sectionsOf) -> items. A dialog with
 * an argument's items come once per argument, bound: a change made to one is the bound copy's.
 * @param {Object} schema The config schema with a .tabs array.
 * @param {function(Object, Object, Object, ?Object): void} fn Callback invoked as (item, section,
 *   tab, pane) per item: pane is the tab's pane the section shows in (paneOf), null for none.
 * @returns {void}
 */
function eachItem(schema, fn) {
  schema.tabs.forEach(function (t) {
    sectionsOf(t).forEach(function (sec) {
      var pane = paneOf(t, sec);
      sec.items.forEach(function (it) { fn(it, sec, t, pane); });
    });
  });
}

/**
 * The first section on any tab that passes a test (sectionsOf: a dialog with an argument once per
 * argument), with the tab it is on.
 * @param {Object} schema The config schema with a .tabs array.
 * @param {function(Object): boolean} pred The test.
 * @returns {?{tab: Object, section: Object}} Where it is; null when no section passes.
 */
function findSection(schema, pred) {
  var ti, si, secs;
  for (ti = 0; ti < schema.tabs.length; ti++) {
    secs = sectionsOf(schema.tabs[ti]);
    for (si = 0; si < secs.length; si++) {
      if (pred(secs[si])) { return { tab: schema.tabs[ti], section: secs[si] }; }
    }
  }
  return null;
}

/**
 * A tab's section by its id, with its tab: the section a section link names. A dialog's section is
 * none, its sheetId naming it.
 * @param {Object} schema The config schema with a .tabs array.
 * @param {string} id The section's id.
 * @returns {?{tab: Object, section: Object}} Where it is; null for an id no tab's section has.
 */
function findTabSection(schema, id) {
  return findSection(schema, function (sec) { return !sec.sheetOnly && sec.id === id; });
}
PConf.schemaWalk = { eachItem: eachItem, sectionsOf: sectionsOf, findSection: findSection,
  findTabSection: findTabSection, ARG: ARG };
if (typeof module !== 'undefined' && module.exports) { module.exports = PConf.schemaWalk; }
