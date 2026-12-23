// src/pkjs/page/settings/wizard/wizard.js — ES5, WebView. The first-run setup wizard: its steps, the picker they
// share and the overlay they run in. It opens by itself until onboarding is done (shouldShow), and
// again from Setup › Misc › Run setup again. Its parts live beside it: the styles (wizard-css.js),
// the Screens step's data (wizard-screens.js), the forecast step's looks and preview
// (wizard-forecast.js), the finishing defaults (wizard-finish.js) and the Tomorrow.io card
// (wizard-upsell.js). Driven in the tests through its real handlers on a fake DOM
// (test/helpers/wizard-dom.js).
//
// Each step is one screen: a progress bar and Back on top, the step in the middle, one primary
// button at the bottom. The layout and theme steps share a picker: the watch, large, showing the
// Default screen with the selected option, with the options as a segmented control below it (a
// radio group: tap, swipe the watch, or use the arrow keys). Every step draws the watch's own
// screens live (preview-watch.js, as the Watchface tab does), from the settings as they stand.
// Nothing is written until the user picks. The forecast graph comes first, then the layout picks the
// Default screen around it and the Screens step the flick screens (screens-page.js writes both, as the
// Watchface tab's screen editor does).
/* global PConf, Intl, navigator, document, console, VIEW_CYCLE, COUNTRY_DEFAULTS */
var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
    : (typeof window !== 'undefined' && window.PConf) ? window.PConf
    : (typeof PConf !== 'undefined' && PConf) ? PConf
    : {};
