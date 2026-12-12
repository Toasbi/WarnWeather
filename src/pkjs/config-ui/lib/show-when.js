// src/pkjs/config-ui/lib/show-when.js — ES5. Dual-use: PConf.showWhen global + module.exports.
var PConf = (typeof PConf !== 'undefined') ? PConf
  : (typeof global !== 'undefined') ? (global.PConf = global.PConf || {}) : {};
PConf.showWhen = (function () {
  /**
   * Own-property check that is safe against inherited/overridden hasOwnProperty.
   * @param {Object} o Object to test.
   * @param {string} k Key name.
   * @returns {boolean} True if o has its own property k.
   */
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /**
   * Walk a predicate's combinators over three answers: true, false, and null where a leaf
   * can't tell. all fails at its first false part, else can't tell while a part can't; any
   * holds at its first true part, else can't tell while a part can't; not turns true and
   * false round and keeps null; an array is { all: [...] }; no predicate is true. Each leaf
   * is `leaf`'s to answer (evaluate's always tells; the Presets card's leaves a setting's
   * value open, page/settings/saved-presets-look.js).
   * @param {(Object|Array|null|undefined)} pred Predicate tree.
   * @param {function(Object, Object): ?boolean} leaf Answers a leaf: (leaf, ctx).
   * @param {Object} ctx What the leaves read, handed to `leaf`.
   * @returns {?boolean} The predicate's answer; null only where a leaf answered null.
   */
  function decide(pred, leaf, ctx) {
    var i, a, r;
    if (!pred) { return true; }
    if (Array.isArray(pred)) { return decide({ all: pred }, leaf, ctx); }
    if (pred.all) {
      r = true;
      for (i = 0; i < pred.all.length; i += 1) {
        a = decide(pred.all[i], leaf, ctx);
        if (a === false) { return false; }
        if (a === null) { r = null; }
      }
      return r;
    }
    if (pred.any) {
      r = false;
      for (i = 0; i < pred.any.length; i += 1) {
        a = decide(pred.any[i], leaf, ctx);
        if (a === true) { return true; }
        if (a === null) { r = null; }
      }
      return r;
    }
    if (has(pred, 'not')) {
      a = decide(pred.not, leaf, ctx);
      return a === null ? null : !a;
    }
    return leaf(pred, ctx);
  }
  /**
   * A leaf of a showWhen predicate against the current values/env: the `when` resolver,
   * or an eq/ne/in/nin/truthy test of a setting (key) or an env fact (env).
   * @param {Object} pred The leaf.
   * @param {Object} ctx Context with setting values by key and an optional .env map.
   * @returns {boolean} Whether the leaf holds.
   */
  function leafHolds(pred, ctx) {
    // `when` asks a named rule (PConf.whenResolvers, engine.js; the host app registers
    // them): { when: 'lineRow', args: { picker: 'thirdLine', metrics: ['uv'] } } holds while
    // fn(ctx, ctx.env, args) answers truthy. It is for a rule a module the page loads
    // already answers, so the schema asks that module instead of rebuilding the rule as a
    // tree of leaves. An unregistered name reads false, as a fact the host never supplied
    // does below.
    if (has(pred, 'when')) {
      var fn = PConf.whenResolvers ? PConf.whenResolvers.get(pred.when) : undefined;
      return typeof fn === 'function' ? Boolean(fn(ctx, ctx.env, pred.args || {})) : false;
    }
    // `env` reads a capability fact rather than a setting value. The fact names are
    // owned by lib/platform.js computeEnv() (the platform SoT) — `color`,
    // `platform`, `health`, `radar`, `themePolarity`, `hr`, `thresholds`, `lineStyles`,
    // `onDemand`, `fineBattery`, `forecastSpan` (emery's 12 h / 24 h / long forecast) and
    // `colorBacklight` (emery's RGB backlight LED) — plus whatever the host app
    // overlays at generateUrl() time for facts about the PHONE (e.g. phoneBattery).
    // A fact the host never supplied reads as undefined, so a bare { env: 'x' } gate
    // fails closed: an unrecognized watch is never offered hardware it may not have.
    var subject = has(pred, 'env') ? (ctx.env ? ctx.env[pred.env] : undefined) : ctx[pred.key];
    if (has(pred, 'eq')) { return subject === pred.eq; }
    if (has(pred, 'ne')) { return subject !== pred.ne; }
    if (has(pred, 'in')) { return pred['in'].indexOf(subject) >= 0; }
    if (has(pred, 'nin')) { return pred.nin.indexOf(subject) < 0; }
    return Boolean(subject);
  }
  /**
   * Evaluate a showWhen predicate against a context of current values/env: decide, with
   * every leaf told (leafHolds).
   * Supports all/any/not combinators, eq/ne/in/nin/truthy leaf tests and the `when`
   * resolver leaf; an array is treated as { all: [...] }.
   * @param {(Object|Array|null|undefined)} pred Predicate tree; null/undefined is treated as always-true.
   * @param {Object} ctx Context with setting values by key and an optional .env map.
   * @returns {boolean} Whether the predicate is satisfied.
   */
  function evaluate(pred, ctx) { return decide(pred, leafHolds, ctx); }
  /**
   * Build the combined visibility predicate for a schema item from its
   * showWhen and a COLOR capability (which requires a color display).
   * @param {Object} item Schema item; may carry .showWhen and .capabilities.
   * @returns {(Object|null)} The predicate (single, or wrapped in { all }), or null when the item is unconditionally visible.
   */
  function itemPredicate(item) {
    var preds = [];
    if (item.showWhen) { preds.push(item.showWhen); }
    if (item.capabilities && item.capabilities.indexOf('COLOR') >= 0) { preds.push({ env: 'color' }); }
    if (preds.length === 0) { return null; }
    if (preds.length === 1) { return preds[0]; }
    return { all: preds };
  }
  /**
   * Whether a schema item should be visible given the current context.
   * @param {Object} item Schema item.
   * @param {Object} ctx Context with setting values and an optional .env map.
   * @returns {boolean} True if the item is visible.
   */
  function isVisible(item, ctx) { var p = itemPredicate(item); return p === null ? true : evaluate(p, ctx); }
  return { evaluate: evaluate, decide: decide, itemPredicate: itemPredicate, isVisible: isVisible };
})();
if (typeof module !== 'undefined' && module.exports) { module.exports = PConf.showWhen; }
