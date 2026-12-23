// src/pkjs/config-ui/lib/engine.js — ES5. PConf.engine/blocks/hooks + module.exports.
// Pure render helpers live at module scope (unit-testable); boot() owns live state + DOM wiring.
var PConf = (typeof PConf !== 'undefined') ? PConf
  : (typeof global !== 'undefined') ? (global.PConf = global.PConf || {}) : {};
(function () {
  // esc + the shared sheet header live in lib/html.js (concatenated before
  // this file, attaching PConf.html — the color.js bridge pattern; required
  // under Node).
  var htmlLib = (typeof require !== 'undefined') ? require('./html.js') : PConf.html;
  var esc = htmlLib.esc;
  var sheetHeader = htmlLib.sheetHeader;
  // The chip+hex colour readout a badge's `chip` prints — the SAME builder the rgb
  // control renders above its sliders (rgb-control.js renderRgb), so a row and the
  // sheet it opens show one colour in one vocabulary.
  var swatchReadout = htmlLib.swatchReadout;
  // A joined row's no-divider class (' nb' / ' nbl'), shared with the checklist's rows.
  var nbClass = htmlLib.nbClass;
  // A link's attributes to a place on the page (a dialog, a tab's section or a tab), escaped:
  // the nav rows', as a link in copy and a tip's Show me write theirs.
  var placeAttrs = htmlLib.placeAttrs;
  // The page's shared parts (lib/ui.js, concatenated before this file): the nav rows' red
  // arrow, the folding cards' chevron, the dialogs' header and their Delete are drawn with the
  // builders the page modules draw theirs with.
  var ui = (typeof require !== 'undefined') ? require('./ui.js') : PConf.ui;
  // The focused control, kept through a render (focus.js).
  var focus = (typeof require !== 'undefined') ? require('./focus.js') : PConf.focus;
  // The date control (value helpers + renderers + wheel wiring) lives in
  // lib/date-picker.js; the aliases keep this file's call sites and export
  // surface unchanged.
  var datePicker = (typeof require !== 'undefined') ? require('./date-picker.js') : PConf.datePicker;
  // The range/threshold slider (numeric rules + renderers + drag wiring) lives
  // in lib/range-control.js; same alias discipline as the date picker above.
  var rangeControl = (typeof require !== 'undefined') ? require('./range-control.js') : PConf.rangeControl;
  var snapToStep = rangeControl.snapToStep;
  var formatRange = rangeControl.formatRange;
  var parseRange = rangeControl.parseRange;
  var moveThumb = rangeControl.moveThumb;
  var thresholdValues = rangeControl.thresholdValues;
  var paintThresholdRange = rangeControl.paintThresholdRange;
  var renderRange = rangeControl.renderRange;
  // The three-channel colour control (type: 'rgb') lives in lib/rgb-control.js: the
  // slider's single-thumb track, composed three times. Same alias discipline.
  var rgbControl = (typeof require !== 'undefined') ? require('./rgb-control.js') : PConf.rgbControl;
  var parseRgb = rgbControl.parseRgb;
  var formatRgb = rgbControl.formatRgb;
  var rgbHex = rgbControl.rgbHex;
  var setRgbChannel = rgbControl.setRgbChannel;
  var renderRgb = rgbControl.renderRgb;
  var paintRgb = rgbControl.paintRgb;
  // The checklist control (type: 'checklist', a grid of ticks for one code) renders in
  // lib/checklist.js; its tap stays here (controlClick's [data-check] case). Same alias
  // discipline.
  var checklist = (typeof require !== 'undefined') ? require('./checklist.js') : PConf.checklist;
  var renderChecklist = checklist.renderChecklist;
  // The page's history entries, one per layer open (lib/back-steps.js): the phone's Back closes
  // the top layer. Inert under Node and in a WebView without history.pushState.
  var backSteps = (typeof require !== 'undefined') ? require('./back-steps.js') : PConf.backSteps;
  // A link to a section: where the section is, and bringing its card into view (lib/section-links.js).
  var sectionLinks = (typeof require !== 'undefined') ? require('./section-links.js') : PConf.sectionLinks;
  var formatDateValue = datePicker.formatDateValue;
  var parseDateParts = datePicker.parseDateParts;
  var dateValueFromParts = datePicker.dateValueFromParts;
  var renderDateTrigger = datePicker.renderDateTrigger;
  var renderDateModal = datePicker.renderDateModal;
  // Shared single-source helpers: PConf.color / PConf.schemaWalk are concatenated before this
  // file in the page, and required first by the Node tests. No local re-implementation.
  var intToHex = PConf.color.intToHex;
  var eachItem = PConf.schemaWalk.eachItem;
  // A tab's sections with each dialog with an argument once per argument (schema-walk.js).
  var sectionsOf = PConf.schemaWalk.sectionsOf;
  // The first section on any tab that passes a test, with its tab, and a tab's section by its id
  // (schema-walk.js).
  var findSection = PConf.schemaWalk.findSection;
  var findTabSection = PConf.schemaWalk.findTabSection;

  /**
   * One register/get pair backed by a private map — the shape every extension
   * registry below shares. Eight hand-copied closures used to spell it out.
   * @returns {{register: Function, get: Function}} A fresh registry.
   */
  function makeRegistry() {
    var map = {};
    return {
      register: function (id, fn) { map[id] = fn; },
      get: function (id) { return map[id]; }
    };
  }

  // --- block registry --- fn(S, env, userData) -> htmlString for a schema block.
  PConf.blocks = makeRegistry();

  // --- icon registry --- a row opts into a small leading glyph by id (item.icon: id);
  // register(id, svgString) stores an inline-SVG fragment, printed before the row's label
  // by labelIconHtml below. Fn-less: the entry IS the markup, not a renderer. TRUST
  // BOUNDARY: like a block's HTML the fragment is printed UNESCAPED, so only page code
  // registers here — never a string built from settings, userData or a fetched value.
  // Draw with currentColor so the glyph follows the label chrome's colour and the theme.
  PConf.icons = makeRegistry();

  // --- options-resolver registry --- a select/searchSelect/radio/segmented item opts into
  // a multi-key derived option list by name (item.optionsFrom.resolver: id) without the
  // engine knowing what the derivation logic is.
  // fn(S, env, args) returns [[label, value], ...]; see resolveOptionsFrom below.
  PConf.optionsResolvers = makeRegistry();

  // --- defaults-resolver registry --- a keyed item opts into a platform-aware default
  // by name (item.defaultFrom.resolver: id), resolved at hydrate + snap time. Separate
  // from optionsResolvers because a defaults resolver returns a single value, not a list.
  // fn(env, args) -> defaultValue; see resolveDefaultFrom below. An item's `sticky: false`
  // keeps a value equal to its default OUT of the save blob (serialize), so the key stays
  // absent and resolves per watch again instead of freezing the saving one's.
  PConf.defaultsResolvers = makeRegistry();

  // --- recommend-resolver registry --- a select item flags its "best for you" option by name
  // (item.recommendFrom: id); the resolver fn(S, env) returns the recommended option VALUE and the
  // matching row in the open sheet gets a "(Recommended)" marker. Derived, like defaults, but read at
  // render time (so it tracks another key, e.g. the country selector) and yields a value, not a list.
  PConf.recommendResolvers = makeRegistry();

  // --- sheet-resolver registry --- a row opts into a per-value edit sheet by name
  // (item.editSheetFrom: {resolver, args}); the resolver fn(S, env, args) returns the
  // sheetId of a sheetOnly section to open for the row's CURRENT value, or null for
  // "this value has nothing to edit" (no pencil). Read at render time, like recommend.
  // args always carries the row's messageKey (schema args merge over it), so a resolver
  // shared by many rows needs no per-row args at all.
  PConf.sheetResolvers = makeRegistry();

  // --- range-resolver registry --- a range item opts into settings-derived geometry and
  // zone styling by name (item.rangeFrom: {resolver, args}); the resolver fn(S, env, args)
  // returns the effective config (min/max/step/minSpan, dir, zone colors, seeds — see
  // thresholdRange in blocks.js), merged over the item at render AND drag time so unit
  // switches, a stored scale-max override and live color edits all take effect immediately.
  PConf.rangeResolvers = makeRegistry();

  // --- badge-resolver registry --- a row with an edit-sheet trigger opts into a state badge
  // (item.editBadgeFrom: {resolver, args}); fn(S, env, args) returns null (no badge) or
  // {label?, ariaNote?, chip?, dots: [{color, ring?}], waits?} — an app-neutral colour preview that
  // LEADS the control: `chip` is ONE colour printed the way a colour sheet prints it (a
  // swatch and its '#RRGGBB', html.js swatchReadout), `dots` are small outlined (`ring`) or
  // filled pips for a row that previews SEVERAL colours at once; `label` is the trigger
  // button's text and `ariaNote` a parenthesised state word appended to its aria-label.
  // `waits` turns the trigger into a spinner that can't be pressed while what the sheet needs
  // loads, the text its accessible name (editPenHtml).
  // The library prints what it is given and knows nothing of what the colours mean — a
  // resolver picks chip or dots by how many colours the row owns, not by what they are.
  // Read at render time like the sheet resolver, and only consulted when a sheet
  // actually resolved.
  PConf.badgeResolvers = makeRegistry();

  // --- display-resolver registry --- a keyed item opts into a DERIVED display value by
  // name (item.displayFrom: {resolver, args}); fn(S, env, args) returns the value to
  // PAINT while the stored value stays untouched, so a key whose effective value is
  // resolved elsewhere (from other keys, the theme or the platform) still shows what it
  // actually renders as. Read at render time, like the badge resolver. The ways in:
  // `color` items via displayFrom (args get the item's messageKey merged under them),
  // collapsible sections via titleFrom (the collapsed card header's value; args pass
  // through verbatim — sections have no messageKey), and sections via styleFrom (the look
  // of a note card, 'info' or 'error': sectionStyle). Every way in calls fn(S, env, args);
  // a resolver that reads the page's userData reads INJECTED_USERDATA itself. Writes are
  // unaffected: a control still stores under its own messageKey, so picking the shown value
  // pins it.
  PConf.displayResolvers = makeRegistry();

  // --- hint-resolver registry --- a value row opts into a DERIVED hint by name
  // (item.hintFrom: {resolver, args}); fn(S, env, args) returns the hint HTML, or
  // null/undefined for "use the row's static hint" (hintByValue for the shown value,
  // else hint). '' is a real answer: no hint. For a hint that depends on OTHER keys
  // than the row's own value (hintByValue covers that one) — e.g. a line-style
  // picker explaining the scale of its line's metric. Read at render time, after the
  // display-snap, like the badge resolver; the page re-renders its whole body after
  // every change, so the hint follows any key the resolver reads with no dependency
  // list. args carries the row's messageKey, its shown value and its static hint for
  // that value (`staticHint`: hintByValue's entry, else hint; what the row shows
  // without the resolver, so a resolver can add to that copy instead of carrying a
  // second one), merged UNDER hintFrom.args.
  PConf.hintResolvers = makeRegistry();

  // --- picture-resolver registry --- a radio or a select opts into a picture per option
  // (item.pictureFrom: {resolver, args}); fn(S, env, args, userData) returns the markup of
  // ONE option's picture, '' for none. args carries the row's messageKey and the option's
  // value, merged UNDER pictureFrom.args. The radio then draws its options as picture cards
  // (renderPictureRadio), and as its plain list while the resolver is unregistered; a
  // select's sheet draws each option's picture at the start of its row (renderSelectOptions). TRUST
  // BOUNDARY: like a block's HTML the markup is printed UNESCAPED, so only page code
  // registers here. Read at render time, like the hint resolver.
  PConf.pictureResolvers = makeRegistry();

  // --- attention-resolver registry --- a row opts into "needs attention" by name
  // (item.attentionFrom: {resolver, args}); fn(S, env, args) returns null (nothing to
  // fix) or {note, title, body, actionLabel, confirmLabel?, sheet?}: something the user
  // should fix before saving (e.g. a picked source whose API key is still empty, or
  // known to be refused). The engine reads it in two places. The label of the tab
  // that holds the row carries a small dot (`note` is appended to its aria-label), and
  // the Save button first opens a confirm dialog in the shared sheet: `title`, `body`,
  // then `actionLabel`, which opens the fix (`sheet`, else the row's editSheetFrom sheet,
  // else the sheetOnly section the row sits in) on the row's tab WITHOUT saving, and
  // `confirmLabel` ("Save anyway" when omitted), which saves exactly as Save does. It
  // never blocks saving: no answer, no title, or a page that cannot open a <dialog>
  // saves at once. args carries the row's messageKey and its stored value, merged UNDER
  // attentionFrom.args. Read at render time (every render repaints the tab bar), like the
  // hint resolver.
  PConf.attentionResolvers = makeRegistry();

  // --- when-resolver registry --- a showWhen (or disabledWhen / optionDisabledWhen) leaf
  // asks a rule by name (show-when.js { when: id, args }); fn(S, env, args) answers
  // whether it holds. S is the evaluation context (the settings, plus their env), so a
  // resolver reads any key, and the page re-renders after every change, as for the hint
  // resolver. An unregistered id reads false.
  PConf.whenResolvers = makeRegistry();

  // --- onChange registry --- a schema item opts into a post-change side effect by
  // name (item.onChange: id, or a list of ids run in order) without the engine knowing
  // what that side effect is.
  // fn(S, oldValue, newValue, env, key, args) runs synchronously, right after the click
  // handler sets the new value and before the next render(). env is the platform env
  // (INJECTED_ENV), key the item's messageKey and args its onChangeArgs ({} for none), which
  // tell a hook shared by many rows which one changed (a slot's dialog names its slot).
  PConf.onChange = makeRegistry();

  // --- check-writer registry --- a `checklist` grid names the writer of its lists
  // (item.writeWith: id), so a tap stores what the lists' own contract stores: the grid
  // keeps no option order and runs no onChange of its own. fn(S, key, code, on) ticks
  // `code` into the list stored at S[key] (on) or out of it, and may move it elsewhere
  // too; it runs synchronously on the tap, before the next render().
  PConf.checkWriters = makeRegistry();

  // --- hook registry ---
  var loadFns = [], healFns = [], submitFns = [], readyFns = [], renderFns = [], normalizeFns = [], replacedFns = [];
  var backFns = [], dialogTopFns = [], tabDotFns = [];
  PConf.hooks = {
    // onLoad runs as the page opens, after the heals, with {env, get, set, getInitial}: what a
    // visit starts afresh (a one-shot toggle back off, a picker read off a stored value).
    onLoad: function (fn) { loadFns.push(fn); },
    // onHeal(keys, fn): fn(S, env) heals the settings in place, as the page holds them at every
    // visit (a colour left to the theme, an On demand list out of order). Pure and idempotent: it
    // reads S and env, and writes only the keys it names. The engine runs the heals as the page
    // opens, before the onLoad hooks (heal), and the presets run them on the settings an Apply
    // would leave (page/settings/saved-presets-on.js), so a preset of the page's look is on.
    onHeal: function (keys, fn) { healFns.push({ keys: keys.slice(), fn: fn }); },
    onSubmit: function (fn) { submitFns.push(fn); },
    // onReady runs at the end of boot() (after the first render) with a rich ctx that
    // exposes render()/save() so an overlay (e.g. the onboarding wizard) can push state
    // into the visible form or save-and-close.
    onReady: function (fn) { readyFns.push(fn); },
    // onRender runs at the top of every render(), before anything reads the settings, with
    // {S, env, tab, pane, dialog, dialogs, expanded}: the tab on screen, its shown pane's id (null
    // without panes), the root of the dialogs open (null for none), every dialog open, the root
    // first ([] for none), and the key of the list, date or palette open in the dialog (null for
    // none). Every way to a tab, a pane, a dialog or a list ends in a render(), so a page module
    // that holds some settings elsewhere while one shows (graph-styles-page.js: a graph style's
    // values in the flat keys while its dialog is open, as the root or over a screen's forecast
    // graph sheet) moves them here, for every path at once; and one whose list hands a pick on to
    // the next (plugin-value-page.js: Add value's plugin) lets go of it once neither is open.
    onRender: function (fn) { renderFns.push(fn); },
    // onNormalize: fn(state, env) returns the settings as Save stores them: the state itself
    // when nothing is held elsewhere, else a copy (never the state changed). Save and Revert
    // compare the normalized state (blobOf), so a value only moved for the screen never
    // lights them, and save() settles S into it before the submit hooks run.
    onNormalize: function (fn) { normalizeFns.push(fn); },
    // onReplaced runs once every setting was replaced at once, before the repaint, with {S, env}:
    // by Revert, or by a preset's Apply and Your settings' look coming back
    // (page/settings/saved-presets-page.js applyToPage, restoreKept). A page module drops what it
    // holds beside the settings that a later tap would write back (the Undo after a delete
    // restores the settings as they were before the delete).
    onReplaced: function (fn) { replacedFns.push(fn); },
    // onBack: fn() runs on the phone's Back with nothing open on the page (back-steps.js' base),
    // before the page answers it. A page module whose overlay stands for the page answers it
    // itself and returns true (setup opened by itself: its first step leaves the page).
    onBack: function (fn) { backFns.push(fn); },
    // onDialogTop: fn({S, env, dialog}) returns HTML for the top of the open dialog (its sheetId),
    // under its pinned block and above its intro, '' for none: what a page module says about what
    // the dialog sets (warnings-panel.js: a warning its fix opens the dialog for). Read at every
    // render. TRUST BOUNDARY: printed unescaped, like a block's HTML, so only page code registers.
    onDialogTop: function (fn) { dialogTopFns.push(fn); },
    // onTabDots: fn({S, env, tabOf}) returns {<tab id>: note} for the tabs a page module marks
    // beside the attention rows' (PConf.attentionResolvers): the same dot, its note in the tab's
    // aria-label, never the Save button's confirm dialog. tabOf(place) names the tab a place is on
    // (html.js placeAttrs's shape: a dialog, a tab's section or a tab). Read at every render.
    onTabDots: function (fn) { tabDotFns.push(fn); },
    runLoad: function (ctx) { loadFns.forEach(function (fn) { fn(ctx); }); },
    /**
     * Run every heal, in registration order.
     * @param {Object} S Settings (changed in place).
     * @param {Object} [env] Platform env.
     * @returns {void}
     */
    runHeal: function (S, env) { healFns.forEach(function (h) { h.fn(S, env); }); },
    /** @returns {string[]} Every key a heal names, each once, in registration order. */
    healKeys: function () {
      var out = [];
      healFns.forEach(function (h) {
        h.keys.forEach(function (k) { if (out.indexOf(k) === -1) { out.push(k); } });
      });
      return out;
    },
    runSubmit: function (ctx) { submitFns.forEach(function (fn) { fn(ctx); }); },
    runReady: function (ctx) { readyFns.forEach(function (fn) { fn(ctx); }); },
    runRender: function (ctx) { renderFns.forEach(function (fn) { fn(ctx); }); },
    runReplaced: function (ctx) { replacedFns.forEach(function (fn) { fn(ctx); }); },
    runBack: function () { return backFns.some(function (fn) { return fn() === true; }); },
    /**
     * @param {{S: Object, env: Object, dialog: string}} ctx The settings, the env and the open dialog's id.
     * @returns {string} The HTML every onDialogTop hook gives for the dialog's top, in order; '' for none.
     */
    runDialogTop: function (ctx) { return dialogTopFns.map(function (fn) { return fn(ctx) || ''; }).join(''); },
    /**
     * The tabs marked, the first note given for each.
     * @param {{S: Object, env: Object, tabOf: function(Object): ?string}} ctx The settings, the env and
     *   the tab a place is on.
     * @returns {Object<string, string>} {<tab id>: note}.
     */
    runTabDots: function (ctx) {
      var out = {};
      tabDotFns.forEach(function (fn) {
        var marks = fn(ctx) || {};
        Object.keys(marks).forEach(function (tab) {
          if (marks[tab] && !Object.prototype.hasOwnProperty.call(out, tab)) { out[tab] = String(marks[tab]); }
        });
      });
      return out;
    },
    runNormalize: function (state, env) {
      return normalizeFns.reduce(function (s, fn) { return fn(s, env) || s; }, state);
    }
  };

  // --- action registry: type:'button' items dispatch here by their action id ---
  PConf.actions = PConf.actions || {};

  /**
   * The effective default for a schema item: a defaultFrom item resolves through the
   * named defaults-resolver (env-aware); everything else uses its static defaultValue.
   * @param {Object} item Schema item.
   * @param {Object} [env] Platform env, passed to the resolver.
   * @returns {*} The default value (undefined if the item has neither).
   */
  function resolveDefaultFrom(item, env) {
    if (item.defaultFrom) {
      var fn = PConf.defaultsResolvers.get(item.defaultFrom.resolver);
      return fn ? fn(env, item.defaultFrom.args || {}) : undefined;
    }
    return item.defaultValue;
  }

  /**
   * A schema item's default in the shape the page holds it in S: resolveDefaultFrom
   * (env-aware), with a number color default as '#RRGGBB'. hydrate seeds S with it,
   * serialize compares a non-sticky item's value against it, and boot hands it to
   * reset-style actions (defaultAsStored) — one shape, so the three always agree.
   * @param {Object} item Schema item.
   * @param {Object} [env] Platform env, passed to any defaultFrom resolver.
   * @returns {*} The stored-shape default (undefined if the item has none).
   */
  function storedDefault(item, env) {
    var dv = resolveDefaultFrom(item, env);
    return (item.type === 'color' && typeof dv === 'number') ? intToHex(dv) : dv;
  }

  /**
   * Build the initial settings state from a schema's defaults, with injected
   * (saved) values taking precedence. Number color defaults become hex strings.
   *
   * @param {Object} schema Config schema.
   * @param {Object} [injected] Saved settings overriding the defaults.
   * @param {Object} [env] Platform env, threaded to any defaultFrom resolver.
   * @returns {Object} Settings state keyed by messageKey.
   */
  function hydrate(schema, injected, env) {
    var S = {}, derived = [];
    eachItem(schema, function (it) {
      if (!it.messageKey) { return; }
      // A page-only item (uiOnly) holds no stored value: it is derived from the
      // settings below, after everything else hydrated, and never saved.
      if (it.uiOnly) { derived.push(it); return; }
      var dv = storedDefault(it, env);
      if (typeof dv === 'undefined') { return; }
      S[it.messageKey] = dv;
    });
    Object.assign(S, injected || {});
    derived.forEach(function (it) { S[it.messageKey] = resolveInitFrom(it, S, env); });
    return S;
  }

  /**
   * Put every setting back as a copy holds it, IN PLACE: S is shared by reference (the
   * date and range wiring, every block), so it must stay the same object. A key the copy
   * lacks goes; every key it holds takes its value.
   * @param {Object} S Settings (changed in place).
   * @param {Object} snap What they become (a copy of S, Object.assign).
   * @returns {void}
   */
  function restoreState(S, snap) {
    var k;
    for (k in S) {
      if (Object.prototype.hasOwnProperty.call(S, k) && !Object.prototype.hasOwnProperty.call(snap, k)) { delete S[k]; }
    }
    for (k in snap) { if (Object.prototype.hasOwnProperty.call(snap, k)) { S[k] = snap[k]; } }
  }

  /**
   * A page-only item's value on open (item.uiOnly): its initFrom display resolver's
   * answer fn(S, env, args) over the hydrated settings, else its defaultValue. A page-only
   * item is a control the page keeps for its own sake (e.g. "Separate hours", whose
   * state is read off three stored hour pairs): it renders and fires its onChange like
   * any row, but hydrate never reads it from the saved blob and serialize never writes it.
   * @param {Object} item Schema item (uiOnly, optional initFrom: {resolver, args}).
   * @param {Object} S The hydrated settings.
   * @param {Object} [env] Platform env.
   * @returns {*} The value to start with.
   */
  function resolveInitFrom(item, S, env) {
    var spec = item.initFrom;
    var fn = spec && PConf.displayResolvers.get(spec.resolver);
    var v = fn ? fn(S, env, Object.assign({ messageKey: item.messageKey }, spec.args || {})) : undefined;
    return typeof v === 'undefined' ? item.defaultValue : v;
  }

  var rowsCache = { schema: null, items: [] };

  /**
   * The page-only rows that read their value off the settings (uiOnly, initFrom), kept for the
   * schema.
   * @param {Object} schema Config schema.
   * @returns {Array<Object>} Their items, in the schema's order.
   */
  function initFromItems(schema) {
    if (rowsCache.schema !== schema) {
      rowsCache.schema = schema;
      rowsCache.items = [];
      eachItem(schema, function (it) {
        if (it.uiOnly && it.messageKey && it.initFrom) { rowsCache.items.push(it); }
      });
    }
    return rowsCache.items;
  }

  /**
   * Read each page-only row that reads its value off the settings (uiOnly, initFrom) off them
   * again, as hydrate does as the page opens: after a change of many settings at once (a preset's
   * Apply). A page-only row without initFrom keeps its value.
   * @param {Object} schema Config schema.
   * @param {Object} S Settings (changed in place).
   * @param {Object} [env] Platform env.
   * @returns {Object} S
   */
  function deriveRows(schema, S, env) {
    initFromItems(schema).forEach(function (it) { S[it.messageKey] = resolveInitFrom(it, S, env); });
    return S;
  }

  /**
   * The settings as the page holds them at a visit: every heal over them (PConf.hooks.onHeal),
   * then the page-only rows read off them again (deriveRows). boot() runs it as the page opens,
   * and the presets on the settings an Apply would leave.
   * @param {Object} schema Config schema.
   * @param {Object} S Settings (changed in place).
   * @param {Object} [env] Platform env.
   * @returns {Object} S
   */
  function heal(schema, S, env) {
    PConf.hooks.runHeal(S, env);
    return deriveRows(schema, S, env);
  }

  /**
   * Resolve the effective theme class from the theme setting.
   *
   * @param {Object} schema Config schema (reads schema.themeKey).
   * @param {Object} S Settings state.
   * @param {boolean} prefersLight Result of the prefers-color-scheme: light media query.
   * @returns {string} 'light', 'dark' or 'black' — the class applied to <body> ('dark' = class
   *   absent). 'black' only when the setting is exactly 'black'; Auto gives light or dark.
   */
  function resolveTheme(schema, S, prefersLight) {
    if (!schema || !schema.themeKey) { return 'dark'; }
    var v = S ? S[schema.themeKey] : undefined;
    if (v === 'light') { return 'light'; }
    if (v === 'dark') { return 'dark'; }
    if (v === 'black') { return 'black'; }
    return prefersLight ? 'light' : 'dark';
  }

  /**
   * An item's onChange hooks, in order: `onChange` names one registered hook or a list of
   * them (a row whose change matters to two features — the Night theme toggle seeds a
   * night theme and joins the shared Night hours). Unregistered names are skipped.
   * @param {?Object} item Schema item.
   * @returns {Function[]} The hooks.
   */
  function onChangeHooks(item) {
    if (!item || !item.onChange) { return []; }
    return [].concat(item.onChange).map(function (id) { return PConf.onChange.get(id); })
      .filter(function (fn) { return typeof fn === 'function'; });
  }

  /**
   * Run an item's onChange hooks (onChangeHooks) for a change of its value.
   * @param {Object} item Schema item.
   * @param {Object} S Settings state the value changed in.
   * @param {*} oldV The value before. @param {*} newV The value now.
   * @param {Object} env Platform env.
   * @returns {void}
   */
  function runOnChange(item, S, oldV, newV, env) {
    var args = (item && item.onChangeArgs) || {};
    onChangeHooks(item).forEach(function (fn) { fn(S, oldV, newV, env, item.messageKey, args); });
  }

  /**
   * Whether the page puts its info texts (row hints, card and dialog intros) behind small
   * '?' buttons instead of in view. The schema names the setting that picks it
   * (schema.infoIconsKey, a page-only toggle); without one, or with it off, every info
   * text shows in place and no '?' is drawn.
   * @param {Object} schema Config schema (reads schema.infoIconsKey).
   * @param {Object} S Settings state.
   * @returns {boolean} True for the '?' buttons.
   */
  function infoIconsOn(schema, S) {
    return Boolean(schema && schema.infoIconsKey && S && S[schema.infoIconsKey] === true);
  }

  /**
   * Flatten settings state into the messageKey->value blob sent back to the
   * watch. staticText items (no real value) are skipped, and so is a `sticky: false`
   * item whose value equals its default (resolved for THIS env, where it has a
   * defaultFrom): hydrate put that default into S, so writing it back would store
   * the saving watch's default as though it were a pick, and the host that saves
   * the blob wholesale would then serve it to every watch (or a default as a key per
   * slot no slot needs). Left absent, the key resolves per watch again; a value that
   * differs is a pick and is kept.
   *
   * @param {Object} schema Config schema.
   * @param {Object} S Settings state.
   * @param {Object} [env] Platform env — the one hydrate resolved S with.
   * @returns {Object} Blob of messageKey -> value.
   */
  function serialize(schema, S, env) {
    var out = {};
    eachItem(schema, function (it) {
      if (!it.messageKey || it.type === 'staticText' || it.uiOnly) { return; }
      if (it.sticky === false && S[it.messageKey] === storedDefault(it, env)) { return; }
      out[it.messageKey] = S[it.messageKey];
    });
    return out;
  }

  // 64-color Pebble palette (lifted from docs/superpowers/pebble-config/index.html:152)
  var PALETTE = (function () {
    var raw = ["000000","000055","0000AA","0000FF","005500","005555","0055AA","0055FF","00AA00","00AA55","00AAAA","00AAFF","00FF00","00FF55","00FFAA","00FFFF","550000","550055","5500AA","5500FF","555500","555555","5555AA","5555FF","55AA00","55AA55","55AAAA","55AAFF","55FF00","55FF55","55FFAA","55FFFF","AA0000","AA0055","AA00AA","AA00FF","AA5500","AA5555","AA55AA","AA55FF","AAAA00","AAAA55","AAAAAA","AAAAFF","AAFF00","AAFF55","AAFFAA","AAFFFF","FF0000","FF0055","FF00AA","FF00FF","FF5500","FF5555","FF55AA","FF55FF","FFAA00","FFAA55","FFAAAA","FFAAFF","FFFF00","FFFF55","FFFFAA","FFFFFF"];
    var out = [];
    for (var i = 0; i < raw.length; i++) { out.push('#' + raw[i]); }
    return out;
  })();

  /**
   * The attributes that make a row's options one group, named after the row: its label is a plain
   * <div>, with its '?' in it, so its text is said here, as a text field's is (renderText).
   * @param {Object} item Schema item.
   * @returns {string} ' role="group" aria-label="…"', '' for a row without a label.
   */
  function groupAttrs(item) {
    return item.label ? ' role="group" aria-label="' + esc(item.label) + '"' : '';
  }

  // ---- control renderers: each takes (item, value[, openColor]) -> HTML string.
  // options are [label, value] pairs; read o[0]=label, o[1]=value.
  // `off` (optional) lists option VALUES to render inert. Disabling rather than
  // dropping an option keeps the stored value intact: an option removed from the
  // list is snapped away by resolveOptionsFrom, which would silently rewrite a
  // setting the user never touched.
  function optionButtons(item, v, isRadio, off) {
    var h = '', i, o;
    for (i = 0; i < item.options.length; i++) {
      o = item.options[i];
      var inner = isRadio ? '<span>' + esc(o[0]) + '</span><span class="dot"></span>' : esc(o[0]);
      var isOff = Boolean(off) && off.indexOf(o[1]) !== -1;
      h += '<button aria-pressed="' + (v === o[1] ? 'true' : 'false') + '" class="' + (v === o[1] ? 'on' : '')
        + '" data-k="' + item.messageKey + '" data-v="' + esc(o[1]) + '"' + (isOff ? ' disabled' : '') + '>' + inner + '</button>';
    }
    return h;
  }

  /**
   * Option values to render inert, from item.optionDisabledWhen: a map of option
   * value -> showWhen-style condition. [] when the item declares none.
   * @param {Object} item Schema item.
   * @param {Object} evalCtx showWhen evaluation context.
   * @returns {string[]} Disabled option values.
   */
  function disabledOptionValues(item, evalCtx) {
    var map = item.optionDisabledWhen, out = [], k;
    if (!map) { return out; }
    for (k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k)
        && PConf.showWhen.evaluate(map[k], evalCtx)) { out.push(k); }
    }
    return out;
  }
  /**
   * The .sw switch control — the ONLY producer of the switch markup; row toggles
   * and subheader-hosted toggles both render through here.
   * @param {Object} item Toggle schema item.
   * @param {*} v Current value (truthy renders the switch on).
   * @param {string} [ariaLabel] Accessible name for a switch rendered away from
   *   its text label (a subheader-hosted toggle); omitted for row toggles, named
   *   after their row's label.
   * @param {boolean} [disabled] Render the switch inert (a subheader-hosted toggle
   *   whose item.disabledWhen holds — a row toggle mutes through its row's .dis
   *   instead). The `disabled` attribute is what controlClick checks, so a switch
   *   that CSS cannot stop (keyboard, a synthetic click) still does not flip.
   * @returns {string} Switch button HTML.
   */
  function renderToggle(item, v, ariaLabel, disabled) {
    var name = ariaLabel || item.label;
    return '<button class="sw' + (v ? ' on' : '') + '" data-k="' + esc(item.messageKey)
      + '" data-toggle="1" role="switch" aria-checked="' + (v ? 'true' : 'false') + '"'
      + (name ? ' aria-label="' + esc(name) + '"' : '')
      + (disabled ? ' disabled' : '') + '><i></i></button>';
  }
  // item.full: the setup's picker — one equal segment per option across the row's width, a
  // long label wrapping inside its own segment (renderRow gives it its own row shape).
  function renderSegmented(item, v, off) {
    return '<div class="seg' + (item.full ? ' full' : '') + '"' + groupAttrs(item) + '>' + optionButtons(item, v, false, off) + '</div>';
  }
  function renderRadio(item, v, off) { return '<div class="radio"' + groupAttrs(item) + '>' + optionButtons(item, v, true, off) + '</div>'; }
  /**
   * A radio drawn as the setup's picker in pictures (item.pictureFrom): each option a card,
   * its picture over its name, the picked one ringed in the accent with its name on the
   * accent fill. A radiogroup of radios, so a screen reader hears which one is picked; the
   * picture is decoration (the name says it).
   * @param {Object} item Radio item, its options resolved.
   * @param {*} v The shown value.
   * @param {?Array} off Option values to render inert.
   * @param {!Object} pictures Option value -> picture markup (resolvePictures).
   * @returns {string} HTML.
   */
  function renderPictureRadio(item, v, off, pictures) {
    var h = '<div class="pics" role="radiogroup"' + (item.label ? ' aria-label="' + esc(item.label) + '"' : '') + '>';
    for (var i = 0; i < item.options.length; i++) {
      var o = item.options[i], on = v === o[1];
      var isOff = Boolean(off) && off.indexOf(o[1]) !== -1;
      h += '<button type="button" class="pic' + (on ? ' on' : '') + '" role="radio" aria-checked="' + (on ? 'true' : 'false')
        + '" data-k="' + esc(item.messageKey) + '" data-v="' + esc(o[1]) + '"' + (isOff ? ' disabled' : '') + '>'
        + '<span class="pic-img" aria-hidden="true">' + (pictures[o[1]] || '') + '</span>'
        + '<span class="pic-lbl">' + esc(o[0]) + '</span></button>';
    }
    return h + '</div>';
  }
  // Format a minute count as a human label for interval-derived option lists.
  // 1440 is checked first because it is also a multiple of 60.
  function formatMinutesLabel(min) {
    if (min === 1440) { return '1 day'; }
    if (min < 60) { return min + ' minutes'; }
    if (min === 60) { return '1 hour'; }
    if (min % 60 === 0) { return (min / 60) + ' hours'; }
    return min + ' minutes';
  }

  /**
   * Resolve a select's options from current settings S. A static item.options passes
   * through. item.optionsFrom = { byKey, map } yields map[S[byKey]] || [] (a synchronous
   * lookup keyed off another setting's value). item.optionsFrom = { resolver, args }
   * dispatches to a named fn registered via PConf.optionsResolvers, called as
   * fn(S, env, args) so it can derive its list from multiple settings keys and/or the
   * platform env (e.g. health/radar/emery). Otherwise { interval, ladder } yields
   * [interval] + ladder values strictly greater than the interval (so equal values
   * dedupe), each as [label, String(minutes)].
   *
   * @param {Object} item Schema item (options or optionsFrom).
   * @param {Object} S Settings state.
   * @param {Object} [env] Platform env (as read by show-when's env.* predicates); passed
   *   through to a registered resolver.
   * @returns {Array.<Array>} List of [label, value] option pairs.
   */
  function resolveOptionsFrom(item, S, env) {
    if (item.options) { return item.options; }
    var spec = item.optionsFrom;
    if (!spec) { return []; }
    if (spec.byKey && spec.map) { return spec.map[S[spec.byKey]] || []; }
    if (spec.resolver) {
      var fn = PConf.optionsResolvers.get(spec.resolver);
      return fn ? fn(S, env, spec.args || {}) : [];
    }
    var ladder = spec.ladder || [];
    var interval = parseInt(S[spec.interval], 10);
    if (isNaN(interval) || interval <= 0) { interval = ladder.length ? ladder[0] : 0; }
    var values = [interval], i;
    for (i = 0; i < ladder.length; i += 1) {
      if (ladder[i] > interval) { values.push(ladder[i]); }
    }
    return values.map(function (min) { return [formatMinutesLabel(min), String(min)]; });
  }

  // True if any [label, value] option carries value v.
  function optionHasValue(options, v) {
    for (var i = 0; i < options.length; i += 1) { if (options[i][1] === v) { return true; } }
    return false;
  }

  /**
   * The recommended option value for a select whose item.recommendFrom names a recommend-resolver
   * (fn(S, env) -> value). The matching option gets a "(Recommended)" marker in the sheet. Returns
   * null when the item doesn't opt in or the resolver is missing.
   * @param {Object} item Schema item.
   * @param {Object} S Settings state.
   * @param {Object} [env] Platform env.
   * @returns {*} Recommended option value, or null.
   */
  function resolveRecommended(item, S, env) {
    if (!item || !item.recommendFrom) { return null; }
    var fn = PConf.recommendResolvers.get(item.recommendFrom);
    return fn ? fn(S, env) : null;
  }

  /**
   * Filtered option rows for an open searchSelect list. Case-insensitive substring
   * match on the option label OR its value code; '' query -> all. The current value's
   * row gets .on + a check. Yields a muted "No matches" row when nothing matches.
   *
   * @param {Object} item Schema item with options.
   * @param {*} value Current selected value.
   * @param {string} query Search query.
   * @returns {string} Option rows HTML.
   */
  // `off` — values gated inert by the item's optionDisabledWhen, computed by the
  // CALLER (disabledOptionValues needs an evalCtx this pure renderer doesn't hold).
  // Without it the sheet path ignored the declared gates entirely: the tab-body
  // radio/segmented renderers got them via view.disabledOptions, but a select
  // opened AS A SHEET (openSheet — the custom-layout editor's only surface)
  // rendered every gated option fully pickable.
  // `pictures` — option value -> picture markup (resolvePictures, item.pictureFrom), or
  // null: an option with a picture draws it at its start, so a sheet of graphs shows each
  // one as it draws (the graph styles' pickers). The picture is decoration; the name says it.
  // A glyph picture (pictureFrom.glyph: an icon or two, the Plugin value's Icon row) is small
  // and unframed, and an option without one keeps its room, so the names line up.
  // A select of pictures in a grid (item.pickGrid: the Plugin value's Icon row) draws each option
  // as a tile, its picture over its name, the tiles of each group in a grid under its header, and
  // the group's note (its header's meta.desc) under them.
  function renderSelectOptions(item, value, query, recommended, off, pictures) {
    var q = String(query || '').toLowerCase(), h = '', i, o, lo, vo, meta, gated, act, classes, labelCell, rec, recLead, shown = 0;
    var offVals = off || [], pic, glyph = Boolean(pictures && item.pictureFrom && item.pictureFrom.glyph);
    var grid = Boolean(item.pickGrid), gridOpen = false, gridNote = '';
    for (i = 0; i < item.options.length; i++) {
      o = item.options[i];
      lo = o[0].toLowerCase(); vo = o[1].toLowerCase();
      // A query finds an option by its name or its value (a country by its code), or by its name
      // alone where the values mean nothing to the user (item.searchNames: a plugin's uuid, which
      // nearly any letter from a to f would find).
      if (q && lo.indexOf(q) === -1 && (item.searchNames || vo.indexOf(q) === -1)) { continue; }
      meta = o[2] || {};
      if (meta.groupHeader) {
        if (q) { continue; }
        if (gridOpen) { h += gridEnd(gridNote); gridOpen = false; }
        h += '<div class="ssel-group" role="presentation"><span>' + esc(o[0]) + '</span></div>';
        gridNote = grid && meta.desc ? meta.desc : '';
        shown++;
        continue;
      }
      classes = 'ssel-opt' + (!q && meta.groupChild ? ' group-child' : '')
        + (!q && meta.groupEnd ? ' group-end' : '') + (value === o[1] ? ' on' : '');
      // A recommend-resolver may mark one option as best for the current context (e.g. the
      // country-matched weather/radar provider) — appended in bold after the name (labels are
      // esc()'d, so the marker can't ride in the option text itself).
      rec = (recommended != null && o[1] === recommended) ? ' <b class="ssel-rec">(Recommended)</b>' : '';
      // A name that already ends in a parenthesis ("Foo (beta)") would read
      // "Foo (beta) (Recommended)", so where a desc line exists the marker leads
      // that line instead ("Recommended · <desc>"). Every other option renders as before.
      recLead = Boolean(rec) && Boolean(meta.desc) && o[0].charAt(o[0].length - 1) === ')';
      // An option may carry a one-line description (meta.desc) rendered under its name — the
      // weather-provider picker uses it to say what each provider is best at while choosing.
      // Options without a desc keep the original single-span layout untouched.
      labelCell = meta.desc
        ? '<span class="ssel-opt-txt"><span class="ssel-opt-name">' + esc(o[0]) + (recLead ? '' : rec) + '</span>'
          + '<span class="ssel-opt-desc">' + (recLead ? '<b class="ssel-rec">Recommended</b> · ' : '')
          + esc(meta.desc) + '</span></span>'
        : '<span>' + esc(o[0]) + rec + '</span>';
      // A non-header disabled option — per-option meta.disabled (e.g. a weather provider
      // whose key is not stored, in a value's source list) or an
      // optionDisabledWhen gate resolved by the caller — stays visible but inert:
      // no data-select-pick, so the delegated pick handler can never match, plus
      // the disabled attribute against taps/keyboard. Muted inline — .ssel-opt
      // has no [disabled] rule of its own — mirroring .seg button[disabled].
      // meta.next names a select to pick next: in a dialog the option opens that select's list
      // instead (a value, then its provider: the dialog's pick handler), and stores nothing, or
      // with meta.keep its own value first (a plugin, then which of its values to add, whose
      // list the plugin stored makes). meta.sheet names a dialog the pick opens over the one
      // open, its value stored first (a plugin, then its values' dialog), unless that dialog is
      // the one open: there the pick only closes the list. From a tab's list, the pick opens that
      // dialog over the tab (a plugin countdown added, then its dialog). With meta.replace, the
      // id of an open dialog, the pick's dialog opens in that one's place (replaceDialog: an app
      // picked in a Plugin value slot's list, then the dialog of the app's own slot).
      gated = meta.disabled || offVals.indexOf(o[1]) !== -1;
      act = ' role="option" aria-selected="' + (value === o[1] ? 'true' : 'false') + '"'
        + (gated
          ? ' disabled aria-disabled="true" style="opacity:.38;cursor:not-allowed"'
          : ' data-select-pick="' + esc(o[1]) + '" data-k="' + esc(item.messageKey) + '"'
            + (meta.next ? ' data-select-next="' + esc(meta.next) + '"' + (meta.keep ? ' data-select-keep="1"' : '') : '')
            + (meta.sheet ? ' data-select-sheet="' + esc(meta.sheet) + '"'
              + (meta.replace ? ' data-select-replace="' + esc(meta.replace) + '"' : '') : ''));
      shown++;
      if (grid) {
        if (!gridOpen) { h += '<div class="ssel-grid" role="presentation">'; gridOpen = true; }
        h += '<button type="button" class="ssel-opt ssel-tile' + (value === o[1] ? ' on' : '') + '"' + act + '>'
          + '<span class="ssel-tile-pic" aria-hidden="true">' + (pictures ? pictures[o[1]] : '') + '</span>'
          + '<span class="ssel-tile-name">' + esc(o[0]) + '</span></button>';
        continue;
      }
      pic = pictures && (pictures[o[1]] || glyph) ? '<span class="ssel-pic' + (glyph ? ' glyph' : '')
        + '" aria-hidden="true">' + pictures[o[1]] + '</span>' : '';
      if (pic) { classes += ' has-pic'; }
      h += '<button type="button" class="' + classes + '"' + act + '>' + pic + labelCell
        + (value === o[1] ? '<span class="ssel-chk">&#10003;</span>' : '') + '</button>';
    }
    if (gridOpen) { h += gridEnd(gridNote); }
    return shown ? h : '<div class="ssel-none">No matches</div>';
  }

  /**
   * The end of a group's tiles in a select drawn as a grid (renderSelectOptions, item.pickGrid):
   * the grid's close, then the group's note under it.
   * @param {string} note The group's note (its header's meta.desc), or '' for none.
   * @returns {string} HTML.
   */
  function gridEnd(note) {
    return '</div>' + (note ? '<div class="ssel-grid-note">' + esc(note) + '</div>' : '');
  }
  // Current option's display label for the collapsed trigger; falls back to the raw value.
  // Honors an optional meta.short (o[2].short) so a long full name (shown in the bottom sheet)
  // can collapse to a compact label in the trigger — e.g. "Deutscher Wetterdienst" -> "DWD" —
  // without overlapping the row's field label on the left.
  function currentLabel(item, value) {
    var i, o;
    for (i = 0; i < item.options.length; i++) {
      o = item.options[i];
      if (o[1] === value) { return (o[2] && o[2].short) || o[0]; }
    }
    return String(value == null ? '' : value);
  }
  /**
   * The sheetId this row's current value offers for editing, via the item's named
   * sheet resolver — null when the item opts out or the resolver offers nothing.
   *
   * @param {Object} item Schema item (editSheetFrom: {resolver, args}).
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @returns {?string} sheetId of a sheetOnly section, or null.
   */
  function resolveEditSheet(item, S, env) {
    if (!item.editSheetFrom) { return null; }
    var fn = PConf.sheetResolvers.get(item.editSheetFrom.resolver);
    if (!fn) { return null; }
    var args = Object.assign({ messageKey: item.messageKey }, item.editSheetFrom.args || {});
    var id = fn(S, env, args);
    return id == null ? null : String(id);
  }

  /**
   * The effective item for a range row: a rangeFrom item resolves its settings-derived
   * config through the named range-resolver and returns a merged clone; a plain range
   * item passes through unchanged. Resolved at render time AND again at drag/keyboard
   * time, so the pointer math always uses the current units/colors/scale max.
   *
   * @param {Object} item Range schema item (rangeFrom: {resolver, args}).
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @returns {Object} The item to render/drag with.
   */
  function resolveRangeItem(item, S, env) {
    if (!item.rangeFrom) { return item; }
    var fn = PConf.rangeResolvers.get(item.rangeFrom.resolver);
    if (!fn) { return item; }
    var args = Object.assign({ messageKey: item.messageKey }, item.rangeFrom.args || {});
    return Object.assign({}, item, fn(S, env, args));
  }

  /**
   * The state badge for a row's edit-sheet trigger, via the item's named badge
   * resolver — null when the item opts out or the resolver reports nothing to show.
   *
   * `args` gets the item's own messageKey merged UNDER editBadgeFrom.args, so a keyless
   * row (a `sheet` item) must carry its identity in editBadgeFrom.args instead.
   *
   * @param {Object} item Schema item (editBadgeFrom: {resolver, args}).
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @returns {?{label: (string|undefined), ariaNote: (string|undefined),
   *   chip: (string|undefined),
   *   dots: Array<{color: string, ring: (boolean|undefined)}>}} Badge, or null.
   */
  function resolveEditBadge(item, S, env) {
    if (!item.editBadgeFrom) { return null; }
    var fn = PConf.badgeResolvers.get(item.editBadgeFrom.resolver);
    if (!fn) { return null; }
    var args = Object.assign({ messageKey: item.messageKey }, item.editBadgeFrom.args || {});
    return fn(S, env, args) || null;
  }

  /**
   * The value a row should PAINT, via the item's named display resolver — undefined when
   * the item opts out or the resolver is missing, in which case the control falls back to
   * the stored value. The stored value is never rewritten: this is a display override for
   * a key whose effective value is resolved elsewhere, and picking the shown value through
   * the normal control still writes it.
   *
   * `args` gets the item's own messageKey merged UNDER displayFrom.args, matching the
   * sheet/badge resolvers, so a resolver shared by many rows needs no per-row args.
   *
   * @param {Object} item Schema item (displayFrom: {resolver, args}).
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @returns {*} The value to display, or undefined for "use the stored value".
   */
  function resolveDisplayValue(item, S, env) {
    if (!item.displayFrom) { return undefined; }
    var fn = PConf.displayResolvers.get(item.displayFrom.resolver);
    if (!fn) { return undefined; }
    var args = Object.assign({ messageKey: item.messageKey }, item.displayFrom.args || {});
    return fn(S, env, args);
  }

  /**
   * A row's static hint for a value: its hintByValue entry for that value, else its
   * plain hint (undefined when it has neither) — what the row shows without a hint
   * resolver, or when its resolver answers null/undefined.
   * @param {Object} item Schema item (hint, hintByValue).
   * @param {*} value The value the row shows.
   * @returns {(string|undefined)} Hint HTML, or undefined.
   */
  function staticHintOf(item, value) {
    // Its own entries only: a stored value named like an Object member ('constructor') has none.
    var own = item.hintByValue && Object.prototype.hasOwnProperty.call(item.hintByValue, value);
    return own ? (item.hintByValue[value] || item.hint) : item.hint;
  }

  /**
   * The hint a row derives from the live settings, via the item's named hint resolver —
   * undefined when the item opts out, the resolver is missing or it answers
   * null/undefined, in which case the row falls back to its static hintByValue/hint.
   * An empty string is honoured: the resolver saying "no hint here".
   *
   * `args` gets the row's messageKey, its SHOWN value (after the display-snap, so a
   * stored value the options no longer carry is described as what the row displays)
   * and its static hint for that value (`staticHint`, staticHintOf) merged UNDER
   * hintFrom.args, so a resolver that only adds to the row's own copy needs no second
   * copy of it in its args.
   *
   * @param {Object} item Schema item (hintFrom: {resolver, args}).
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @param {*} value The value the row shows.
   * @returns {(string|undefined)} Hint HTML, or undefined for "use the static hint".
   */
  function resolveHint(item, S, env, value) {
    if (!item.hintFrom) { return undefined; }
    var fn = PConf.hintResolvers.get(item.hintFrom.resolver);
    if (!fn) { return undefined; }
    var args = Object.assign({ messageKey: item.messageKey, value: value,
      staticHint: staticHintOf(item, value) }, item.hintFrom.args || {});
    var hint = fn(S, env, args);
    return hint == null ? undefined : String(hint);
  }

  /**
   * The hint a row shows, its tail included: the derived hint (resolveHint), and with
   * item.hintTailFrom a sentence the live settings add after whatever hint the row has, the
   * static one too (a hint resolver's answer; '' adds nothing) — e.g. "Every graph style
   * shares this." under a setting every graph style shares, while there is more than one.
   * undefined when the row has neither, so the caller falls back to the static hint.
   * @param {Object} item Schema item.
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @param {*} value The value the row shows.
   * @returns {(string|undefined)} Hint HTML, or undefined.
   */
  function rowHint(item, S, env, value) {
    var hint = resolveHint(item, S, env, value);
    var fn = item.hintTailFrom && PConf.hintResolvers.get(item.hintTailFrom.resolver);
    var tail = fn ? fn(S, env, Object.assign({ messageKey: item.messageKey }, item.hintTailFrom.args || {})) : '';
    if (!tail) { return hint; }
    var base = hint !== undefined ? hint : staticHintOf(item, value);
    return base ? base + ' ' + String(tail) : String(tail);
  }

  /**
   * A picture radio's or select's pictures (item.pictureFrom): each option's markup from the
   * named picture resolver, by option value. Null while the resolver is unregistered (or the
   * item has none), so the radio keeps its plain list and the select's sheet its text rows.
   *
   * @param {Object} item Radio or select item, its options resolved (resolveRowItem).
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @param {Object} userData Page userData.
   * @returns {?Object} Option value -> picture markup ('' for none), or null.
   */
  function resolvePictures(item, S, env, userData) {
    var spec = item.pictureFrom;
    var fn = spec && PConf.pictureResolvers.get(spec.resolver);
    if (!fn || !item.options) { return null; }
    var out = {}, i, v;
    for (i = 0; i < item.options.length; i++) {
      v = item.options[i][1];
      out[v] = pictureBy(fn, item, S, env, userData, v);
    }
    return out;
  }

  /**
   * One option's picture (item.pictureFrom): the picture resolver's markup for its value.
   * @param {Function} fn The picture resolver.
   * @param {Object} item Radio or select item.
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @param {Object} userData Page userData.
   * @param {*} value The option's value.
   * @returns {string} Its markup, '' for none.
   */
  function pictureBy(fn, item, S, env, userData, value) {
    return String(fn(S, env, Object.assign({ messageKey: item.messageKey, value: value }, item.pictureFrom.args || {}),
      userData || {}) || '');
  }

  /**
   * The picture a select of small pictures (pictureFrom.glyph: the Plugin value's Icon row)
   * shows on its trigger, before the name of the option it shows.
   * @param {Object} item Select item, its options resolved (resolveRowItem).
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @param {Object} userData Page userData.
   * @param {*} value The value the row shows.
   * @returns {string} The picture's markup, '' for none (or while its resolver is unregistered).
   */
  function triggerPicture(item, S, env, userData, value) {
    var fn = PConf.pictureResolvers.get(item.pictureFrom.resolver);
    return fn ? pictureBy(fn, item, S, env, userData, value) : '';
  }

  /**
   * A staticText's HTML: its `text`, or a text DERIVED from the live settings by a named
   * hint resolver (item.textFrom: {resolver, args}) — for a note whose words, or whether
   * it shows at all, depend on more than a showWhen can test (e.g. "this key is still
   * empty", where a blank of only spaces counts as empty). The resolver gets
   * textFrom.args verbatim (a staticText has no messageKey or value to merge); a
   * null/undefined answer falls back to `text`, and '' means "no note now": the item
   * renders nothing, its blocks included, and the row above keeps its divider
   * (nextVisibleJoins skips it).
   *
   * @param {Object} item staticText item (text, optional textFrom).
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @returns {string} The note's HTML ('' for none).
   */
  function resolveStaticText(item, S, env) {
    if (!item.textFrom) { return item.text || ''; }
    var fn = PConf.hintResolvers.get(item.textFrom.resolver);
    var t = fn ? fn(S, env, Object.assign({}, item.textFrom.args || {})) : null;
    return t == null ? (item.text || '') : String(t);
  }

  /**
   * A staticText's HTML (resolveStaticText) through the render's own answers (cx.texts, by
   * resolver, args and text): the look-ahead (derivedTextEmpty) and the row each ask for a
   * note, and one note may show in a card and in its dialog, while the settings stay as they
   * are through a render. A context without cx.texts asks the resolver every time.
   * @param {Object} item staticText item.
   * @param {Object} cx Render context ({S, ENV, texts?}).
   * @returns {string} The note's HTML ('' for none).
   */
  function staticTextOf(item, cx) {
    if (!item.textFrom || !cx.texts) { return resolveStaticText(item, cx.S, cx.ENV); }
    var id = JSON.stringify([item.textFrom.resolver, item.textFrom.args || {}, item.text || '']);
    if (!Object.prototype.hasOwnProperty.call(cx.texts, id)) { cx.texts[id] = resolveStaticText(item, cx.S, cx.ENV); }
    return cx.texts[id];
  }

  /**
   * Whether a staticText whose text is derived (textFrom) has nothing to say right now,
   * so it renders nothing although its showWhen holds.
   * @param {Object} item Schema item.
   * @param {Object} cx Render context ({S, ENV, texts?}).
   * @returns {boolean} True for a textFrom staticText resolving to ''.
   */
  function derivedTextEmpty(item, cx) {
    return item.type === 'staticText' && Boolean(item.textFrom) && staticTextOf(item, cx) === '';
  }

  /**
   * What a row needs fixed, via the item's named attention resolver — null when the item
   * opts out, the resolver is missing or it reports nothing. See PConf.attentionResolvers.
   * @param {Object} item Schema item (attentionFrom: {resolver, args}).
   * @param {Object} S Live settings state.
   * @param {Object} env Platform env.
   * @returns {?{note: (string|undefined), title: (string|undefined), body: (string|undefined),
   *   actionLabel: (string|undefined), confirmLabel: (string|undefined),
   *   sheet: (string|undefined)}} The resolver's answer, or null.
   */
  function resolveAttention(item, S, env) {
    if (!item.attentionFrom) { return null; }
    var fn = PConf.attentionResolvers.get(item.attentionFrom.resolver);
    if (!fn) { return null; }
    var args = Object.assign({ messageKey: item.messageKey, value: (S || {})[item.messageKey] },
      item.attentionFrom.args || {});
    return fn(S, env, args) || null;
  }

  /**
   * The first row that needs attention, in schema order: a visible attentionFrom row in a
   * visible section (a sheetOnly section counts for the tab whose sections hold it) of a
   * visible tab — or, given `tabId`, of that tab only. Drives the tab bar's dots and the
   * Save button's confirm dialog.
   * @param {Object} schema Config schema.
   * @param {{S: Object, ENV: Object, evalCtx: Object}} cx Render context.
   * @param {string} [tabId] Only look at this tab.
   * @returns {?{tab: string, item: Object, section: Object, attention: Object}} The row, or null.
   */
  function findAttention(schema, cx, tabId) {
    var tabs = schema.tabs || [], ti, si, ii, tab, secs, sec, item, att;
    for (ti = 0; ti < tabs.length; ti++) {
      tab = tabs[ti];
      if ((tabId && tab.id !== tabId) || !PConf.showWhen.isVisible(tab, cx.evalCtx)) { continue; }
      secs = sectionsOf(tab);
      for (si = 0; si < secs.length; si++) {
        sec = secs[si];
        if (sec.showWhen && !PConf.showWhen.isVisible(sec, cx.evalCtx)) { continue; }
        for (ii = 0; ii < (sec.items || []).length; ii++) {
          item = sec.items[ii];
          if (!item.attentionFrom || !PConf.showWhen.isVisible(item, cx.evalCtx)) { continue; }
          att = resolveAttention(item, cx.S, cx.ENV);
          if (att) { return { tab: tab.id, item: item, section: sec, attention: att }; }
        }
      }
    }
    return null;
  }

  /**
   * The Save button's confirm dialog (a row needs attention, see PConf.attentionResolvers),
   * rendered into the shared sheet like the select and edit sheets: the title in the sheet
   * header (with its close button), one plain sentence, then the fix (`actionLabel`, when
   * the attention offers one) and "Save anyway" (`confirmLabel`). Both texts are escaped.
   * Buttons sit side by side with a margin rather than a flex gap, which old Android
   * WebViews do not lay out.
   * @param {?{title: string, body: (string|undefined), actionLabel: (string|undefined),
   *   confirmLabel: (string|undefined)}} confirm The open dialog, or null.
   * @returns {string} Sheet header + body HTML, or '' when no dialog is open.
   */
  function renderConfirmModal(confirm) {
    if (!confirm) { return ''; }
    return sheetHeader('cfm-ttl', esc(String(confirm.title || '')))
      + '<div class="cfm">'
      + (confirm.body ? '<p class="cfm-body">' + esc(String(confirm.body)) + '</p>' : '')
      + '<div class="cfm-btns">'
      + (confirm.actionLabel
        ? '<button type="button" class="cfm-btn pri" data-confirm="action">' + esc(String(confirm.actionLabel)) + '</button>'
        : '')
      + '<button type="button" class="cfm-btn" data-confirm="save">'
      + esc(String(confirm.confirmLabel || 'Save anyway')) + '</button>'
      + '</div></div>';
  }

  /**
   * The action of a label or a head (item.labelAction: {action, arg, label, text}), dispatching
   * through the shared [data-action] path, e.g. the threshold group's reset-to-defaults: a dim,
   * underlined line of text, its `text` ("Reset" without one), at the right of a card's head, a
   * group's sub-header or a dialog's title line, after a row's label. Its `label` names it for a
   * screen reader. '' when the item has none.
   * @param {Object} item Schema item.
   * @returns {string} Button HTML, or ''.
   */
  function labelActionHtml(item) {
    if (!item.labelAction) { return ''; }
    return '<button type="button" class="lbl-act" data-action="' + esc(item.labelAction.action)
      + '" data-action-arg="' + esc(item.labelAction.arg == null ? '' : item.labelAction.arg)
      + '" aria-label="' + esc(item.labelAction.label || 'Reset') + '">' + esc(item.labelAction.text || 'Reset')
      + '</button>';
  }

  /**
   * The id a row's or card's info text is opened under in the page's UI-only map
   * (cx.infoOpen): the item's own `infoId`, else its messageKey, sheet, action or label —
   * stable across renders, so an opened '?' stays open while the user works the row.
   * @param {Object} item Schema item (or a subheader / section — anything with a label,
   *   title or text).
   * @returns {string} The id.
   */
  function infoIdOf(item) {
    if (item.infoId) { return String(item.infoId); }
    if (item.messageKey) { return 'k:' + item.messageKey; }
    if (item.sheetId) { return 's:' + item.sheetId; }
    if (item.action) { return 'a:' + item.action; }
    return 'l:' + String(item.label || item.groupLabel || item.text || item.title || '');
  }

  /**
   * A label's escaped text with its '?' glued to the last word, so a narrow phone wraps the
   * label between words and never strands the '?' on a line of its own.
   * @param {string} text The label (plain text).
   * @param {string} btn The '?' button's HTML ('' for none).
   * @returns {string} HTML.
   */
  function labelWithInfo(text, btn) {
    var t = String(text);
    if (!btn) { return esc(t); }
    var at = t.lastIndexOf(' ');
    return esc(t.slice(0, at + 1)) + '<span class="nw">' + esc(t.slice(at + 1)) + btn + '</span>';
  }

  /**
   * The small '?' button that shows and hides a row's or a card's info text. It names
   * what it explains for assistive tech and says whether the text is out
   * (aria-expanded); a tap goes through the [data-info] case of controlClick.
   * @param {string} id The info id (infoIdOf).
   * @param {boolean} open Whether the text shows now.
   * @param {string} [about] What the text explains (the row's label or card's title).
   * @returns {string} Button HTML.
   */
  function infoButtonHtml(id, open, about) {
    return '<button type="button" class="info-q' + (open ? ' on' : '') + '" data-info="' + esc(id)
      + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="'
      + esc((open ? 'Hide info' : 'Info') + (about ? ' about ' + about : '')) + '">?</button>';
  }

  /**
   * A `subheader` item: an in-body group header (the .subhdr the grouped cards
   * already use) that can host the group's master toggle and a labelAction. It
   * lets ONE section hold more than one group — a slot dialog keeps its slot-level
   * rows outside the threshold group, so the group needs a header of its own and
   * the master switch belongs on it rather than in the sheet's title row.
   *
   * The hosted toggle keeps its normal place in sec.items (hydrate, serialize,
   * findItem and its onChange hook all still see it); only its row is suppressed
   * (the isHostedRow predicate, consulted by every row-emitting path).
   *
   * @param {Object} item The subheader item ({text, toggleKey?, labelAction?}).
   * @param {Object} sec The section holding it (searched for the toggle item).
   * @param {Object} cx Render context.
   * @returns {string} Sub-header HTML.
   */
  function renderSubheader(item, sec, cx) {
    var toggle = '', i, it = null;
    if (item.toggleKey) {
      for (i = 0; i < (sec.items || []).length; i++) {
        if (sec.items[i].messageKey === item.toggleKey && sec.items[i].type === 'toggle') {
          it = sec.items[i];
        }
      }
      // A gated-off toggle leaves the header bare rather than drawing a switch
      // the platform can't honour. The toggle's text label stays behind in the
      // body, so the accessible name must ride the switch itself.
      if (it && PConf.showWhen.isVisible(it, cx.evalCtx)) {
        toggle = renderToggle(it, cx.S[it.messageKey], String(it.label || 'Enable'),
          isMuted(it, cx.evalCtx));
      }
    }
    // item.intro is the group's own explanatory copy — the section-level `intro`
    // moved down here for the threshold sheets, where it describes the group
    // rather than the whole sheet. HTML, like every other intro/hint.
    return '<div class="subhdr grp"><span>' + esc(item.text || '') + '</span>'
      + labelActionHtml(item) + toggle + '</div>'
      + (item.intro ? '<div class="intro">' + item.intro + '</div>' : '');
  }

  /**
   * The edit-sheet trigger for a row whose value resolved a sheet, or ''. A proper
   * outlined text button (was a pencil icon): the badge resolver supplies its label,
   * defaulting to "Edit" when the row has no badge at all. The same label LEADS the
   * aria-label ("Edit settings for the … value"), so the announced text tracks the
   * visible button without repeating it, and the badge's optional `ariaNote` is
   * appended in parentheses so a state the swatch shows visually is also announced.
   * While the badge says the sheet `waits` (what it waits for, the button's accessible name),
   * a spinner stands in the button's place that can't be pressed (ui.js waitButton), until a
   * render finds the sheet ready.
   *
   * @param {Object} item Schema item (for the aria label).
   * @param {{editSheet: ?string, editBadge: ?Object}} view Render view state.
   * @returns {string} Trigger button HTML, or ''.
   */
  function editPenHtml(item, view) {
    if (!view.editSheet) { return ''; }
    var badge = view.editBadge;
    var label = (badge && badge.label) || 'Edit';
    if (badge && badge.waits) { return ui.waitButton(String(badge.waits)); }
    return ui.editButton(label, { 'data-edit-sheet': view.editSheet, 'aria-label': label + ' settings for the '
      + String(item.label || 'selected') + ' value' + ((badge && badge.ariaNote) ? ' (' + String(badge.ariaNote) + ')' : '') });
  }

  /**
   * The badge's state preview — badge.chip first when the row previews ONE colour (the
   * full swatch+hex readout a colour sheet prints, built by html.js swatchReadout so the
   * row and the sheet cannot drift), then one dot per entry in badge.dots, outlined when
   * the entry sets `ring` and filled otherwise — or '' when the row has neither.
   * It sits BEFORE the control as a passive preview, not inside the edit button:
   * carried inside, the swatches widened the button by ~29px exactly on the rows that
   * had them, so the Edit buttons could never line up down the right edge. Out here
   * the button is one fixed width and the swatch reads as what it is — a preview,
   * with nothing to press. aria-hidden like the dots: the badge's ariaNote announces the
   * state instead — on the Edit button itself, or on a nav row as visually hidden text
   * (chevronRow).
   *
   * @param {{editSheet: ?string, editBadge: ?Object}} view Render view state.
   * @returns {string} Swatch HTML, or ''.
   */
  function editSwatchHtml(view) {
    var badge = view.editBadge;
    var dots = (badge && badge.dots) || [];
    var chip = (badge && badge.chip) ? String(badge.chip) : '';
    if (!view.editSheet || (!dots.length && !chip)) { return ''; }
    var h = '<span class="thr-swatch" aria-hidden="true">', i;
    if (chip) { h += swatchReadout(chip); }
    for (i = 0; i < dots.length; i++) {
      h += '<span class="pen-dot ' + (dots[i].ring ? 'ring' : 'fill')
        + '" style="--th-c:' + esc(String(dots[i].color)) + '"></span>';
    }
    return h + '</span>';
  }

  /**
   * Shared trigger for both `select` and `searchSelect`: a select-like button that opens
   * the modal popup, or for a `select` inside a dialog the sheet that rises over it
   * (view.openPick, renderPickSheet). aria-controls points at the option list either
   * surface renders; both use the same id.
   *
   * @param {Object} item Schema item (select or searchSelect).
   * @param {{value: *, openSelect: ?string, openPick: ?string, picture: ?string}} view Render view
   *   state; picture, the shown option's picture for a select of small pictures (triggerPicture).
   * @returns {string} Trigger button HTML.
   */
  function renderSelectTrigger(item, view) {
    var label = currentLabel(item, view.value);
    var open = view.openSelect === item.messageKey || view.openPick === item.messageKey;
    return ui.dropdown(label, { 'data-select': item.messageKey, 'aria-label': selectTriggerAria(item, label),
      'aria-haspopup': 'listbox', 'aria-expanded': open ? 'true' : 'false', 'aria-controls': 'ssel-list-' + item.messageKey },
      view.picture);
  }

  /**
   * A select trigger's accessible name: the row's field label, then the shown option.
   * Shared by the render path and the in-place relabel after a text commit, so the two
   * can't announce different things.
   *
   * @param {Object} item Schema item (select or searchSelect).
   * @param {string} label The option label the trigger shows.
   * @returns {string} The aria-label text (unescaped).
   */
  function selectTriggerAria(item, label) {
    return String(item.label || 'Selection') + ': ' + label;
  }

  /**
   * The label a select/searchSelect trigger shows for the live settings: the stored
   * value's option label from the item's CURRENT option list (optionsFrom resolved
   * against S, so a resolver whose labels read other keys answers for their current
   * values). Null when the stored value is not among those options — the render path
   * snaps such a value (resolveRowItem), which this pure lookup must not do.
   *
   * @param {Object} item Schema item (select or searchSelect).
   * @param {Object} S Live settings state.
   * @param {Object} [env] Platform env, threaded to an options resolver.
   * @returns {?string} The trigger label, or null.
   */
  function selectTriggerLabel(item, S, env) {
    var options = resolveOptionsFrom(item, S, env), value = S[item.messageKey];
    if (!optionHasValue(options, value)) { return null; }
    return currentLabel({ options: options }, value);
  }

  /**
   * The schema item a key's control renders from: two items can share a messageKey with
   * mutually-exclusive showWhen (e.g. the color vs B/W `theme` blocks), so the VISIBLE one
   * wins; any match is the fallback (a hidden trigger can't be tapped, so that only guards
   * degenerate schemas). Null when no item carries the key.
   *
   * @param {Object} schema Config schema.
   * @param {string} key messageKey.
   * @param {Object} ctx Show-when context ({<settings>, env}).
   * @returns {?Object} The schema item, or null.
   */
  function findShownItem(schema, key, ctx) {
    var found = null, fallback = null;
    eachItem(schema, function (it) {
      if (it.messageKey === key) {
        fallback = it;
        if (PConf.showWhen.isVisible(it, ctx)) { found = it; }
      }
    });
    return found || fallback;
  }

  /**
   * Whether a shown row is muted: drawn, but inert under its disabledWhen.
   *
   * @param {Object} item Schema item.
   * @param {Object} ctx Show-when context ({<settings>, env}).
   * @returns {boolean} Whether its disabledWhen holds.
   */
  function isMuted(item, ctx) {
    return Boolean(item.disabledWhen) && PConf.showWhen.evaluate(item.disabledWhen, ctx);
  }

  /**
   * The item whose list or wheels a dialog's open key raises over it (renderPickSheet): a
   * select, a searchSelect or a date its showWhen shows and its disabledWhen leaves live. A
   * select with no row of its own qualifies all the same (a list's next one, meta.next; the
   * Weather dialog's Other sources rows; a Plugin value slot's Add value).
   *
   * @param {Object} schema Config schema.
   * @param {?string} key The dialog's open key.
   * @param {Object} ctx Show-when context ({<settings>, env}).
   * @returns {?Object} The schema item, or null when the key raises nothing.
   */
  function pickSheetItem(schema, key, ctx) {
    var found = key ? findShownItem(schema, key, ctx) : null;
    return found && (found.type === 'date' || found.type === 'select' || found.type === 'searchSelect')
      && PConf.showWhen.isVisible(found, ctx) && !isMuted(found, ctx) ? found : null;
  }

  /**
   * What a list shows above its options, on a tab's sheet (renderSelectModal) and over a dialog
   * (renderPickSheet) alike: item.sheetLead, one plain line under the title that says what the
   * picker does (New graph: what a template is), then a searchSelect's search box, which
   * filters the list as it is typed in (wireModal's input listener: the list's data-ssel-list).
   * The spacing is each wrapper's padding: a margin on the input exposed the dialog's own box in
   * the strips beside and under it, and a tap there targets the <dialog>, which the click
   * handler reads as a ::backdrop tap and closes the sheet (dropping the query). No sheet child
   * may carry an outer margin.
   *
   * @param {Object} item The list's item.
   * @param {string} listId The list's id, which the search box controls.
   * @param {?string} query What the search box holds.
   * @returns {string} HTML ('' for neither).
   */
  function listTop(item, listId, query) {
    var key = esc(item.messageKey);
    return (item.sheetLead ? '<div class="ssel-lead">' + esc(String(item.sheetLead)) + '</div>' : '')
      + (item.type === 'searchSelect'
        ? '<div class="ssel-search-wrap"><input type="text" class="ssel-search" data-select-search="'
          + key + '" aria-controls="' + listId + '" placeholder="Search…" value="' + esc(query || '') + '"></div>'
        : '');
  }

  /**
   * The open select/searchSelect modal: a dim overlay + a centered card holding an optional
   * search box (searchSelect only) and the scrollable option list. Returns '' when nothing is
   * open. optionsFrom items are resolved through resolveRowItem so derived lists (status slots,
   * Holiday Region) render — the row already normalized cx.S this render pass, so the call is
   * idempotent. This also fixes live search on optionsFrom items: the old inline handler passed
   * the raw (option-less) item to renderSelectOptions and threw.
   *
   * @param {Object} schema Config schema.
   * @param {{S: Object, ENV: Object, openSelect: ?string, selectQuery: ?string}} cx Render context.
   * @returns {string} Overlay + modal HTML, or ''.
   */
  function renderSelectModal(schema, cx) {
    if (!cx.openSelect) { return ''; }
    // The open picker must mirror the same block whose trigger was tapped, not just the
    // last item carrying the key — findShownItem prefers the visible one.
    var found = findShownItem(schema, cx.openSelect, cx.evalCtx);
    if (!found) { return ''; }
    var item = resolveRowItem(found, { value: cx.S[found.messageKey] }, cx);
    var key = esc(item.messageKey), value = cx.S[item.messageKey];
    var listId = 'ssel-list-' + key, titleId = 'ssel-ttl-' + key;
    // item.sheetTitle names the picker where the row's label alone would not: a slot row
    // reads "Middle slot" under its bar's card, and its picker also opens from a preview.
    var title = esc(pickerTitle(item, cx));
    // Inner content only — the host <dialog id="modal"> is the sheet, and its ::backdrop
    // replaces the old dim overlay. The dialog carries role/modal semantics natively;
    // boot() copies titleId onto the dialog's aria-labelledby when it opens.
    return sheetHeader(titleId, title)
      + listTop(item, listId, cx.selectQuery)
      + '<div id="' + listId + '" class="ssel-list' + (item.pickGrid ? ' ssel-gridlist' : '')
      + '" role="listbox" aria-label="' + title + ' options" data-ssel-list="' + key + '">'
      + renderSelectOptions(item, value, cx.selectQuery, resolveRecommended(item, cx.S, cx.ENV),
          disabledOptionValues(item, cx.evalCtx), resolvePictures(item, cx.S, cx.ENV, cx.USERDATA)) + '</div>';
  }

  /**
   * A select's picker title, for its sheet: the title a setting gives it (sheetTitleBy), its
   * own sheetTitle, its label, else 'Selection'.
   * @param {Object} item The select's item.
   * @param {Object} cx Render context.
   * @returns {string} The title, unescaped.
   */
  function pickerTitle(item, cx) {
    return String(resolvedTitle(item.sheetTitleBy, cx) || item.sheetTitle || item.label || 'Selection');
  }

  /**
   * The option list of a `select` or `searchSelect` in a dialog, in the sheet that rises over
   * the dialog (renderPickSheet). The rows are the select modal's own (renderSelectOptions: .on
   * with a check, the recommended marker, gated options inert), under the id the trigger's
   * aria-controls already names, a searchSelect's filtered by its search box (its data-ssel-list,
   * which wireModal's input listener draws again as it is typed in). The class is isel-list,
   * never ssel-list: render(), fitSelectPeek and the swipe handler all query .ssel-list for the
   * dialog's own scroll container.
   *
   * @param {Object} item The row's item with its options materialized (resolveRowItem).
   * @param {*} value The value the row shows.
   * @param {{S: Object, ENV: Object, evalCtx: Object, selectQuery: ?string}} cx Render context.
   * @param {string} titleHtml The sheet's escaped title, for the list's aria-label.
   * @returns {string} The list HTML.
   */
  function renderPickList(item, value, cx, titleHtml) {
    var key = esc(item.messageKey), search = item.type === 'searchSelect';
    return '<div id="ssel-list-' + key + '" class="isel-list' + (item.pickGrid ? ' ssel-gridlist' : '')
      + '" role="listbox" aria-label="'
      + titleHtml + ' options"' + (search ? ' data-ssel-list="' + key + '"' : '') + '>'
      + renderSelectOptions(item, value, search ? cx.selectQuery : '',
          resolveRecommended(item, cx.S, cx.ENV), disabledOptionValues(item, cx.evalCtx),
          resolvePictures(item, cx.S, cx.ENV, cx.USERDATA))
      + '</div>';
  }

  /**
   * The list of a select opened in a dialog: a sheet that rises from the bottom over the
   * dialog, as a select opens on a tab (renderSelectModal: its title, its ×, its lead and a
   * searchSelect's search box, listTop; its option rows, renderPickList). A list opened in
   * place under its row pushed the rest of the dialog away
   * (the owner's, 2026-11-14 for a status bar's slots, 2026-11-23 for every dialog). Its state
   * is the dialog's open key (cx.openPick), with the picks, Escape and focus that key
   * drives. A tap on the dim layer or the × closes it (data-psheet-close). A date in a dialog
   * opens so too: its wheels (the date sheet's on a tab, renderDateWheels) rise over the
   * dialog. '' when no such sheet is open: for a key that raises nothing (pickSheetItem),
   * which render() drops.
   *
   * @param {Object} schema Config schema.
   * @param {{S: Object, ENV: Object, evalCtx: Object, openPick: ?string}} cx Render context.
   * @returns {string} The layer and sheet HTML, or ''.
   */
  function renderPickSheet(schema, cx) {
    var found = pickSheetItem(schema, cx.openPick, cx.evalCtx);
    if (!found) { return ''; }
    var titleId = 'psheet-ttl-' + esc(found.messageKey);
    if (found.type === 'date') {
      return pickSheet(titleId, esc(found.label || 'Date'), datePicker.renderDateWheels(found.messageKey, cx.S[found.messageKey]));
    }
    var item = resolveRowItem(found, { value: cx.S[found.messageKey] }, cx);
    var title = esc(pickerTitle(item, cx));
    return pickSheet(titleId, title, listTop(item, 'ssel-list-' + esc(item.messageKey), cx.selectQuery)
      + renderPickList(item, cx.S[item.messageKey], cx, title));
  }

  /**
   * A sheet over the open dialog (renderPickSheet): its clear layer, its header with its ×,
   * and what it holds.
   *
   * @param {string} titleId The header title's id.
   * @param {string} title The escaped title.
   * @param {string} body Its contents' HTML.
   * @returns {string} The layer and sheet HTML.
   */
  function pickSheet(titleId, title, body) {
    return '<div class="psheet-scrim" data-psheet-close></div>'
      + '<div class="psheet" role="group" aria-labelledby="' + titleId + '">'
      + sheetHeader(titleId, title, '', 'data-psheet-close')
      + body
      + '</div>';
  }

  /**
   * The open dialog: a sheetOnly section rendered full-screen into the shared <dialog> —
   * the dialog header (× or ‹, the kicker: the section's kickerBy answer, else cx.editKicker;
   * the section title with its '?' and reset, Done), the section's pinBlock, what a page module
   * says at its top (PConf.hooks.onDialogTop), its intro while
   * open (dialogIntro: its introBy answer, else its intro), then its cards
   * (buildCards, untitled first card) through the same item renderer the tab body uses,
   * so showWhen/joins/hints and the color-palette state all behave identically.
   * '' when nothing is open, the sheetId is unknown, or the section is gated off.
   * cx.openPick is the select whose list is open over the dialog (renderPickSheet). Only
   * the dialog's cx carries it (boot's render()), so the same key in the tab body behind
   * stays closed.
   *
   * @param {Object} schema Config schema.
   * @param {{S: Object, ENV: Object, openEdit: ?string, openPick: ?string,
   *   editKicker: (string|undefined), editNested: (boolean|undefined)}} cx Render context.
   * @returns {string} Dialog header + body HTML, or ''.
   */
  function renderEditModal(schema, cx) {
    if (!cx.openEdit) { return ''; }
    var sec = findSheetSection(schema, cx.openEdit);
    if (!sec) { return ''; }
    // The sheet honors its section gate even when forced open — on aplite
    // (env.thresholds false) it must stay empty regardless of how it was opened.
    if (sec.showWhen && !PConf.showWhen.isVisible(sec, cx.evalCtx)) { return ''; }
    var cards = buildCards(sec, cx, 'dlg:' + cx.openEdit, true);
    var body = cards.map(function (c) { return c.html; }).join('');
    var intro = dialogIntro(sec, cx);
    if (!body && !intro) { return ''; }
    var titleId = 'esheet-ttl-' + esc(String(cx.openEdit));
    // The dialog's intro is its info text: under the header, or behind the '?' beside the
    // title while the page's '?' buttons are on.
    var introId = intro && cx.infoIcons ? 'd:' + cx.openEdit : null;
    var introOpen = Boolean(intro) && (!introId || Boolean(cx.infoOpen && cx.infoOpen[introId]));
    var pin = '';
    if (sec.pinBlock) {
      // { dialog: true }: a block whose parts open sheets (the status bars' slots) draws
      // them inert here, where the one shared sheet is this dialog. sheet names the dialog
      // (one block can draw each status bar's), from the dialog it was opened from.
      var fn = PConf.blocks.get(sec.pinBlock);
      var ph = fn ? (fn(cx.S, cx.ENV, cx.USERDATA, { dialog: true, sheet: cx.openEdit, from: cx.editParent || null }) || '')
        : '';
      // sec.pinBare: the block is the picture alone, with no card around it (as tab.pinBare).
      if (ph) {
        pin = '<div class="' + pinClass(cx, 'dlg-pin') + '"><div class="pin-blk' + (sec.pinBare ? ' bare' : '') + '">' + ph
          + '</div></div>';
      }
    }
    // The title: the section's titleBy answer (a status bar's name), else its title.
    var title = sectionTitle(sec, cx) || 'Edit';
    // sec.rename ({key, label, placeholder, placeholderBy?, showWhen?}): the title renames what
    // the dialog is about, a pencil beside it turning it into a field with an OK button
    // (cx.renaming: this dialog). The field opens on the name as the title shows it (a bar's own
    // name while it has none). Its showWhen gates it (a graph is renamed only where a watch has
    // several); placeholderBy resolves the placeholder as titleBy does the title (the default
    // name of the graph the dialog shows).
    var rn = sec.rename && PConf.showWhen.isVisible(sec.rename, cx.evalCtx) ? sec.rename : null;
    var rename = rn ? { key: rn.key, label: rn.label || 'Name', title: title,
      maxlength: Number(rn.maxlength) || 40, placeholder: resolvedTitle(rn.placeholderBy, cx) || rn.placeholder || '',
      value: title, editing: cx.renaming === cx.openEdit } : null;
    // What a page module says at the dialog's top (PConf.hooks.onDialogTop: a warning about
    // what it sets), under the pinned block and above the intro.
    var top = PConf.hooks.runDialogTop({ S: cx.S, env: cx.ENV, dialog: cx.openEdit });
    // The kicker: where the dialog opened from, or its kickerBy answer, which names what it is
    // part of (a value's screen: its slot's dialog and its plugin).
    return dialogHeader(titleId, title, resolvedTitle(sec.kickerBy, cx) || cx.editKicker || '', Boolean(cx.editNested),
        introId ? infoButtonHtml(introId, introOpen, title) : '', labelActionHtml(sec), rename,
        Boolean(sec.closeKeeps))
      + '<div class="ssel-list esheet">' + pin + top
      + (introOpen ? dialogIntroHtml(sec, cx, intro) : '')
      + body + '</div>' + renderPickSheet(schema, cx);
  }

  /**
   * A dialog's intro: its introBy answer, a display resolver's HTML for an intro that follows the
   * settings (one dialog written once for several things, each with words of its own: a
   * countdown's, by its plugin), else its intro.
   * @param {Object} sec The dialog's sheetOnly section.
   * @param {Object} cx Render context.
   * @returns {string} HTML ('' for none).
   */
  function dialogIntro(sec, cx) {
    return resolvedTitle(sec.introBy, cx) || sec.intro || '';
  }

  /**
   * A dialog's intro card (owner, 2026-10-04: the intro reads as a card like the rest of the
   * dialog): the section's intro, then each of its introNotes ({text, showWhen?}) whose
   * showWhen holds, as a paragraph of its own — e.g. an alert dialog's note on its default
   * levels for the unit in effect. The notes go behind the title's '?' with the intro.
   * @param {Object} sec The dialog's sheetOnly section (optional introNotes).
   * @param {Object} cx Render context (evalCtx).
   * @param {string} intro Its intro's HTML (dialogIntro).
   * @returns {string} The card HTML.
   */
  function dialogIntroHtml(sec, cx, intro) {
    var notes = (sec.introNotes || []).filter(function (n) {
      return !n.showWhen || PConf.showWhen.isVisible(n, cx.evalCtx);
    }).map(function (n) { return '<p class="intro-more">' + n.text + '</p>'; }).join('');
    return '<div class="card nohdr dlg-intro"><div class="intro">' + intro + notes + '</div></div>';
  }

  /**
   * The test for the sheetOnly section a sheet id names. A dialog with an argument's id names the
   * section bound to that argument (schema-walk.js boundSections).
   * @param {string} id The sheetId.
   * @returns {function(Object): boolean} The test.
   */
  function isSheet(id) {
    return function (sec) { return Boolean(sec.sheetOnly) && sec.sheetId === id; };
  }

  /**
   * The sheetOnly section a sheet id names, on any tab; null when none does.
   * @param {Object} schema Config schema.
   * @param {string} id The sheetId.
   * @returns {?Object} The section.
   */
  function findSheetSection(schema, id) {
    var at = findSection(schema, isSheet(id));
    return at ? at.section : null;
  }

  /**
   * The tab a place is on (html.js placeAttrs's shape): the tab whose sections hold a dialog
   * (findSheetSection's), a tab section's tab, or the tab itself; null for a place no tab holds.
   * @param {Object} schema Config schema.
   * @param {({sheet: string}|{section: string}|{tab: string})} place The place.
   * @returns {?string} The tab's id.
   */
  function tabOfPlace(schema, place) {
    if (place.tab) { return place.tab; }
    var at = place.sheet ? findSection(schema, isSheet(place.sheet)) : findTabSection(schema, place.section);
    return at ? at.tab.id : null;
  }

  /**
   * A full-screen dialog's header (ui.js header, the screen editor's too): on the left the way
   * out — × (close and discard what was changed since the dialog opened) on a dialog opened
   * from a tab, ‹ (back to the dialog it was opened from, keeping the changes) on a nested
   * one — then the kicker (where it was opened from) over the title, with the title's '?' and
   * reset beside it, and Done (keep the changes) on the right. A dialog whose section keeps
   * what it changed as it closes (closeKeeps: a list that applies each change as it is made,
   * My presets) has no Done, and its × closes it keeping the changes, as ‹ and Done do.
   * @param {string} titleId DOM id of the title.
   * @param {string} title The dialog's title (plain text).
   * @param {string} kicker Where it opened from (plain text, '' for none).
   * @param {boolean} nested Opened from another dialog.
   * @param {string} [info] The title's '?' (infoButtonHtml), glued to its last word.
   * @param {string} [afterTitle] Markup after the title (a reset).
   * @param {?{key: string, label: string, title: string, maxlength: number, placeholder: string,
   *   value: string, editing: boolean}} [rename] A title that renames (renderEditModal): a pencil after it,
   *   or while it is renamed a field holding the name and OK in Done's place (the title stays
   *   for assistive tech, as the dialog's label).
   * @param {boolean} [keeps] The section's closeKeeps: no Done, and a × that keeps the changes.
   * @returns {string} Header HTML.
   */
  function dialogHeader(titleId, title, kicker, nested, info, afterTitle, rename, keeps) {
    return ui.header({
      titleId: titleId, title: title, titleHtml: labelWithInfo(title, info || ''), kicker: kicker,
      way: nested ? { glyph: '&#8249;', label: 'Back', at: { 'data-dlg-back': true } }
        : keeps ? { glyph: '&#215;', label: 'Close', at: { 'data-dlg-back': true } }
        : { glyph: '&#215;', label: 'Close and discard changes', at: { 'data-dlg-close': true } },
      pen: rename ? { 'data-dlg-rename': true } : null,
      afterTitle: afterTitle || '',
      done: keeps ? null : { 'data-dlg-done': true },
      rename: rename && rename.editing ? { at: { 'data-dlg-rename-in': true }, okAt: { 'data-dlg-rename-ok': true },
        label: rename.label, maxlength: rename.maxlength, placeholder: rename.placeholder, value: rename.value } : null
    });
  }

  function renderText(item, v) {
    var ph = (item.attributes && item.attributes.placeholder) ? esc(item.attributes.placeholder) : '';
    // attributes.maxlength lands verbatim on the <input>. Note the browser counts
    // UTF-16 code units, not bytes — byte-capped keys (e.g. radarNoRainText) are
    // re-truncated UTF-8-safely phone-side at pack time; this is the soft UI cap.
    var ml = (item.attributes && item.attributes.maxlength)
      ? ' maxlength="' + esc(String(item.attributes.maxlength)) + '"' : '';
    // Named after its row: the row's label is a plain <div>, not a <label for>.
    var name = item.label ? ' aria-label="' + esc(item.label) + '"' : '';
    var input = '<input type="text" data-k="' + item.messageKey + '" value="' + esc(v || '') + '" placeholder="' + ph + '"' + ml + name + '>';
    if (!item.suffixAction) { return input; }
    // Optional inline action button to the RIGHT of the input (e.g. "Test" a key),
    // plus an empty result line the action fills — targeted by
    // data-action-result="<messageKey>". Dispatches via the shared [data-action] handler.
    return '<div class="txt-act">' + input
      + '<button class="txt-act-btn" data-action="' + esc(item.suffixAction) + '">'
      + esc(item.suffixLabel || 'Go') + '</button></div>'
      + '<div class="hint txt-act-result" data-action-result="' + esc(item.messageKey) + '"></div>';
  }
  // off: a muted row's (view.disabled), inert for the keyboard too, which the row's CSS cannot block.
  function renderColor(item, v, openColor, off) {
    // Every picker offers the shared 64 Pebble swatches; excludeColors subtracts specific
    // ones (e.g. white as the holiday color, where white means "no highlight" rather than
    // a real color). A value the palette cannot represent — '' — is just an empty chip.
    var disp = String(v).toUpperCase();
    var chip = '<b style="background:' + esc(v) + '"></b>';
    var dis = off ? ' disabled' : '';
    var h = '<button type="button" aria-label="' + esc((item.label ? item.label + ' ' : '') + disp)
      + '" aria-expanded="' + (openColor === item.messageKey ? 'true' : 'false')
      + '" class="sw-wrap" data-color="' + item.messageKey + '"' + dis + '>' + chip + '<span>' + esc(disp) + '</span></button>';
    if (openColor === item.messageKey) {
      var excluded = {};
      if (item.excludeColors) { for (var e = 0; e < item.excludeColors.length; e++) { excluded[item.excludeColors[e].toUpperCase()] = true; } }
      h += '<div class="palette">';
      for (var i = 0; i < PALETTE.length; i++) {
        var hex = PALETTE[i];
        if (excluded[hex.toUpperCase()]) { continue; }
        var isOn = disp === hex.toUpperCase();
        h += '<button aria-label="' + hex + '" aria-pressed="' + (isOn ? 'true' : 'false') + '" class="' + (isOn ? 'on' : '')
          + '" style="background:' + hex + '" data-k="' + item.messageKey + '" data-color-pick="' + hex + '"' + dis + '></button>';
      }
      h += '</div>';
    }
    return h;
  }

    var CONTROLS = {
    toggle: function (item, view) { return renderToggle(item, view.value); },
    // view.displayValue (item.displayFrom): the option a stored value that is none of them
    // resolves to (Grid line values' 'auto'); a tap on it stores it.
    segmented: function (item, view) {
      return renderSegmented(item, view.displayValue == null ? view.value : view.displayValue, view.disabledOptions);
    },
    radio: function (item, view) {
      return view.pictures ? renderPictureRadio(item, view.value, view.disabledOptions, view.pictures)
        : renderRadio(item, view.value, view.disabledOptions);
    },
    select: function (item, view) { return renderSelectTrigger(item, view); },
    date: function (item, view) { return renderDateTrigger(item, view); },
    text: function (item, view) { return renderText(item, view.value); },
    // view.displayValue (item.displayFrom) paints a derived colour — the chip AND the
    // palette's current-swatch marker follow it; the write path stays on the messageKey.
    color: function (item, view) { return renderColor(item, view.displayValue == null ? view.value : view.displayValue, view.openColor, view.disabled); },
    searchSelect: function (item, view) { return renderSelectTrigger(item, view); },
    range: function (item, view) { return renderRange(item, view); },
    // Three single-thumb channel sliders + a live swatch, storing "r,g,b" in one
    // messageKey. This table is CLOSED — renderControl returns '' for a type that
    // is missing from it, so a new control type renders as an empty row until it
    // is listed here.
    rgb: function (item, view) { return renderRgb(item, view); },
    // A grid of ticks for one code (item.check), each tick its row's list for its column.
    checklist: function (item, view) { return renderChecklist(item, view); }
  };
  /**
   * Dispatch to the control renderer for item.type; '' for an unknown type.
   *
   * @param {Object} item Schema item.
   * @param {{value: *, displayValue: *, openColor: ?string, openSelect: ?string,
   *   openDate: ?string, selectQuery: ?string}} view Render view state
   *   (displayValue overrides what a `color` control paints; see resolveDisplayValue).
   * @returns {string} Control HTML.
   */
  function renderControl(item, view) {
    var fn = CONTROLS[item.type];
    return fn ? fn(item, view) : '';
  }

  /**
   * The row's leading glyph (item.icon, resolved through PConf.icons), or '' when the
   * item names none or the id is unregistered — a missing icon drops out silently,
   * exactly like an unregistered block. The fragment is trusted page markup and goes
   * out unescaped (see the registry); the wrapper is aria-hidden because the label
   * beside it already says what the row is.
   *
   * @param {Object} item Schema item (icon: registered icon id).
   * @returns {string} '<span class="lbl-ico" …>fragment</span>', or ''.
   */
  function labelIconHtml(item) {
    var svg = item.icon && PConf.icons.get(item.icon);
    return svg ? '<span class="lbl-ico" aria-hidden="true">' + svg + '</span>' : '';
  }

  /**
   * Wrap a control in a row with label/hint chrome. Stacked for
   * text/radio/open-color; otherwise inline (left/right).
   *
   * @param {Object} item Schema item.
   * @param {Object} view Render view state.
   * @param {boolean} [noDivider] Append the nb modifier so the row paints no
   *   bottom divider (used by joinPrevious).
   * @returns {string} Row HTML.
   */
  function renderRow(item, view, noDivider) {
    if (item.type === 'date') {
      return '<div class="row date-row' + nbClass(noDivider) + (item.indent ? ' indent' : '')
        + '"><div class="date-cell">' + renderControl(item, view)
        + '</div></div>';
    }
    // view.hint is a hintFrom resolver's answer (renderItem); without one the static
    // per-value hint, else the plain one.
    var hint = view.hint != null ? view.hint : staticHintOf(item, view.value);
    // The hint is the row's INFO text. It shows under the label, unless the page puts info
    // behind '?' buttons (view.infoIcons — the user's page-only choice): then it sits
    // behind a small '?' beside the label and shows only while that is open
    // (view.infoOpen, the page's UI-only map), so a card reads as its labels and controls.
    // Two kinds of row keep theirs in view either way: a row whose hint is a live summary
    // of what it leads to (item.hintShown — a badged sheet row, a readout), and a row with
    // no label for the button to sit beside (the threshold slider under its group header).
    var shownLabelText = item.type === 'checklist' ? '' : item.label;
    var infoTip = Boolean(view.infoIcons) && Boolean(hint) && !item.hintShown && !view.hintShown
      && Boolean(shownLabelText);
    var infoBtn = infoTip ? infoButtonHtml(infoIdOf(item), Boolean(view.infoOpen), shownLabelText) : '';
    if (infoTip && !view.infoOpen) { hint = ''; }
    // A segmented control with many options is a wide pill row that can't float beside the
    // label without stranding it above (2-3-option segmenteds stay narrow and keep the
    // inline/float layouts). It gets its own flex row (.segwide): the control keeps the
    // label's line and the label wraps into the width the control leaves, then the hint
    // drops to a full-width line below.
    var wideSegmented = item.type === 'segmented' && item.options && item.options.length > 3 && !item.full;
    var stacked = item.type === 'text' || item.type === 'radio' || item.type === 'range'
      || item.type === 'rgb' || item.type === 'checklist'
      || (item.type === 'color' && view.openColor === item.messageKey);
    // A derived (hintFrom) hint carries its row's key, so a commit that skips render()
    // can still re-resolve it in place (boot's repaintDerivedHints). Static hints
    // never change without a render, so they stay unmarked — and so does a keyless
    // `sheet` row's derived hint: repaintDerivedHints finds a hint by its key, and such
    // a row sits under the very sheet whose commit would repaint it (closing the sheet
    // renders anyway).
    var hintHtml = hint ? '<div class="hint"'
      + (item.hintFrom && item.messageKey ? ' data-hint-for="' + esc(item.messageKey) + '"' : '')
      + '>' + hint + '</div>' : '';
    // An optional action after the label (item.labelAction: labelActionHtml), dispatching
    // through the shared [data-action] path — e.g. a reset-to-defaults.
    var labelAct = labelActionHtml(item);
    // A row may legitimately carry no label — the threshold slider's title lives
    // on its group sub-header instead, and repeating it here read as a stutter.
    // Drop the whole box then (esc(undefined) used to print "undefined"), unless
    // a labelAction still needs somewhere to sit. An item.icon leads the label text
    // (labelIconHtml) on every row shape that keeps the box.
    var labelIco = labelIconHtml(item);
    // A checklist's label heads its grid (the sub-header and the list's aria-label,
    // checklist.js renderChecklist) rather than the row.
    var shownLabel = shownLabelText;
    var label = (shownLabel || labelAct || labelIco)
      ? '<div class="lbl">' + labelIco + (shownLabel ? labelWithInfo(shownLabel, infoBtn) : infoBtn) + labelAct + '</div>'
      : '';
    // Status-line slot pickers are compact rows: the .slot modifier tightens the vertical
    // rhythm so consecutive slot rows sit closer together. Status slots are plain selects
    // (matched via the statusSlot resolver, since they carry no distinguishing type), while
    // the Holiday searchSelects keep the same compact treatment. A stacked (open color/etc.)
    // row keeps normal padding so its expanded content isn't cramped.
    var isStatusSlot = item.optionsFrom && item.optionsFrom.resolver === 'statusSlot';
    // item.compact asks for the same tight rhythm on any row (e.g. the Alerts row
    // that follows a bar's three slot rows).
    var isCompact = isStatusSlot || item.compact === true;
    // A checklist's grid carries its own header and rows: its row is only their frame.
    var rowCls = 'row' + (stacked ? ' stack' : '') + (item.type === 'checklist' ? ' chk-row' : '')
      + (wideSegmented ? ' segwide' : '') + nbClass(noDivider) + (item.indent ? ' indent' : '')
      + ((item.type === 'searchSelect' || isCompact) && !stacked ? ' slot' : '')
      // A disabled row (item.disabledWhen) stays visible — showing what WOULD be
      // configurable — but muted and inert (CSS pointer-events; the range handlers
      // also guard on .dis for keyboard focus that CSS can't block).
      + (view.disabled ? ' dis' : '');
    // A picture radio (item.pictureFrom) reads as the setup's pickers do, as a full-width
    // segmented does: the label, the pictures, then what the picked one does.
    if (item.type === 'radio' && view.pictures) {
      return '<div class="' + rowCls + ' picks">' + label + '<div>' + renderControl(item, view) + '</div>'
        + hintHtml + '</div>';
    }
    if (stacked) {
      return '<div class="' + rowCls + '">' + label + hintHtml + '<div>' + renderControl(item, view) + '</div></div>';
    }
    // A full-width segmented (item.full) reads as the setup's pickers do: the label, the
    // options across the row, then what the picked one does.
    if (item.type === 'segmented' && item.full) {
      return '<div class="' + rowCls + ' stack segfull">' + label + '<div>' + renderControl(item, view) + '</div>'
        + hintHtml + '</div>';
    }
    // A resolved edit sheet splits its two affordances around the control: the passive
    // colour swatch leads, the Edit button trails. The control cell is right-aligned and
    // the button is one fixed width, so every row's Edit lands on the same right edge
    // however wide its dropdown's current value happens to be — which is the whole point
    // of the arrangement. rgtClose is what closes .rgt, so all three row shapes below
    // pick the button up without repeating it.
    var rgtOpen = view.editSheet
      ? '<div class="rgt has-pen">' + editSwatchHtml(view) : '<div class="rgt">';
    var rgtClose = (view.editSheet ? editPenHtml(item, view) : '') + '</div>';
    // Wide segmented (.segwide): control on the label's line, label wraps into the leftover
    // width (.lft flex), hint on its own full-width line below (.segwide .hint flex-basis).
    if (wideSegmented) {
      return '<div class="' + rowCls + '"><div class="lft">' + label + '</div>' + rgtOpen + renderControl(item, view) + rgtClose + hintHtml + '</div>';
    }
    // Rows with a multi-line hint float the control right (.wrap layout) so the
    // hint flows around it and reclaims the full width below the control instead
    // of staying confined to a narrow left column; the float sits between label
    // and hint so the control's top aligns with the hint's first line. Line count
    // isn't measurable at render time, so "multi-line" is a plain-text length
    // heuristic — short one-liners keep the centered two-column row.
    if (hintHtml && String(hint).replace(/<[^>]*>/g, '').length > 64) {
      return '<div class="' + rowCls + ' wrap">' + label + rgtOpen + renderControl(item, view) + rgtClose + hintHtml + '</div>';
    }
    return '<div class="' + rowCls + '"><div class="lft">' + label + hintHtml + '</div>' + rgtOpen + renderControl(item, view) + rgtClose + '</div>';
  }

  // Render a registered block by id, wrapped in .blockrow ('.blockrow sticky' when sticky).
  // '' if unregistered or empty.
  function renderBlock(id, S, ENV, USERDATA, sticky) {
    if (!id) { return ''; }
    var fn = PConf.blocks.get(id);
    var html = fn ? fn(S, ENV, USERDATA) : '';
    return html ? '<div class="blockrow' + (sticky ? ' sticky' : '') + '">' + html + '</div>' : '';
  }

  /**
   * A block's markup as it comes, with no row around it: a tab's pinned block (renderPin) and a
   * bare section's (renderSection). '' without a block or a render context, for a block nobody
   * registered, and where it draws nothing.
   * @param {?string} id A block id.
   * @param {?Object} cx Render context ({S, ENV, USERDATA}).
   * @returns {string} HTML.
   */
  function drawnBlock(id, cx) {
    var fn = id && cx ? PConf.blocks.get(id) : null;
    return fn ? fn(cx.S, cx.ENV, cx.USERDATA) || '' : '';
  }

  // The single-value pickers an optionsFrom list can feed: the value is one of the options,
  // so a derived list that drops it snaps it (resolveRowItem, snapShownOptions). A checklist
  // is not one: its rows are its options and it has no value of its own.
  var SINGLE_PICK_TYPES = { select: true, searchSelect: true, radio: true, segmented: true };

  // Resolve a select/searchSelect/radio/segmented's concrete options and normalize its
  // stored value. For an optionsFrom item this materializes the derived options and, when
  // the stored value is no longer among them (e.g. the interval they depend on was raised, or a
  // preset was hidden for the current mode), snaps both view.value and cx.S into a valid
  // option so the rendered control and stored state stay in lockstep — preferring the
  // item's resolved default (via resolveDefaultFrom, which is env-aware and may be
  // defaultFrom-derived) when it survived (e.g. Compact-dense → the default Compact when
  // health turns off), else the first (lowest = interval) option. This is the ONE place
  // that mutates cx.S during render — isolated here so renderItem stays a pure dispatcher.
  // Returns the row item to render (a derived-options clone, or the original unchanged).
  function resolveRowItem(item, view, cx) {
    // A rangeFrom range renders from its resolved config (geometry/zones/colors); the
    // companion danger value rides the view, since the control renderer receives only
    // (item, view) — the warn value is the row's ordinary view.value.
    if (item.type === 'range' && item.rangeFrom) {
      view.dangerValue = cx.S[item.dangerKey];
      return resolveRangeItem(item, cx.S, cx.ENV);
    }
    // A checklist's derived options (its rows) are materialized WITHOUT the single-value
    // snap below: it has no value of its own, and a row the resolver gates is rendered
    // inert (meta.disabled) rather than dropped, so nothing here ever rewrites cx.S. Its
    // ticks read their rows' lists (meta.keys) from the live state, which the view
    // carries (the control renderer receives only the view).
    if (item.type === 'checklist') {
      view.lists = cx.S;
      return item.optionsFrom
        ? Object.assign({}, item, { options: resolveOptionsFrom(item, cx.S, cx.ENV) }) : item;
    }
    if (!SINGLE_PICK_TYPES[item.type] || !item.optionsFrom) { return item; }
    var derived = resolveOptionsFrom(item, cx.S, cx.ENV);
    if (derived.length && !optionHasValue(derived, view.value)) {
      var dflt = resolveDefaultFrom(item, cx.ENV);
      var snap = (dflt != null && optionHasValue(derived, dflt)) ? dflt : derived[0][1];
      view.value = snap;
      // A DORMANT value (declared in item.dormantValues) is a valid choice the current
      // mode merely hides — e.g. compactDense while neither health nor radar shows a
      // status row: render the fallback but leave cx.S untouched, so the stored choice
      // returns when the mode re-enables it. Anything else is truly invalid and snaps
      // into state so the control and state stay in lockstep.
      var stored = cx.S[item.messageKey];
      if (!(item.dormantValues && item.dormantValues.indexOf(stored) >= 0)) {
        cx.S[item.messageKey] = snap;
      }
    }
    return Object.assign({}, item, { options: derived });
  }

  /**
   * Snap every shown optionsFrom select / radio / segmented into its derived options,
   * wherever its row sits: on another tab, in a dialog, or behind a card's More options.
   * resolveRowItem does it for the rows on screen; this does it for the rest, so the
   * stored state never depends on which rows happen to be drawn. A choice in one row that takes an option
   * away from another (the forecast lines: a later line may not repeat an earlier line's
   * metric) clears it at once even when the two rows sit in different dialogs, as it did
   * when they shared a tab. Same rules as resolveRowItem: the item's default when it is
   * still offered, else the first option; a dormantValues value is left stored. Rows
   * hidden by their tab's, pane's, section's or own showWhen keep their value, as an
   * undrawn row always did. So does a value that was already outside its options when
   * the page opened (`initial`) and has not changed since: one chosen on another watch
   * that shares the phone's settings (a heart-rate slot read on a watch without one) is
   * left to its own row, which snaps it only once drawn — the old page's rule. Walks in
   * schema order, so an earlier row's snap is seen by the later rows' resolvers.
   * @param {Object} schema Config schema.
   * @param {Object} S Settings state (mutated).
   * @param {Object} env Platform env.
   * @param {Object} [initial] The settings as the page opened (boot's INITIAL).
   * @returns {void}
   */
  function snapShownOptions(schema, S, env, initial) {
    var ctx = Object.assign({}, S, { env: env }), sw = PConf.showWhen;
    (schema.tabs || []).forEach(function (tab) {
      if (!sw.isVisible(tab, ctx)) { return; }
      var paneShown = {};
      (tab.panes || []).forEach(function (p) { paneShown[p.id] = sw.isVisible(p, ctx); });
      sectionsOf(tab).forEach(function (sec) {
        if (sec.showWhen && !sw.isVisible(sec, ctx)) { return; }
        if (sec.pane && tab.panes && !paneShown[sec.pane]) { return; }
        (sec.items || []).forEach(function (item) {
          if (!item.optionsFrom || item.uiOnly || !item.messageKey) { return; }
          if (!SINGLE_PICK_TYPES[item.type]) { return; }
          if (!sw.isVisible(item, ctx)) { return; }
          var derived = resolveOptionsFrom(item, S, env);
          var stored = S[item.messageKey];
          if (!derived.length || optionHasValue(derived, stored)) { return; }
          if (item.dormantValues && item.dormantValues.indexOf(stored) >= 0) { return; }
          if (initial && stored === initial[item.messageKey]
              && !optionHasValue(resolveOptionsFrom(item, initial, env), stored)) { return; }
          var dflt = resolveDefaultFrom(item, env);
          S[item.messageKey] = (dflt != null && optionHasValue(derived, dflt)) ? dflt : derived[0][1];
          ctx[item.messageKey] = S[item.messageKey];
        });
      });
    });
  }

  /**
   * A text an item reads off the settings through the hint-resolver registry (its labelFrom or
   * navNoteFrom: {resolver, args}, the args handed over as a copy), else its static one: without
   * the field or a render context, with the resolver unregistered, or where it answers null or ''.
   * (A staticText's textFrom keeps its own rule: there '' means no note, resolveStaticText.)
   * @param {?{resolver: string, args: ?Object}} from The item's field.
   * @param {?Object} cx Render context ({S, ENV}).
   * @param {string} fallback The item's static text.
   * @returns {string} The text (plain).
   */
  function fromResolver(from, cx, fallback) {
    if (from && cx) {
      var fn = PConf.hintResolvers.get(from.resolver);
      var v = fn ? fn(cx.S, cx.ENV, Object.assign({}, from.args || {})) : null;
      if (v != null && v !== '') { return String(v); }
    }
    return fallback;
  }

  /**
   * An item's label: the one read off the settings when it has labelFrom (e.g. "Tomorrow.io
   * API key" for the picked provider, "Delete Graph 2"), else its static label (fromResolver).
   * @param {Object} item Schema item (label, optional labelFrom: {resolver, args}).
   * @param {?Object} cx Render context.
   * @returns {string} The label (plain text).
   */
  function itemLabel(item, cx) {
    return fromResolver(item.labelFrom, cx, item.label);
  }

  /**
   * A nav row's note on the right, before its chevron: the one read off the settings when it has
   * navNoteFrom (e.g. how many presets My presets holds), else its static navNote (how many rows a
   * sheet holds; fromResolver).
   * @param {Object} item Schema item (navNote, optional navNoteFrom: {resolver, args}).
   * @param {?Object} cx Render context.
   * @returns {string} The note (plain text), '' for none.
   */
  function navNoteOf(item, cx) {
    return fromResolver(item.navNoteFrom, cx, item.navNote || '');
  }

  /**
   * A Delete item (type 'button', style 'delete'): its action as the page's one Delete
   * (ui.js deleteButton), the item's actionArg handed to the action as data-action-arg.
   * @param {Object} item Schema item (label or labelFrom, action, optional actionArg).
   * @param {Object} cx Render context.
   * @returns {string} Button HTML.
   */
  function deleteItemHtml(item, cx) {
    return ui.deleteButton(itemLabel(item, cx), { 'data-action': item.action,
      'data-action-arg': item.actionArg == null ? null : String(item.actionArg) });
  }

  /**
   * A whole-row tap target that leads somewhere: a `button` item's action or a `sheet`
   * item's sheetOnly section. Both rows are the same chrome — label, optional hint, a
   * chevron on the right — and differ only in the data attribute the click delegate
   * matches on, so they share one builder. The chevron takes its color from the .chev
   * rule in shell.html (var(--link)), which the card-header chevron uses too: hard-coded
   * here it stayed at the DARK link color when the page flipped to the light theme.
   *
   * @param {Object} item Schema item; uses `label` and the optional `hint` / `icon`.
   * @param {string} attrs What a tap on it does, as the attributes the click delegate matches,
   *   escaped: a place's (html.js placeAttrs: a dialog, a tab's section or a tab) or an
   *   action's (actionAttrs).
   * @param {(string|boolean)} noDivider Join mode from nextVisibleJoins(), for nbClass().
   * @param {Object} [cx] Render context (hintFrom / labelFrom / navNoteFrom / summaryFaintFrom).
   * @param {string} [swatch] The badge's preview (editSwatchHtml), before the chevron.
   * @param {string} [ariaNote] The badge's state in words (badge.ariaNote, e.g. the hex the
   *   aria-hidden swatch shows), said to a screen reader as visually hidden text.
   * @returns {string} Row HTML.
   */
  function chevronRow(item, attrs, noDivider, cx, swatch, ariaNote) {
    // A nav row's sub-line is a SUMMARY of what it leads to (the live state a hintFrom
    // resolver reads off the settings, else the static hint), so it stays in view — no '?'.
    var summary = item.hint || '';
    if (item.hintFrom && cx) {
      var derived = resolveHint(item, cx.S, cx.ENV, undefined);
      if (derived !== undefined) { summary = derived; }
    }
    var label = itemLabel(item, cx), note = navNoteOf(item, cx);
    var faint = item.summaryFaintFrom && cx
      && PConf.showWhen.evaluate(item.summaryFaintFrom, cx.evalCtx);
    var sub = summary ? '<div class="hint' + (faint ? ' faint' : '') + '">' + summary + '</div>' : '';
    // A link row (style: 'link'): the action as a line of link-coloured text, no chevron —
    // a reset or an outside link, which leads nowhere inside the page.
    if (item.style === 'link') {
      return '<div class="row linkrow' + nbClass(noDivider) + (item.indent ? ' indent' : '') + '">'
        + '<button type="button" class="txt-link" ' + attrs + '>' + esc(label) + '</button>'
        + '</div>';
    }
    return '<div class="row nav' + nbClass(noDivider) + (item.indent ? ' indent' : '') + '" ' + attrs
      + ' role="button" tabindex="0" style="cursor:pointer">'
      + '<div class="lft"><div class="lbl">' + labelIconHtml(item) + esc(label) + '</div>' + sub
      + (ariaNote ? '<span class="sr-only">' + esc(String(ariaNote)) + '</span>' : '') + '</div>'
      + '<div class="rgt">' + (swatch || '') + (note ? '<span class="nav-note">' + esc(note) + '</span>' : '')
      + ui.navArrow() + '</div></div>';
  }

  /**
   * An action row's attributes: its action (data-action), and its argument (item.actionArg),
   * handed to the action as data-action-arg.
   * @param {Object} item The `button` item.
   * @returns {string} The attributes, escaped.
   */
  function actionAttrs(item) {
    return 'data-action="' + esc(item.action) + '"'
      + (item.actionArg != null ? ' data-action-arg="' + esc(String(item.actionArg)) + '"' : '');
  }

  // Render one schema item honoring showWhen. Returns { html, kind } with kind in
  // 'control' | 'static' | 'hidden' so the section can decide if the card is empty.
  function renderItem(item, view, cx, noDivider) {
    if (!PConf.showWhen.isVisible(item, cx.evalCtx)) { return { html: '', kind: 'hidden' }; }
    // A persisted-but-invisible key (hydrated + serialized, never drawn) — e.g. onboardingDone.
    if (item.type === 'hidden') { return { html: '', kind: 'hidden' }; }
    // A block in the rows' place: a page module's own rows (PConf.blocks fn(S, ENV, USERDATA,
    // blockArgs), the args bound to a dialog's argument as every '@' string is), drawn as they
    // come, with no .blockrow around them. Nothing drawn: no row.
    // A block may answer {html, rows}: the rows it draws, which its card's More options counts.
    if (item.type === 'block') {
      var blockFn = PConf.blocks.get(item.block);
      var drawn = blockFn ? blockFn(cx.S, cx.ENV, cx.USERDATA, item.blockArgs || {}) || '' : '';
      var blockHtml = typeof drawn === 'string' ? drawn : drawn.html || '';
      return blockHtml ? { html: blockHtml, kind: 'static', rows: typeof drawn === 'string' ? 1 : drawn.rows || 1 }
        : { html: '', kind: 'hidden' };
    }
    // A Delete (style 'delete'): buildCards draws it under its card; anywhere else in place.
    if (item.type === 'button' && item.style === 'delete') { return { kind: 'control', html: deleteItemHtml(item, cx) }; }
    // A tappable action row: dispatches to PConf.actions[item.action] via the scroll click handler.
    if (item.type === 'button') {
      // gotoTab: a nav row that leads to a place on the page (html.js placeAttrs: a tab's
      // section, or a tab), as a link to it does.
      return { kind: 'control', html: chevronRow(item, item.gotoTab ? placeAttrs(item.gotoTab) : actionAttrs(item),
        noDivider, cx) };
    }
    // A row whose only job is to open a sheetOnly section — the button row's shape,
    // dispatching to the edit-sheet handler instead of PConf.actions. Use it for a sheet
    // that belongs to no single control, where the per-value pencil chip would read wrong.
    if (item.type === 'sheet') {
      var sId = item.sheetId || resolveEditSheet(item, cx.S, cx.ENV);
      if (!sId) { return { html: '', kind: 'hidden' }; }
      // A sheet row's badge (editBadgeFrom) is resolved through resolveEditBadge, which
      // merges the item's messageKey UNDER editBadgeFrom.args — and a sheet row has none,
      // so such a row identifies itself through those args. It honours hintFrom the
      // same way: the resolver gets no row value (a sheet row stores nothing) and reads
      // what it describes from S — e.g. an Alerts tab row printing its item's live
      // state ("Not in any status bar", or its levels) under the label.
      // Every sheet row is a nav row now: the whole row opens the sheet (a full-screen
      // dialog), its summary under the label and, where it declares a badge, the
      // badge's colour preview before the chevron.
      var badgeSwatch = '', badgeNote = '';
      if (item.editBadgeFrom) {
        var navBadge = resolveEditBadge(item, cx.S, cx.ENV);
        badgeSwatch = editSwatchHtml({ editSheet: sId, editBadge: navBadge });
        badgeNote = (navBadge && navBadge.ariaNote) ? String(navBadge.ariaNote) : '';
      }
      return { kind: 'control', html: chevronRow(item, placeAttrs({ sheet: sId }), noDivider, cx, badgeSwatch,
        badgeNote) };
    }
    if (item.type === 'staticText') {
      // a joinPrevious static acts as the control's description, so the join modifier tightens its
      // top spacing to hug the row above (like a hint) instead of standing off as a separate block.
      // hinted: render in the dimmer/smaller hint style WITHOUT the pull-up — for a standalone note
      // (e.g. below a preview block) that should still read as secondary, hint-coloured text.
      // Only a tight join (joinPrevious: true) gets the .join pull-up that hugs the row above; a
      // loose join keeps the static's normal standoff (the row above just drops its divider).
      // style 'info': the note is boxed in the page's info amber (tinted, left-ruled): a
      // pointer the reader should not scroll past as body copy (e.g. "this is set on another
      // tab"). A note that is a card of its own takes the card's look instead (cardLook).
      var isInfo = item.style === 'info';
      // textFrom: a note derived from the live settings; '' renders nothing at all.
      var staticText = staticTextOf(item, cx);
      if (item.textFrom && staticText === '') { return { html: '', kind: 'hidden' }; }
      var staticCls = 'static' + (item.joinPrevious === true ? ' join' : '') + (item.hinted ? ' hinted' : '')
        + (isInfo ? ' info' : '') + nbClass(noDivider);
      // A staticText may host preview blocks too (blockBefore/block) — e.g. a preview
      // riding a caption. renderBlock() no-ops when the id is absent.
      var staticHtml = renderBlock(item.blockBefore, cx.S, cx.ENV, cx.USERDATA, item.blockBeforeSticky)
        + '<div class="' + staticCls + '">'
        + (isInfo ? '<div class="info-box">' + staticText + '</div>' : staticText) + '</div>'
        + renderBlock(item.block, cx.S, cx.ENV, cx.USERDATA);
      return { html: staticHtml, kind: 'static' };
    }
    // A `readout` (a read-only row: label + icon and a live hint, no key) takes the
    // generic path below too: it has no CONTROLS entry, so its control cell stays empty,
    // and with no messageKey hydrate/serialize never see it.
    var rowItem = resolveRowItem(item, view, cx);
    // labelFrom: a label from the live settings (itemLabel), as a nav row's: a Plugin value
    // slot's Updates row names the plugin it sets once the slot reads several.
    if (item.labelFrom) { rowItem = Object.assign({}, rowItem, { label: itemLabel(item, cx) }); }
    // After resolveRowItem: an invalid stored value has been snapped into cx.S, so the
    // pencil reflects the value the row actually shows.
    if (item.editSheetFrom) {
      view.editSheet = resolveEditSheet(item, cx.S, cx.ENV);
      if (view.editSheet) { view.editBadge = resolveEditBadge(item, cx.S, cx.ENV); }
    }
    // disabledWhen: the row renders but muted + inert (vs showWhen, which removes it) —
    // a feature that is OFF still shows what turning it on would offer.
    view.disabled = isMuted(item, cx.evalCtx);
    // optionDisabledWhen: individual options go inert while the row stays live —
    // e.g. "bold on warn" is unreachable until the slot's thresholds are on.
    if (item.optionDisabledWhen) {
      view.disabledOptions = disabledOptionValues(item, cx.evalCtx);
    }
    // displayFrom: the row paints a DERIVED value while storing under its own key —
    // for a setting whose effective value is resolved elsewhere, so it shows what renders.
    if (item.displayFrom) {
      view.displayValue = resolveDisplayValue(item, cx.S, cx.ENV);
    }
    // hintFrom: a hint derived from the live settings — after resolveRowItem, so it
    // describes the value the row actually shows.
    if (item.hintFrom || item.hintTailFrom) {
      view.hint = rowHint(item, cx.S, cx.ENV, view.value);
    }
    // pictureFrom: a radio draws its options as picture cards — from rowItem, so a derived
    // list gets a picture per option it actually offers.
    if (item.pictureFrom && item.type === 'radio') {
      view.pictures = resolvePictures(rowItem, cx.S, cx.ENV, cx.USERDATA);
    }
    if (item.pictureFrom && item.pictureFrom.glyph && item.type === 'select') {
      view.picture = triggerPicture(rowItem, cx.S, cx.ENV, cx.USERDATA, view.value);
    }
    // A readout's hint IS the row (a live summary with no control), so it stays in view;
    // with the page's '?' buttons on, every other row's hint is info text behind its '?',
    // open per the page's map.
    if (item.type === 'readout') { view.hintShown = true; }
    view.infoIcons = Boolean(cx.infoIcons);
    view.infoOpen = Boolean(cx.infoOpen && cx.infoOpen[infoIdOf(item)]);
    var html = renderBlock(item.blockBefore, cx.S, cx.ENV, cx.USERDATA, item.blockBeforeSticky)
      + renderRow(rowItem, view, noDivider)
      + renderBlock(item.block, cx.S, cx.ENV, cx.USERDATA);
    return { html: html, kind: 'control' };
  }

  /**
   * Map of this section's toggle messageKeys hosted by a VISIBLE subheader
   * (subheader.toggleKey): their switches render on that header, so their own
   * rows must not. Collected up front because the subheader may sit after the
   * toggle in the item list.
   * @param {Object} sec Section whose items to scan.
   * @param {Object} cx Render context.
   * @returns {Object} messageKey -> true map.
   */
  function hostedToggleKeys(sec, cx) {
    var hosted = {}, i;
    for (i = 0; i < sec.items.length; i++) {
      if (sec.items[i].type === 'subheader' && sec.items[i].toggleKey
        && PConf.showWhen.isVisible(sec.items[i], cx.evalCtx)) {
        hosted[sec.items[i].toggleKey] = true;
      }
    }
    return hosted;
  }

  /**
   * True when this item's own row is suppressed because a subheader hosts its
   * toggle. THE predicate for the hosted-row rule: the main item loop, the
   * inline-group renderer and the join look-ahead all consult it, so the rule
   * cannot drift between render paths.
   * @param {Object} item Schema item.
   * @param {Object} hosted hostedToggleKeys() map for the item's section.
   * @returns {boolean} Whether to suppress the item's row.
   */
  function isHostedRow(item, hosted) {
    return item.type === 'toggle' && Boolean(hosted && hosted[item.messageKey]);
  }

  // Render a run of consecutive items sharing the same inline group id as a single side-by-side
  // row (one bottom divider, no internal dividers). Each visible member becomes a compact
  // label+control cell. Inline members don't carry hints/blocks. Returns { html, controlCount };
  // controlCount is the number of visible cells (0 -> nothing rendered, group hidden).
  // A member select's list opens in the sheet over the dialog, as a plain row's does
  // (renderPickSheet).
  function renderInlineGroup(items, cx, noDivider, hosted) {
    var cells = '', visible = 0, i, item, view, head = null;
    for (i = 0; i < items.length; i++) {
      if (!isHostedRow(items[i], hosted) && PConf.showWhen.isVisible(items[i], cx.evalCtx)) { head = items[i]; break; }
    }
    // A group whose first shown member carries a groupLabel is an ordinary labelled row
    // with its members side by side on the right, joined by a dash — the From–To hours
    // row ("Night hours  22:00 – 07:00"). Its hint is the first member's, behind '?'.
    if (head && head.groupLabel) { return renderHoursGroup(items, head, cx, noDivider, hosted); }
    for (i = 0; i < items.length; i++) {
      item = items[i];
      if (isHostedRow(item, hosted) || !PConf.showWhen.isVisible(item, cx.evalCtx)) { continue; }
      view = {
        value: cx.S[item.messageKey],
        openColor: cx.openColor,
        openSelect: cx.openSelect,
        openPick: cx.openPick,
        openDate: cx.openDate,
        selectQuery: cx.selectQuery
      };
      cells += '<div class="icell"><div class="lbl">' + esc(item.label) + '</div>' + renderControl(item, view) + '</div>';
      visible++;
    }
    if (!visible) { return { html: '', controlCount: 0 }; }
    return { html: '<div class="row inline' + nbClass(noDivider) + '">' + cells + '</div>', controlCount: visible };
  }

  /**
   * An inline group as one labelled row (its first shown member's `groupLabel`): the
   * label (and the head's hint behind '?') on the left, the members' controls on the
   * right separated by a dash. Each member is still its own keyed control: a select
   * trigger opens its own picker, in a dialog the sheet that rises over it.
   * @param {Object[]} items The run of inline members.
   * @param {Object} head The first shown member (carries groupLabel, optional hint/indent).
   * @param {Object} cx Render context.
   * @param {(string|boolean)} noDivider Join mode for nbClass().
   * @param {Object} hosted hostedToggleKeys() map.
   * @returns {{html: string, controlCount: number}} The row.
   */
  function renderHoursGroup(items, head, cx, noDivider, hosted) {
    var ctl = [], i, item, view;
    for (i = 0; i < items.length; i++) {
      item = items[i];
      if (isHostedRow(item, hosted) || !PConf.showWhen.isVisible(item, cx.evalCtx)) { continue; }
      view = { value: cx.S[item.messageKey], openSelect: cx.openSelect,
        openPick: cx.openPick, openColor: cx.openColor,
        openDate: cx.openDate, selectQuery: cx.selectQuery };
      ctl.push(renderControl(item, view));
    }
    var hint = head.hintFrom ? resolveHint(head, cx.S, cx.ENV, cx.S[head.messageKey]) : undefined;
    if (hint === undefined) { hint = head.hint || ''; }
    var id = 'g:' + head.groupLabel + ':' + (head.messageKey || '');
    var open = !cx.infoIcons || Boolean(cx.infoOpen && cx.infoOpen[id]);
    var info = hint && cx.infoIcons ? infoButtonHtml(id, open, head.groupLabel) : '';
    return { controlCount: ctl.length, html: '<div class="row hours' + nbClass(noDivider)
      + (head.indent ? ' indent' : '') + '">'
      + '<div class="lft"><div class="lbl">' + labelWithInfo(head.groupLabel, info) + '</div></div>'
      + '<div class="rgt hrs">' + ctl.join('<span class="hrs-dash">–</span>') + '</div>'
      + (hint && open ? '<div class="hint">' + hint + '</div>' : '') + '</div>' };
  }

  // Look-ahead from index "from": the join mode of the next *rendered* item — '' when it doesn't
  // join, 'loose' for a roomy join (joinPrevious: 'loose'), else 'tight' (joinPrevious: true). A
  // joining item wants no divider between it and the row above, so the preceding visible row drops
  // its divider; 'tight' also tightens the padding, 'loose' keeps the normal row spacing. Skips
  // hidden items — so the divider returns automatically when the joining group is hidden — and
  // hosted-suppressed toggles (isHostedRow), whose rows never render at all. A `subheader` item
  // always reads as 'loose' (see below): it draws its own line above. A staticText whose
  // derived text (textFrom) is empty right now renders nothing, so it is skipped too.
  function nextVisibleJoins(items, from, cx, hosted) {
    var j, jp;
    for (j = from; j < items.length; j++) {
      if (isHostedRow(items[j], hosted)) { continue; }
      if (derivedTextEmpty(items[j], cx)) { continue; }
      if (PConf.showWhen.isVisible(items[j], cx.evalCtx)) {
        // A `subheader` ITEM opens a new group and paints the separating line ITSELF
        // (.subhdr.grp's border-top in shell.html) rather than borrowing the preceding
        // row's divider — its group may render no rows at all (master switch off), and
        // then there is no divider to borrow. It always joins LOOSELY: the row above only
        // drops its own line (so the two 1px borders don't stack into one thick rule) and
        // keeps its normal padding, since the header brings its own standoff.
        if (items[j].type === 'subheader') { return 'loose'; }
        jp = items[j].joinPrevious;
        return jp === 'loose' ? 'loose' : (jp ? 'tight' : '');
      }
    }
    return '';
  }

  /**
   * A display resolver's answer for the live settings: fn(S, env, args) of the resolver a
   * field names ({resolver, args}: titleBy, sheetTitleBy, titleFrom, noteFrom, styleFrom).
   * @param {?{resolver: string, args: (Object|undefined)}} by The field.
   * @param {?Object} cx Render context.
   * @returns {*} The answer, or null with no field, context or registered resolver.
   */
  function displayAnswer(by, cx) {
    var fn = by && cx && PConf.displayResolvers.get(by.resolver);
    return fn ? fn(cx.S, cx.ENV, by.args || {}) : null;
  }

  /**
   * A title that follows the settings: a section's titleBy (its first card's header) or a
   * select's sheetTitleBy (its picker's), a display resolver answering the text (a status
   * bar's name). '' when there is none, or it answers nothing: the caller's static title
   * stands.
   * @param {?{resolver: string, args: (Object|undefined)}} by The titleBy / sheetTitleBy.
   * @param {Object} cx Render context.
   * @returns {string}
   */
  function resolvedTitle(by, cx) {
    var v = displayAnswer(by, cx);
    return v ? String(v) : '';
  }

  /**
   * A section's title as its card shows it: its titleBy's answer, else its static title.
   * @param {Object} sec The section.
   * @param {Object} cx Render context.
   * @returns {string}
   */
  function sectionTitle(sec, cx) {
    return resolvedTitle(sec.titleBy, cx) || sec.title || '';
  }

  /**
   * A card's look, as a style names it: 'info' and 'error' make the card a note in that look
   * (shell.html .card.info, .card.error); anything else is a plain card.
   * @param {*} style A subheader's or a section's style.
   * @returns {string} 'info', 'error' or ''.
   */
  function cardLook(style) {
    return style === 'info' || style === 'error' ? style : '';
  }

  /**
   * A section's own look (its first card's): its styleFrom's answer, for a note whose look
   * follows what it says (the fetch notices: error or info), else its style.
   * @param {Object} sec The section.
   * @param {Object} cx Render context.
   * @returns {*} The style ('info', 'error', or anything else for a plain card).
   */
  function sectionStyle(sec, cx) {
    return displayAnswer(sec.styleFrom, cx) || sec.style;
  }

  /**
   * A section's header note (noteFrom): a display resolver fn(S, env, args) answering a short
   * text for the right of its card's header ("4/5 metrics active"), the words a screen reader
   * says for it (label) and the info text (HTML) its '?' shows at the top of the card. The '?'
   * is drawn whatever the page's info mode (infoIconsOn): a note is kept short so it asks for
   * little attention, and what it means always waits behind it.
   * @param {Object} sec The section.
   * @param {Object} cx Render context.
   * @returns {?{text: string, label: string, info: string}} The note, or null for none.
   */
  function sectionNote(sec, cx) {
    var v = displayAnswer(sec.noteFrom, cx);
    if (!v || !v.text) { return null; }
    return { text: String(v.text), label: String(v.label || v.text), info: v.info ? String(v.info) : '' };
  }

  /**
   * A card header's note (sectionNote) on its right: the text for the eye, its label for a
   * screen reader, then the '?' that shows its info text (buildCards draws the text).
   * @param {{text: string, label: string, info: string, id: string, open: boolean}} n The note.
   * @returns {string} HTML
   */
  function headerNoteHtml(n) {
    return '<span class="hdr-note"><span aria-hidden="true">' + esc(n.text) + '</span><span class="sr-only">'
      + esc(n.label) + '</span>' + (n.info ? infoButtonHtml(n.id, n.open, n.label) : '') + '</span>';
  }

  /**
   * The mark on a card title that follows the settings (a section's titleBy): its section's
   * id, so a text commit retitles it in place (boot's retitleCards).
   * @param {{titleBy: boolean, secId: string}} h The header.
   * @returns {string} The attribute, or ''.
   */
  function titleByAttr(h) {
    return h.titleBy ? ' data-title-by="' + esc(h.secId) + '"' : '';
  }

  /**
   * A card's header: its title (uppercase, the section-title look), then — beside the
   * title — the '?' that opens the card's info text (its intro), and on the right a reset
   * action (labelAction), a note with its own '?' (noteFrom: headerNoteHtml), a
   * hosted master switch (a subheader's toggleKey), the collapsed card's current pick
   * (titleFrom) and the disclosure chevron. A collapsible card's header is one button (the
   * whole bar toggles it), so it carries no note; any other header is a plain bar, so the
   * buttons inside it are real buttons of their own.
   * @param {{title: string, secId: string, collapsible: boolean, open: boolean,
   *   introId: ?string, introOpen: boolean, labelAction: ?Object, toggle: string,
   *   titleFrom: ?Object, note: ?Object}} h What the header shows.
   * @param {Object} cx Render context.
   * @returns {string} Header HTML, or '' for an untitled, non-collapsible card.
   */
  function cardHeaderHtml(h, cx) {
    if (!(h.title || h.collapsible)) { return ''; }
    if (h.collapsible) {
      // titleFrom (sections only): a display resolver paints the section's CURRENT
      // pick next to the title while the card is collapsed, so a closed card still
      // says what is selected inside it. Open cards show the plain title — the
      // rows themselves carry the values there. Resolver grammar matches
      // displayFrom: fn(S, env, args) from PConf.displayResolvers.
      var val = '';
      if (h.titleFrom && !h.open) {
        var v = displayAnswer(h.titleFrom, cx);
        if (v !== null && v !== undefined && v !== '') {
          val = '<span class="ttlval">' + esc(String(v)) + '</span>';
        }
      }
      return '<button class="cardHdr coll" data-coll="' + esc(h.secId) + '" aria-expanded="'
        + (h.open ? 'true' : 'false') + '">'
        + '<span class="ttlwrap"><span class="ttl"' + titleByAttr(h) + '>' + esc(h.title || '') + '</span></span>' + val
        + ui.foldChev(h.open) + '</button>';
    }
    return '<div class="cardHdr">'
      + '<span class="ttlwrap"><span class="ttl"' + titleByAttr(h) + '>' + esc(h.title || '') + '</span>'
      + (h.introId ? infoButtonHtml(h.introId, h.introOpen, h.title) : '') + '</span>'
      + (h.labelAction ? labelActionHtml({ labelAction: h.labelAction }) : '')
      + (h.note ? headerNoteHtml(h.note) : '') + (h.toggle || '') + '</div>';
  }

  /**
   * Render a run of items (one card's worth): the item loop with its joins, inline groups
   * and hosted toggles. Shared by the flat section body and by every card a section splits
   * into, so the row rules live in one place.
   * @param {Object[]} items The items, in order.
   * @param {Object} cx Render context.
   * @param {Object} hosted hostedToggleKeys() map for the items' section.
   * @param {boolean} [flatSubheaders] Render subheader items inline (the merged groupCard
   *   body) instead of skipping them (a card split already turned them into cards).
   * @param {Object} [sec] The section, for an inline subheader's hosted toggle.
   * @returns {{html: string, controlCount: number, staticCount: number}} The rows.
   */
  function renderItemRun(items, cx, hosted, flatSubheaders, sec) {
    var html = '', controlCount = 0, staticCount = 0, i;
    for (i = 0; i < items.length; i++) {
      var item = items[i];
      if (item.type === 'subheader') {
        if (!flatSubheaders || !PConf.showWhen.isVisible(item, cx.evalCtx)) { continue; }
        html += renderSubheader(item, sec, cx);
        staticCount++;
        continue;
      }
      if (isHostedRow(item, hosted)) { continue; }
      if (item.inline) {
        // gather the consecutive run sharing this inline group id, render it as one row
        var run = [item];
        while (i + 1 < items.length && items[i + 1].inline === item.inline) { run.push(items[i + 1]); i++; }
        var g = renderInlineGroup(run, cx, nextVisibleJoins(items, i + 1, cx, hosted), hosted);
        controlCount += g.controlCount;
        html += g.html;
        continue;
      }
      var view = {
        value: cx.S[item.messageKey],
        openColor: cx.openColor,
        openSelect: cx.openSelect,
        // Only the dialog's rows open a list (in the sheet over it): the tab body's cx carries
        // no openPick, so the same key rendered behind the dialog keeps its closed trigger.
        openPick: cx.openPick,
        openDate: cx.openDate,
        selectQuery: cx.selectQuery
      };
      var r = renderItem(item, view, cx, nextVisibleJoins(items, i + 1, cx, hosted));
      if (r.kind === 'control') { controlCount++; }
      else if (r.kind === 'static') { staticCount += r.rows || 1; }
      html += r.html;
    }
    return { html: html, controlCount: controlCount, staticCount: staticCount };
  }

  // Build a section's inner body HTML (intro + items + block) and whether it's empty
  // (no intro, no visible control/static items, no block) — the FLAT body a groupCard
  // merge stacks into one card (renderSectionGroup): subheaders stay in-card headers,
  // `more` rows render in place and the intro shows. A standalone section renders through
  // buildCards instead.
  function buildSectionBody(sec, cx) {
    // A section may carry its own showWhen, for a whole feature card that a platform
    // cannot render (e.g. threshold highlighting on aplite). Reporting it as empty is
    // enough for both callers to drop it — card, sub-header, intro and all — without
    // duplicating the rule. Item-level showWhen/capabilities still apply inside.
    if (sec.showWhen && !PConf.showWhen.isVisible(sec, cx.evalCtx)) {
      return { body: '', isEmpty: true };
    }
    var body = sec.intro ? '<div class="intro">' + sec.intro + '</div>' : '';
    var r = renderItemRun(sec.items, cx, hostedToggleKeys(sec, cx), true, sec);
    body += r.html;
    var blockHtml = renderBlock(sec.block, cx.S, cx.ENV, cx.USERDATA);
    body += blockHtml;
    var isEmpty = !sec.intro && r.controlCount === 0 && r.staticCount === 0 && blockHtml === '';
    return { body: body, isEmpty: isEmpty };
  }

  /**
   * The defaults a `more` group's values are measured against (moreDiffers): every
   * stored key's default, then — for each item flagged `convertsDefaults` (the Theme
   * row) whose value at open differs from its default — that value with the item's
   * onChange hooks run over the defaults, as picking it would have run them. So the
   * colours a light theme converted (the time colour, the calendar's weekend colours) count
   * as defaults for a light-theme page, not as the user's own picks.
   * @param {Object} schema Config schema.
   * @param {Object} initial The settings as the page opened.
   * @param {Object} env Platform env.
   * @returns {Object} The baseline, keyed by messageKey.
   */
  function moreBaseline(schema, initial, env) {
    var D = hydrate(schema, {}, env);
    eachItem(schema, function (it) {
      if (!it.convertsDefaults || !it.messageKey || it.uiOnly) { return; }
      var k = it.messageKey, oldV = D[k], newV = initial[k];
      if (typeof newV === 'undefined' || newV === oldV) { return; }
      D[k] = newV;
      runOnChange(it, D, oldV, newV, env);
    });
    return D;
  }

  /**
   * Whether a `more` group starts expanded: one of its keyed items held something other
   * than its default when the page opened (cx.INITIAL), so a customised setting is never
   * tucked away. Page-only items do not count, nor do rows this watch never shows. The
   * default is the theme-aware one (cx.MORE_BASE, moreBaseline), else storedDefault;
   * an empty default with a displayFrom (an AUTO colour) also matches the value it
   * resolves to, which the page may have written back. Compared in the stored shape;
   * colours case-insensitively; an absent value is the default.
   * @param {Object[]} items The group's `more` items.
   * @param {Object} cx Render context (INITIAL, else S; MORE_BASE; ENV; evalCtx).
   * @returns {boolean} True when one differs.
   */
  function moreDiffers(items, cx) {
    var base = cx.INITIAL || cx.S, i, it, v, d, sub, probe, shown;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (cx.evalCtx && !PConf.showWhen.isVisible(it, cx.evalCtx)) { continue; }
      // A nav row stores nothing itself: the values behind it are its dialog's, so a
      // customised one there keeps the row in view too (one level deep).
      if (it.type === 'sheet' && it.sheetId && cx.schema && !cx.moreNested) {
        sub = findSheetSection(cx.schema, it.sheetId);
        if (sub && moreDiffers(sub.items || [], Object.assign({}, cx, { moreNested: true }))) { return true; }
        continue;
      }
      if (!it.messageKey) { continue; }
      if (it.uiOnly) {
        // A page-only toggle counts against its own default (e.g. Separate hours, on as
        // the page opens when the night features keep different hours).
        if (typeof it.defaultValue !== 'undefined' && typeof base[it.messageKey] !== 'undefined'
            && base[it.messageKey] !== it.defaultValue) { return true; }
        continue;
      }
      v = base[it.messageKey];
      if (typeof v === 'undefined') { continue; }
      d = (cx.MORE_BASE && Object.prototype.hasOwnProperty.call(cx.MORE_BASE, it.messageKey))
        ? cx.MORE_BASE[it.messageKey] : storedDefault(it, cx.ENV);
      if (typeof d === 'undefined') { continue; }
      if (d === '' && it.displayFrom && typeof v === 'string') {
        probe = Object.assign({}, base);
        probe[it.messageKey] = '';
        shown = resolveDisplayValue(it, probe, cx.ENV);
        if (typeof shown === 'string' && shown.toUpperCase() === v.toUpperCase()) { continue; }
      }
      if (typeof v === 'string' && typeof d === 'string') {
        if (v.toUpperCase() !== d.toUpperCase()) { return true; }
      } else if (v !== d) { return true; }
    }
    return false;
  }

  /**
   * Whether an item waits behind its card's More options: `more: true`, or a `more` that is a
   * condition (the showWhen shape) holding now, for an item that folds away only sometimes (Add
   * values' list of values while the plugin offers presets).
   * @param {Object} it Schema item.
   * @param {Object} cx Render context (evalCtx).
   * @returns {boolean}
   */
  function isMoreItem(it, cx) {
    if (!it.more) { return false; }
    return it.more === true || PConf.showWhen.evaluate(it.more, cx.evalCtx);
  }

  /**
   * A section split into its cards: the items up to the first visible subheader form the
   * first card (titled by the section, unless `untitled` — a dialog's title sits in its
   * header), and every visible subheader opens a card of its own, its text the card's
   * title, its intro the card's info text, its labelAction and hosted switch in the
   * card's header. Inside every card, the items flagged `more: true` render after a
   * "More options · N more" row that opens them; the card opens with them already out
   * when one of them holds a customised value (moreDiffers). The section's block closes
   * its last card. Empty cards drop out. A tab's section marks its first card with its id
   * (data-sec), which a link to the section finds (section-links.js revealSection).
   * @param {Object} sec The section.
   * @param {Object} cx Render context (infoOpen / moreOpen are the page's UI-only maps).
   * @param {string} secKey A key for the section unique on the page (cards and their
   *   More rows are remembered under it).
   * @param {boolean} [untitled] Leave the first card's title (and intro) to the caller.
   * @returns {Object[]} The cards: {html, isEmpty}.
   */
  function buildCards(sec, cx, secKey, untitled) {
    if (sec.showWhen && !PConf.showWhen.isVisible(sec, cx.evalCtx)) { return []; }
    var hosted = hostedToggleKeys(sec, cx);
    // A dialog's cards (untitled) are no link's target.
    var mark = untitled ? '' : secMark([sec.id]);
    var groups = [{ head: null, items: [] }], i, it;
    for (i = 0; i < sec.items.length; i++) {
      it = sec.items[i];
      if (it.type === 'subheader') {
        if (PConf.showWhen.isVisible(it, cx.evalCtx)) { groups.push({ head: it, items: [] }); }
        continue;
      }
      groups[groups.length - 1].items.push(it);
    }
    var cards = [], gi, g, main, more, dels, mainR, moreR, cardId, head, introId, introOpen, intro;
    var infoOpen = cx.infoOpen || {}, moreOpen = cx.moreOpen || {};
    for (gi = 0; gi < groups.length; gi++) {
      g = groups[gi];
      main = []; more = []; dels = [];
      // A Delete (a button with style 'delete': a status bar's Delete status bar, Graphs' Delete) is
      // drawn under its card, outside it, as the screen editor's Delete screen is: the last
      // thing under what it deletes (ui.js deleteButton). It goes with its card.
      for (i = 0; i < g.items.length; i++) {
        it = g.items[i];
        if (it.type === 'button' && it.style === 'delete') { dels.push(it); continue; }
        (isMoreItem(it, cx) ? more : main).push(it);
      }
      cardId = secKey + '/' + gi;
      mainR = renderItemRun(main, cx, hosted);
      var blockHtml = gi === groups.length - 1 ? renderBlock(sec.block, cx.S, cx.ENV, cx.USERDATA) : '';
      moreR = more.length ? renderItemRun(more, cx, hosted) : { html: '', controlCount: 0, staticCount: 0 };
      var moreCount = moreR.controlCount + moreR.staticCount;
      // The card's header: the section's own for the first card, the subheader's after.
      if (g.head) {
        head = { title: g.head.text || '', intro: g.head.intro || '', labelAction: g.head.labelAction || null,
          toggle: subheaderToggleHtml(g.head, sec, cx) };
      } else {
        head = { title: untitled ? '' : sectionTitle(sec, cx),
          intro: untitled ? '' : (sec.intro || ''), labelAction: untitled ? null : (sec.labelAction || null),
          toggle: '' };
      }
      var hasRows = mainR.controlCount + mainR.staticCount + moreCount > 0 || blockHtml !== '';
      // A card with no row to show drops out — its title and its '?' would say nothing on
      // their own. Two stay: an untitled card whose intro IS its content, and one whose
      // header hosts a master switch (a goal's Goals card with every row gated off).
      var keeps = (!head.title && head.intro && gi === 0) || Boolean(g.head && g.head.toggleKey && head.toggle);
      if (!hasRows && !keeps) { cards.push({ html: '', isEmpty: true }); continue; }
      // The card's intro is info text: in view, unless the page's '?' buttons are on and
      // the card has a title to hang one on — then behind the header's '?'.
      introId = cx.infoIcons && head.intro && head.title ? 'c:' + cardId : null;
      introOpen = Boolean(introId && infoOpen[introId]);
      intro = head.intro && (!introId || introOpen) ? '<div class="intro">' + head.intro + '</div>' : '';
      var isCollapsible = gi === 0 && Boolean(sec.collapsible) && !untitled;
      var isOpen = isCollapsible ? !(cx.collapsed || {})[sec.id] : true;
      // The section's note (noteFrom) rides its own card's header; its info text shows at the
      // top of the card while its '?' is on.
      var note = !g.head && !untitled && !isCollapsible ? sectionNote(sec, cx) : null;
      if (note) {
        note.id = 'n:' + cardId;
        note.open = Boolean(note.info && infoOpen[note.id]);
        if (note.open) { intro += '<div class="intro">' + note.info + '</div>'; }
      }
      var hdr = cardHeaderHtml({ title: head.title, secId: sec.id, collapsible: isCollapsible, open: isOpen,
        introId: introId, introOpen: introOpen, labelAction: head.labelAction, note: note,
        toggle: head.toggle, titleFrom: sec.titleFrom, titleBy: Boolean(sec.titleBy && !g.head && !untitled) }, cx);
      var body = intro + mainR.html + blockHtml;
      if (moreCount) {
        // The card's moreOpenWhen (its subheader's, or for the first card its section's) says
        // whether it opens with them out, in place of moreDiffers: a fold whose rows start on
        // picks of their own (a Plugin value slot's Supported values). Its moreKey names a
        // setting the fold is kept by, so it starts anew for each value the setting takes (Add
        // values' Values card, for each plugin).
        var openWhen = g.head ? g.head.moreOpenWhen : sec.moreOpenWhen;
        var moreKey = g.head ? g.head.moreKey : sec.moreKey;
        var keptBy = moreKey && cx.S[moreKey] != null ? String(cx.S[moreKey]) : '';
        var mId = cardId + '#more' + (moreKey ? '=' + encodeURIComponent(keptBy) : '');
        if (typeof moreOpen[mId] === 'undefined') {
          moreOpen[mId] = openWhen ? PConf.showWhen.evaluate(openWhen, cx.evalCtx) : moreDiffers(more, cx);
        }
        var mOpen = Boolean(moreOpen[mId]);
        body += (mOpen ? moreR.html : '') + '<button type="button" class="row more-row" data-more="' + esc(mId)
          + '" aria-expanded="' + (mOpen ? 'true' : 'false') + '"><span class="more-lbl">'
          + (mOpen ? 'Fewer options' : 'More options') + '</span>'
          + (mOpen ? '' : '<span class="more-n">' + moreCount + ' more</span>') + '</button>';
      }
      // A note's look ('info' or 'error', shell.html .card.info / .card.error): a subheader's
      // style for its card, the section's (sectionStyle) for its first card, the one card
      // without a subheader.
      var look = cardLook(g.head ? g.head.style : sectionStyle(sec, cx));
      cards.push({ isEmpty: false, html: '<div class="card' + (hdr ? '' : ' nohdr')
        + (look ? ' ' + look : '') + '"' + mark + '>' + hdr
        + (isOpen ? '<div>' + body + '</div>' : '') + '</div>'
        + dels.map(function (d) { return renderItem(d, null, cx, false).html; }).join('') });
      mark = '';
    }
    return cards;
  }

  /**
   * The mark on a tab's card that names the sections it shows (data-sec: their ids, apart by
   * spaces, as a card of several sections, a groupCard, holds them), which a link to one of them
   * finds by [data-sec~="<id>"] (section-links.js revealSection).
   * @param {string[]} ids The ids.
   * @returns {string} The attribute.
   */
  function secMark(ids) {
    return ' data-sec="' + esc(ids.join(' ')) + '"';
  }

  /**
   * The master switch a subheader hosts (toggleKey), for the card header it becomes —
   * renderSubheader's switch logic: a gated-off toggle leaves the header bare.
   * @param {Object} item The subheader item.
   * @param {Object} sec Its section (searched for the toggle).
   * @param {Object} cx Render context.
   * @returns {string} Switch HTML, or ''.
   */
  function subheaderToggleHtml(item, sec, cx) {
    if (!item.toggleKey) { return ''; }
    var i, it = null;
    for (i = 0; i < (sec.items || []).length; i++) {
      if (sec.items[i].messageKey === item.toggleKey && sec.items[i].type === 'toggle') { it = sec.items[i]; }
    }
    if (!it || !PConf.showWhen.isVisible(it, cx.evalCtx)) { return ''; }
    return renderToggle(it, cx.S[it.messageKey], String(it.label || 'Enable'),
      isMuted(it, cx.evalCtx));
  }

  /**
   * Render one of a tab's sections as its card(s) (buildCards).
   * @param {Object} sec The schema section.
   * @param {Object} cx Render context.
   * @param {Object} tab Its tab: its cards and their More options are remembered under the tab's
   *   id and the section's.
   * @returns {string} Card HTML, or '' when every card is empty.
   */
  function renderSection(sec, cx, tab) {
    // sec.bare: the section's block as it comes, with no card, title or row around it, in a plain
    // box that names the section for a link; nothing where it draws nothing (the presets' switcher
    // over the Watchface tab's pinned watch).
    if (sec.bare) {
      var html = sec.showWhen && !PConf.showWhen.isVisible(sec, cx.evalCtx) ? '' : drawnBlock(sec.block, cx);
      return html ? '<div' + secMark([sec.id]) + '>' + html + '</div>' : '';
    }
    return buildCards(sec, cx, tab.id + ':' + sec.id).map(function (c) { return c.html; }).join('');
  }

  // Render a run of consecutive sections that share a groupCard id as ONE card: each
  // section's title becomes an in-card sub-header (.subhdr) instead of its own card header,
  // and their intros/items stack inside a single card. An empty sub-section (all items
  // gated off — e.g. a disabled feature) drops out entirely, sub-header and all, via the
  // same emptiness rule renderSection uses, so the group collapses cleanly. '' if all empty.
  // The card names the sections it shows (secMark).
  function renderSectionGroup(sections, cx) {
    var inner = '', ids = [], i, sec, built;
    for (i = 0; i < sections.length; i++) {
      sec = sections[i];
      built = buildSectionBody(sec, cx);
      if (built.isEmpty) { continue; }
      ids.push(sec.id);
      if (sec.title) { inner += '<div class="subhdr">' + esc(sec.title) + '</div>'; }
      inner += built.body;
    }
    return inner ? '<div class="card nohdr"' + secMark(ids) + '>' + inner + '</div>' : '';
  }

  /**
   * Seed the collapsed-state map so collapsible sections start collapsed by default.
   * The toggle handler flips entries (true->open->true), so seeding true means the
   * first click expands.
   *
   * @param {Object} schema Config schema.
   * @returns {Object} Map of section id -> true for collapsible sections.
   */
  function initialCollapsed(schema) {
    var map = {}, ti, si, sec, tabs = schema.tabs || [];
    for (ti = 0; ti < tabs.length; ti++) {
      for (si = 0; si < tabs[ti].sections.length; si++) {
        sec = tabs[ti].sections[si];
        if (sec.collapsible) { map[sec.id] = true; }
      }
    }
    return map;
  }

  /**
   * Render the tab-bar buttons, marking the active tab with the on class. A tab holding
   * a row that needs attention (findAttention), or one a page module marks
   * (PConf.hooks.onTabDots), carries a small dot after its label (.tab-dot, aria-hidden) and
   * the attention's note, else the mark's, in its aria-label.
   *
   * @param {Object} schema Config schema (schema.tabs).
   * @param {string} activeTab Active tab id.
   * @param {Object} [cx] Render context; when given, tabs whose showWhen resolves
   *   false against cx.evalCtx are skipped and attention dots are drawn.
   * @returns {string} Tab-bar buttons HTML.
   */
  /**
   * A tab's label in the bar: with a `short` one, both, the CSS showing the short label
   * on a phone too narrow for the whole one (a screen reader hears the one shown).
   * @param {Object} tab Schema tab.
   * @returns {string} HTML.
   */
  function tabLabelHtml(tab) {
    if (!tab.short) { return esc(tab.label); }
    return '<span class="tab-full">' + esc(tab.label) + '</span><span class="tab-short">' + esc(tab.short) + '</span>';
  }

  function renderTabBar(schema, activeTab, cx) {
    var h = '', i, tab, att, note, aria, svg, dot;
    // The tabs a page module marks (PConf.hooks.onTabDots), beside the attention rows'.
    var marks = cx ? PConf.hooks.runTabDots({ S: cx.S, env: cx.ENV, tabOf: function (place) {
      return tabOfPlace(schema, place);
    } }) : {};
    for (i = 0; i < schema.tabs.length; i++) {
      tab = schema.tabs[i];
      if (cx && !PConf.showWhen.isVisible(tab, cx.evalCtx)) { continue; }
      att = cx ? findAttention(schema, cx, tab.id) : null;
      note = (att && att.attention.note)
        || (Object.prototype.hasOwnProperty.call(marks, tab.id) ? marks[tab.id] : null);
      aria = note ? ' aria-label="' + esc(String(tab.label) + ' (' + String(note) + ')') + '"' : '';
      // The tab's glyph (tab.icon, a registered icon id) over its label; the attention dot
      // rides the glyph's corner, or follows the label of a tab without one.
      svg = tab.icon ? PConf.icons.get(tab.icon) : '';
      dot = att || note ? '<span class="tab-dot' + (svg ? '' : ' solo') + '" aria-hidden="true"></span>' : '';
      h += '<button class="tab' + (activeTab === tab.id ? ' on' : '') + '" data-tab="' + esc(tab.id) + '" type="button"'
        + (activeTab === tab.id ? ' aria-current="page"' : '') + aria + '>'
        + (svg ? '<span class="tab-ico" aria-hidden="true">' + svg + dot + '</span>' : '')
        + '<span class="tab-lbl">' + tabLabelHtml(tab) + (svg ? '' : dot) + '</span></button>';
    }
    return h;
  }

  /**
   * Build the full scroll-body HTML for the active tab (all its section cards
   * plus the version footer).
   *
   * @param {Object} schema Config schema.
   * @param {string} activeTab Active tab id.
   * @param {Object} cx Render context { S, ENV, USERDATA, openColor, openSelect,
   *   selectQuery, collapsed, evalCtx }.
   * @returns {string} Scroll-body HTML.
   */
  function renderBody(schema, activeTab, cx) {
    var h = '', ti, si;
    for (ti = 0; ti < schema.tabs.length; ti++) {
      var t = schema.tabs[ti];
      if (cx && !PConf.showWhen.isVisible(t, cx.evalCtx)) { continue; }
      if (t.id !== activeTab) { continue; }
      // A tab's section has an id, unique on the page: its cards are kept and found by it (its
      // fold, its More options, a link to it: section-links.js), so one without is a mistake in
      // the schema, not a card to draw.
      t.sections.forEach(function (sec) {
        if (!sec.sheetOnly && !sec.id) { throw new Error('A section of the ' + t.id + ' tab has no id'); }
      });
      // The tab's panes (tab.panes: a segmented switcher at the top, e.g. Forecast · Rain
      // radar · Health) and its pinned preview (tab.pinBlock, or the active pane's
      // pinBlock): the switcher scrolls away, the preview stays in view while the cards
      // scroll under it. A section with a `pane` renders only in that pane.
      // tab.pinThrough (a section id) ends that stretch: the header and the sections up to
      // and including that one share a .pin-scope box, and a sticky element never leaves its
      // parent, so past that section the header scrolls away with the page.
      // A section with beforePin renders into `lead` instead: above all of that, first in
      // the tab, scrolling away with the page (the Watchface tab's feature tips, then its
      // presets' switcher, a bare section, over the pinned watch).
      var pane = activePaneOf(t, cx);
      var scoped = Boolean(t.pinThrough), passedPin = false;
      var lead = '', pin = renderPin(t, pane, cx), body = '';
      for (si = 0; si < t.sections.length; si++) {
        var sec = t.sections[si];
        if (scoped && passedPin) {
          body += '</div>';
          scoped = false;
        }
        // Set before the skips below: a hidden or other-pane pinThrough still ends the stretch.
        if (scoped && sec.id === t.pinThrough) { passedPin = true; }
        // A sheetOnly section renders only inside the edit-sheet dialog (renderEditModal);
        // its items still hydrate/serialize like any other, they just have no card.
        if (sec.sheetOnly) { continue; }
        if (sec.pane && pane && sec.pane !== pane.id) { continue; }
        if (sec.beforePin) {
          lead += renderSection(sec, cx, t);
          continue;
        }
        // Consecutive sections sharing a groupCard id render into one card (titles become
        // in-card sub-headers); everything else stays a card of its own.
        if (sec.groupCard) {
          var group = [sec];
          while (si + 1 < t.sections.length && t.sections[si + 1].groupCard === sec.groupCard) {
            group.push(t.sections[si + 1]); si++;
            if (scoped && t.sections[si].id === t.pinThrough) { passedPin = true; }
          }
          body += renderSectionGroup(group, cx);
        } else {
          body += renderSection(sec, cx, t);
        }
      }
      if (scoped) { body += '</div>'; }
      h += lead + (t.pinThrough ? '<div class="pin-scope">' : '') + pin + body;
    }
    return h + '<div class="version">' + (schema.versionLabel || '') + '</div>';
  }

  /**
   * The pane a tab shows now: the one the page's UI-only map (cx.activePane) remembers for
   * it while that pane is shown, else the tab's first shown pane. null for a tab without
   * panes. Writes the answer back, so the switcher and the body agree.
   * @param {Object} tab Schema tab (panes: [{id, label, showWhen?, pinBlock?}]).
   * @param {Object} cx Render context.
   * @returns {?Object} The active pane.
   */
  function activePaneOf(tab, cx) {
    if (!tab.panes || !tab.panes.length) { return null; }
    var shown = tab.panes.filter(function (p) { return !cx || PConf.showWhen.isVisible(p, cx.evalCtx); });
    if (!shown.length) { return null; }
    var map = (cx && cx.activePane) || {}, want = map[tab.id], i;
    for (i = 0; i < shown.length; i++) { if (shown[i].id === want) { return shown[i]; } }
    map[tab.id] = shown[0].id;
    return shown[0];
  }

  /**
   * The class list of a pinned header (a tab's or a dialog's). It stays in view while the
   * cards scroll under it, except while a colour palette is open (cx.openColor): the open
   * 64-swatch grid is taller than what a sticky preview leaves of a narrow phone's screen,
   * so the header lets go (.loose) and scrolls away with the page until the palette closes.
   * @param {Object} cx Render context.
   * @param {string} [extra] Another class ('dlg-pin').
   * @returns {string} The class attribute's value.
   */
  function pinClass(cx, extra) {
    return 'pin' + (extra ? ' ' + extra : '') + (cx && cx.openColor ? ' loose' : '');
  }

  /**
   * A tab's header: its pane switcher (more than one shown pane), which scrolls with the
   * page, then the sticky pinned preview block (the active pane's pinBlock, else the tab's).
   * '' when it has none.
   * @param {Object} tab Schema tab.
   * @param {?Object} pane The active pane (activePaneOf).
   * @param {Object} cx Render context.
   * @returns {string} The header HTML.
   */
  function renderPin(tab, pane, cx) {
    var seg = '', shown = [], i;
    if (tab.panes) {
      shown = tab.panes.filter(function (p) { return !cx || PConf.showWhen.isVisible(p, cx.evalCtx); });
    }
    if (shown.length > 1) {
      seg = '<div class="seg pane-seg" role="tablist">';
      for (i = 0; i < shown.length; i++) {
        seg += '<button type="button" role="tab" class="' + (pane && pane.id === shown[i].id ? 'on' : '')
          + '" aria-selected="' + (pane && pane.id === shown[i].id ? 'true' : 'false') + '" data-pane="'
          + esc(tab.id + ':' + shown[i].id) + '">' + esc(shown[i].label) + '</button>';
      }
      seg += '</div>';
    }
    var block = drawnBlock((pane && pane.pinBlock) || tab.pinBlock, cx);
    // The pane switcher rides above the pinned header, not in it, so it scrolls away and the
    // pinned preview alone keeps the top of the screen (owner, 2026-10-04).
    // tab.pinBare: the block draws its own cards (the Watchface tab's watch, one card per view),
    // so the pin gives it no card of its own.
    return seg + (block ? '<div class="' + pinClass(cx) + '"><div class="pin-blk' + (tab.pinBare ? ' bare' : '') + '">'
      + block + '</div></div>' : '');
  }


  /**
   * Page entry point (browser only): hydrate state from the injected schema/config,
   * wire the DOM event handlers, run the heals and the onLoad hooks, and render. Never called from the
   * Node tests, which exercise the pure helpers above.
   *
   * @returns {void}
   */
  // Fraction of the peek row left visible below the fold. A bit over half: enough of the last
  // item shows to read it, while the clipped remainder still advertises "there's more — scroll".
  var PEEK_ROW_FRACTION = 0.66;
  // The capped bottom edge already reads as a peek when at least this much of the fold row
  // shows (readable) ...
  var MIN_PEEK_PX = 20;
  // ... AND at least this much of it is clipped (visibly cut off, so it advertises the scroll).
  var MIN_CLIP_PX = 12;
  // Plain select is content-sized up to the 80dvh cap. When the option list overflows, the
  // last visible row can land flush (or as a too-thin sliver) against the sheet's bottom edge,
  // so nothing meaningful peeks out and the sheet reads as un-scrollable. Find the row the
  // capped edge lands in (the fold row): when the natural edge already shows a readable,
  // clearly-clipped slice of it, the full capped height IS the peek — leave it alone. This
  // matters for the edit sheets, whose "rows" can be whole stacked radio groups hundreds of
  // px tall (the Date-format sheet): the old always-align-to-PEEK_ROW_FRACTION rule cut back
  // to a fraction of such a row and collapsed the sheet far below its cap. Only when the edge
  // lands flush on a boundary (or leaves a sliver) pull back: clip a nearly-complete fold row
  // by MIN_CLIP_PX, or cut the classic row fraction when only a sliver shows. Idempotent:
  // resets its own clamp and re-measures the clean 80dvh-capped height each call, so it's
  // safe to run repeatedly (see scheduleSelectPeek in boot). A full-screen dialog (.edit) has
  // no cap to peek under. Top-level (not inside boot) so the test harness can drive it
  // against a stub dialog (select-peek.test.js).
  function fitSelectPeek(dlg) {
    if (!dlg.open || dlg.classList.contains('search') || dlg.classList.contains('edit')) { return; }
    var list = dlg.querySelector('.ssel-list');
    if (!list) { return; }
    list.style.maxHeight = '';                  // reset → measure the clean, capped height
    var H = list.clientHeight;
    // Bail until the dialog is actually laid out under its cap. On a mobile webview clientHeight
    // reads a pre-layout value right after showModal() (the whole content height, not yet capped),
    // so scrollHeight <= H and we'd wrongly no-op — scheduleSelectPeek re-runs us once layout
    // settles (rAF + the sheet-up animationend), when H is the real capped height and overflows.
    if (!H || list.scrollHeight <= H + 1) { return; }
    // Walk to the fold row — the row the capped bottom edge lands inside.
    var rows = list.children, top = 0, i, h = 0, prevH = 0;
    for (i = 0; i < rows.length; i++) {
      h = rows[i].offsetHeight;
      if (top + h > H) { break; }
      prevH = h;
      top += h;
    }
    if (i >= rows.length) { return; }           // content ends at the cap — nothing to peek
    var shown = H - top;                        // slice of the fold row visible un-clamped
    if (shown >= MIN_PEEK_PX && h - shown >= MIN_CLIP_PX) { return; }   // natural peek already
    var target;
    if (shown >= MIN_PEEK_PX) {
      // The fold row is nearly complete — clip it by MIN_CLIP_PX instead of collapsing
      // to its row fraction (that is the giant-row trap the fold-walk exists to avoid).
      target = top + h - MIN_CLIP_PX;
    } else {
      // Flush boundary or an unreadable sliver — the classic cut: PEEK_ROW_FRACTION of
      // the fold row, or of the row above when the fold row's fraction doesn't fit.
      target = top + h * PEEK_ROW_FRACTION;
      if (target > H && prevH) { target = (top - prevH) + prevH * PEEK_ROW_FRACTION; }
    }
    if (target > H || target < 24) { return; }
    list.style.maxHeight = Math.round(target) + 'px';
  }

  /**
   * The tab the page opens on. Tab ORDER is the bar's business; which tab
   * greets the user is a setting, so a tab may claim the opening slot with
   * an `openWhen` predicate over the stored values, and one tab may declare
   * itself the standing default. Neither given, the first tab opens.
   * @param {Object} schema Config schema (schema.tabs).
   * @param {Object} values Hydrated setting values, keyed by messageKey.
   * @returns {string} The id of the tab to open.
   */
  function initialTab(schema, values) {
    var tabs = (schema && schema.tabs) || [], i;
    for (i = 0; i < tabs.length; i += 1) {
      if (tabs[i].openWhen && PConf.showWhen.evaluate(tabs[i].openWhen, values)) { return tabs[i].id; }
    }
    for (i = 0; i < tabs.length; i += 1) {
      if (tabs[i].openDefault) { return tabs[i].id; }
    }
    return tabs.length ? tabs[0].id : '';
  }

  function boot() {
    var SCHEMA = INJECTED_SCHEMA, ENV = INJECTED_ENV || { color: true, platform: '', health: true };
    var USERDATA = INJECTED_USERDATA || {}, RETURN_TO = INJECTED_RETURN || 'pebblejs://close#';
    var S = hydrate(SCHEMA, INJECTED_CFG, ENV), INITIAL = Object.assign({}, S);
    // What More options measures "customised" against (moreDiffers), once per page.
    var MORE_BASE = moreBaseline(SCHEMA, INITIAL, ENV);
    var activeTab = initialTab(SCHEMA, S);
    // The tab the page opened on: the phone's Back on another goes back to it (baseBack).
    var startTab = activeTab;
    // The one sheet open in the shared <dialog id="modal">, or null. An opener sets it
    // whole, so two sheets can never be open at once:
    // - {kind: 'select', key, close}: a select/searchSelect's options (key: its messageKey).
    // - {kind: 'date', key}: a date's wheels.
    // - {kind: 'edit', key, close}: a sheetOnly section (key: its sheetId). Its nested dialogs
    //   share its close record, so it holds however the stack closes.
    // close (optional): {onClose, focusTo} — onClose runs after any close; focusTo is where the
    //   focus goes then: absent, the trigger that opened the sheet (closeModal); null, nowhere
    //   (the wizard's trigger lives in its overlay, the screen editor keeps its own); a
    //   selector, the page's own trigger (a graph's row, New graph). ctx.openSheet and
    //   ctx.openDialog set it.
    // - {kind: 'confirm', confirm}: the Save button's dialog while a row needs attention
    //   (requestSave; confirm: {title, body, actionLabel, confirmLabel, tab, sheet}), Revert's,
    //   and the phone's Back's with changes not saved (askFirst).
    var sheet = null;
    // The messageKey of the one control opened in a dialog, or null: a colour's palette
    // (in place, in the tab body or in the open dialog) or a `select`'s option list (in the
    // sheet over the dialog, renderPickSheet). Opening one closes the other. No key is both
    // a colour and a select, so the key alone says which (expandedIsPalette).
    var expanded = null;
    var selectQuery = '', collapsed = initialCollapsed(SCHEMA);
    // UI-only page state, never saved: which '?' info texts are out (infoOpen, by
    // infoIdOf / card id), which cards show their More options (moreOpen; a card seeds
    // its own entry on first render, open when a hidden row was customised), and which
    // pane a tab with panes shows (activePane, by tab id).
    var infoOpen = {}, moreOpen = {}, activePane = {};
    // The open full-screen dialogs, root first: [{id, kicker, snap?, scrollTop?}]. The
    // root (opened from a tab) carries a snapshot of the settings taken as it opened, so
    // its × puts every value back as it was — nested dialogs included; a nested one (opened
    // from inside a dialog) only steps back (‹) or keeps (Done). openEdit is always the
    // top frame's id, the one on screen.
    var editStack = [];
    // render()'s scroll memory across dialogs: the dialog rendered last, and the offset to
    // land the next one on (0 for a dialog just opened, the parent's for a step back).
    var lastShownEdit = null, nextEditScroll = 0;
    // The date whose sheet over a dialog was shown last render (syncDialog), so its wheels
    // re-centre once more only as a sheet rises.
    var shownPickDate = null;
    // The dialog whose title is a name field right now (sec.rename), null for none: a pencil
    // tap or ctx.openDialog's rename sets it, OK, Enter, Escape, leaving the field or the
    // dialog going clear it.
    var renaming = null;
    // A list one option handed on to (its meta.next): {key: the list it opened, back: where
    // focus went back to from the list it was picked in (backTo)}, null for none. Focus goes
    // back there when the list closes without a pick, the list's own trigger being a row the
    // pick may not have made yet; it counts only while that list is the one expanded.
    var handedFrom = null;
    // Recover a schema item by messageKey so the input handler can re-filter its options in place.
    function findItem(key) { var f = null; eachItem(SCHEMA, function (it) { if (it.messageKey === key) { f = it; } }); return f; }
    /**
     * A key's schema default in the SAME shape hydrate() stores it (env-aware
     * defaultFrom resolution; number color defaults as '#RRGGBB'). Handed to
     * [data-action] handlers so a reset can land on what a fresh install actually
     * resolves instead of hand-mirroring schema defaults — mirrored literals
     * drift when the schema changes.
     * @param {string} key Schema item messageKey.
     * @returns {*} The stored-shape default, or undefined for a key with no schema item.
     */
    function defaultAsStored(key) {
      var item = findItem(key);
      return item ? storedDefault(item, ENV) : undefined;
    }
    /**
     * Whether the open sheet is of a kind.
     * @param {string} kind 'select' | 'date' | 'edit' | 'confirm'.
     * @returns {boolean} True when a sheet of that kind is open.
     */
    function sheetIs(kind) { return Boolean(sheet && sheet.kind === kind); }
    /**
     * The open sheet's key when it is of a kind: what the renderers read as cx.openSelect,
     * cx.openDate and cx.openEdit.
     * @param {string} kind 'select' | 'date' | 'edit'.
     * @returns {?string} The key, or null when no sheet of that kind is open.
     */
    function openKey(kind) { return sheetIs(kind) ? sheet.key : null; }
    /**
     * The type of the expanded control: 'color' for a palette, 'select' for an option list,
     * 'date' for a dialog's date wheels (renderPickSheet).
     * @returns {?string} Its schema type, or null when nothing is expanded.
     */
    function expandedType() {
      var item = expanded ? findItem(expanded) : null;
      return item ? item.type : null;
    }
    /**
     * Whether the expanded control is a colour's palette rather than a select's option list.
     * @returns {boolean} True for a palette; false for a list or when nothing is expanded.
     */
    function expandedIsPalette() { return expandedType() === 'color'; }
    /**
     * The trigger of the expanded control: the palette's swatch, the select's button or the
     * date's row.
     * @returns {string} Its selector (call only while something is expanded).
     */
    function expandedTrigger() {
      var attr = { color: 'data-color', date: 'data-date' }[expandedType()] || 'data-select';
      return '[' + attr + '="' + expanded + '"]';
    }
    /**
     * Where focus goes when the expanded control closes: its trigger, else where it would go
     * from the list that handed it on (handedFrom).
     * @returns {Array<string>} Selectors, most wanted first (call only while something is
     *   expanded).
     */
    function backTo() {
      return [expandedTrigger()].concat(handedFrom && handedFrom.key === expanded ? handedFrom.back : []);
    }
    /**
     * The date whose wheels are open: a tab's date sheet, or a dialog's date sheet over it
     * (the dialog's expanded control, renderPickSheet).
     * @returns {?string} Its messageKey, or null.
     */
    function openDateKey() {
      if (sheetIs('date')) { return sheet.key; }
      return sheetIs('edit') && expandedType() === 'date' ? expanded : null;
    }
    // The date wheel-settle machinery lives with the picker (createDateWiring);
    // the engine hands it the live accessors and calls in through this instance.
    var dateWiring = datePicker.createDateWiring({
      S: S,
      getOpenDateKey: openDateKey,
      render: render
    });
    // Same shape for the slider's drag machinery (createRangeWiring); the
    // swipe-dismiss below reads isDragging() so a sheet drag never hijacks a
    // thumb drag.
    var rangeWiring = rangeControl.createRangeWiring({
      S: S,
      ENV: ENV,
      // Two sliders may share a key under mutually exclusive gates (the Battery warn
      // level's 5 % and 10 % rows): a drag reads the one on screen, its min and step.
      findItem: function (key) { return findShownItem(SCHEMA, key, evalCtx()); },
      resolveRangeItem: resolveRangeItem,
      render: render,
      repaintHints: repaintDerivedHints
    });
    // On open, focus the search box (searchSelect) or the selected/first option (select).
    function focusModal() {
      var modal = document.getElementById('modal');
      var el = modal.querySelector('[data-select-search]')
        || modal.querySelector('.ssel-opt.on') || modal.querySelector('.ssel-opt');
      if (el) { el.focus(); }
    }
    // Open/close the native <dialog> to match the shared sheet state.
    // showModal()/close() fire only on the state edges (calling showModal() on an already-open
    // dialog throws), and no-op in the pure-render test harness, which shims a plain #modal.
    function syncDialog() {
      var dlg = document.getElementById('modal');
      if (!dlg || !dlg.showModal) { return; }
      var opening = Boolean(sheet && !dlg.open);
      if (sheet) {
        // The full-screen look is set BEFORE showModal, so a dialog opens as one (its own
        // animation) rather than sliding up as a bottom sheet for a frame.
        var editShown = sheetIs('edit');
        if (editShown) { dlg.classList.add('edit'); } else { dlg.classList.remove('edit'); }
        if (opening) { dlg.showModal(); }
        var ttl = dlg.querySelector('.ssel-modal-ttl');
        if (ttl && ttl.id) { dlg.setAttribute('aria-labelledby', ttl.id); }
        // A date in a dialog (renderPickSheet): its wheels centre on the date as a tab's date
        // sheet's do, and once more as their sheet finishes rising.
        var pickDate = sheetIs('date') ? null : openDateKey();
        if (pickDate) { dateWiring.scheduleAlign(dlg, pickDate !== shownPickDate); }
        shownPickDate = pickDate;
        if (sheetIs('date')) {
          dlg.classList.remove('search');
          dlg.classList.add('date');
          dateWiring.scheduleAlign(dlg, opening);
        } else {
          dlg.classList.remove('date');
          // searchSelect filters as you type; pin a fixed height so a shrinking list can't
          // resize the sheet and make it jump. Plain select stays content-sized — as does
          // the edit sheet, which shares the same peek clamp when its rows overflow.
          // The peek runs on EVERY render pass, not just the open edge: interacting inside
          // an edit sheet re-renders it (innerHTML rebuild), which discards the previous
          // inline clamp — gated on `opening`, the first tap on any control visibly grew
          // the sheet to the raw cap. Idempotent, so the repeat runs are free.
          if (dlg.querySelector('[data-select-search]')) {
            dlg.classList.add('search');
          } else {
            dlg.classList.remove('search');
            scheduleSelectPeek(dlg, opening);
          }
        }
      } else if (dlg.open) {
        dlg.classList.remove('search');
        dlg.classList.remove('date');
        dlg.classList.remove('edit');
        dlg.style.bottom = '';
        dlg.style.maxHeight = '';
        dlg.style.transform = '';
        dlg.style.transition = '';
        dlg.close();
      }
    }
    // searchSelect summons the on-screen keyboard, which overlays the bottom-anchored sheet.
    // While an input in the sheet is focused and the visual viewport has shrunk (keyboard up),
    // lift the sheet to sit just above the keyboard and let it grow past the 80dvh cap into the
    // freed space; otherwise clear the overrides and fall back to the CSS cap. On iOS the
    // keyboard overlays the layout viewport (bottom:0/dvh stay behind it), so window.innerHeight
    // stays full while visualViewport.height shrinks — their difference is the keyboard height.
    // No-op unless window.visualViewport exists (modern phone webview only; never runs on watch).
    function fitToKeyboard() {
      var dlg = document.getElementById('modal');
      if (!dlg || !dlg.open) { return; }
      var vv = window.visualViewport, ae = document.activeElement;
      var typing = Boolean(vv && ae && ae.tagName === 'INPUT' && dlg.contains(ae));
      // Gate on focus, not on a keyboard-height threshold: while the search stays focused the
      // keyboard is up, so keep the sheet lifted even if a transient viewport reading (momentum
      // rubber-band) would otherwise look like the keyboard closed. Tearing down mid-scroll is
      // what unpinned the header and dropped the spacer.
      if (typing) {
        var kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        dlg.style.bottom = kb + 'px';
        dlg.style.maxHeight = (vv.height - 12) + 'px';
      } else {
        dlg.style.bottom = '';
        dlg.style.maxHeight = '';
      }
    }
    // Run fitSelectPeek now and again after the sheet's open layout settles. The synchronous call
    // covers desktop/no-animation; the double-rAF and sheet-up animationend cover mobile webviews
    // that lay the capped dialog out a frame (or the animation) late. All runs are idempotent.
    // `opening` gates the animationend hook: re-render calls (every render while a sheet stays
    // open — the innerHTML rebuild drops the previous inline clamp) run on an already-settled
    // layout, and re-adding the listener each render would stack one per interaction.
    function scheduleSelectPeek(dlg, opening) {
      fitSelectPeek(dlg);
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function () { requestAnimationFrame(function () { fitSelectPeek(dlg); }); });
      }
      if (!opening) { return; }
      dlg.addEventListener('animationend', function once() {
        dlg.removeEventListener('animationend', once);
        fitSelectPeek(dlg);
      });
    }

    // The attribute that carries a sheet's key on the trigger that opened it, by the sheet's
    // kind (a confirm sheet's trigger is Save itself).
    var TRIGGER_ATTR = { select: 'data-select', date: 'data-date', edit: 'data-edit-sheet' };
    /**
     * THE close protocol, run by every dismissal: a pick, the close button, the backdrop,
     * Escape, a swipe, a second tap on the trigger, and the Save dialog's "Save anyway".
     * A pending date settle lands first. The sheet goes, and with an edit sheet whatever it
     * had expanded, which would otherwise come back expanded on reopen; a palette expanded
     * in the tab body stays, untouched by a select or date sheet closing over its card. The
     * page repaints, focus returns to the fresh trigger rendered in the old one's place (Save,
     * for the Save dialog) unless the sheet's close record sends it elsewhere (focusTo) or the
     * caller asks for none, and the record's onClose runs. A tab switch closes a sheet the same way (switchTab), but
     * places no focus.
     * @param {boolean} [noFocus] Place no focus ("Save anyway": the page is leaving).
     * @returns {void}
     */
    /**
     * The trigger a closing sheet hands focus back to: of those carrying its key, the
     * first in the pinned preview when that opened it, else the first outside it (a row),
     * else the first of all.
     * @param {NodeList} nodes The triggers carrying the sheet's key, in page order.
     * @param {boolean} fromPin Whether the pinned preview opened the sheet.
     * @returns {?Element} The trigger, or null for none.
     */
    function pickTrigger(nodes, fromPin) {
      for (var i = 0; i < nodes.length; i++) {
        if (Boolean(nodes[i].closest && nodes[i].closest('.pin')) === fromPin) { return nodes[i]; }
      }
      return nodes.length ? nodes[0] : null;
    }
    function closeModal(noFocus) {
      var closing = sheet;
      dateWiring.flushPending();
      // A dialog hands focus back to the row that opened its ROOT (the one in the tab body),
      // whichever nested dialog was on top when it closed.
      var rootKey = closing && closing.kind === 'edit' && editStack.length ? editStack[0].id : null;
      sheet = null;
      editStack = [];
      renaming = null;
      if (closing && closing.kind === 'edit') { expanded = null; }
      render();
      if (!closing) { return; }
      // By key, never a node captured at open time: render() replaced the old trigger.
      var close = closing.close || {};
      var selector = (noFocus || close.focusTo === null) ? null
        : close.focusTo ? close.focusTo
        : closing.kind === 'confirm' ? ((closing.confirm && closing.confirm.trigger) || '#save')
        : '[' + TRIGGER_ATTR[closing.kind] + '="' + (rootKey || closing.key) + '"]';
      var trigger = !selector ? null
        : (document.querySelectorAll && pickTrigger(document.querySelectorAll(selector), Boolean(closing.fromPin)))
          || document.querySelector(selector);
      if (trigger) { trigger.focus(); }
      if (close.onClose) { close.onClose(); }
    }
    /**
     * The label a tab shows in the bar, for a dialog's kicker.
     * @param {string} id Tab id.
     * @returns {string} Its label, or ''.
     */
    function tabLabel(id) {
      var tabs = SCHEMA.tabs || [], i;
      for (i = 0; i < tabs.length; i++) { if (tabs[i].id === id) { return String(tabs[i].label || ''); } }
      return '';
    }
    /**
     * Where a dialog is opened from, for its kicker: inside a dialog, that dialog's title;
     * else the title of the card holding the tapped row, else the tab's label.
     * @param {Element} trigger The tapped element.
     * @param {boolean} [nested] Opened from inside the dialog on screen.
     * @returns {string} The kicker text.
     */
    function kickerFrom(trigger, nested) {
      if (nested && sheetIs('edit')) {
        var cur = findSheetSection(SCHEMA, sheet.key);
        var curTitle = cur ? sectionTitle(cur, { S: S, ENV: ENV }) : '';
        if (curTitle) { return curTitle; }
      }
      var card = trigger && trigger.closest ? trigger.closest('.card') : null;
      var ttl = card && card.querySelector ? card.querySelector('.cardHdr .ttl') : null;
      if (ttl && ttl.textContent) { return ttl.textContent; }
      return tabLabel(activeTab);
    }
    /**
     * Open a full-screen dialog (a sheetOnly section). From a tab it becomes the root,
     * snapshotting the settings for its ×; from inside a dialog it stacks on top (its ‹
     * steps back, keeping what was changed), remembering where the parent was scrolled.
     * @param {string} id The sheetId.
     * @param {string} kicker Where it was opened from.
     * @param {boolean} nested Opened from inside the dialog on screen.
     * @param {?{onClose: ?function(), focusTo: (?string|undefined)}} [close] A root's close
     *   record (the sheet model), in place before its first render; a nested one shares its
     *   root's.
     * @param {Object} [snap] What a root's × puts back: a copy of the settings, taken now where
     *   none is given.
     * @returns {void}
     */
    function openDialog(id, kicker, nested, close, snap) {
      dateWiring.flushPending();
      // The dialog opens with nothing expanded. A palette left open in the tab body would
      // otherwise count as the dialog's own (it closes with it anyway, see closeModal):
      // Escape would spend its first press collapsing it.
      expanded = null;
      handedFrom = null;
      if (renaming !== id) { renaming = null; }
      var stacked = Boolean(nested && editStack.length);
      if (stacked) {
        var list = document.getElementById('modal').querySelector('.ssel-list');
        editStack[editStack.length - 1].scrollTop = list ? list.scrollTop : 0;
        editStack.push({ id: id, kicker: kicker });
      } else {
        editStack = [{ id: id, kicker: kicker, snap: snap || Object.assign({}, S) }];
      }
      sheet = { kind: 'edit', key: id, close: stacked ? sheet.close : close };
      nextEditScroll = 0;
      render();
      focusInModal(['.dlg-x']);
    }
    /**
     * A pick that opens its dialog in place of an open one (meta.replace: a slot's Plugin value
     * dialog, which the pick turned into an app's own slot): that dialog and every dialog over it
     * close keeping their changes, as ‹ closes each, and the new one opens where it was, with its
     * kicker. Its × still puts back the settings as they were before the first dialog opened.
     * @param {string} id The dialog to open. @param {string} gone The open dialog it replaces.
     * @returns {boolean} Whether it did: false where no open dialog is `gone`.
     */
    function replaceDialog(id, gone) {
      var at = -1;
      var j;
      for (j = 0; j < editStack.length; j++) {
        if (editStack[j].id === gone) { at = j; }
      }
      if (at === -1) { return false; }
      dateWiring.flushPending();
      for (j = editStack.length - 1; j >= at; j--) { doneHook(editStack[j]); }
      var was = editStack[at];
      editStack = editStack.slice(0, at).concat([{ id: id, kicker: was.kicker, snap: was.snap }]);
      expanded = null;
      handedFrom = null;
      renaming = null;
      sheet = { kind: 'edit', key: id, close: sheet.close };
      nextEditScroll = 0;
      render();
      focusInModal(['.dlg-x']);
      return true;
    }
    /**
     * Done (or ‹, or Escape): close the dialog on top, keeping its changes. Back on the
     * parent when it was nested, else the page.
     * @returns {void}
     */
    function popDialog() {
      dateWiring.flushPending();
      doneHook(editStack[editStack.length - 1]);
      if (editStack.length <= 1) { closeModal(); return; }
      var left = editStack.pop();
      expanded = null;
      renaming = null;
      var top = editStack[editStack.length - 1];
      sheet = { kind: 'edit', key: top.id, close: sheet.close };
      nextEditScroll = top.scrollTop || 0;
      render();
      focusInModal(left ? ['[data-edit-sheet="' + left.id + '"]', '.dlg-x'] : ['.dlg-x']);
    }
    /**
     * A dialog's onDone, as it closes keeping its changes (popDialog: Done, ‹, Escape, the
     * phone's Back), never on ×: the action its section names (PConf.actions), handed its
     * onDoneArg (bound to the dialog's argument) as an action's argument, then what every
     * action is handed. Add values applies its ticks so.
     * @param {?{id: string}} frame The dialog's frame (editStack), or null.
     * @returns {void}
     */
    function doneHook(frame) {
      var sec = frame ? findSheetSection(SCHEMA, frame.id) : null;
      var fn = sec && sec.onDone ? PConf.actions[sec.onDone] : null;
      if (fn) { fn(sec.onDoneArg, S, ENV, defaultAsStored); }
    }
    /**
     * × on a dialog opened from a tab: put every setting back as it was when the dialog
     * opened (whatever its nested dialogs changed too), then close it.
     * @returns {void}
     */
    function cancelDialog() {
      dateWiring.flushPending();
      var root = editStack[0];
      if (root && root.snap) { restoreState(S, root.snap); }
      closeModal();
    }
    /**
     * Make the open dialog's title its name field (sec.rename), focused with the name selected.
     * @param {string} id The dialog's sheetId.
     * @returns {void}
     */
    function startRename(id) {
      var sec = findSheetSection(SCHEMA, id);
      if (!sec || !sec.rename) { return; }
      renaming = id;
      render();
      var inp = document.getElementById('modal').querySelector('[data-dlg-rename-in]');
      if (inp && inp.focus) { inp.focus(); if (inp.select) { inp.select(); } }
    }
    /**
     * Store a name typed into the open dialog's title (its rename key, through setValue so the
     * key's onChange cleans it). No repaint.
     * @param {string} text The name typed.
     * @returns {void}
     */
    function storeRename(text) {
      var sec = sheetIs('edit') ? findSheetSection(SCHEMA, sheet.key) : null;
      if (sec && sec.rename) { setValue(sec.rename.key, String(text == null ? '' : text)); }
    }
    /**
     * OK (or Enter) in the open dialog's name field: the name stored, the title back, focus on
     * its pencil.
     * @param {string} [text] The name typed (Enter's field); absent: the field's, read (OK).
     * @returns {void}
     */
    function commitRename(text) {
      var inp = text === undefined ? document.getElementById('modal').querySelector('[data-dlg-rename-in]') : null;
      if (text !== undefined) { storeRename(text); } else if (inp) { storeRename(inp.value); }
      renaming = null;
      render();
      focusInModal(['[data-dlg-rename]', '.dlg-x']);
    }
    // evalCtx(): the {settings..., env} object showWhen predicates evaluate against.
    function evalCtx() { var c = Object.assign({}, S); c.env = ENV; return c; }
    var hookCtx = {
      env: ENV,
      get: function (k) { return S[k]; },
      set: function (k, v) { S[k] = v; },
      getInitial: function (k) { return INITIAL[k]; }
    };

    // boot() requires the DOM; it is never called from Node tests (which exercise the pure
    // helpers above), so DOM access here is unguarded by design.

    // Set body.light or body.black (neither = dark) from the theme setting; re-run on every
    // render + on OS theme change.
    // Guarded for the pure-render Node test harness, which shims `document` without a
    // `window`/`body` — real browser boot always has both.
    function applyTheme() {
      if (typeof window === 'undefined' || !document.body) { return; }
      var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)');
      var prefersLight = Boolean(mq && mq.matches);
      var theme = resolveTheme(SCHEMA, S, prefersLight);
      document.body.classList[theme === 'light' ? 'add' : 'remove']('light');
      document.body.classList[theme === 'black' ? 'add' : 'remove']('black');
    }

    /**
     * The id of the pane a tab shows now (activePaneOf), null for a tab without panes.
     * @param {string} id Tab id.
     * @returns {?string}
     */
    function shownPaneId(id) {
      var tabs = SCHEMA.tabs || [], i, p;
      for (i = 0; i < tabs.length; i++) {
        if (tabs[i].id !== id) { continue; }
        p = activePaneOf(tabs[i], { evalCtx: evalCtx(), activePane: activePane });
        return p ? p.id : null;
      }
      return null;
    }

    function render() {
      // First: a page module may move settings for the tab, the pane and the dialog about to show
      // (PConf.hooks.onRender; dialog: the root of the dialogs open, null for none; dialogs: every
      // one, the root first), and everything below reads them.
      var openIds = sheetIs('edit') ? editStack.map(function (f) { return f.id; }) : [];
      PConf.hooks.runRender({ S: S, env: ENV, tab: activeTab, pane: shownPaneId(activeTab),
        dialog: openIds.length ? openIds[0] : null, dialogs: openIds,
        expanded: sheetIs('edit') ? expanded : null });
      snapShownOptions(SCHEMA, S, ENV, INITIAL);
      // A dialog's open list or date wheels (renderPickSheet) live only while their row is live:
      // a key whose row its showWhen hides or its disabledWhen mutes, or one with no dialog open,
      // is dropped, so no trigger reads open and Escape's first press closes nothing that is not
      // there. A palette is exempt: it stays expanded while its row is hidden, as in the tab body.
      if (expanded && !expandedIsPalette() && !(sheetIs('edit') && pickSheetItem(SCHEMA, expanded, evalCtx()))) {
        expanded = null;
      }
      // A palette reads `expanded` as openColor in the tab body and in the sheet (only a
      // palette: a pinned header lets go for it, pinClass); a select's list reads it as
      // openPick in the edit sheet only (renderEditModal). texts: the derived notes this
      // render has resolved (staticTextOf).
      var cx = {
        S: S, ENV: ENV, USERDATA: USERDATA, texts: {}, openColor: expandedIsPalette() ? expanded : null,
        openSelect: openKey('select'), openDate: openDateKey(), openEdit: openKey('edit'),
        selectQuery: selectQuery,
        collapsed: collapsed, evalCtx: evalCtx(),
        INITIAL: INITIAL, MORE_BASE: MORE_BASE, infoOpen: infoOpen, infoIcons: infoIconsOn(SCHEMA, S), moreOpen: moreOpen,
        activePane: activePane, schema: SCHEMA,
        editKicker: editStack.length ? editStack[editStack.length - 1].kicker : '',
        editNested: editStack.length > 1,
        editParent: editStack.length > 1 ? editStack[editStack.length - 2].id : null,
        renaming: renaming
      };
      var modalEl = document.getElementById('modal');
      // Every node below is drawn anew: the focus goes to the control drawn in the place of the
      // one that has it, once they are.
      var held = focus.mark(focus.focused(),
        [document.getElementById('tabs'), document.getElementById('scroll'), modalEl]);
      document.getElementById('tabs').innerHTML = renderTabBar(SCHEMA, activeTab, cx);
      document.getElementById('scroll').innerHTML = renderBody(SCHEMA, activeTab, cx);
      var prevList = modalEl.querySelector ? modalEl.querySelector('.ssel-list') : null;
      var keepTop = prevList ? prevList.scrollTop : 0;
      var editShown = sheetIs('edit');
      // A different dialog on screen than last render (opened, nested, stepped back):
      // land it where it belongs instead of at the previous one's offset.
      var shownEdit = openKey('edit');
      if (editShown && shownEdit !== lastShownEdit) { keepTop = nextEditScroll; }
      nextEditScroll = 0;
      lastShownEdit = shownEdit;
      var modalHtml = sheetIs('confirm') ? renderConfirmModal(sheet.confirm)
        : sheetIs('date') ? renderDateModal(SCHEMA, cx)
        : editShown ? renderEditModal(SCHEMA, Object.assign({}, cx, { openPick: expanded }))
        : renderSelectModal(SCHEMA, cx);
      // A dialog whose section no longer shows (a status bar's, once Delete status bar took the bar)
      // has nothing to show: it closes, as Done would, and render() runs again without it. The row
      // that opened it went with what it showed, so focus goes to the Undo its Delete left
      // (ui.js undoToast), if one shows, unless the dialog places none (focusTo null: one
      // opened over the screen editor, which keeps focus).
      if (editShown && !modalHtml) {
        var gone = sheet.close || {};
        closeModal(true);
        var undo = (gone.focusTo !== null && document.querySelector) ? document.querySelector('#scroll .ui-undo') : null;
        if (undo && undo.focus) { undo.focus(); }
        return;
      }
      modalEl.innerHTML = modalHtml;
      // The edit sheet's scroll container is a NEW node after every render, so a swatch
      // or option tap would otherwise snap the sheet back to the top. Restore the offset,
      // then nudge a freshly opened palette into view (a list or date wheels rise in their
      // own sheet over the dialog). Rect math, not offsetTop (.ssel-list is not positioned,
      // so it is not the offsetParent) and not scrollIntoView({block:…}) (the options-object
      // form is unsafe in old Android WebViews).
      var list = (editShown && modalEl.querySelector) ? modalEl.querySelector('.ssel-list') : null;
      if (list) {
        list.scrollTop = keepTop;
        var sw = expandedIsPalette() ? list.querySelector(expandedTrigger()) : null;
        var row = (sw && sw.closest) ? sw.closest('.row') : null;
        if (row && row.getBoundingClientRect && list.getBoundingClientRect) {
          var over = row.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
          if (over > 0) { list.scrollTop += over + 8; }
        }
      }
      // Before the dialog opens or closes, which hands the focus on itself.
      focus.back(held);
      syncDialog();
      document.getElementById('scroll').className = 'scroll' + (sheet ? ' locked' : '');
      applyTheme();
      paintSave();
      // Every layer the dialog opens or closes ends in a render: the history follows it.
      backSteps.sync();
    }

    // Save and Revert follow whether a Save would send anything new: the blob Save would
    // send, against the one the page held once it was ready (its ready hooks' own writes,
    // the setup wizard's among them, count as where the page started). Until then the
    // page has no baseline and Save keeps its full look.
    var readySnap = null, readyBlob = null, stampKeys = [];
    eachItem(SCHEMA, function (it) { if (it.stamp && it.messageKey) { stampKeys.push(it.messageKey); } });
    /**
     * The settings blob a Save would send for a state, as a string to compare — the state as
     * Save stores it (PConf.hooks.onNormalize), without the values the page stamps on its own
     * (item.stamp: the Weather tab's last-opened time), which are no one's change.
     * @param {Object} state A settings state (S or a snapshot of it).
     * @returns {string} JSON of serialize(SCHEMA, normalized state, ENV), stamps left out.
     */
    function blobOf(state) {
      var blob = serialize(SCHEMA, PConf.hooks.runNormalize(state, ENV), ENV), i;
      for (i = 0; i < stampKeys.length; i++) { delete blob[stampKeys[i]]; }
      return JSON.stringify(blob);
    }
    /**
     * Does the page hold a change a Save would send (any setting off the ready baseline)?
     * @returns {boolean} False before the baseline is taken.
     */
    function hasChanges() { return Boolean(readyBlob) && blobOf(S) !== readyBlob; }
    /**
     * Paint Save quiet (.idle) while it would send nothing new, and show Revert only
     * once something has changed. A no-op until the page is ready.
     * @returns {void}
     */
    function paintSave() {
      if (!readyBlob) { return; }
      var changed = hasChanges();
      var saveEl = document.getElementById('save');
      var revertEl = document.getElementById('revert');
      if (saveEl && saveEl.classList) {
        if (changed) { saveEl.classList.remove('idle'); } else { saveEl.classList.add('idle'); }
      }
      if (revertEl) { revertEl.hidden = !changed; }
    }
    /**
     * The Revert button: ask first, in the shared confirm dialog, whose action undoes every
     * change since the page was ready (confirmChoice) and whose second button keeps editing.
     * @returns {void}
     */
    function requestRevert() {
      if (!hasChanges()) { return; }
      askFirst({
        title: 'Undo your changes?',
        body: 'Every setting goes back to how it was when you opened this page.',
        actionLabel: 'Undo changes',
        confirmLabel: 'Keep editing',
        trigger: '#revert',
        /**
         * Its action undoes every change; its second button keeps editing.
         * @param {string} which 'action' | 'save'.
         * @returns {void}
         */
        choose: function (which) {
          closeModal(which === 'action');
          if (which === 'action') { revertAll(); }
        }
      }, ['[data-confirm="save"]'], revertAll);
    }
    /**
     * Open the shared confirm dialog, or, on a page that cannot open a <dialog> (no showModal), do
     * at once what it would ask about.
     * @param {Object} confirm The dialog: title, body, actionLabel, confirmLabel; choose(which) for
     *   one that says itself what its buttons do (confirmChoice); trigger, where focus goes back
     *   once it closes ('#save' when left out).
     * @param {Array<string>} focus Where focus goes in it: the first of these found.
     * @param {function(): void} fallback What happens at once without a <dialog>.
     * @returns {void}
     */
    function askFirst(confirm, focus, fallback) {
      var dlg = document.getElementById('modal');
      if (!dlg || typeof dlg.showModal !== 'function') { fallback(); return; }
      // A palette left open in the tab body closes under the dialog.
      expanded = null;
      sheet = { kind: 'confirm', confirm: confirm };
      render();
      focusInModal(focus);
    }
    /**
     * Ask before an action runs (PConf.actions.<id>.ask: title, body, actionLabel,
     * confirmLabel; or a function of the page's env that returns them, for words that differ by
     * watch), in the shared confirm dialog: its action button runs the action, the other keeps
     * everything as it is. Either way the dialog closes, the page draws again and focus goes back
     * to the action's button, or to where the action names ({focus}).
     * @param {Function} fn The action.
     * @param {string} act Its id, the button's data-action.
     * @param {?string} arg The button's data-action-arg.
     * @returns {boolean} Whether the dialog opened: false on a page that cannot open a
     *   <dialog>, where the caller runs the action at once.
     */
    function askAction(fn, act, arg) {
      var opened = true;
      var ask = typeof fn.ask === 'function' ? fn.ask(ENV) : fn.ask;
      askFirst(Object.assign({}, ask, {
        trigger: '[data-action="' + act + '"]',
        /**
         * Its action button runs the action before the dialog closes, so the page draws the
         * action's settings as it closes.
         * @param {string} which 'action' | 'save'.
         * @returns {void}
         */
        choose: function (which) {
          var done = which === 'action' ? fn(arg, S, ENV, defaultAsStored) : null;
          var focus = done && done.focus;
          closeModal(Boolean(focus));
          if (focus) { refocus(focus); }
        }
      }), ['[data-confirm="save"]'], function () { opened = false; });
      return opened;
    }
    /**
     * Put every setting back as the page held it once ready (restoreState keeps S the same
     * object), stamps aside; let the page modules drop what they hold beside the settings
     * (PConf.hooks.onReplaced: an Undo would write a deleted thing's settings back), repaint, and
     * say so.
     * @returns {void}
     */
    function revertAll() {
      // A stamp keeps its newest value: it records what the page did, not a pick to undo.
      var stamps = {}, i;
      for (i = 0; i < stampKeys.length; i++) { stamps[stampKeys[i]] = S[stampKeys[i]]; }
      restoreState(S, readySnap);
      for (i = 0; i < stampKeys.length; i++) {
        if (stamps[stampKeys[i]] !== undefined) { S[stampKeys[i]] = stamps[stampKeys[i]]; }
      }
      PConf.hooks.runReplaced({ S: S, env: ENV });
      render();
      var el = document.getElementById('toast');
      if (el && el.classList) {
        el.textContent = 'Changes undone';
        el.classList.add('show');
        setTimeout(function () { el.classList.remove('show'); }, 1600);
      }
    }

    // Each tab keeps its own scroll offset (in-memory only, per page load) so
    // switching away and back returns to where the user left off instead of
    // wherever the previous tab's offset happened to clamp.
    var tabScroll = {};
    /**
     * THE tab switch: a tab-bar tap, a tab or section link (data-goto-tab, data-goto-section) in
     * an intro, a hint, a note or an open sheet, and the Save dialog's fix (confirmChoice), which
     * opens thenSheet over the tab. It closes whatever is open as closeModal does (a pending date
     * settle lands, render() closes the dialog on that edge, the sheet's onClose runs) but leaves
     * focus to the caller. A switch keeps the old tab's scroll offset and restores the new one's;
     * the tab bar then scrolls so the tab shows, unless a fix stays on the tab already showing.
     * @param {string} id The tab to bring to the front.
     * @param {?Object} [thenSheet] The sheet to open over it (the `sheet` shape), or none.
     * @returns {void}
     */
    function switchTab(id, thenSheet) {
      var closing = sheet, scroll = document.getElementById('scroll');
      var switching = id !== activeTab;
      dateWiring.flushPending();
      if (switching) {
        tabScroll[activeTab] = scroll.scrollTop;
        activeTab = id;
      }
      expanded = null;
      renaming = null;
      sheet = thenSheet || null;
      // A dialog opened over the tab (the Save dialog's fix) is a root dialog like one
      // opened from a row: its × puts back what it changed.
      editStack = thenSheet && thenSheet.kind === 'edit'
        ? [{ id: thenSheet.key, kicker: tabLabel(id), snap: Object.assign({}, S) }] : [];
      nextEditScroll = 0;
      render();
      if (switching) { scroll.scrollTop = tabScroll[activeTab] || 0; }
      if (switching || !(closing && closing.kind === 'confirm')) { revealActiveTab(); }
      if (closing && closing.close && closing.close.onClose) { closing.close.onClose(); }
    }
    /**
     * A tab bar wider than the screen scrolls sideways with its scrollbar hidden, so a
     * switch the bar did not make (a tab link, the Save dialog's fix) can land on a tab
     * that is off screen. Scroll the bar until the active tab shows, as far from the edge
     * as the bar's own side padding (so the first and last tabs land where they rest);
     * a tab already that far in (most taps) leaves the bar where it is. Rect math, not
     * scrollIntoView({…}), which old webviews lack.
     * @returns {void}
     */
    function revealActiveTab() {
      var bar = document.getElementById('tabs');
      var on = (bar && bar.querySelector) ? bar.querySelector('.tab.on') : null;
      if (!on || !on.getBoundingClientRect || !bar.getBoundingClientRect) { return; }
      var b = bar.getBoundingClientRect(), r = on.getBoundingClientRect();
      var pad = (typeof getComputedStyle === 'function' && parseFloat(getComputedStyle(bar).paddingLeft)) || 16;
      if (r.left < b.left + pad) {
        bar.scrollLeft -= b.left + pad - r.left;
      } else if (r.right > b.right - pad) {
        bar.scrollLeft += r.right - (b.right - pad);
      }
    }
    /**
     * Put focus on the active tab's button in the tab bar. A tab link re-renders the page
     * under the link that had focus, which would leave focus on <body>: a keyboard or
     * screen-reader user lands on the tab the link brought up instead.
     * @returns {void}
     */
    function focusActiveTab() {
      var bar = document.getElementById('tabs');
      var on = (bar && bar.querySelector) ? bar.querySelector('.tab.on') : null;
      if (on && on.focus) { on.focus(); }
    }
    /**
     * Whether a tab is in the bar right now: it exists and its showWhen holds (an env gate
     * hides a tab a platform lacks). A tab link never opens a tab the bar does not show.
     * @param {string} id Tab id.
     * @returns {boolean} True when the tab exists and shows.
     */
    function tabShown(id) {
      var tabs = SCHEMA.tabs || [], i;
      for (i = 0; i < tabs.length; i++) {
        if (tabs[i].id === id) { return PConf.showWhen.isVisible(tabs[i], evalCtx()); }
      }
      return false;
    }
    /**
     * A tab link's switch (a [data-goto-tab] link, or a page module's: the ready ctx's
     * gotoTab): bring the tab to the front, closing whatever is open (switchTab), and put focus
     * on the tab. A tab the bar hides stays put.
     * @param {string} id The tab.
     * @returns {void}
     */
    function gotoTab(id) {
      if (!tabShown(id)) { return; }
      switchTab(id);
      focusActiveTab();
    }
    /**
     * A section link's switch (a [data-goto-section] link, or a page module's: the ready ctx's
     * gotoSection): bring the section's tab to the front on the section's pane, from the pane's
     * top when the tab was showing another, closing whatever is open (switchTab); open the card
     * where it folds and bring it into view (section-links.js revealSection), also on the tab
     * already in front. A section this watch doesn't show (sectionOf) changes nothing, as a tab
     * link to a tab the bar hides doesn't; one whose card has nothing to show stops on its pane,
     * focus on the tab.
     * @param {string} id The section's id.
     * @returns {void}
     */
    function gotoSection(id) {
      var at = sectionLinks.sectionOf(SCHEMA, id, evalCtx());
      if (!at) { return; }
      var tab = at.tab.id, pane = at.section.pane, scroll = document.getElementById('scroll');
      var paneMoved = Boolean(pane) && activePane[tab] !== pane;
      if (paneMoved) { activePane[tab] = pane; tabScroll[tab] = 0; }
      if (at.section.collapsible) { collapsed[id] = false; }
      switchTab(tab);
      if (paneMoved) { scroll.scrollTop = 0; }
      if (!sectionLinks.revealSection(scroll, id)) { focusActiveTab(); }
    }
    // Tab bar: a tap switches to its tab.
    function wireTabBar() {
      document.getElementById('tabs').addEventListener('click', function (e) {
        var b = e.target.closest('[data-tab]');
        if (b) { switchTab(b.getAttribute('data-tab')); }
      });
    }

    // --- shared text-field wiring --- one set of live-input / pre-edit-capture / commit
    // handlers serves BOTH #scroll and #modal: the edit sheet renders ordinary text rows
    // inside the dialog, and they must behave exactly like their old in-card selves
    // (S live per keystroke; onChange only on commit; repaint only on a correction).
    // Guarded on data-k so the searchSelect's search box (data-select-search, no data-k)
    // never writes into S.
    var textPreEdit = {};
    function liveTextInput(e) {
      var inp = e.target.closest && e.target.closest('input[type=text]');
      if (inp && inp.getAttribute('data-k') != null) { S[inp.getAttribute('data-k')] = inp.value; paintSave(); }
    }
    // The pre-edit value has to be sampled on focusin, because `input` has already
    // overwritten S[key] by the time `change` fires (so oldValue would be the new value).
    function captureTextPreEdit(e) {
      var inp = e.target.closest && e.target.closest('input[type=text]');
      if (inp && inp.getAttribute('data-k') != null) {
        textPreEdit[inp.getAttribute('data-k')] = S[inp.getAttribute('data-k')];
      }
    }
    // THE value-mutation ritual every control shares: write S, then dispatch the
    // item's onChange as (S, old, new, ENV, key, args: runOnChange). This used to be
    // copy-pasted at six sites across the #scroll and #modal handlers — a changed
    // onChange contract needed six synchronized edits.
    function setValue(key, newV, optOldV) {
      var oldV = arguments.length > 2 ? optOldV : S[key];
      S[key] = newV;
      var item = findItem(key);
      if (item) { runOnChange(item, S, oldV, newV, ENV); }
    }

    /**
     * Put focus back on the element a tap re-rendered (render() replaced the node): the
     * first match of the selectors, in order, in the open dialog, else in the tab body.
     * @param {string|Array<string>} selectors What to find again, most wanted first.
     * @param {boolean} [still] Nothing scrolls to it.
     * @returns {void}
     */
    function refocus(selectors, still) {
      var list = [].concat(selectors), i, j, el;
      var hosts = [sheetIs('edit') ? document.getElementById('modal') : null, document.getElementById('scroll')];
      for (i = 0; i < hosts.length; i++) {
        for (j = 0; hosts[i] && hosts[i].querySelector && j < list.length; j++) {
          el = hosts[i].querySelector(list[j]);
          if (el && el.focus) {
            if (still) { focus.quiet(el); } else { el.focus(); }
            return;
          }
        }
      }
    }
    // The delegated control cases #scroll and the edit sheet share — ONE matcher,
    // so "which controls work inside the sheet" stops being an implicit
    // hand-curated duplicate of #scroll's list. Returns true when handled.
    // (The two hosts used to check these in different orders; no element matches
    // two of the selectors — data-action rides button rows, .lbl-act, .txt-act-btn
    // and the intros' .txt-link, data-goto-tab and data-goto-section the copy's links (.txt-link
    // too) and the nav rows that lead to a place,
    // data-copy the hints' .copybtn, none nested in toggle/data-v/color controls — so
    // one canonical order serves both.)
    function controlClick(e) {
      var t;
      // A '?' shows or hides its row's or card's info text; focus stays on it.
      if ((t = e.target.closest('[data-info]'))) {
        var iid = t.getAttribute('data-info');
        infoOpen[iid] = !infoOpen[iid];
        render();
        refocus('[data-info="' + iid + '"]');
        return true;
      }
      // A card's More options / Fewer options row.
      if ((t = e.target.closest('[data-more]'))) {
        var mid = t.getAttribute('data-more');
        moreOpen[mid] = !moreOpen[mid];
        render();
        refocus('[data-more="' + mid + '"]');
        return true;
      }
      if ((t = e.target.closest('[data-max-edit]'))) { rangeWiring.openMaxEdit(t); return true; }
      // A hint's tap-to-copy button (.copybtn): a key field's hint carries one, and that
      // field can sit in an edit sheet (a weather provider's key sheet) as well as a tab.
      if ((t = e.target.closest('[data-copy]'))) { copyText(t.getAttribute('data-copy')); return true; }
      if ((t = e.target.closest('[data-toggle]'))) {
        // A disabled switch (a hosted toggle under its disabledWhen, renderToggle)
        // swallows the tap: the setting is held by another one for now.
        if (t.getAttribute('disabled') != null) { return true; }
        // Toggles fire their onChange like any other control (e.g. themeAutoPreset
        // seeding the night theme when the automatic switch comes on).
        var tgK = t.getAttribute('data-k');
        setValue(tgK, !S[tgK]);
        render(); return true;
      }
      if ((t = e.target.closest('[data-color-pick]'))) {
        var pk = t.getAttribute('data-k');
        setValue(pk, t.getAttribute('data-color-pick'));
        expanded = null; render();
        // The palette closed with the pick: back to the color it was opened from.
        refocus('[data-color="' + pk + '"]', true);
        return true;
      }
      if ((t = e.target.closest('[data-color]'))) {
        var ck = t.getAttribute('data-color');
        // One expander at a time: a palette opening in a sheet collapses an open option list.
        expanded = (expanded === ck ? null : ck); render(); return true;
      }
      if ((t = e.target.closest('[data-check]'))) {
        // A gated tick keeps its state and ignores the tap.
        if (t.getAttribute('disabled') != null) { return true; }
        // The grid's writer (data-write, a PConf.checkWriters id) stores the tap: it ticks
        // the code (data-check) into the list (data-k) or out of it, the opposite of what
        // the tick shows, by the list's own rules (its order, what else moves with it).
        var chK = t.getAttribute('data-k'), chV = t.getAttribute('data-check');
        var chWrite = PConf.checkWriters.get(t.getAttribute('data-write'));
        if (!chWrite) { return true; }
        chWrite(S, chK, chV, t.getAttribute('aria-checked') !== 'true');
        render();
        var hosts = [document.getElementById('modal'), document.getElementById('scroll')], hi, again;
        for (hi = 0; hi < hosts.length; hi++) {
          again = (hosts[hi] && hosts[hi].querySelector)
            ? hosts[hi].querySelector('[data-k="' + chK + '"][data-check="' + chV + '"]') : null;
          if (again && again.focus) { again.focus(); break; }
        }
        return true;
      }
      if ((t = e.target.closest('[data-v]'))) {
        setValue(t.getAttribute('data-k'), t.getAttribute('data-v'));
        render(); return true;
      }
      // A tab link (data-goto-tab) brings its tab to the front, and a section link
      // (data-goto-section: in copy, a Show me, a nav row) its section's card into view, on its
      // tab and pane: from the tab body or from inside an open sheet (which closes). One to a
      // tab or a section this watch doesn't show changes nothing.
      if ((t = e.target.closest('[data-goto-tab]'))) { gotoTab(t.getAttribute('data-goto-tab')); return true; }
      if ((t = e.target.closest('[data-goto-section]'))) {
        gotoSection(t.getAttribute('data-goto-section'));
        return true;
      }
      if ((t = e.target.closest('[data-action]'))) {
        var act = t.getAttribute('data-action');
        var arg = t.getAttribute('data-action-arg');
        var fn = PConf.actions[act];
        // An action that asks first (fn.ask), tapped in the tab body, waits for the shared
        // confirm dialog (askAction). Inside an open dialog, or where the page cannot open a
        // <dialog>, it runs at once.
        if (fn && fn.ask && !sheet && askAction(fn, act, arg)) { return true; }
        // Actions receive (arg, S, ENV, defaultAsStored); returning true asks for
        // a re-render (e.g. resetThresholds rewrites several keys), {focus: [selectors]}
        // for one with focus on the first match (refocus): the stand-in for the button the
        // re-render took away, and {back: true} for one that ends what the dialog on top is
        // about (a value's Remove value): that dialog steps back, as its ‹ does. Legacy
        // actions ignore all of it.
        var done = fn ? fn(arg, S, ENV, defaultAsStored) : null;
        if (done && done.back && sheetIs('edit')) {
          popDialog();
          return true;
        }
        if (done === true || (done && done.focus)) {
          render();
          if (done.focus) { refocus(done.focus); }
        }
        return true;
      }
      return false;
    }

    // A text item's onChange hook fires on COMMIT (change = blur / Enter), not on the
    // per-keystroke `input` above: a hook that rejects a value by reverting it (e.g.
    // validateThresholdPair) would otherwise fight the user mid-typing — "100" can't be
    // typed if the interim "1" is momentarily invalid.
    function commitTextChange(e) {
      var inp = e.target.closest && e.target.closest('input[type=text]');
      if (!inp || inp.getAttribute('data-k') == null) { return; }
      var tk = inp.getAttribute('data-k'), newV = inp.value;
      var tItem = findItem(tk);
      if (!onChangeHooks(tItem).length) { S[tk] = newV; relabelSelectTriggers(); retitleCards(); return; }
      // No focusin seen (programmatic value + change): fall back to the new value so a
      // revert is a no-op rather than restoring something that was never in the field.
      var oldV = Object.prototype.hasOwnProperty.call(textPreEdit, tk)
        ? textPreEdit[tk] : newV;
      delete textPreEdit[tk];
      setValue(tk, newV, oldV);
      // Repaint ONLY when the hook actually corrected the value: a correction has
      // to become visible (focus has already left the field). On the common
      // accepted-value path the input already shows what the user typed, and an
      // unconditional render() here would swallow their next tap — in a webview
      // focus moves on mousedown, so `change` fires BEFORE mouseup, and replacing
      // the subtree's innerHTML detaches the node the click was about to land on.
      if (S[tk] !== newV) { render(); return; }
      relabelSelectTriggers();
      retitleCards();
    }

    /**
     * Re-resolve every card title that follows the settings (a section's titleBy, e.g. a status
     * bar's name, which its Name row commits) IN PLACE, after a text commit that skips render()
     * (commitTextChange, see relabelSelectTriggers below): only the title's text changes, so the
     * tap the commit ran ahead of still lands.
     * @returns {void}
     */
    function retitleCards() {
      var host = document.getElementById('scroll');
      var els = (host && host.querySelectorAll) ? host.querySelectorAll('.ttl[data-title-by]') : [];
      var cx = { S: S, ENV: ENV }, i, at, title;
      for (i = 0; i < els.length; i++) {
        at = findTabSection(SCHEMA, els[i].getAttribute('data-title-by'));
        title = at ? sectionTitle(at.section, cx) : null;
        if (title !== null && els[i].textContent !== title) { els[i].textContent = title; }
      }
    }

    /**
     * The one thing a text commit repaints without render(): select-trigger labels. An
     * optionsFrom resolver may NAME its options from a text key (e.g. a provider picker
     * that calls one provider "limited" until an API key is typed into a field below it),
     * and the collapsed trigger would otherwise keep the old name until the next full
     * render. So after every commit, each trigger rendered in #scroll and #modal (an edit
     * sheet hosts triggers too) is relabelled IN PLACE — only its label span's text and
     * its aria-label change, no node is replaced, so the tap the commit ran ahead of
     * still lands (see above). Per keystroke (`input`) nothing repaints; the option list
     * itself is rebuilt whenever a sheet opens. A trigger whose stored value dropped out
     * of its derived options is left alone: the next full render snaps it
     * (resolveRowItem) — this path never writes S. Everything else a text key feeds
     * (hints, showWhen, blocks) still waits for that next render.
     *
     * @returns {void}
     */
    function relabelSelectTriggers() {
      var hosts = [document.getElementById('scroll'), document.getElementById('modal')];
      var ctx = evalCtx(), h, i, trigs, item, label, span, aria;
      for (h = 0; h < hosts.length; h++) {
        trigs = (hosts[h] && hosts[h].querySelectorAll)
          ? hosts[h].querySelectorAll('.sel-wrap[data-select]') : [];
        for (i = 0; i < trigs.length; i++) {
          item = findShownItem(SCHEMA, trigs[i].getAttribute('data-select'), ctx);
          label = item ? selectTriggerLabel(item, S, ENV) : null;
          span = (label == null || !trigs[i].querySelector) ? null : trigs[i].querySelector('span');
          if (!span) { continue; }
          if (span.textContent !== label) { span.textContent = label; }
          aria = selectTriggerAria(item, label);
          if (trigs[i].getAttribute('aria-label') !== aria) { trigs[i].setAttribute('aria-label', aria); }
        }
      }
    }

    /**
     * Re-resolve every derived (hintFrom) hint rendered in #scroll and #modal IN PLACE —
     * only the hint element's markup changes, no node around it is replaced. For a commit
     * that deliberately skips render(): a keyboard nudge on a range thumb (range-control.js)
     * must keep focus on the thumb, yet a hint elsewhere in the sheet may read the value it
     * just wrote (e.g. a hint quoting the level a slider in its sheet sets). Each hint is found by
     * its data-hint-for key (renderRow marks derived hints only) and resolved the way
     * renderItem does — the resolver's answer, else the static hintByValue/hint for the
     * stored value. A hint that rendered empty has no element to find and waits for the
     * next render, as do showWhen and blocks; the row's wrap layout, chosen from the hint's
     * length at render time, is likewise left as it was.
     *
     * @returns {void}
     */
    function repaintDerivedHints() {
      var hosts = [document.getElementById('scroll'), document.getElementById('modal')];
      var ctx = evalCtx(), h, i, els, key, item, hint;
      for (h = 0; h < hosts.length; h++) {
        els = (hosts[h] && hosts[h].querySelectorAll)
          ? hosts[h].querySelectorAll('.hint[data-hint-for]') : [];
        for (i = 0; i < els.length; i++) {
          key = els[i].getAttribute('data-hint-for');
          item = findShownItem(SCHEMA, key, ctx);
          if (!item || !(item.hintFrom || item.hintTailFrom)) { continue; }
          hint = rowHint(item, S, ENV, S[key]);
          if (hint === undefined) { hint = staticHintOf(item, S[key]); }
          hint = hint == null ? '' : String(hint);
          if (els[i].innerHTML !== hint) { els[i].innerHTML = hint; }
        }
      }
    }

    /**
     * Enter or Space on a focused nav row (a whole-row tap target, role=button) taps it,
     * as on a real button.
     * @param {KeyboardEvent} e The key event.
     * @returns {void}
     */
    function navRowKey(e) {
      var k = e.key || e.keyCode;
      if (k !== 'Enter' && k !== ' ' && k !== 13 && k !== 32) { return; }
      var t = e.target;
      if (!t || !t.getAttribute || t.getAttribute('role') !== 'button' || !t.classList
          || !t.classList.contains('nav')) { return; }
      e.preventDefault();
      t.click();
    }
    // Scroll body: click (control interactions incl. opening a select/searchSelect,
    // handled by #modal once open) and input (text fields).
    function wireInputs() {
      var scroll = document.getElementById('scroll');
      scroll.addEventListener('click', function (e) {
        var t;
        if ((t = e.target.closest('[data-edit-sheet]'))) {
          openDialog(t.getAttribute('data-edit-sheet'), kickerFrom(t), false);
          return;
        }
        // A pane switcher's segment (renderPin): show that pane of the tab, from its top.
        if ((t = e.target.closest('[data-pane]'))) {
          var pv = t.getAttribute('data-pane').split(':');
          activePane[pv[0]] = pv[1];
          expanded = null;
          render();
          scroll.scrollTop = 0;
          refocus('[data-pane="' + pv[0] + ':' + pv[1] + '"]');
          return;
        }
        if ((t = e.target.closest('[data-select]'))) {
          var sk = t.getAttribute('data-select');
          if (openKey('select') === sk) { closeModal(); return; }
          dateWiring.flushPending();
          // fromPin: opened from the tab's pinned preview (a status slot), which shares the
          // key with the row in its card; focus goes back to the one that opened it.
          sheet = { kind: 'select', key: sk, fromPin: Boolean(t.closest && t.closest('.pin')) };
          selectQuery = '';
          render();
          focusModal();
          return;
        }
        if ((t = e.target.closest('[data-date]'))) {
          var dk = t.getAttribute('data-date');
          if (openKey('date') === dk) { closeModal(); return; }
          dateWiring.flushPending();
          sheet = { kind: 'date', key: dk };
          render();
          return;
        }
        if ((t = e.target.closest('[data-coll]'))) { var sid = t.getAttribute('data-coll'); collapsed[sid] = !collapsed[sid]; render(); return; }
        // Everything else a tab body can host is a shared control case.
        controlClick(e);
      });
      scroll.addEventListener('keydown', navRowKey);
      scroll.addEventListener('input', liveTextInput);
      scroll.addEventListener('focusin', captureTextPreEdit);
      scroll.addEventListener('change', commitTextChange);
      scroll.addEventListener('focusout', rangeWiring.commitMaxEdit);
      rangeWiring.wireRangeEvents(scroll);
    }

    /**
     * Move focus to the first element in the dialog matching one of the selectors, in
     * order — the stand-in for a trigger or option node a render() just replaced.
     * @param {Array<string>} selectors Candidate selectors, most wanted first.
     * @param {boolean} [inSheet] The element is an option in a bottom sheet: only its list
     *     scrolls to it, the dialog not at all.
     * @returns {void}
     */
    function focusInModal(selectors, inSheet) {
      var modal = document.getElementById('modal'), el = null, i;
      if (!modal || !modal.querySelector) { return; }
      for (i = 0; i < selectors.length && !el; i++) { el = modal.querySelector(selectors[i]); }
      if (!el || !el.focus) { return; }
      if (!inSheet) { el.focus(); return; }
      // An option in a bottom sheet (renderPickSheet): the sheet is still rising from below
      // the screen, so a plain focus() would scroll the whole dialog down to the option and
      // back. Scroll only the sheet's list to it, then focus without scrolling; an old
      // webview that ignores preventScroll is put back by the scrollTop reset.
      revealInList(el);
      el.focus({ preventScroll: true });
      modal.scrollTop = 0;
    }

    /**
     * Focus the expanded list's ticked option, else its first pickable one: [data-select-pick]
     * on the ticked one too, since a gated current value renders a disabled button, which
     * cannot take focus. The list is in its sheet over the dialog (renderPickSheet), where only
     * the list scrolls (focusInModal).
     * @returns {void}
     */
    function focusExpanded() {
      focusInModal(['.isel-list .ssel-opt.on[data-select-pick]', '.isel-list [data-select-pick]'], true);
    }

    /**
     * Scroll an option's list (its closest .isel-list) so the option sits in its middle,
     * by rect math alone (scrollIntoView's options form is unsafe in old Android WebViews).
     * Nothing else scrolls.
     * @param {Object} el The option element.
     * @returns {void}
     */
    function revealInList(el) {
      var list = el.closest ? el.closest('.isel-list') : null;
      if (!list || !el.getBoundingClientRect || !list.getBoundingClientRect) { return; }
      var o = el.getBoundingClientRect(), l = list.getBoundingClientRect();
      if (o.top < l.top || o.bottom > l.bottom) {
        list.scrollTop += Math.round(o.top - l.top - (l.height - o.height) / 2);
      }
    }

    /**
     * Close whatever is open in the dialog (an option list over it, or a palette in place)
     * and hand focus back to the row's trigger. The first answer to
     * Escape: only a sheet with nothing expanded closes on it. The edit check is not
     * redundant: under a select sheet `expanded` can be a palette in the tab body, which
     * Escape leaves alone.
     * @returns {boolean} True when something was collapsed.
     */
    function collapseSheetExpander() {
      if (!sheetIs('edit') || !expanded) { return false; }
      // A date's wheels keep the day a spin left them on, as every close of a date sheet does.
      dateWiring.flushPending();
      var sel = backTo();
      handedFrom = null;
      expanded = null;
      render();
      focusInModal(sel);
      return true;
    }

    /**
     * How many layers the shared dialog has open, for the phone's Back (back-steps.js): its sheet,
     * or each full-screen dialog of the stack, then a list, date or palette open in the dialog and
     * a title being renamed.
     * @returns {number}
     */
    function openLayers() {
      if (!sheet) { return 0; }
      if (sheet.kind !== 'edit') { return 1; }
      return Math.max(1, editStack.length) + (expanded ? 1 : 0) + (renaming ? 1 : 0);
    }

    /**
     * Close the shared dialog's top layer, the step Escape and the phone's Back take: a title being
     * renamed, then a list, date or palette open in the dialog, then the full-screen dialog on top
     * (popDialog, which keeps its changes as Done does), else the sheet.
     * @param {boolean} keepName A title being renamed keeps the name typed (Back, as leaving the
     *   field does), not the old one (Escape).
     * @returns {void}
     */
    function stepBack(keepName) {
      if (renaming && sheetIs('edit')) {
        if (keepName) { commitRename(); return; }
        renaming = null;
        render();
        focusInModal(['[data-dlg-rename]', '.dlg-x']);
        return;
      }
      // A field being typed in commits first, as when a tap on Done takes the focus from it: the
      // close removes the field, and a WebView fires no focusout or change for a field it removes
      // (the slider's scale maximum commits on focusout alone).
      var typing = document.activeElement;
      if (typing && typing.blur && typing.closest && typing.closest('#modal') && typing.id !== 'modal') { typing.blur(); }
      if (collapseSheetExpander()) { return; }
      // In a full-screen dialog a step back keeps every change, like Done: the old sheets kept every
      // change however they closed, and a key press is no place to lose them.
      if (sheetIs('edit')) { popDialog(); return; }
      closeModal();
    }

    // The #modal overlay lives outside #scroll, so it needs its own delegated handlers:
    // pick an option (set value + fire onChange + close), close (backdrop / X), and the
    // searchSelect live filter (rebuild only the list so the input keeps focus + cursor).
    function wireModal() {
      var modal = document.getElementById('modal');
      modal.addEventListener('click', function (e) {
        var t;
        // The Save dialog's two buttons (renderConfirmModal); its close button and the
        // backdrop fall through to the shared close below and save nothing.
        if (sheetIs('confirm') && e.target.closest && (t = e.target.closest('[data-confirm]'))) {
          confirmChoice(t.getAttribute('data-confirm'));
          return;
        }
        // The full-screen dialog's header: Done and ‹ keep the changes, × discards them. A
        // title that renames: its pencil makes it a name field, OK stores the name.
        if (sheetIs('edit') && e.target.closest) {
          // A select's list over the dialog (renderPickSheet): its dim layer and its × close
          // the list alone, as Escape does.
          if (e.target.closest('[data-psheet-close]')) { collapseSheetExpander(); return; }
          if (e.target.closest('[data-dlg-rename-ok]')) { commitRename(); return; }
          if (e.target.closest('[data-dlg-rename]')) { startRename(sheet.key); return; }
          if (e.target.closest('[data-dlg-done]') || e.target.closest('[data-dlg-back]')) { popDialog(); return; }
          if (e.target.closest('[data-dlg-close]')) { cancelDialog(); return; }
          // A row inside a dialog that opens another dialog (e.g. a slot's "Alert levels
          // and colors"): it stacks on top, ‹ comes back.
          if ((t = e.target.closest('[data-edit-sheet]'))) {
            openDialog(t.getAttribute('data-edit-sheet'), kickerFrom(t, true), true);
            return;
          }
          // A date row (a status bar's Countdown date): its wheels rise from the bottom over the
          // dialog (renderPickSheet), as a date's sheet does on a tab; the dialog stays.
          if ((t = e.target.closest('[data-date]'))) {
            dateWiring.flushPending();
            expanded = t.getAttribute('data-date');
            render();
            focusInModal(['.psheet .date-opt.on'], true);
            return;
          }
        }
        if (e.target.closest && (t = e.target.closest('[data-select-pick]'))) {
          var k = t.getAttribute('data-k'), v = t.getAttribute('data-select-pick');
          var next = t.getAttribute('data-select-next'), opens = t.getAttribute('data-select-sheet');
          var gone = t.getAttribute('data-select-replace');
          // A pick in a list expanded inside an edit sheet collapses that list and
          // leaves the sheet open, focus back on the row's trigger (the node render()
          // just rebuilt), or the trigger that handed the list on. An option that names a
          // select to pick next (meta.next) opens that select's list in its place, its search
          // empty, and stores nothing, or its own value first where it keeps it (meta.keep). One
          // that names a dialog (meta.sheet) stores its value and opens that dialog over this
          // one, unless it is this one; one that also names an open dialog (meta.replace) opens it
          // in that one's place instead (replaceDialog). In a tab's list, such an option stores its
          // value and opens that dialog in the list's place (a plugin countdown added, then its dialog), whose ×
          // puts back the settings as they were before the pick, the pick too; focus then goes to
          // the dialog's row where there is one, else to the list's own row. Anywhere else a pick
          // closes the select sheet, and leaves alone a palette open in the tab body, which
          // `expanded` may also hold.
          if (sheetIs('edit') && expanded) {
            if (opens && opens !== sheet.key) {
              setValue(k, v);
              handedFrom = null;
              if (!gone || !replaceDialog(opens, gone)) { openDialog(opens, kickerFrom(t, true), true); }
              return;
            }
            if (next) {
              handedFrom = { key: next, back: backTo() };
              if (t.getAttribute('data-select-keep')) { setValue(k, v); }
              expanded = next;
              selectQuery = '';
              render();
              focusExpanded();
              return;
            }
            var back = backTo();
            setValue(k, v);
            handedFrom = null;
            expanded = null;
            render();
            focusInModal(back);
            return;
          }
          if (opens && sheetIs('select')) {
            var before = Object.assign({}, S);
            var from = document.querySelector ? document.querySelector('[data-select="' + k + '"]') : null;
            setValue(k, v);
            openDialog(opens, kickerFrom(from, false), false,
              { focusTo: '[data-edit-sheet="' + opens + '"], [data-select="' + k + '"]' }, before);
            return;
          }
          setValue(k, v);
          closeModal(); return;
        }
        // Edit-sheet controls: the sheet renders ordinary rows inside the dialog,
        // so the SAME shared control cases #scroll dispatches must work here —
        // one matcher (controlClick) instead of a hand-curated duplicate list.
        // render() repaints the dialog's innerHTML in place (the sheet is
        // unchanged), so the sheet stays open throughout. The edit gate keeps
        // clicks inside date/select sheets out of the control cases.
        // A select row in the dialog opens its options in the sheet over it
        // (renderPickSheet); a second tap on its trigger closes them.
        if (sheetIs('edit') && e.target.closest && (t = e.target.closest('[data-select]'))) {
          var sk = t.getAttribute('data-select');
          handedFrom = null;
          expanded = (expanded === sk ? null : sk);
          selectQuery = '';
          render();
          // A tap that opened nothing (render() dropped the key) lands back on the trigger.
          if (expanded) { focusExpanded(); } else { focusInModal(['[data-select="' + sk + '"]']); }
          return;
        }
        if (sheetIs('edit') && e.target.closest && controlClick(e)) { return; }
        var dateKey = openDateKey();
        if (dateKey && e.target.closest && (t = e.target.closest('.date-opt'))) {
          var wheel = t.closest('[data-date-wheel]');
          if (!wheel) { return; }
          dateWiring.flushPending();
          var parts = parseDateParts(S[dateKey]);
          parts[wheel.getAttribute('data-date-wheel')] =
            parseInt(t.getAttribute('data-date-value'), 10);
          S[dateKey] = dateValueFromParts(parts);
          render();
          return;
        }
        // Backdrop light-dismiss: a ::backdrop click targets the dialog element itself. So
        // does a tap on any bare patch of the sheet, which is why no sheet child may carry
        // an outer margin (see .ssel-search-wrap in renderSelectModal).
        // (A full-screen dialog has no backdrop to tap: a bare patch of it is not a way out.)
        if ((e.target.closest && e.target.closest('[data-select-close]'))
            || (e.target === modal && !sheetIs('edit'))) {
          closeModal(); return;
        }
      });
      // Escape fires the dialog's native `cancel`: the page closes one layer itself (stepBack,
      // a name being typed keeping its old name) instead of letting the dialog self-close.
      modal.addEventListener('cancel', function (e) {
        e.preventDefault();
        stepBack(false);
      });
      // Edit-sheet text fields (warn/danger thresholds …) get the same live-input /
      // pre-edit / commit path as #scroll's text rows; liveTextInput's data-k guard
      // keeps the searchSelect's search box out of S.
      modal.addEventListener('keydown', navRowKey);
      // A dialog title's name field: Enter stores the name as OK does; leaving the field for
      // anything but OK stores it too, without a repaint, so the tap that took the focus lands
      // (its own repaint shows the title again).
      modal.addEventListener('keydown', function (e) {
        var inp = (e.key === 'Enter' || e.keyCode === 13) && e.target.closest && e.target.closest('[data-dlg-rename-in]');
        if (inp) {
          e.preventDefault();
          commitRename(inp.value);
        }
      });
      modal.addEventListener('focusout', function (e) {
        var inp = e.target.closest && e.target.closest('[data-dlg-rename-in]');
        var to = e.relatedTarget;
        if (!inp || !renaming || (to && to.closest && to.closest('[data-dlg-rename-ok]'))) { return; }
        storeRename(inp.value);
        renaming = null;
        backSteps.sync();
      });
      modal.addEventListener('input', liveTextInput);
      modal.addEventListener('focusin', captureTextPreEdit);
      modal.addEventListener('change', commitTextChange);
      modal.addEventListener('input', function (e) {
        var sb = e.target.closest('[data-select-search]');
        if (!sb) { return; }
        var sk = sb.getAttribute('data-select-search');
        selectQuery = sb.value;
        var list = document.querySelector('[data-ssel-list="' + sk + '"]');
        if (list) {
          var item = resolveRowItem(findItem(sk), { value: S[sk] }, { S: S, ENV: ENV });
          list.innerHTML = renderSelectOptions(item, S[sk], selectQuery, resolveRecommended(item, S, ENV),
            disabledOptionValues(item, evalCtx()), resolvePictures(item, S, ENV, USERDATA));
        }
      });
      // The wheel settle/commit lives with the date picker (createDateWiring).
      modal.addEventListener('scroll', dateWiring.onModalScroll, true);
      // Swipe-down-to-dismiss: only arms when the list is already at the top, so a downward
      // swipe mid-list still scrolls the list. Once armed, dragging down follows the finger
      // (translateY) and closes past a threshold; a shorter drag snaps back.
      var dragY = null, dragging = false;
      modal.addEventListener('touchstart', function (e) {
        // A date wheel must not settle (and re-render) under a finger that is still down.
        dateWiring.onModalTouch(e);
        var list = modal.querySelector('.ssel-list');
        var wheel = e.target.closest && e.target.closest('[data-date-wheel]');
        var header = e.target.closest && e.target.closest('.ssel-modal-hdr');
        var canDragDate = Boolean(sheetIs('date')
          && (header || (wheel && wheel.scrollTop <= 0)));
        // A full-screen dialog is no sheet to swipe away: only a select sheet arms.
        var canDragSelect = Boolean(sheetIs('select') && list && list.scrollTop <= 0);
        dragY = (canDragDate || canDragSelect) ? e.touches[0].clientY : null;
        dragging = false;
        modal.style.transition = '';
      }, { passive: true });
      modal.addEventListener('touchmove', function (e) {
        if (dragY == null || rangeWiring.isDragging()) { return; }
        var dy = e.touches[0].clientY - dragY;
        if (dy <= 0) { if (dragging) { modal.style.transform = ''; dragging = false; } return; }
        dragging = true;
        e.preventDefault();            // hold the list still while the sheet follows the finger
        modal.style.transform = 'translateY(' + dy + 'px)';
      }, { passive: false });
      modal.addEventListener('touchend', function (e) {
        dateWiring.onModalTouch(e);   // the release re-arms a wheel's held-back settle
        if (dragY != null && dragging) {
          if (e.changedTouches[0].clientY - dragY > 90) { closeModal(); }
          else { modal.style.transition = 'transform .2s ease'; modal.style.transform = ''; }
        }
        dragY = null; dragging = false;
      }, { passive: true });
      modal.addEventListener('touchcancel', dateWiring.onModalTouch, { passive: true });
      // Threshold sliders live in the edit sheet: the same shared range drag/keyboard
      // handlers (and the scale-max commit) #scroll carries must work here too.
      modal.addEventListener('focusout', rangeWiring.commitMaxEdit);
      rangeWiring.wireRangeEvents(modal);
    }

    // Copy `text` to the clipboard from a [data-copy] control. Prefer the async Clipboard API (works
    // in the Core Devices app's WKWebView); fall back to a hidden-textarea execCommand for older
    // webviews or when the promise rejects (e.g. no permission). No in-app confirmation toast — the
    // phone shows its own "Copied" notification.
    function copyText(text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {}, function () { legacyCopy(text); });
        return;
      }
      legacyCopy(text);
    }
    // The textarea goes into the open dialog when there is one (ui.js layer): showModal() makes
    // everything outside it inert, so a textarea on the body can't be selected and copies nothing
    // (My presets' Copy, a sheet's [data-copy]).
    function legacyCopy(text) {
      var host = ui.layer() || document.body;
      var before = document.activeElement;
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '-1000px';
        host.appendChild(ta);
        ta.select(); ta.setSelectionRange(0, text.length);
        var done = document.execCommand('copy');
        host.removeChild(ta);
        if (before && before.focus) { before.focus(); }
        return done;
      } catch (e) { return false; }
    }
    // Expose the copy handler so overlays outside #scroll (the onboarding wizard) can wire their own
    // [data-copy] clicks through the same clipboard + toast path.
    PConf.copyText = copyText;

    // Save: run submit hooks, serialize, flash the toast, then return to the watch.
    function save() {
      snapShownOptions(SCHEMA, S, ENV, INITIAL);
      // S as Save stores it (PConf.hooks.onNormalize), in place: the submit hooks and the blob
      // read the stored settings, not what a pane holds for the screen.
      var settled = PConf.hooks.runNormalize(S, ENV);
      if (settled !== S) { restoreState(S, settled); }
      PConf.hooks.runSubmit(hookCtx);
      var blob = serialize(SCHEMA, S, ENV);
      var el = document.getElementById('toast');
      el.textContent = 'Settings saved ✓';
      el.classList.add('show');
      // The page is leaving: the phone's Back takes no step that could cancel the save.
      backSteps.stop();
      setTimeout(function () { location.href = RETURN_TO + encodeURIComponent(JSON.stringify(blob)); }, 300);
    }
    /**
     * Close the settings page without saving, as the phone's Back always did: RETURN_TO with nothing
     * after it, which the Pebble app takes as a close that hands PKJS no settings.
     * @returns {void}
     */
    function leave() {
      backSteps.stop();
      location.href = RETURN_TO;
    }
    /**
     * The phone's Back with nothing open on the page (its base layer, back-steps.js): on another tab
     * the tab the page opened on comes back; there, changes not saved yet ask first (Save or Discard,
     * confirmChoice), and with none the page closes. A page that cannot open a <dialog> closes, as
     * Back always did.
     * @returns {void}
     */
    function baseBack() {
      if (PConf.hooks.runBack()) { return; }
      if (activeTab !== startTab) { gotoTab(startTab); return; }
      if (!hasChanges()) { leave(); return; }
      askFirst({
        title: 'Save your changes?',
        body: 'Your changes are not saved yet.',
        actionLabel: 'Save',
        confirmLabel: 'Discard',
        /**
         * Its action saves as the Save button does; its second button leaves without the changes.
         * @param {string} which 'action' | 'save'.
         * @returns {void}
         */
        choose: function (which) {
          closeModal(true);
          if (which === 'action') { requestSave(); } else { leave(); }
        }
      }, ['[data-confirm="action"]'], leave);
    }
    /**
     * The Save button: saves at once, unless a row needs attention
     * (PConf.attentionResolvers, findAttention) — then the confirm dialog opens first,
     * offering the fix and "Save anyway". It never stands between the user and a save:
     * no attention, an attention without a title, a resolver that throws, or a page that
     * cannot open a <dialog> (no showModal) all save straight away. Only the Save
     * button asks; the setup wizard's own finish saves directly (runReady's save).
     * @returns {void}
     */
    function requestSave() {
      var found = null;
      try { found = findAttention(SCHEMA, { S: S, ENV: ENV, evalCtx: evalCtx() }); } catch (err) { found = null; }
      if (!found || !found.attention.title) { save(); return; }
      var att = found.attention;
      // Save sits outside the dialog, inert while a sheet is open, so no sheet is open here.
      askFirst({
        title: att.title,
        body: att.body,
        actionLabel: att.actionLabel,
        confirmLabel: att.confirmLabel,
        tab: found.tab,
        // The tab's pane that holds the row (the Graphs tab's Rain radar for the radar key),
        // so the fix opens over the row it belongs to, not the tab's first pane.
        pane: found.section.pane || null,
        sheet: att.sheet || resolveEditSheet(found.item, S, ENV)
          || (found.section.sheetOnly ? found.section.sheetId : null)
      }, ['[data-confirm="action"]', '[data-confirm="save"]'], save);
    }

    /**
     * A tap on one of the confirm dialog's buttons. A dialog with choose (Revert's, the phone's
     * Back's) says itself what they do. On the Save dialog, "save" closes it and saves exactly
     * as Save does; focus goes nowhere, the page is leaving. "action" closes it WITHOUT
     * saving and opens the fix on the row's tab (switchTab): that tab comes to the front
     * and the row's sheet opens over it, so closing the sheet lands on the row it
     * belongs to.
     * @param {string} which 'save' | 'action'.
     * @returns {void}
     */
    function confirmChoice(which) {
      var cf = sheet.confirm;
      if (cf.choose) { cf.choose(which); return; }
      if (which === 'save') {
        closeModal(true);
        save();
        return;
      }
      // The pane that holds the row (Graphs › Rain radar for the radar key), so the fix
      // opens over the row it belongs to, not the tab's first pane.
      if (cf.pane) { activePane[cf.tab || activeTab] = cf.pane; }
      switchTab(cf.tab || activeTab, cf.sheet ? { kind: 'edit', key: cf.sheet } : null);
    }

    function wireSave() {
      document.getElementById('save').addEventListener('click', requestSave);
      var revertEl = document.getElementById('revert');
      if (revertEl && revertEl.addEventListener) { revertEl.addEventListener('click', requestRevert); }
      // Save and Revert follow every change, not only the ones a render() ends: a control
      // that paints in place (a slider's arrow-key nudge, a text field's commit), a page
      // module's own overlay (the screen editor, setup) and the dialogs all end in one of these
      // events. Captured on the document, so the check runs whatever handled the event; on the
      // next tick, so it sees what the handlers wrote. One timer serves a burst (a tap's
      // pointerup and click, a slider's drag, typing): the check normalizes and serializes
      // every setting, so it runs at most once per PAINT_SOON_MS.
      if (!document.addEventListener) { return; }
      var PAINT_SOON_MS = 100;
      var paintTimer = null;
      /**
       * Repaint Save and Revert once the burst of events this one belongs to is handled.
       * @returns {void}
       */
      var paintSoon = function () {
        if (paintTimer) { return; }
        paintTimer = setTimeout(function () { paintTimer = null; paintSave(); }, PAINT_SOON_MS);
      };
      ['click', 'input', 'change', 'keyup', 'pointerup'].forEach(function (type) {
        document.addEventListener(type, paintSoon, true);
      });
    }

    document.getElementById('appTitle').textContent = SCHEMA.appName;
    heal(SCHEMA, S, ENV);
    PConf.hooks.runLoad(hookCtx);
    wireTabBar();
    wireInputs();
    wireModal();
    wireSave();
    // The phone's Back closes the dialog's top layer as Escape does, but keeps a name being typed;
    // the dialog shows above every overlay of the page's own.
    backSteps.add({
      rank: 1,
      depth: openLayers,
      /** @returns {void} */
      close: function () { stepBack(true); }
    });
    // The page itself, below every layer: once a tap gave it an entry, the phone's Back with nothing
    // open stays on the page (baseBack).
    backSteps.add({
      base: true,
      /** @returns {number} */
      depth: function () { return 1; },
      close: baseBack
    });
    // Links to other sites through Pebble.openUrl where the app gives the page one (links.js).
    if (PConf.links && document.addEventListener) {
      PConf.links.wireLinks(document, typeof window !== 'undefined' ? window : null);
    }
    // Re-fit the sheet whenever the on-screen keyboard opens/closes or the viewport shifts.
    if (typeof window !== 'undefined' && window.visualViewport) {
      // Only react to keyboard open/close (resize). NOT visualViewport 'scroll' — that fires when
      // iOS pans the visual viewport during momentum/rubber-band list scrolling and would resize
      // the sheet mid-scroll, making it jump and flicker the header/spacer.
      window.visualViewport.addEventListener('resize', fitToKeyboard);
    }
    render();
    PConf.hooks.runReady({
      S: S, ENV: ENV, USERDATA: USERDATA, schema: SCHEMA, cfg: INJECTED_CFG || {},
      get: hookCtx.get, set: hookCtx.set, render: render, save: save,
      // Close the page without saving, as the phone's Back always did.
      leave: leave,
      // Write a value the way the page's own controls do: S, then the item's onChange hooks
      // (with optOldV, as if it had moved from there). No render: the caller repaints.
      setValue: setValue,
      // The id of the tab on screen right now. render() rebuilds only that tab, so a
      // block repainting from an async completion can skip a repaint no one would see
      // (and that would tear down a field the user is typing in on another tab).
      activeTab: function () { return activeTab; },
      // Bring a tab to the front, or a tab's section into view on its tab and pane, as a tab link
      // or a section link does: a page module's own link, outside the tab body and the dialogs
      // (the warnings list's fixes, warnings-panel.js).
      gotoTab: gotoTab,
      gotoSection: gotoSection,
      // Open a schema select/searchSelect in the shared bottom-sheet dialog. Used by the wizard,
      // which lives in its own overlay: the sheet is a showModal() top-layer dialog, so it renders
      // above that overlay. The engine sets S[key] on pick; onClose fires after any close.
      // Closing hands focus back to focusSel (a selector: the page's own trigger, e.g. New
      // graph), else to nothing on the page (the wizard's trigger lives in its overlay).
      openSheet: function (key, onClose, focusSel) {
        dateWiring.flushPending();
        sheet = { kind: 'select', key: key, close: { onClose: onClose || null, focusTo: focusSel || null } };
        selectQuery = '';
        render(); focusModal();
      },
      // Open a full-screen dialog (a sheetOnly section) as one opened from a tab: its × puts
      // back what it changed. opts.rename opens its title as the name field; opts.kicker says
      // where it opened from; opts.onClose runs after it closes; opts.focusBack (a selector)
      // names the page's own trigger focus goes back to (a graph's row); opts.overlay: it opens
      // over a page module's own overlay (the screen editor), so focus goes back to nothing on
      // the page. opts.nested: it opens over the dialog on screen, as a row inside that dialog
      // opens one (its ‹ steps back to it, its × puts back what the dialogs under it changed too,
      // the kicker the dialog's title unless opts.kicker says), for an action that sets up what
      // the new dialog shows first (a screen's forecast graph sheet's Edit graph); with no dialog
      // open it opens as from a tab.
      openDialog: function (id, opts) {
        var o = opts || {};
        renaming = o.rename ? id : null;
        if (o.nested && sheetIs('edit') && editStack.length) {
          openDialog(id, o.kicker || kickerFrom(null, true), true);
        } else {
          openDialog(id, o.kicker || tabLabel(activeTab), false,
            { onClose: o.onClose || null, focusTo: o.overlay ? null : (o.focusBack || undefined) });
        }
        if (!sheetIs('edit')) { return; }
        if (renaming) {
          var inp = document.getElementById('modal').querySelector('[data-dlg-rename-in]');
          if (inp && inp.focus) { inp.focus(); if (inp.select) { inp.select(); } }
        }
      },
      // Draw the open dialog's pinned block again in place (renderEditModal's pin), for a page
      // module's own field whose typing changes what the pin shows: a render would take the
      // field, its caret and the phone's keyboard away. No dialog with a pin open: nothing.
      repaintPin: function () {
        var id = openKey('edit');
        var sec = id ? findSheetSection(SCHEMA, id) : null;
        var fn = sec && sec.pinBlock ? PConf.blocks.get(sec.pinBlock) : null;
        var host = fn ? document.getElementById('modal').querySelector('.pin-blk') : null;
        if (!host) { return; }
        host.innerHTML = fn(S, ENV, USERDATA, { dialog: true, sheet: id,
          from: editStack.length > 1 ? editStack[editStack.length - 2].id : null }) || '';
      }
    });
    // The page is ready: what it holds now is where Revert goes back to.
    readySnap = Object.assign({}, S);
    readyBlob = blobOf(S);
    paintSave();

    if (SCHEMA.themeKey && typeof window !== 'undefined' && window.matchMedia) {
      var mqLight = window.matchMedia('(prefers-color-scheme: light)');
      if (mqLight.addListener) { mqLight.addListener(applyTheme); }
    }
  }

  PConf.engine = {
    serialize: serialize, hydrate: hydrate, boot: boot, initialCollapsed: initialCollapsed,
    initialTab: initialTab,
    esc: esc, renderControl: renderControl, renderRow: renderRow, renderSelectOptions: renderSelectOptions,
    renderSelectModal: renderSelectModal, renderDateModal: renderDateModal,
    renderEditModal: renderEditModal,
    formatDateValue: formatDateValue, parseDateParts: parseDateParts,
    dateValueFromParts: dateValueFromParts,
    parseRange: parseRange, formatRange: formatRange,
    snapToStep: snapToStep, moveThumb: moveThumb, renderRange: renderRange,
    thresholdValues: thresholdValues, resolveRangeItem: resolveRangeItem,
    paintThresholdRange: paintThresholdRange,
    parseRgb: parseRgb, formatRgb: formatRgb, rgbHex: rgbHex,
    setRgbChannel: setRgbChannel, renderRgb: renderRgb, paintRgb: paintRgb,
    renderTabBar: renderTabBar, renderBody: renderBody, resolveOptionsFrom: resolveOptionsFrom,
    selectTriggerLabel: selectTriggerLabel, findShownItem: findShownItem,
    resolveDefaultFrom: resolveDefaultFrom, resolveHint: resolveHint,
    resolveTheme: resolveTheme, infoIconsOn: infoIconsOn, snapShownOptions: snapShownOptions,
    fitSelectPeek: fitSelectPeek,
    resolveStaticText: resolveStaticText, resolveAttention: resolveAttention,
    findAttention: findAttention, renderConfirmModal: renderConfirmModal,
    // Defaults as stored (storedDefault), and as a theme converts them (moreBaseline: the
    // colours and bar mode a light theme starts on count as its defaults), for the setup
    // wizard's forecast looks.
    storedDefault: storedDefault, themedDefaults: moreBaseline,
    // Settings put back in place (the presets' Apply and its Undo, a graph style's settle).
    restoreState: restoreState,
    // The settings as a visit holds them (the heals, then the page-only rows): the presets' Apply
    // and on check.
    heal: heal,
    // What a choice row offers and a color row's swatches, as its control reads them: whether a
    // row takes a value (accepts-value.js) reads them too.
    optionHasValue: optionHasValue, palette: PALETTE
  };
})();
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    serialize: PConf.engine.serialize, hydrate: PConf.engine.hydrate, boot: PConf.engine.boot,
    initialCollapsed: PConf.engine.initialCollapsed, initialTab: PConf.engine.initialTab,
    blocks: PConf.blocks, icons: PConf.icons, hooks: PConf.hooks, onChange: PConf.onChange,
    esc: PConf.engine.esc, renderControl: PConf.engine.renderControl, renderRow: PConf.engine.renderRow,
    renderSelectOptions: PConf.engine.renderSelectOptions,
    renderSelectModal: PConf.engine.renderSelectModal,
    renderDateModal: PConf.engine.renderDateModal,
    renderEditModal: PConf.engine.renderEditModal,
    formatDateValue: PConf.engine.formatDateValue,
    parseDateParts: PConf.engine.parseDateParts,
    dateValueFromParts: PConf.engine.dateValueFromParts,
    parseRange: PConf.engine.parseRange, formatRange: PConf.engine.formatRange,
    snapToStep: PConf.engine.snapToStep, moveThumb: PConf.engine.moveThumb,
    renderRange: PConf.engine.renderRange,
    thresholdValues: PConf.engine.thresholdValues,
    resolveRangeItem: PConf.engine.resolveRangeItem,
    paintThresholdRange: PConf.engine.paintThresholdRange,
    parseRgb: PConf.engine.parseRgb, formatRgb: PConf.engine.formatRgb,
    rgbHex: PConf.engine.rgbHex, setRgbChannel: PConf.engine.setRgbChannel,
    renderRgb: PConf.engine.renderRgb, paintRgb: PConf.engine.paintRgb,
    rangeResolvers: PConf.rangeResolvers, badgeResolvers: PConf.badgeResolvers,
    displayResolvers: PConf.displayResolvers, hintResolvers: PConf.hintResolvers,
    pictureResolvers: PConf.pictureResolvers,
    renderTabBar: PConf.engine.renderTabBar, renderBody: PConf.engine.renderBody,
    resolveOptionsFrom: PConf.engine.resolveOptionsFrom,
    selectTriggerLabel: PConf.engine.selectTriggerLabel,
    findShownItem: PConf.engine.findShownItem,
    resolveDefaultFrom: PConf.engine.resolveDefaultFrom,
    resolveHint: PConf.engine.resolveHint,
    resolveTheme: PConf.engine.resolveTheme,
    infoIconsOn: PConf.engine.infoIconsOn,
    snapShownOptions: PConf.engine.snapShownOptions,
    fitSelectPeek: PConf.engine.fitSelectPeek,
    checkWriters: PConf.checkWriters,
    attentionResolvers: PConf.attentionResolvers,
    whenResolvers: PConf.whenResolvers,
    resolveStaticText: PConf.engine.resolveStaticText,
    resolveAttention: PConf.engine.resolveAttention,
    findAttention: PConf.engine.findAttention,
    renderConfirmModal: PConf.engine.renderConfirmModal,
    restoreState: PConf.engine.restoreState,
    heal: PConf.engine.heal
  };
}