(function () {
    // Dual-context (see line-style.js): CommonJS modules under Node, the globals of the files
    // concatenated ahead of this one in the page (scripts/build-config-page.js APP_FILES).
    var node = typeof require !== 'undefined';
    var CD = node ? require('../../../settings/domain/country-defaults.js') : COUNTRY_DEFAULTS;
    var CSS = node ? require('./wizard-css.js') : window.WizardCss;
    var SCREENS = node ? require('./wizard-screens.js') : window.WizardScreens;
    var FORECAST = node ? require('./wizard-forecast.js') : window.WizardForecast;
    // The screens: their lists (screens.js), their writes and pictures (screens-page.js, the
    // Watchface tab's) and their compile (view-cycle.js).
    var M = node ? require('../../../layout/domain/screens.js') : window.Screens;
    var SP = node ? require('../../layout/screens-page.js') : window.ScreensPage;
    // A screen's calendar (screen-presets.js calOf): the screens setup adds show the Default's.
    var PRESETS = node ? require('../../layout/screen-presets.js') : window.ScreenPresets;
    var VC = node ? require('../../../layout/domain/view-cycle.js') : VIEW_CYCLE;
    // Your graphs (Pebble Time 2): the forecast step sets the one its picture draws.
    var GS = node ? require('../../../forecast-graphs/domain/graph-styles.js') : window.GraphStyles;
    // A screen's graph display (Pebble Time 2, docs/adr/0017): a look's High and low, shading and
    // grid lines go onto the forecast step's screen, as its length does.
    var GD = node ? require('../../../forecast-graphs/domain/graph-display.js') : window.GraphDisplay;
    // The days a Forecast length draws (forecast-span-hours.js daysOfLength).
    var spanHours = node ? require('../../../weather/domain/forecast-span-hours.js') : window.ForecastSpanHours;
    // Where the watch places a screen's bands: a round watch's graph, which its long span's hours fit.
    var WL = node ? require('../../layout/watch-layout.js') : window.WatchLayout;
    var FINISH = node ? require('./wizard-finish.js') : window.WizardFinish;
    var UPSELL = node ? require('./wizard-upsell.js') : window.WizardUpsell;
    // The page's history entries, one per layer open: the phone's Back steps back through setup.
    var BACK = node ? require('../../../config-ui/lib/back-steps.js') : PConf.backSteps;
    // The page's shared parts (config-ui/lib/ui.js): the overlay's styles go on the page through it.
    var kit = node ? require('../../../config-ui/lib/ui.js') : PConf.ui;

    /**
     * The steps. `when` names the env fact a step needs: the Screens step where the watch has a
     * screen to flick to (radar, false on aplite, whose one screen leaves nothing to add); the theme
     * where the watch ships the light polarity (themePolarity, compiled out on aplite); the forecast
     * step where it draws the line styles its looks are made of (lineStyles, false on aplite). The
     * forecast graph comes first, the screen the rest is chosen around (the owner's ask, 2026-11-15):
     * the layout then makes the Default screen around it (on the Pebble Time 2 a 3- or 5-day graph
     * with Daily summary or a calendar: the owner's, 11 Dec), and the Screens step adds flick screens
     * to it, on the Pebble Time 2 a second forecast over the other length (beside 24 hours the 5-day
     * graph with Daily summary over it). The theme comes last; a pick lays the forecast's look on
     * again where its conversion moved it (pickTheme). `summary` gives the last step's rows.
     */
    var STEPS = [
        { id: 'welcome', title: 'Welcome to WarnWeather', body: stepWelcome, summary: welcomeRows },
        { id: 'forecast', when: 'lineStyles', title: 'Choose a forecast graph', body: stepForecast, summary: forecastRow },
        { id: 'layout', title: 'Choose your layout', body: stepLayout, summary: pickerRow('Layout', 'layoutPreset', 'layout') },
        { id: 'screens', when: 'radar', title: 'Flick to switch screens', body: stepScreens, summary: screensRows },
        { id: 'theme', when: 'themePolarity', title: 'Choose a theme', body: stepTheme,
            summary: pickerRow('Theme', 'theme', 'theme') },
        { id: 'done', title: 'You’re all set', body: stepDone }
    ];
    var STEP = {};
    STEPS.forEach(function (step) { STEP[step.id] = step; });

    /**
     * The step ids this watch runs, in order.
     * @param {Object} env Config-UI env facts.
     * @returns {Array.<string>}
     */
    function buildSteps(env) {
        return STEPS.filter(function (step) { return !step.when || env[step.when]; })
            .map(function (step) { return step.id; });
    }

    /**
     * Whether the wizard should open by itself: whenever onboarding hasn't been completed. Not "the
     * config has no keys": PKJS seeds the full defaults blob on the first boot, before any settings
     * page can open, so a fresh install never arrives empty. Existing installs are marked onboarded
     * by a one-time phone-side migration (settings/domain/migrations/onboarding.js), so only a fresh install, or one
     * just reset, still reads false here.
     * @param {?Object} cfg Raw injected saved config.
     * @returns {boolean} True to open.
     */
    function shouldShow(cfg) {
        return !(cfg && cfg.onboardingDone);
    }

    // The layouts, in the order of Add a screen's 24-hour cards (the owner's, 11 Dec: "no calendar
    // options should come last... first compact"; screen-presets.js CARD_RANK).
    var LAYOUT_OPTS = [['Compact', 'compactCal'], ['Full calendar', 'fullCal'], ['No calendar', 'noCal']];
    var LAYOUT_DESC = {
        fullCal: 'Shows a three-row calendar above the forecast, with today highlighted.',
        compactCal: 'Shows a two-row calendar, which leaves more room for the forecast.',
        noCal: 'Shows a big clock and the date above a full-size forecast.'
    };
    // A round watch's calendar goes under the graph (screen-presets.js A ROUND WATCH).
    var LAYOUT_DESC_ROUND = Object.assign({}, LAYOUT_DESC, {
        fullCal: 'Shows a three-row calendar below the forecast, with today highlighted.',
        compactCal: 'Shows a two-row calendar below the forecast, which leaves the graph more room.'
    });
    // The layouts of a 3- or 5-day graph (the owner's, 11 Dec: "the 5 day with the daily summary or
    // with a calendar"; Pebble Time 2): a calendar, or Daily summary beside the graph (under a 3-day
    // one, over a 5-day one: screen-presets.js near) or above the clock, in the order of Add a
    // screen's 3-day and 5-day cards (the owner's, 11 Dec: "first compact and then daily summary").
    var DAYS_LAYOUT_OPTS = [['Compact', 'compactCal'], ['Daily summary', 'daily'], ['Summary on top', 'dailyTop'],
        ['Full calendar', 'fullCal']];
    // A round watch has no room for it above the clock (screen-presets.js KINDS `rect`).
    var DAYS_LAYOUT_OPTS_ROUND = DAYS_LAYOUT_OPTS.filter(function (o) { return o[1] !== 'dailyTop'; });
    // schema.js' two theme selects: colour watches get four, black-and-white ones dark and light.
    var THEME_OPTS_COLOR = [['Dark', 'dark'], ['Light', 'light'], ['B&W', 'bw'], ['B&W inverted', 'bw-light']];
    var THEME_OPTS_BW = [['Dark', 'dark'], ['Light', 'light']];
    var THEME_DESC = {
        dark: 'Shows white text and lines on a black background. This is the default.',
        light: 'Shows black text and lines on a white background.',
        bw: 'Looks like a black-and-white Pebble: white on black, with patterns instead of colors.',
        'bw-light': 'Looks like a black-and-white Pebble: black on white, with patterns instead of colors.'
    };

    /**
     * The pickers. `options` and `desc` read the run; `selected` is read off the settings (the
     * layout from the Default screen, the forecast look from the graph, the length from the
     * forecast step's screen): only a highlight, the settings change on a real pick alone; `write`
     * replaces the plain write; `graph` previews in the forecast step's screen, the others on the
     * picker's watch.
     */
    var PICKERS = {
        layoutPreset: {
            options: function () {
                return !defaultDays() ? LAYOUT_OPTS : run.env.round ? DAYS_LAYOUT_OPTS_ROUND : DAYS_LAYOUT_OPTS;
            },
            desc: function () { return defaultDays() ? daysLayoutDesc(defaultDays()) : layoutDesc(); },
            selected: currentLayout,
            write: pickLayout
        },
        theme: {
            options: function () { return run.env.color ? THEME_OPTS_COLOR : THEME_OPTS_BW; },
            desc: function () { return THEME_DESC; },
            write: pickTheme
        },
        forecastLook: {
            options: function () { return run.looks.map(function (r) { return [r.label, r.id]; }); },
            desc: function () {
                var out = {};
                run.looks.forEach(function (r) { out[r.id] = r.desc; });
                return out;
            },
            selected: function () { return currentLook().id; },
            write: pickLook,
            graph: true
        },
        // emery only (the forecast step draws it where a screen shows the forecast graph:
        // spanShown): the Forecast length of the step's screen (docs/adr/0016), 24 hours, 3 days or
        // 5 days (wizard-forecast.js setupSpanOptions: the owner's, 11 Dec), each said in the screen
        // editor's words (screens-page.js LENGTH_DESC).
        forecastHours: {
            options: function () { return FORECAST.setupSpanOptions(lookSettings(), run.env); },
            desc: function () { return Object.assign({}, SP.LENGTH_DESC, FORECAST.SPAN_DESC); },
            selected: function () { return FORECAST.spanOf(lookSettings(), run.env); },
            write: writeLength,
            graph: true
        }
    };

    // The page around the wizard: its ready ctx, kept for "Run setup again".
    var page = { ctx: null };
    // One setup run, null while none is open (newRun).
    var run = null;

    /**
     * A setup run's state, every field with its starting value.
     * @param {Object} ctx The page's ready ctx.
     * @param {boolean} fresh Opened by itself on a fresh install (else "Run setup again").
     * @returns {Object} The run.
     */
    function newRun(ctx, fresh) {
        return {
            ctx: ctx, env: ctx.ENV, steps: buildSteps(ctx.ENV), idx: 0, overlay: null,
            // The screen the Screens step shows big (the Default when the step opens), and whether
            // this run turned the rain radar on for the Rain radar screen it added (addTemplate).
            screenIdx: 0, radarOnForScreen: false,
            // The screens this run added (their template ids: a layout picked after follows them
            // with its calendar, and the second forecast screen the forecast step: followSecond).
            added: [],
            // Where a swipe on the picker's preview started; the latest redraw of its watch.
            touch: null, picSeq: 0,
            // The summary has been shown (footer); a Tomorrow.io key was typed in this run.
            reachedDone: false, tioTyped: false,
            // Where focus goes when setup closes onto the page: the row that re-ran it.
            returnFocus: fresh ? null : '[data-action="startWizard"]',
            // The overlay's own layer for the phone's Back (back-steps.js): Run setup again opens it
            // with a tap, which gives it a history entry; opened by itself it has none, and Back on
            // its first step leaves the page.
            overlayLayer: fresh ? 0 : 1,
            // The forecast step's looks, and "Your own" (its values and length: refreshLooks). The
            // look picked in this run, which the picker marks while the graph still draws it: two
            // looks can draw alike on a watch (Clean and Classic on a light theme, where the theme
            // starts the bars Solid, and on a black-and-white watch), and the pick names which.
            looks: null, own: null, lookId: null
        };
    }

    function esc(s) { return PConf.engine.esc(s); }
    function indexOfCode(opts, code) {
        for (var i = 0; i < opts.length; i += 1) { if (opts[i][1] === code) { return i; } }
        return 0;
    }
    function labelFor(opts, val) {
        for (var i = 0; i < opts.length; i += 1) { if (opts[i][1] === val) { return opts[i][0]; } }
        return '';
    }
    /**
     * A setting's value as the settings page names it (the schema's own option label), so the
     * summary reads like the tabs it points to: the first of the key's items that names it ('theme'
     * has two selects, and only the colour one names bw / bw-light).
     * @param {string} key Setting messageKey.
     * @param {*} value Stored value.
     * @returns {string} The label, or '' when the schema has none for it.
     */
    function settingLabel(key, value) {
        var items = FINISH.itemsOf(run.ctx.schema, key), label = '';
        for (var i = 0; i < items.length && !label; i += 1) {
            label = labelFor(PConf.engine.resolveOptionsFrom(items[i], run.ctx.S) || [], value);
        }
        return label;
    }
    /**
     * A picker's value as the picker named it (the summary repeats what was tapped): the option it
     * shows as picked, else, for a stored value it doesn't offer, the settings page's name.
     * @param {string} group A picker.
     * @returns {string} Label.
     */
    function pickedLabel(group) {
        var v = highlighted(group);
        return labelFor(PICKERS[group].options(), v) || settingLabel(group, run.ctx.S[group]);
    }
    /**
     * Whether the phone asks for less motion: the preview then swaps without its fade.
     * @returns {boolean} True under prefers-reduced-motion.
     */
    function reducedMotion() {
        return Boolean(typeof window !== 'undefined' && window.matchMedia
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    /**
     * Derive the country's settings onto the shared state.
     * @param {Object} S Live settings.
     * @returns {void}
     */
    function applyDerived(S) {
        var m = CD.mapCountry(S.holidayCountry);
        S.provider = m.provider;
        // The country's Rainbow pick is "Rainbow (limited)" ('rainbow'); a radar already on
        // "Rainbow (own key)" ('rainbowkey') stays there.
        var ownKey = S.radarProvider === 'rainbowkey' && m.radarProvider === 'rainbow';
        S.radarProvider = ownKey ? 'rainbowkey' : m.radarProvider;
        S.temperatureUnits = m.temperatureUnits;
        S.windUnits = m.windUnits;
        S.distanceUnits = m.distanceUnits;
        S.weekStartDay = m.weekStartDay;
        S.dateSlotFullFormat = m.dateSlotFullFormat;
    }

    // --- the watch the pickers show ---
    /**
     * The watch showing the Default screen as the screen editor draws it (screenPic), from the
     * live settings: what the Layout and Theme pickers have picked, and the welcome's first look.
     * @param {string} [label] What it shows, for assistive tech (none: the caption beside it says).
     * @returns {string} HTML.
     */
    function watchHtml(label) {
        return '<div class="wiz-watch" data-wiz-watch' + (label ? ' role="img" aria-label="' + esc(label) + '"' : '') + '>'
            + screenPic(run.ctx.S, 0, 'wd-').svg + '</div>';
    }

    // --- the forecast step ---
    /**
     * Where the forecast step's picture is: the first screen holding the forecast graph (the
     * Default, unless a screen of the user's own moved it).
     * @returns {{cycle: Array<?Object>, list: Array<Array<Object>>, i: number}} The screens'
     *   views and lists, and that screen's slot (-1 while no screen shows the forecast graph).
     */
    function forecastScreen() {
        var cycle = VC.screensCycle(run.ctx.S, run.env), list = screens(cycle);
        for (var i = 0; i < list.length; i += 1) {
            if (M.idxOf(list[i], 'fc') >= 0) { return { cycle: cycle, list: list, i: i }; }
        }
        return { cycle: cycle, list: list, i: -1 };
    }
    /**
     * The graph the forecast step sets: the one its picture draws. On the Pebble Time 2 that
     * screen can show another of your graphs than the first (graph-styles.js); the step then
     * reads and writes that one, so the picture and the watch follow a pick. Elsewhere, with
     * no screen showing the forecast graph and on a screen drawing a template's graph (Add a
     * screen's, which is none of yours to set), the first graph (the flat keys).
     * @returns {number} A graph style index.
     */
    function lookStyle() {
        var at = forecastScreen(), screen = at.i >= 0 ? at.list[at.i] : null;
        var fc = screen ? screen[M.idxOf(screen, 'fc')] : null;
        var k = fc ? GS.styleOf(fc.style) : 0;
        return run.env.graphStyles && !GS.isTemplate(k) && GS.exists(run.ctx.S, k) ? k : 0;
    }
    /**
     * The Forecast length the forecast step's screen draws (screens-page.js lengthNow: its own, else
     * the one its graph stores, docs/adr/0016); with no screen showing the forecast graph, the one
     * the step's graph stores.
     * @returns {string} one of graph-styles.js LENGTHS
     */
    function lookLength() {
        var at = forecastScreen(), screen = at.i >= 0 ? at.list[at.i] : null;
        return screen ? SP.lengthNow(run.ctx.S, screen[M.idxOf(screen, 'fc')])
            : GS.storedLength(GS.settingsFor(run.ctx.S, lookStyle()));
    }
    /**
     * Whether the forecast step shows its Forecast length: on a watch with a length per screen
     * (emery) while a screen shows the forecast graph, the screen the length is set on.
     * @returns {boolean}
     */
    function spanShown() { return Boolean(run.env.forecastSpan) && forecastScreen().i >= 0; }
    /**
     * The forecast step's screen's own graph display (Pebble Time 2, docs/adr/0017: graph-display.js
     * ofBlock): null on every other watch, and while the screen has none of its own.
     * @returns {?Object} graph key -> value
     */
    function lookDisplay() {
        var at = forecastScreen(), screen = at.i >= 0 ? at.list[at.i] : null;
        return run.env.graphStyles && screen ? GD.ofBlock(screen[M.idxOf(screen, 'fc')]) : null;
    }
    /**
     * The settings as the forecast step's graph draws them: its own (graph-styles.js settingsFor)
     * at its screen's length (lookLength), the screen's own display over them (lookDisplay).
     * @returns {Object}
     */
    function lookSettings() {
        return GD.over(GS.atLength(GS.settingsFor(run.ctx.S, lookStyle()), lookLength()), lookDisplay());
    }
    /**
     * Write values of the forecast step's graph the way the settings page does: the first
     * graph's through its own keys, as its controls write them (their hooks run), another
     * graph's into its record, as the Graphs tab stores it; on the Pebble Time 2 their display
     * onto the step's screen too (writeDisplay). "Your own" shows the display as the step's screen
     * did (lookSettings), which may be the screen's own (docs/adr/0017), so it puts back each as it
     * was when setup opened: the graph's display as the graph stored it, and the screen's own.
     * @param {Object<string, *>} values Graph setting -> value.
     * @returns {void}
     */
    function writeGraph(values) {
        var S = run.ctx.S, k = lookStyle(), own = Boolean(run.own) && values === run.own.values;
        var graph = values;
        if (own) {
            graph = Object.assign({}, values);
            Object.keys(run.own.graph || {}).forEach(function (key) {
                if (Object.prototype.hasOwnProperty.call(graph, key)) { graph[key] = run.own.graph[key]; }
            });
        }
        if (!k) {
            Object.keys(graph).forEach(function (key) { run.ctx.setValue(key, graph[key]); });
        } else {
            run.ctx.setValue('graphStyles', GS.withStyle(S, k, Object.assign(GS.valuesOf(S, k), graph)));
        }
        if (own) { putDisplay(run.own.display); } else { writeDisplay(values); }
        followSecond();
    }
    /**
     * Write the display among a look's values (its High and low, its shading: graph-display.js
     * ofValues) onto the forecast step's screen, its own from then on, as the screen editor's
     * forecast graph sheet stores them (docs/adr/0017), beside the screen's other own values, with
     * setup's grid lines (wizard-forecast.js SETUP'S GRID LINES). Only on the Pebble Time 2, whose
     * screens each have a display of their own.
     * @param {Object<string, *>} values Graph setting -> value.
     * @returns {void}
     */
    function writeDisplay(values) {
        var at = forecastScreen(), list = at.i >= 0 ? at.list[at.i] : null, own = GD.ofValues(values);
        if (!run.env.graphStyles || !list || !own) { return; }
        var fc = list[M.idxOf(list, 'fc')];
        putDisplay(Object.assign({}, GD.ofBlock(fc), own, FORECAST.setupGrid()));
    }
    /**
     * A screen's display with setup's grid lines laid over it (wizard-forecast.js SETUP'S GRID
     * LINES) while the forecast step's graph is one of setup's looks (currentLook), picked or the
     * one the picker marks (the owner, 19 Dec); as it is under "Your own".
     * @param {?Object} display Graph key -> value, or null.
     * @returns {?Object}
     */
    function withSetupGrid(display) {
        return run.looks && FORECAST.lookOf(currentLook().id) ? Object.assign({}, display, FORECAST.setupGrid()) : display;
    }
    /**
     * Make these values the forecast step's screen's own display, exactly (graph-display.js
     * onBlock: null for none of its own), on the Pebble Time 2; nothing is written while it holds
     * them already.
     * @param {?Object} display Graph key -> value, or null.
     * @returns {void}
     */
    function putDisplay(display) {
        var at = forecastScreen(), list = at.i >= 0 ? at.list[at.i] : null;
        if (!run.env.graphStyles || !list) { return; }
        var j = M.idxOf(list, 'fc');
        if (JSON.stringify(GD.ofValues(display)) === JSON.stringify(GD.ofBlock(list[j]))) { return; }
        var copy = M.copy(list);
        GD.onBlock(copy[j], display);
        SP.writeScreen(run.ctx.S, at.i, copy, run.env);
    }
    /**
     * Write the Forecast length picked onto the forecast step's screen, its own from then on, as
     * the screen editor stores it (screens.js setOption, docs/adr/0016); on the Default its layout
     * follows (layoutAt: Daily summary beside a 3- or 5-day graph), and under one of setup's looks
     * setup's grid lines (wizard-forecast.js SETUP'S GRID LINES). A second
     * forecast screen this run added turns to the other length (followSecond).
     * @param {string} v A length (graph-styles.js LENGTHS).
     * @returns {void}
     */
    function writeLength(v) {
        var at = forecastScreen(), list = at.i >= 0 ? at.list[at.i] : null;
        if (list) {
            var j = M.idxOf(list, 'fc'), next = M.setOption(list, j, 'len', String(v));
            if (run.env.graphStyles) { GD.onBlock(next[j], withSetupGrid(GD.ofBlock(next[j]))); }
            SP.writeScreen(run.ctx.S, at.i, at.i === 0 ? layoutAt(next, String(v)) : next, run.env);
        }
        followSecond();
    }
    /**
     * A screen with the forecast graph another one draws: its graph, its own Forecast length and
     * its graph display kept (the forecast block's style, len and display: graph-display.js
     * ofBlock, docs/adr/0017), the rows the new ones.
     * @param {Array<Object>} next The new rows; changed in place.
     * @param {?Array<Object>} list The screen as it is.
     * @returns {Array<Object>} next
     */
    function keepGraph(next, list) {
        var fc = list ? list[M.idxOf(list, 'fc')] : null, at = M.idxOf(next, 'fc');
        if (fc && at >= 0) {
            if (fc.style) { next[at].style = fc.style; }
            if (fc.len) { next[at].len = fc.len; }
            GD.onBlock(next[at], GD.ofBlock(fc));
        }
        return next;
    }
    /**
     * The Default screen at a length (the owner's, 11 Dec: a 3- or 5-day graph comes with Daily
     * summary or a calendar): setup's No calendar takes Daily summary beside a 3- or 5-day graph
     * (under a 3-day one, over a 5-day one: screen-presets.js near), Daily summary follows the
     * graph's days, and its layouts turn to No calendar on an hourly graph. A calendar, and a
     * screen of the user's own, stay as they are; the graph and its length are kept (keepGraph).
     * @param {Array<Object>} list The Default screen at its new length.
     * @param {string} len That length (graph-styles.js LENGTHS).
     * @returns {Array<Object>} the screen to write
     */
    function layoutAt(list, len) {
        var days = spanHours.daysOfLength(len), layout = SCREENS.layoutOf(list), next = null;
        var daily = layout === 'daily' || layout === 'dailyTop';
        if (!run.env.forecastSpan || !(daily || (layout === 'noCal' && PRESETS.graphOf(list) === 'fc'))) { return list; }
        if (days) {
            next = PRESETS.dailyListOf(layout === 'dailyTop' ? 'top' : PRESETS.near(days, run.env), days, null, run.env);
        } else if (daily) {
            next = PRESETS.listOf('fc', '', run.env);
        }
        return next ? keepGraph(next, list) : list;
    }
    /**
     * The days the Default screen's forecast graph draws, on a watch with a Forecast length
     * (emery): 3 or 5 at a days length (forecast-span-hours.js daysOfLength), '' for an hourly graph
     * or none.
     * @returns {string} '3' | '5' | ''
     */
    function defaultDays() {
        var list = screens()[0] || [], at = M.idxOf(list, 'fc');
        return run.env.forecastSpan && at >= 0 ? spanHours.daysOfLength(SP.lengthNow(run.ctx.S, list[at])) : '';
    }
    /**
     * The second forecast screen as it goes in now (wizard-screens.js listOf): the forecast step's
     * graph (lookStyle) with its display (lookDisplay, docs/adr/0017) at the other length
     * (secondLength), beside an hourly Default the 5-day
     * graph with Daily summary over it, beside a 3- or 5-day one 24 hours on the Default's
     * calendar. Under one of setup's looks its grid lines, where the step's graph draws them, are
     * setup's (wizard-forecast.js SETUP'S GRID LINES).
     * @param {Array<Array<Object>>} list The watch's screens.
     * @returns {Array<Object>} a new list
     */
    function secondScreen(list) {
        var len = secondLength(), next = SCREENS.listOf(SCREENS.byId('forecast2'), PRESETS.calOf(list[0]), len, run.env);
        var fc = next[M.idxOf(next, 'fc')], display = lookDisplay();
        fc.style = GS.codeOf(lookStyle());
        fc.len = len;
        GD.onBlock(fc, GD.drawn(lookSettings()).gridLines ? withSetupGrid(display) : display);
        return next;
    }
    /**
     * The second forecast screen (added in this run) as the forecast step's (secondScreen): the
     * same graph with the same display, at the other length. The two draw one graph, so a look,
     * a theme or a colour picked shows on both; a length picked for the Default turns the second to
     * the other one, and a calendar picked for it moves the second's along.
     * @returns {void}
     */
    function followSecond() {
        var S = run.ctx.S, list = screens();
        var i = run.added.indexOf('forecast2') !== -1 ? SCREENS.slotOf(list, 'forecast2') : -1;
        if (i < 1) { return; }
        var next = secondScreen(list);
        if (JSON.stringify(M.compileKeys(next, i)) !== JSON.stringify(M.compileKeys(list[i], i))) {
            SP.writeScreen(S, i, next, run.env);
        }
    }
    /**
     * The second forecast screen's Forecast length: the other one than the forecast step's screen
     * draws (wizard-screens.js otherSpan: 5 days beside an hourly graph, 24 hours beside 3 or 5
     * days).
     * @returns {string} '24' | '120'
     */
    function secondLength() { return SCREENS.otherSpan(lookLength()); }
    /**
     * What a screen setup offers is called as it would go in now: the second forecast after the
     * other length than the Default graph's.
     * @param {Object} t A wizard-screens.js TEMPLATES entry.
     * @returns {string}
     */
    function templateName(t) {
        return t.id === 'forecast2' ? SCREENS.forecastName(secondLength()) : t.name;
    }
    /**
     * The forecast looks for the settings now: their values follow the theme (the bars' colour it
     * starts on), so they are rebuilt when setup opens and when a theme is picked.
     * @returns {void}
     */
    function refreshLooks() {
        var S = lookSettings();
        run.looks = FORECAST.setupLooks(S, run.env, PConf.engine.themedDefaults(run.ctx.schema, S, run.env), run.own);
    }
    function lookById(id) {
        for (var i = 0; i < run.looks.length; i += 1) { if (run.looks[i].id === id) { return run.looks[i]; } }
        return run.looks[0];
    }
    /**
     * The look the graph draws now: the one picked in this run while the graph still draws it, else
     * the first that it draws. Setup's own writes always leave one (a theme pick lays the look on
     * again), so the first record answers only a graph changed under it.
     * @returns {Object} The record.
     */
    function currentLook() {
        var S = lookSettings();
        var picked = run.lookId ? lookById(run.lookId) : null;
        if (picked && picked.id === run.lookId && FORECAST.same(S, picked.values, run.env)) { return picked; }
        return FORECAST.current(S, run.looks, run.env) || run.looks[0];
    }
    /**
     * Pick a look: its graph, and on emery, when it is another look than the one the picker marks
     * (currentLook), the length it starts on (its span) for the forecast step's screen (writeLength)
     * where the screen draws a length setup doesn't offer (a new install's long span), "Your own"
     * the length it was set up with: a length picked here (24 hours, 3 or 5 days) stays. The look
     * marked keeps a length picked under it, the first record too where a graph changed under setup
     * draws none. A second forecast screen this run added follows, over the other length
     * (followSecond).
     * @param {string} id The look.
     * @returns {void}
     */
    function pickLook(id) {
        var look = lookById(id), anew = currentLook().id !== look.id;
        run.lookId = look.id;
        writeGraph(look.values);
        var offered = Boolean(labelFor(optsFor('forecastHours'), lookLength()));
        if (anew && spanShown() && (!FORECAST.lookOf(look.id) || !offered)) { writeLength(look.span); }
    }
    /**
     * Pick a theme: its conversion runs (the colours, and the bars' colour it starts on), "Your own"
     * converts along, and the look picked on the forecast step is laid on again if the conversion
     * moved it off (solid bars back to Multicolor on a dark theme).
     * @param {string} theme The theme picked.
     * @returns {void}
     */
    function pickTheme(theme) {
        var before = run.looks ? currentLook().id : null, oldTheme = run.ctx.S.theme;
        run.ctx.setValue('theme', theme);
        if (!run.looks) { return; }
        if (run.own) { FORECAST.followTheme(run.own.values, oldTheme, theme); }
        refreshLooks();
        var look = lookById(before);
        if (!FORECAST.same(lookSettings(), look.values, run.env)) { writeGraph(look.values); } else { followSecond(); }
    }
    /**
     * The forecast look as its picker names it (the summary, the preview's label), and on emery
     * the length as its picker names it, where the step shows it (spanShown): "Classic, 24 h"; a
     * length it doesn't offer as the screen editor names it ("Your own, 66 h").
     * @returns {string}
     */
    function forecastLabel() {
        var look = currentLook().label;
        if (!spanShown()) { return look; }
        return look + ', ' + (labelFor(optsFor('forecastHours'), highlighted('forecastHours'))
            || FORECAST.lengthLabel(lookSettings(), run.env, WL.graphWidth(run.ctx.S, run.env, forecastScreen().i)));
    }
    /**
     * The forecast step's picture: the first screen holding the forecast graph (forecastScreen) as
     * the watch draws it, the look applied; with no screen showing the forecast graph, the graph
     * on its own.
     * @returns {{svg: string, label: string, onScreen: boolean}} Its SVG markup, its spoken name
     *   and whether it is a screen.
     */
    function forecastPicture() {
        var at = forecastScreen(), list = at.list, i = at.i;
        return {
            svg: i >= 0 ? screenPic(run.ctx.S, i, 'wf' + i + '-', at.cycle).svg
                : FORECAST.previewSvg(run.ctx.S, run.env, run.ctx.USERDATA),
            label: 'Forecast preview: ' + forecastLabel()
                + (i >= 0 ? ', on the ' + M.nameOf(i) + ' screen' : ''),
            onScreen: i >= 0
        };
    }
    /**
     * Redraw the forecast step's picture and its length row: the labels follow the look (the long
     * span, which setup offers no more but a screen set up before may draw, names the hours its
     * plot fits: the high and low on the graph widen it), and the length picked is marked (a look
     * picked anew keeps a length setup offers: pickLook).
     * @returns {void}
     */
    function refreshForecast() {
        var graph = run.overlay.querySelector('[data-wiz-graph]');
        if (graph) {
            var pic = forecastPicture();
            graph.innerHTML = pic.svg;
            graph.setAttribute('aria-label', pic.label);
        }
        if (!spanShown()) { return; }
        var opts = optsFor('forecastHours'), segs = run.overlay.querySelectorAll('[data-wiz-group="forecastHours"]');
        for (var i = 0; i < segs.length; i += 1) { segs[i].textContent = labelFor(opts, segs[i].getAttribute('data-wiz-opt')); }
        markPicked('forecastHours', highlighted('forecastHours'), false);
    }
    /**
     * What the forecast graph draws from: its governed settings and its length. A pick that leaves
     * them unchanged redraws nothing.
     * @returns {string}
     */
    function graphState() { return JSON.stringify(FORECAST.state(lookSettings(), run.env)); }

    // --- the picker ---
    function optsFor(group) { return PICKERS[group].options(); }
    function descFor(group) { return PICKERS[group].desc(); }
    /**
     * The option a picker shows as selected: what its `selected` reads off the settings, else the
     * stored value when the picker offers it, else its first option.
     * @param {string} group A picker.
     * @returns {string} An option value.
     */
    function highlighted(group) {
        var picker = PICKERS[group];
        if (picker.selected) { return picker.selected(); }
        var opts = picker.options(), stored = run.ctx.S[group];
        return labelFor(opts, stored) ? stored : opts[0][1];
    }
    function commit(group, val) {
        if (PICKERS[group].write) { PICKERS[group].write(val); } else { run.ctx.setValue(group, val); }
    }
    function optHtml(group, label, val, on) {
        return '<button type="button" class="wiz-opt' + (on ? ' on' : '') + '" role="radio" aria-checked="'
            + (on ? 'true' : 'false') + '" tabindex="' + (on ? '0' : '-1') + '" data-wiz-group="' + esc(group)
            + '" data-wiz-opt="' + esc(val) + '">' + esc(label) + '</button>';
    }
    /**
     * A picker's options as a segmented radio group, then the selected option's description
     * (announced when it changes).
     * @param {string} group The picker.
     * @param {string} labelledBy The id of the heading that names the group.
     * @returns {string} HTML.
     */
    function optsHtml(group, labelledBy) {
        var opts = optsFor(group), sel = highlighted(group);
        var h = '<div class="wiz-opts" role="radiogroup" aria-labelledby="' + esc(labelledBy) + '" data-wiz-pick="'
            + esc(group) + '">';
        opts.forEach(function (o) { h += optHtml(group, o[0], o[1], o[1] === sel); });
        return h + '</div><p class="wiz-desc" data-wiz-desc="' + esc(group) + '" aria-live="polite">'
            + esc(descFor(group)[sel] || '') + '</p>';
    }
    /**
     * The picker: the watch showing the selected option, then its options.
     * @param {string} group 'layoutPreset' | 'theme'.
     * @returns {string} HTML.
     */
    function pickerHtml(group) {
        var sel = highlighted(group);
        return '<div class="wiz-stage big" data-wiz-preview="' + esc(group) + '">'
            + watchHtml(labelFor(optsFor(group), sel) + ' preview')
            + '</div>' + optsHtml(group, 'wiz-title');
    }
    /**
     * Redraw the picker's watch from the settings the pick wrote, fading the old screen out and the
     * new one in (no fade under reduced motion). A newer pick wins over one still fading out. The
     * screen is an SVG: its class is an attribute (className is no string on SVG).
     * @param {string} group The picker.
     * @param {string} val The picked option.
     * @returns {void}
     */
    function swapPicture(group, val) {
        var watch = run.overlay.querySelector('[data-wiz-watch]');
        if (!watch) { return; }
        watch.setAttribute('aria-label', labelFor(optsFor(group), val) + ' preview');
        run.picSeq += 1;
        var seq = run.picSeq, old = watch.querySelector('.wiz-scr'), fade = Boolean(old) && !reducedMotion();
        function land() {
            watch.innerHTML = screenPic(run.ctx.S, 0, 'wd-').svg;
            var scr = watch.querySelector('.wiz-scr');
            if (!fade || !scr) { return; }
            // In faded out, then let the transition bring it up.
            scr.setAttribute('class', 'wiz-scr fade');
            if (scr.getBoundingClientRect) { scr.getBoundingClientRect(); }
            scr.setAttribute('class', 'wiz-scr');
        }
        if (!fade) { land(); return; }
        old.setAttribute('class', 'wiz-scr fade');
        setTimeout(function () {
            if (!run || seq !== run.picSeq) { return; }
            land();
        }, 140);
    }
    /**
     * Pick an option: commit it, then update its group's segments and description and the preview in
     * place (no re-render, so focus and a swipe in progress are kept).
     * @param {string} group A picker.
     * @param {number} idx Option index (clamped).
     * @param {boolean} focus Move keyboard focus to the picked segment (arrow keys).
     * @returns {void}
     */
    function selectOption(group, idx, focus) {
        var opts = optsFor(group);
        var val = opts[Math.max(0, Math.min(opts.length - 1, idx))][1];
        var graph = PICKERS[group].graph, before = graph ? graphState() : '';
        commit(group, val);
        markPicked(group, val, focus);
        if (!graph) {
            swapPicture(group, val);
        } else if (graphState() !== before) {
            refreshForecast();
        }
    }
    /**
     * Show a picker's option as picked, in place: its segment on (and focused, for the arrow keys),
     * the others off, and its description.
     * @param {string} group A picker.
     * @param {string} val The option.
     * @param {boolean} focus Move keyboard focus to its segment.
     * @returns {void}
     */
    function markPicked(group, val, focus) {
        var segs = run.overlay.querySelectorAll('[data-wiz-group="' + group + '"]');
        for (var i = 0; i < segs.length; i += 1) {
            var on = segs[i].getAttribute('data-wiz-opt') === val;
            segs[i].className = on ? 'wiz-opt on' : 'wiz-opt';
            segs[i].setAttribute('aria-checked', on ? 'true' : 'false');
            segs[i].setAttribute('tabindex', on ? '0' : '-1');
            if (on && focus) { segs[i].focus(); }
        }
        var desc = run.overlay.querySelector('[data-wiz-desc="' + group + '"]');
        if (desc) { desc.textContent = descFor(group)[val] || ''; }
    }

    // --- the layout: the Default screen ---
    /**
     * The Layout picker's descriptions of an hourly graph's layouts, as this watch lays them out.
     * @returns {Object<string, string>} layout -> description
     */
    function layoutDesc() { return run.env.round ? LAYOUT_DESC_ROUND : LAYOUT_DESC; }
    /**
     * The Layout picker's descriptions of a 3- or 5-day graph's layouts (DAYS_LAYOUT_OPTS): Daily
     * summary under a 3-day graph, over a 5-day one (screen-presets.js near).
     * @param {string} days The Default graph's days: '3' | '5'.
     * @returns {Object<string, string>} layout -> description
     */
    function daysLayoutDesc(days) {
        return {
            daily: 'Shows each day’s weather and high and low ' + PRESETS.near(days, run.env)
                + ' the graph, lined up with its days.',
            dailyTop: 'Shows each day’s weather and high and low above the clock, in place of the calendar.',
            compactCal: layoutDesc().compactCal,
            fullCal: layoutDesc().fullCal
        };
    }
    /**
     * The layout the Layout picker shows as picked: what the Default screen reads as (its
     * calendar's rows, none, or Daily summary's place) on a watch with screens; on aplite the
     * stored layout, or the nearest the picker offers.
     * @returns {string} 'fullCal' | 'compactCal' | 'noCal' | 'daily' | 'dailyTop'
     */
    function currentLayout() {
        if (SP.hasScreens(run.env)) { return SCREENS.layoutOf(screens()[0]); }
        var v = run.ctx.S.layoutPreset;
        return labelFor(LAYOUT_OPTS, v) ? v : (SCREENS.NEAREST_LAYOUT[v] || 'compactCal');
    }
    /**
     * Pick a layout. On a watch with screens it makes the Default screen alone (the flick screens
     * are the Screens step's): a calendar's or No calendar the preset's own Default view, the one
     * its three-screen cycle starts with, compiled back to the per-view keys of slot 0
     * (view-cycle.js specToKeys), as a screen edit (screens-page.js editScreens); Daily summary's
     * (a 3- or 5-day graph's: DAYS_LAYOUT_OPTS) Add a screen's screen of it (screen-presets.js
     * dailyListOf), its graph's days; either way its Forecast length and graph display kept (the
     * forecast step's: a preset's view has none; docs/adr/0016, 0017). aplite keeps the preset.
     * @param {string} layout 'fullCal' | 'compactCal' | 'noCal' | 'daily' | 'dailyTop'.
     * @returns {void}
     */
    function pickLayout(layout) {
        var S = run.ctx.S;
        if (!SP.hasScreens(run.env)) { run.ctx.setValue('layoutPreset', layout); return; }
        if (layout === 'daily' || layout === 'dailyTop') {
            var days = defaultDays() || '5';
            var place = layout === 'dailyTop' ? 'top' : PRESETS.near(days, run.env);
            SP.writeScreen(S, 0, keepGraph(PRESETS.dailyListOf(place, days, null, run.env), screens()[0]), run.env);
        } else {
            var keys = VC.specToKeys([VC.buildViewCycle(layout, 'off', 'off', S.swapClockStatus !== false)[0]]);
            var kept = ['viewCount', VC.GRAPH_LENGTH_KEY + '0'].concat(GD.viewKeys(0));
            SP.editScreens(S, run.env, function () {
                Object.keys(keys).forEach(function (k) {
                    if (kept.indexOf(k) === -1) { S[k] = keys[k]; }
                });
                return true;
            });
        }
        // The screens this run added show the Default's calendar too (the owner's ask, 2026-11-09),
        // the second forecast screen as followSecond lays it.
        var list = screens(), cal = PRESETS.calOf(list[0]);
        list.forEach(function (scr, i) {
            var t = i > 0 ? SCREENS.templateOf(scr) : null;
            if (!t || t.id === 'forecast2' || run.added.indexOf(t.id) === -1 || PRESETS.calOf(scr) === cal) { return; }
            SP.writeScreen(S, i, keepGraph(SCREENS.listOf(t, cal, '', run.env), scr), run.env);
        });
        followSecond();
    }

    // --- the Screens step: the watch's own screens, drawn live ---
    /**
     * The watch's screens as lists (screens.js screensOf).
     * @param {Array<?Object>} [cycle] VC.screensCycle of the live settings, when the caller has it.
     * @returns {Array<Array<Object>>} The screens, the Default first.
     */
    function screens(cycle) { return M.screensOf(run.ctx.S, run.env, cycle); }
    /**
     * One screen as the screen editor draws it (screens-page.js screenPicture), in the wizard's
     * frame: its <svg> and its bands as spoken. A screen with nothing on it is its bare screen.
     * @param {Object} S The settings it is drawn from (the live ones, or a copy with a screen in).
     * @param {number} i Its slot.
     * @param {string} prefix What its graphs' ids start with, unique on the page.
     * @param {Array<?Object>} [cycle] VC.screensCycle(S), when the caller has it already.
     * @returns {{svg: string, label: string}}
     */
    function screenPic(S, i, prefix, cycle) {
        var pic = SP.screenPicture(S, i, run.env, run.ctx.USERDATA, prefix, cycle);
        // The wizard's frame class, whose widths follow the screen's (wizard-css.js).
        return { svg: pic.svg.replace('class="wpv-scr"', 'class="wiz-scr"'), label: pic.label };
    }
    /**
     * Put a screen setup offers in where it goes (screens-page.js insertScreen, as + Add screen
     * writes one), on the Default screen's calendar (the Layout step's: the owner's ask,
     * 2026-11-09). The second forecast screen draws the forecast step's graph at the other length
     * (secondScreen: the length is the screen's, docs/adr/0016; beside 24 hours 5 days with Daily
     * summary over it). Writes top-level keys only, so a shallow copy of the settings takes it as
     * the live ones do.
     * @param {Object} S Settings (the live ones, or a copy to draw it).
     * @param {string} id A template.
     * @param {Array<Array<Object>>} list The watch's screens.
     * @returns {number} Its slot; -1 when it did not go in (and nothing changed).
     */
    function putTemplate(S, id, list) {
        var t = SCREENS.byId(id), at = SCREENS.insertAt(list, id), second = id === 'forecast2';
        var screen = second ? secondScreen(list) : SCREENS.listOf(t, PRESETS.calOf(list[0]), '', run.env);
        if (!SP.insertScreen(S, at, screen, run.env)) { return -1; }
        return at;
    }
    /**
     * The settings with a screen setup offers put in where it would go, to draw it before it is
     * added (and the rain radar on, as adding the Rain radar screen turns it). A shallow copy is
     * enough: putting a screen in writes top-level keys only.
     * @param {string} id A template.
     * @param {Array<Array<Object>>} list The watch's screens.
     * @returns {{S: Object, at: number}} The settings and the screen's slot.
     */
    function withTemplate(id, list) {
        var S = Object.assign({}, run.ctx.S);
        if (id === 'radar') { S.radarEnabled = true; }
        return { S: S, at: putTemplate(S, id, list) };
    }
    /**
     * The cycle's dots, the current one highlighted; its name sits beside them, so the position is
     * never told by colour alone.
     * @param {number} count Screens.
     * @param {number} idx Current screen.
     * @returns {string} HTML.
     */
    function flickDotsHtml(count, idx) {
        var h = '';
        for (var i = 0; i < count; i += 1) { h += '<span class="wiz-dot' + (i === idx ? ' on' : '') + '"></span>'; }
        return h;
    }
    /**
     * The screen shown big, its dots and name, and Try a flick (off until there is a screen to
     * flick to).
     * @param {Array<Array<Object>>} list The screens.
     * @param {Array<?Object>} cycle Their views (VC.screensCycle).
     * @returns {string} HTML.
     */
    function bigScreenHtml(list, cycle) {
        var i = run.screenIdx, many = list.length > 1, name = M.nameOf(i);
        var pic = screenPic(run.ctx.S, i, 'wz' + i + '-', cycle);
        return '<div class="wiz-stage big"><div class="wiz-flick-watch" data-wiz-flick-watch' + (many ? ' data-wiz-flick' : '') + '>'
            + '<div class="wiz-watch" data-wiz-screen role="img" aria-label="' + esc(name + ': ' + pic.label) + '">'
            + pic.svg + '</div></div></div>'
            + '<div class="wiz-flick-track"><span data-wiz-flick-dots>' + flickDotsHtml(list.length, i) + '</span>'
            + '<span class="wiz-flick-label" data-wiz-flick-label aria-live="polite">' + esc(name) + '</span></div>'
            + '<button type="button" class="wiz-try" data-wiz-flick' + (many ? '' : ' disabled') + '>' + CSS.ICON_FLICK
            + 'Try a flick</button>';
    }
    /**
     * Every screen small: each in full, a ✕ on each flick screen; then each screen setup offers
     * that the watch can show and has not got, dimmed, with a + that adds it, while there is room.
     * @param {Array<Array<Object>>} list The screens.
     * @param {Array<?Object>} cycle Their views (VC.screensCycle).
     * @returns {string} HTML.
     */
    function smallScreensHtml(list, cycle) {
        var h = '';
        list.forEach(function (scr, i) {
            var name = M.nameOf(i), pic = screenPic(run.ctx.S, i, 'ws' + i + '-', cycle);
            h += '<div class="wiz-scr-it"><div class="wiz-watch sm" role="img" aria-label="' + esc(name + ': ' + pic.label)
                + '">' + pic.svg + '</div>'
                + (i > 0 ? '<button type="button" class="wiz-scr-x" data-wiz-scr-rm="' + i + '" aria-label="Remove the '
                    + esc(name) + ' screen">' + CSS.ICON_X + '</button>' : '')
                + '<span class="wiz-scr-n">' + esc(name) + '</span></div>';
        });
        if (list.length >= M.MAX_SCREENS) { return h; }
        SCREENS.offered(run.env).forEach(function (t) {
            if (SCREENS.slotOf(list, t.id) >= 0) { return; }
            var w = withTemplate(t.id, list);
            if (w.at < 0) { return; }
            var pic = screenPic(w.S, w.at, 'wt' + t.id + '-'), name = templateName(t);
            h += '<button type="button" class="wiz-scr-it off" data-wiz-scr-add="' + t.id + '" aria-label="Add the '
                + esc(name) + ' screen"><span class="wiz-watch sm" aria-hidden="true">' + pic.svg + '</span>'
                + '<span class="wiz-scr-plus" aria-hidden="true">+</span><span class="wiz-scr-n">' + esc(name) + '</span></button>';
        });
        return h;
    }
    /**
     * Repaint the step after a screen went in or out, the one shown big kept where it can be, and
     * put focus on the control a tap there would want next.
     * @param {Array<string>} focus Selectors, the first one rendered wins.
     * @returns {void}
     */
    function repaintScreens(focus) {
        renderStep('stay');
        for (var i = 0; i < focus.length; i += 1) {
            var el = run.overlay.querySelector(focus[i]);
            if (el && !el.disabled) { el.focus(); return; }
        }
    }
    /**
     * Add a screen setup offers (putTemplate) and show it big. The Rain radar screen turns the
     * rain radar on (and taking it out again turns it back off: removeScreen). The second forecast
     * screen is this run's to keep beside the Default's (followSecond).
     * @param {string} id A template.
     * @returns {void}
     */
    function addTemplate(id) {
        var S = run.ctx.S, turnOn = id === 'radar' && S.radarEnabled === false;
        if (turnOn) { SP.setRadarEnabled(S, true, run.env); }
        var at = putTemplate(S, id, screens());
        if (at < 0) {
            if (turnOn) { SP.setRadarEnabled(S, false, run.env); }
        } else {
            run.screenIdx = at;
            run.added.push(id);
            if (turnOn) { run.radarOnForScreen = true; }
        }
        repaintScreens(['[data-wiz-scr-rm="' + at + '"]', '[data-wiz-flick]']);
    }
    /**
     * Remove a flick screen (screens-page.js deleteScreen: the ones after it move up). The Rain
     * radar screen this run added with the rain radar off takes the radar off with it again.
     * @param {number} i Its slot.
     * @returns {void}
     */
    function removeScreen(i) {
        var S = run.ctx.S, t = SCREENS.templateOf(screens()[i]);
        if (SP.deleteScreen(S, i, run.env)) {
            if (run.screenIdx === i) { run.screenIdx = 0; } else if (run.screenIdx > i) { run.screenIdx -= 1; }
            if (t && t.id === 'radar' && run.radarOnForScreen) {
                run.radarOnForScreen = false;
                SP.setRadarEnabled(S, false, run.env);
            }
            if (t) { run.added = run.added.filter(function (id) { return id !== t.id; }); }
        }
        repaintScreens((t ? ['[data-wiz-scr-add="' + t.id + '"]'] : []).concat(['[data-wiz-flick]', '[data-wiz-title]']));
    }
    /**
     * Show a screen big: its picture, its dots and its name. The step may have changed, or setup
     * closed, by the snap.
     * @param {number} idx Its slot.
     * @returns {void}
     */
    function showScreen(idx) {
        if (!run || !run.overlay || run.steps[run.idx] !== 'screens') { return; }
        var list = screens();
        if (idx >= list.length) { return; }
        var pic = screenPic(run.ctx.S, idx, 'wz' + idx + '-'), name = M.nameOf(idx);
        var scr = run.overlay.querySelector('[data-wiz-screen]');
        if (scr) {
            scr.innerHTML = pic.svg;
            scr.setAttribute('aria-label', name + ': ' + pic.label);
        }
        var dots = run.overlay.querySelector('[data-wiz-flick-dots]');
        if (dots) { dots.innerHTML = flickDotsHtml(list.length, idx); }
        var lbl = run.overlay.querySelector('[data-wiz-flick-label]');
        if (lbl) { lbl.textContent = name; }
    }
    /**
     * Flick to the next screen (wrapping to the Default): replay the tilt on the watch and swap the
     * picture on the snap (150 ms into the 450 ms tilt). Under reduced motion the CSS drops the tilt.
     * @returns {void}
     */
    function advanceFlick() {
        var count = screens().length;
        if (count < 2) { return; }
        run.screenIdx = (run.screenIdx + 1) % count;
        var idx = run.screenIdx;
        var watch = run.overlay.querySelector('[data-wiz-flick-watch]');
        if (watch) {
            watch.className = 'wiz-flick-watch';    // restart the animation:
            void watch.offsetWidth;                 // force a reflow between the class flips
            watch.className = 'wiz-flick-watch tilt';
        }
        setTimeout(function () { showScreen(idx); }, 150);
    }

    // --- step bodies ---
    function stepHead(id) {
        return '<h2 class="wiz-title" id="wiz-title" data-wiz-title tabindex="-1">' + esc(STEP[id].title) + '</h2>';
    }
    // The country rows are the settings page's own searchSelects, their options resolved (the region
    // derives from the country), so they look and behave like Settings.
    function selectRow(key) {
        var item = FINISH.findItem(run.ctx.schema, key);
        var withOpts = Object.assign({}, item, { options: PConf.engine.resolveOptionsFrom(item, run.ctx.S) });
        return PConf.engine.renderRow(withOpts, { value: run.ctx.S[key] });
    }
    function stepWelcome() {
        // aplite has no radar: no promise of one there.
        var radar = Boolean(run.env.radar);
        var lead = radar ? 'This watchface shows the forecast, the rain radar, and your calendar.'
            : 'This watchface shows the forecast and your calendar.';
        var region = FINISH.findItem(run.ctx.schema, 'holidayRegion');
        var h = '<div class="wiz-stage">' + watchHtml('WarnWeather on your watch') + '</div>'
            + stepHead('welcome')
            + '<p class="wiz-lead">' + lead + ' Setup takes a minute. You can change everything later.</p>'
            + '<div class="wiz-card"><div class="wiz-card-hd">Your country</div>'
            + selectRow('holidayCountry');
        if (region && PConf.engine.resolveOptionsFrom(region, run.ctx.S).length) { h += selectRow('holidayRegion'); }
        return h + '<p class="wiz-note">Your country sets the ' + (radar ? 'weather and radar service' : 'weather service')
            + ' for your area, your units, the holidays, and the first day of the week.</p></div>';
    }
    /**
     * The Layout step: the Default screen with the layout picked, then the layouts (on a 3- or
     * 5-day graph Daily summary's and the calendars: DAYS_LAYOUT_OPTS), then what its rows show.
     * @returns {string} HTML.
     */
    function stepLayout() {
        var days = defaultDays();
        return stepHead('layout') + pickerHtml('layoutPreset')
            + '<div class="wiz-legend">'
            + '<p>The <b>Forecast bar</b> shows the temperature, your location, and the next sunset or sunrise.</p>'
            + (days ? '<p>The <b>Forecast</b> graph shows the temperature, rain, and more over ' + days + ' days, in 3-hour steps.</p>'
                + '<p>The <b>Daily summary</b> shows each day’s weather and its high and low.</p>'
                : '<p>The <b>Forecast</b> graph shows the temperature, rain, and more, hour by hour.</p>') + '</div>';
    }
    /**
     * The Screens step: the screen shown big, the flick, then every screen small and the ones setup
     * offers. The rain alert keeps its place on the Watch bar whatever is added.
     * @returns {string} HTML.
     */
    function stepScreens() {
        var cycle = VC.screensCycle(run.ctx.S, run.env), list = screens(cycle);
        if (run.screenIdx >= list.length) { run.screenIdx = 0; }
        return stepHead('screens')
            + '<p class="wiz-lead">Add the screens you want to flick to. '
            + 'The watch goes back to the Default screen by itself.</p>'
            + '<div class="wiz-flick">' + bigScreenHtml(list, cycle) + '</div>'
            + '<div class="wiz-scrs" role="group" aria-label="Your screens">' + smallScreensHtml(list, cycle) + '</div>'
            + '<p class="wiz-fine">Rain alerts stay on the Watch bar whichever screens you add. '
            + 'You can change the screens later on the Watchface tab.</p>';
    }
    function stepTheme() {
        return stepHead('theme') + pickerHtml('theme')
            + (run.env.color ? '<p class="wiz-fine">You can change any color later in Settings.</p>' : '');
    }
    /**
     * The forecast step: the screen with the forecast graph (the Default), drawn live in the picked
     * look (a swipe across it steps through the looks), then the looks, and on emery the length.
     * @returns {string} HTML.
     */
    function stepForecast() {
        var pic = forecastPicture();
        return stepHead('forecast')
            + '<div class="wiz-stage' + (pic.onScreen ? ' big' : '') + '" data-wiz-preview="forecastLook">'
            + '<div class="' + (pic.onScreen ? 'wiz-watch wiz-look' : 'wiz-graph') + '" data-wiz-graph role="img" aria-label="'
            + esc(pic.label) + '">' + pic.svg + '</div>'
            + '</div>' + optsHtml('forecastLook', 'wiz-title')
            + (spanShown() ? '<h3 class="wiz-sub" id="wiz-span">Forecast length</h3>' + optsHtml('forecastHours', 'wiz-span') : '')
            + '<p class="wiz-fine">You can change every line of the graph later on the Graphs tab'
            + (spanShown() ? ', and the forecast length on the Watchface tab.' : '.') + '</p>';
    }
    function welcomeRows() {
        var S = run.ctx.S, country = settingLabel('holidayCountry', S.holidayCountry);
        var region = (S.holidayRegion && S.holidayRegion !== 'all') ? settingLabel('holidayRegion', S.holidayRegion) : '';
        return [{ k: 'Country', v: region ? region + ', ' + country : country, step: 'welcome' },
            { k: 'Weather', v: settingLabel('provider', S.provider), attr: 'data-wiz-sum-weather' }];
    }
    /**
     * A picker step's summary row: the pick as the picker named it, with a Change link to the step.
     * @param {string} k The row's name.
     * @param {string} group The picker.
     * @param {string} step The step it is on.
     * @returns {function(): Array.<Object>} The summary function.
     */
    function pickerRow(k, group, step) {
        return function () { return [{ k: k, v: pickedLabel(group), step: step }]; };
    }
    function forecastRow() { return [{ k: 'Forecast', v: forecastLabel(), step: 'forecast', attr: 'data-wiz-sum-forecast' }]; }
    /**
     * The Screens step's summary row: the screens by name.
     * @returns {Array.<Object>} The row.
     */
    function screensRows() {
        var list = screens();
        return [{ k: 'Screens', v: list.map(function (scr, i) { return M.nameOf(i); }).join(', '),
            step: 'screens' }];
    }
    /**
     * The last step's summary: what setup chose, each with a way back to the step that set it. The
     * picks read as their pickers named them; country, region and weather as the settings tabs do.
     * @returns {string} HTML.
     */
    function summaryHtml() {
        var h = '<ul class="wiz-sum">';
        run.steps.forEach(function (id) {
            if (!STEP[id].summary) { return; }
            STEP[id].summary().forEach(function (row) {
                h += '<li><span class="k">' + esc(row.k) + '</span><span class="v"' + (row.attr ? ' ' + row.attr : '') + '>'
                    + esc(row.v || '—') + '</span>'
                    + (row.step ? '<button type="button" class="chg" data-wiz-goto="' + row.step + '" aria-label="Change '
                        + esc(row.k.toLowerCase()) + '">Change</button>' : '')
                    + '</li>';
            });
        });
        return h + '</ul>';
    }
    function stepDone() {
        var item = FINISH.findItem(run.ctx.schema, 'tomorrowioApiKey');
        return '<div class="wiz-badge">' + CSS.ICON_DONE + '</div>'
            + stepHead('done')
            + '<p class="wiz-lead">Save to send these settings to your watch. To run setup again later, go to '
            + '<b>Setup&nbsp;›&nbsp;Misc&nbsp;›&nbsp;Run&nbsp;setup&nbsp;again</b>.</p>'
            + summaryHtml()
            + ((item && UPSELL.offered(run.ctx.S)) ? UPSELL.html(item, run.ctx.S) : '')
            + '<p class="wiz-fine">If you like WarnWeather, a ♥ on the Pebble appstore helps a lot. For questions or ideas, '
            + 'open an issue on <a href="https://github.com/Toasbi/WarnWeather/issues">GitHub</a> or use '
            + '“Message the developer” in the appstore.</p>';
    }

    // --- top bar and bottom bar ---
    function topHtml() {
        var n = run.steps.length, h;
        h = (run.idx > 0)
            ? '<button type="button" class="wiz-back" data-wiz-nav="back" aria-label="Back">' + CSS.ICON_BACK + '</button>'
            : '<span class="wiz-top-pad"></span>';
        h += '<div class="wiz-progress" role="progressbar" aria-label="Setup progress" aria-valuemin="1" aria-valuemax="'
            + n + '" aria-valuenow="' + (run.idx + 1) + '" aria-valuetext="Step ' + (run.idx + 1) + ' of ' + n + '">';
        for (var i = 0; i < n; i += 1) {
            h += '<span class="wiz-seg' + (i < run.idx ? ' done' : (i === run.idx ? ' on' : '')) + '"></span>';
        }
        return h + '</div><span class="wiz-top-pad"></span>';
    }
    function cta(nav, label) {
        return '<button type="button" class="wiz-cta" data-wiz-nav="' + nav + '">' + esc(label) + '</button>';
    }
    function quiet(nav, label) {
        return '<button type="button" class="wiz-link" data-wiz-nav="' + nav + '">' + esc(label) + '</button>';
    }
    function footer(id) {
        // Back from the summary (a Change link, or Back): one tap returns to it, and Skip, which would
        // drop the finishing defaults, is no longer offered.
        if (run.reachedDone && id !== 'done') { return cta('summary', 'Back to summary'); }
        if (id === 'welcome') { return cta('next', 'Get started') + quiet('skip', 'Skip setup'); }
        if (id === 'done') { return cta('save', 'Save to watch') + quiet('tweak', 'Keep customizing'); }
        return cta('next', 'Continue');
    }

    /**
     * Render the current step into the overlay.
     * @param {string} dir 'next' or 'open' (slides in from the right), 'back' (from the left), or 'stay':
     *   re-render in place (a country picked), keeping the scroll position and focus.
     * @returns {void}
     */
    function renderStep(dir) {
        var id = run.steps[run.idx], stay = dir === 'stay';
        if (id === 'done') { run.reachedDone = true; }
        // The Screens step opens on the Default; a repaint in place keeps the screen shown.
        if (id === 'screens' && !stay) { run.screenIdx = 0; }
        var top = run.overlay.querySelector('[data-wiz-top]');
        if (top) { top.innerHTML = topHtml(); }
        var body = run.overlay.querySelector('[data-wiz-body]');
        body.innerHTML = '<div class="wiz-step' + (dir === 'back' ? ' back' : '') + (stay ? ' still' : '')
            + (id === 'done' ? ' last' : '') + '">' + STEP[id].body() + '</div>';
        run.overlay.querySelector('[data-wiz-foot]').innerHTML = footer(id);
        // An entry per step past the first, and one for the overlay Run setup again opened.
        BACK.sync();
        if (stay) { return; }
        body.scrollTop = 0;
        // A screen reader starts each step at its title.
        var title = run.overlay.querySelector('[data-wiz-title]');
        if (title) { title.focus({ preventScroll: true }); }
    }

    // --- opening and closing ---
    /**
     * The settings page under the overlay: its top bar and its scroll area. Not the #modal sheet the
     * country row opens, which shows above the wizard, nor the #toast.
     * @returns {Array.<Element>} The elements that exist.
     */
    function pageBehind() {
        return [document.querySelector('.topbar'), document.getElementById('scroll')].filter(Boolean);
    }
    /**
     * Hide the page behind the wizard from screen readers and the keyboard (aria-modal alone doesn't
     * in every WebView), or show it again.
     * @param {boolean} hidden True while the wizard is up.
     * @returns {void}
     */
    function hidePageBehind(hidden) {
        pageBehind().forEach(function (node) {
            if (hidden) { node.setAttribute('aria-hidden', 'true'); } else { node.removeAttribute('aria-hidden'); }
            node.inert = hidden;
        });
    }
    function closeWizard() {
        hidePageBehind(false);
        if (run.overlay.parentNode) { run.overlay.parentNode.removeChild(run.overlay); }
        run.overlay = null;
    }
    /**
     * After the wizard closes onto the page, put focus back where it came from: the "Run setup again"
     * row for a re-run, else the active tab at the top of the page.
     * @returns {void}
     */
    function restoreFocus() {
        var el = (run.returnFocus && document.querySelector(run.returnFocus)) || document.querySelector('.tab.on');
        if (el) { el.focus(); }
    }
    // Keep the overlay up: save() flashes a toast then navigates back to the watch, which unloads
    // the page. Removing the overlay first would flash the settings menu before that navigation.
    function finishSave() { run.ctx.set('onboardingDone', true); run.ctx.save(); }
    function finishTweak() { run.ctx.set('onboardingDone', true); closeWizard(); run.ctx.render(); restoreFocus(); }

    function onNav(nav) {
        // The finishing defaults are applied BEFORE the exit, so they ride the save (or show on the
        // settings page the user is dropped onto); applyWizardDefaults decides which navs finish
        // setup. Their health rule reads the health mode the screens gave (a Health screen added
        // turns it on, screens-page.js applyModes).
        FINISH.applyWizardDefaults(run.ctx, nav);
        if (nav === 'back') { run.idx = Math.max(0, run.idx - 1); renderStep('back'); }
        else if (nav === 'next') { run.idx = Math.min(run.steps.length - 1, run.idx + 1); renderStep('next'); }
        // Picks commit as they are made, so returning straight to the summary is safe.
        else if (nav === 'summary') { run.idx = run.steps.indexOf('done'); renderStep('next'); }
        else if (nav === 'save') { finishSave(); }
        // Skip closes onto the live settings page (as "Keep customizing" does) rather than saving.
        else if (nav === 'skip' || nav === 'tweak') { finishTweak(); }
    }

    /**
     * Jump back to a step from the summary's Change links. Walking forward from there returns to the
     * summary, which then shows the new pick.
     * @param {string} id Step id.
     * @returns {void}
     */
    function goToStep(id) {
        var at = run.steps.indexOf(id);
        if (at === -1) { return; }
        run.idx = at;
        renderStep('back');
    }

    /**
     * Open the folded Tomorrow.io card onto its key field, focusing its label so a screen reader
     * starts at the instructions and the keyboard stays down until the field is tapped.
     * @param {Element} button The card's "Add a Tomorrow.io key" button.
     * @returns {void}
     */
    function openUpsell(button) {
        var field = run.overlay.querySelector('[data-wiz-tio-field]');
        if (!field) { return; }
        field.removeAttribute('hidden');
        if (button.parentNode) { button.parentNode.removeChild(button); }
        var label = field.querySelector('.lbl');
        if (label) { label.setAttribute('tabindex', '-1'); label.focus(); }
    }

    function onClick(e) {
        var t;
        if ((t = e.target.closest('[data-wiz-nav]'))) { onNav(t.getAttribute('data-wiz-nav')); return; }
        if ((t = e.target.closest('[data-select]'))) {
            // The shared bottom-sheet dialog (a showModal() top-layer dialog, above this overlay). The
            // engine sets S[key] on pick; a new country resets the region and re-derives the
            // country's settings, then the step re-renders in place.
            var sk = t.getAttribute('data-select'), before = run.ctx.S[sk];
            run.ctx.openSheet(sk, function () {
                if (sk === 'holidayCountry' && run.ctx.S.holidayCountry !== before) {
                    run.ctx.S.holidayRegion = 'all';
                    applyDerived(run.ctx.S);
                    // A key typed in this run keeps Tomorrow.io wherever the new country still offers it.
                    if (run.tioTyped && UPSELL.offered(run.ctx.S)) { onTomorrowioKey(run.ctx.S.tomorrowioApiKey); }
                }
                renderStep('stay');
                var again = run.overlay.querySelector('[data-select="' + sk + '"]');
                if (again) { again.focus(); }
            });
            return;
        }
        if ((t = e.target.closest('[data-wiz-opt]'))) {
            var group = t.getAttribute('data-wiz-group');
            selectOption(group, indexOfCode(optsFor(group), t.getAttribute('data-wiz-opt')), false);
            return;
        }
        if ((t = e.target.closest('[data-wiz-goto]'))) { goToStep(t.getAttribute('data-wiz-goto')); return; }
        if ((t = e.target.closest('[data-wiz-tio-open]'))) { openUpsell(t); return; }
        if ((t = e.target.closest('[data-wiz-scr-add]'))) { addTemplate(t.getAttribute('data-wiz-scr-add')); return; }
        if ((t = e.target.closest('[data-wiz-scr-rm]'))) { removeScreen(Number(t.getAttribute('data-wiz-scr-rm'))); return; }
        if ((t = e.target.closest('[data-wiz-flick]'))) { advanceFlick(); return; }
        // The settings row embedded in the Tomorrow.io card: its copy button and Test button live in
        // the overlay, outside #scroll, where the engine's own delegated handlers never see them.
        if ((t = e.target.closest('[data-copy]'))) { PConf.copyText(t.getAttribute('data-copy')); return; }
        if ((t = e.target.closest('[data-action]'))) {
            var act = PConf.actions[t.getAttribute('data-action')];
            if (act) { act(); }
        }
    }

    // A radio group moves its selection with the arrow keys (wrapping), Home and End. Older
    // WebViews name the arrows without the "Arrow" prefix.
    var KEY_STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Right: 1, Down: 1, Left: -1, Up: -1 };
    function onKeydown(e) {
        var t = e.target.closest('[data-wiz-opt]');
        if (!t) { return; }
        var group = t.getAttribute('data-wiz-group'), opts = optsFor(group);
        var at = indexOfCode(opts, t.getAttribute('data-wiz-opt')), to = null;
        if (KEY_STEP[e.key]) { to = (at + KEY_STEP[e.key] + opts.length) % opts.length; }
        else if (e.key === 'Home') { to = 0; }
        else if (e.key === 'End') { to = opts.length - 1; }
        if (to === null) { return; }
        e.preventDefault();
        selectOption(group, to, true);
    }

    // A sideways swipe across the picker's preview steps to the neighbouring option (no wrap): the
    // kit's swipe (ui.js swipeStep). Mostly-vertical drags are scrolls, and left alone.
    function onTouchStart(e) {
        var t = e.target.closest('[data-wiz-preview]');
        run.touch = (t && e.touches && e.touches.length === 1)
            ? { group: t.getAttribute('data-wiz-preview'), x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    }
    function onTouchEnd(e) {
        var start = run.touch;
        run.touch = null;
        var step = kit.swipeStep(start, e.changedTouches && e.changedTouches[0]);
        if (!step) { return; }
        var to = indexOfCode(optsFor(start.group), highlighted(start.group)) + step;
        if (to < 0 || to >= optsFor(start.group).length) { return; }
        selectOption(start.group, to, false);
    }

    // Text typed into the overlay (the Tomorrow.io key field): mirrored into the shared state the way
    // the engine's #scroll input handler does. The country searchSelect's box lives in the top-layer
    // #modal (engine-wired), so this only sees embedded settings fields.
    function onInput(e) {
        var inp = e.target.closest('input[type=text][data-k]');
        if (!inp) { return; }
        var k = inp.getAttribute('data-k');
        run.ctx.S[k] = inp.value;
        if (k === 'tomorrowioApiKey') { run.tioTyped = true; onTomorrowioKey(inp.value); }
    }

    /**
     * A key typed into the Tomorrow.io card: a key makes Tomorrow.io the weather provider, clearing
     * it goes back to the country's (wizard-upsell.js providerFor), written with the provider's own
     * hooks. No re-render on keystrokes (focus would drop); the summary's Weather
     * and Forecast lines, whose long span is named by the provider's feed, update in place.
     * @param {*} key The key.
     * @returns {void}
     */
    function onTomorrowioKey(key) {
        var next = UPSELL.providerFor(run.ctx.S, key);
        if (next === run.ctx.S.provider) { return; }
        run.ctx.setValue('provider', next);
        var weather = run.overlay.querySelector('[data-wiz-sum-weather]');
        if (weather) { weather.textContent = settingLabel('provider', next) || '—'; }
        var forecast = run.overlay.querySelector('[data-wiz-sum-forecast]');
        if (forecast) { forecast.textContent = forecastLabel(); }
    }

    /**
     * Best-effort country inference: timezone first, then locale region subtag.
     * @returns {?string} ISO alpha-2 code, or null if it can't be determined.
     */
    function inferCountry() {
        var tz = null, lang = null;
        try {
            if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
                tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
            }
        } catch (e) { tz = null; }
        var fromTz = CD.countryFromTimezone(tz);
        if (fromTz) { return fromTz; }
        try {
            lang = (typeof navigator !== 'undefined' && navigator.language) ? navigator.language : null;
        } catch (e2) { lang = null; }
        return CD.countryFromLocale(lang);
    }

    /**
     * Open setup: a new run over the page's ctx, replacing one already up ("Run setup again" while it
     * shows never stacks two).
     * @param {Object} ctx The page's ready ctx.
     * @param {boolean} fresh Opened by itself on a fresh install: the country is detected and derived.
     * @returns {void}
     */
    function openWizard(ctx, fresh) {
        if (run && run.overlay) { closeWizard(); }
        run = newRun(ctx, fresh);
        if (fresh) {
            // An undetected country, or one the holiday list doesn't offer (IN, AE, …), is 'none', NOT
            // the schema default 'DE', which would derive Germany's DWD weather and radar and German
            // holidays as if detected. mapCountry('none') is the "everyone else" row: Open-Meteo and
            // Rainbow, metric.
            var cc = inferCountry();
            var country = FINISH.findItem(ctx.schema, 'holidayCountry');
            ctx.S.holidayCountry = (cc && labelFor(country.options, cc)) ? cc : 'none';
            ctx.S.holidayRegion = 'all';
            applyDerived(ctx.S);
        }
        if (run.steps.indexOf('forecast') !== -1) {
            refreshLooks();
            if (!FORECAST.current(lookSettings(), run.looks, run.env)) {
                if (fresh) {
                    // A fresh install's graph is the defaults, none of the looks where the theme
                    // starts the bars Multicolor (on emery the long span and the high and low on the
                    // graph): it starts on the first-run look, nothing set up in Settings to keep as
                    // "Your own".
                    pickLook(FORECAST.FIRST_RUN);
                } else {
                    // A graph set up in Settings, none of the looks: kept as "Your own", first, as the
                    // step's screen shows it; and what it puts back (writeGraph): the graph's display
                    // as the graph stores it, and the screen's own (docs/adr/0017).
                    run.own = FORECAST.state(lookSettings(), run.env);
                    run.own.graph = GD.ofValues(GS.atLength(GS.settingsFor(run.ctx.S, lookStyle()), lookLength()));
                    run.own.display = lookDisplay();
                    refreshLooks();
                }
            }
        }
        kit.style('wiz-style', CSS.CSS);
        var overlay = document.createElement('div');
        overlay.id = 'wizard';
        // emery's screen is 200 px wide, a round one 260, the others 144: the CSS sizes each by its
        // own width.
        overlay.className = run.env.round ? 'w260' : run.env.platform === 'emery' ? 'w200' : '';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'wiz-title');
        overlay.innerHTML = '<div class="wiz-top" data-wiz-top></div><div class="wiz-body" data-wiz-body></div>'
            + '<div class="wiz-foot" data-wiz-foot></div>';
        document.body.appendChild(overlay);
        run.overlay = overlay;
        overlay.addEventListener('click', onClick);
        overlay.addEventListener('input', onInput);
        overlay.addEventListener('keydown', onKeydown);
        overlay.addEventListener('touchstart', onTouchStart);
        overlay.addEventListener('touchend', onTouchEnd);
        renderStep('open');
        // After focus is inside the overlay, so it never sits in a subtree being hidden.
        hidePageBehind(true);
    }

    // Registration (a no-op where the engine isn't loaded).
    if (PConf.hooks && PConf.hooks.onReady) {
        PConf.hooks.onReady(function (ctx) {
            page.ctx = ctx;
            if (shouldShow(ctx.cfg)) { openWizard(ctx, true); }
        });
    }
    PConf.actions = PConf.actions || {};
    PConf.actions.startWizard = function () { if (page.ctx) { openWizard(page.ctx, false); } };
    // The phone's Back (back-steps.js) steps back a step, as the top bar's Back does, keeping every
    // pick. On the first step it closes setup: as Skip does, or once the summary was shown (its
    // Change leads there, and Skip is offered no more) as Keep customizing does, so setup opened by
    // itself counts that step a layer from then on.
    BACK.add({
        /**
         * Setup's layers: its overlay where a tap opened it, a step past the first each, and the
         * first step of setup opened by itself once the summary was shown.
         * @returns {number}
         */
        depth: function () {
            if (!run || !run.overlay) { return 0; }
            return run.overlayLayer + run.idx + (run.reachedDone && !run.idx && !run.overlayLayer ? 1 : 0);
        },
        /**
         * Back a step; on the first, close setup (Skip, or Keep customizing once the summary was shown).
         * @returns {void}
         */
        close: function () { onNav(run.idx > 0 ? 'back' : run.reachedDone ? 'tweak' : 'skip'); }
    });

    // Setup opened by itself stands for the page until it is done: Back with nothing else open (its
    // first step, before its summary was shown) leaves the page as before, saving nothing. Setup is
    // not finished, so it opens again next time.
    if (PConf.hooks && PConf.hooks.onBack) {
        PConf.hooks.onBack(function () {
            if (!run || !run.overlay) { return false; }
            run.ctx.leave();
            return true;
        });
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { buildSteps: buildSteps, shouldShow: shouldShow, applyDerived: applyDerived };
    }
})();
