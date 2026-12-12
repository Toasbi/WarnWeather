// src/pkjs/page/layout/screens-page.js — ES5, WebView (+ Node for tests). The Watchface tab's
// screens: the Screens card (one row per screen by its name, ending on the red arrow that opens
// its editor, dragged by its ≡ or moved with the arrow keys, the top one the Default; a ✕ with
// Undo on each other; "+ Add screen"), Add a screen (Blank, then a group of cards for each graph,
// each group a row that scrolls sideways: screen-presets.js; a card's screen big, under it for a
// screen that picks its forecast graph a roll of your graphs and the templates, the one in its
// middle on the picture), the screen editor (a full-screen view under a dialog's
// header: the screen's name, which its pencil renames with an OK button, its picture with
// Change layout under it (Add a screen's cards for this screen, whose pick takes its place, its
// name kept), and its rows top to bottom, each by its name, dragged by its ≡ or moved with the
// arrow keys, the calendar's rows and a graph's size as a dropdown that opens its picker, a
// status bar's Edit opening the bar's dialog over the editor, the forecast graph's Edit its
// sheet (its High and low, grid lines and night shading over its screen's picture, and Edit graph,
// its graph's dialog; on a watch with one graph its graph's dialog), Daily summary's Edit its own
// (its days, Weather icons and Weekdays over its screen's picture); then the Add chips,
// one per thing the screen can take: each of your status bars, New status bar, and with
// several graphs each graph, or, once the screen has its forecast graph, Switch graph's chip
// per other graph, which puts that one in its place; and Delete screen under the card), the
// Status bars tab's Your status bars card (each bar's
// name, the screens that show it, the alerts placed on it and its picture, whose slots a tap
// changes, the red arrow in the middle of the row; a tap on the name opens the bar's dialog,
// schema.js barDialog, which pins the bar's picture; New status bar makes an empty bar and opens
// it), Setup's Rain radar picker (Off keeps the source) and the modes the page works out from
// the screens. Every arrow, dropdown, Edit, Delete, Undo, chip and header is the page's shared part
// (config-ui/lib/ui.js).
//
// The screens are read from and written to the custom layout's per-view keys (screens.js
// screensOf / compileKeys), one screen at a time, so a screen the user does not touch keeps
// its keys byte for byte. A preset install (one the 2.6 migration could not move: its watch
// did not say what it is) turns custom at its first screen edit, through its own cycle's keys
// (view-cycle.js specToKeys), so nothing on it moves either. Every edit lands through
// editScreens: a bar it brings onto the screens with nothing to show (every slot Empty) takes
// its default slots there.
// radarMode and healthMode follow every edit and every Save (screens.js deriveModes), so each
// reader of them stays as it is; what reads them between Saves, where a tick on the Alerts
// tab can have moved them, reads the ones Save will store (radarModeToSave).
// aplite has no screens: its Watchface tab keeps a plain Layout choice.
/* global PConf */
var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
    : (typeof window !== 'undefined' && window.PConf) ? window.PConf
    : (typeof PConf !== 'undefined' && PConf) ? PConf
    : null;
(function () {
    'use strict';
    var VC = (typeof require !== 'undefined') ? require('../../layout/domain/view-cycle.js') : window.VIEW_CYCLE;
    var M = (typeof require !== 'undefined') ? require('../../layout/domain/screens.js') : window.Screens;
    var PW = (typeof require !== 'undefined') ? require('./preview-watch.js') : window.PreviewWatch;
    var PSB = (typeof require !== 'undefined')
        ? require('../status-bars/preview-status-bars.js') : window.PreviewStatusBars;
    var catalog = (typeof require !== 'undefined')
        ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    // Graph styles (Pebble Time 2): the graphs the Add chips offer and their names, and the limit
    // (graph-styles-page.js; graph-styles.js the model).
    var GSP = (typeof require !== 'undefined') ? require('../forecast-graphs/graph-styles-page.js') : window.GraphStylesPage;
    var GS = (typeof require !== 'undefined') ? require('../../forecast-graphs/domain/graph-styles.js') : window.GraphStyles;
    // A graph's lengths as the Forecast length pickers name them (the long span by its hours).
    var spanHours = (typeof require !== 'undefined') ? require('../../weather/domain/forecast-span-hours.js') : window.ForecastSpanHours;
    // A screen's graph display (docs/adr/0017): its forecast graph's High and low, Grid lines, Grid
    // line values and Day / night shading, the block's own or its graph's.
    var GD = (typeof require !== 'undefined') ? require('../../forecast-graphs/domain/graph-display.js') : window.GraphDisplay;
    // Whether a screen's graph draws a feels-like or dew point line (the scale row's gate).
    var forecastAxis = (typeof require !== 'undefined') ? require('../../forecast-graphs/domain/forecast-axis.js') : window.ForecastAxis;
    // The screens Add a screen offers.
    var PRESETS = (typeof require !== 'undefined') ? require('./screen-presets.js') : window.ScreenPresets;
    // What a screen's graphs draw, as a legend (Add a screen's picked screen).
    var LEGEND = (typeof require !== 'undefined') ? require('./screen-legend.js') : window.ScreenLegend;
    // A picture's ground (Add a screen's roll, for a picture drawn a moment later).
    var SF = (typeof require !== 'undefined') ? require('./screen-frame.js') : window.ScreenFrame;
    // Daily summary's look as the watch lays it out (whether it stacks each high over its low).
    var DSL = (typeof require !== 'undefined') ? require('../../layout/domain/daily-summary-look.js')
        : window.DailySummaryLook;
    // The page's one escape helper (config-ui/lib/html.js, concatenated ahead of every app file).
    var html = (typeof require !== 'undefined') ? require('../../config-ui/lib/html.js') : PConf.html;
    // The page's history entries, one per layer open: the phone's Back closes the editor's top one.
    var backSteps = (typeof require !== 'undefined') ? require('../../config-ui/lib/back-steps.js') : PConf.backSteps;
    var esc = html.esc;
    // The page's shared parts (config-ui/lib/ui.js): the lists' rows, red arrows, New rows and
    // Undo (with the timer that takes a message away: flash), the editor's header, its rows'
    // dropdowns, its chips and Delete screen, the icons.
    var kit = (typeof require !== 'undefined') ? require('../../config-ui/lib/ui.js') : PConf.ui;

    // The places' names, the Default first (a screen's own name: screens.js nameOf).
    var NAMES = M.NAMES;
    // The per-view keys a screen owns (custom-layout-schema.js customViewItems): a moved, deleted
    // or restored screen takes all of them along, its graph style (viewStyle), its Forecast length
    // (viewLength), its graph display (viewHighLow, viewGridLines, viewGridValues, viewShading:
    // view-cycle.js GRAPH_DISPLAY), Daily summary's place, days, Weather icons, Weekdays, Bold
    // values and Stack high and low (viewDaily, viewDailyDays, viewDailyIcons, viewDailyWeekdays,
    // viewDailyBold, viewDailyStack) and name too.
    var VIEW_STEMS = ['Top', 'Body', 'Upper', 'Lower', 'Order', 'TopSize', 'BodySize', 'Align', 'ClockOff', 'StripOff',
        'Style', 'Length', 'HighLow', 'GridLines', 'GridValues', 'Shading', 'Daily', 'DailyDays', 'DailyIcons',
        'DailyWeekdays', 'DailyBold', 'DailyStack', 'Name'];
    var TOO_TALL = 'Too tall for the watch. Remove a row or make a graph smaller.';
    var NOTHING_YET = 'Nothing on this screen yet, so the watch skips it.';
    var RADAR_OFF = 'The rain radar is off.';
    // Why a move snaps back: the top screen always shows the clock (the watch keeps it).
    var NO_ROOM_FOR_CLOCK = ' has no room for the clock, which the top screen always shows.';
    // A template's graph on a screen (graph-styles.js TEMPLATE GRAPHS): what its row says, and
    // why its sheet's Edit graph cannot make it one of yours.
    var TEMPLATE_NOTE = 'Not one of your graphs until you edit its lines, rain bars, or colors.';
    var NO_GRAPH_ROOM = 'You have ' + GS.MAX_STYLES + ' graphs already. Delete one on the Graphs tab to edit this one.';
    // How to reorder, under the Screens card's screens and the screen editor's rows; "Drag ≡" kept
    // on one line (a no-break space).
    var REORDER_HINT = 'Each flick shows the next one. Drag\u00a0≡ to change the order.';
    var ROWS_HINT = 'Drag\u00a0≡ to change the order.';
    // The screen editor's Add groups, in the order they show (the owner's ask, 2026-11-09: the
    // chips grouped by what they add), each with its caption, or capOf, which writes it from the
    // chips it holds ("Add the calendar or the clock"). Switch graph holds the graphs a screen
    // with a forecast graph can draw in its place (the owner's ask, 2026-11-09: switchOffers).
    var ADD_GROUPS = [{ id: 'bars', cap: 'Add a status bar' }, { id: 'graphs', cap: 'Add a graph' },
        { id: 'switch', cap: 'Switch graph' }, { id: 'rows',
            capOf: function (offers) {
                return 'Add ' + html.andList(offers.map(function (o) { return 'the ' + o.label.toLowerCase(); }), 'or');
            } }];
    // The editor's row picker (custom-layout-schema.js: a page-only select), for the row in
    // ED.sizeRow and its option in ED.sizeKey: the calendar's rows, a graph's size, the forecast
    // graph's Forecast length; why it greys one out.
    var SCREEN_SIZE = 'screenRowSize';
    // Daily summary's editor (custom-layout-schema.js dailySection: a dialog over the screen
    // editor, its screen's picture pinned on top) and its page-only rows: the days, Weather icons,
    // Weekdays, Bold values and Stack high and low of the screen in ED.i, which its Edit sets before
    // it opens (openDaily).
    var DAILY_SHEET = 'dailySummaryEdit';
    var DAILY_ED = { days: 'dailyEditDays', icons: 'dailyEditIcons', wd: 'dailyEditWeekdays', bold: 'dailyEditBold',
        stack: 'dailyEditStack' };
    // The forecast graph's sheet (custom-layout-schema.js graphSection, Pebble Time 2: a dialog over
    // the screen editor, its screen's picture pinned on top; docs/adr/0017) and its page-only rows
    // by the graph's keys (graph-display.js): High and low, Grid lines, Grid line values and Day /
    // night shading of the screen in ED.i, which its Edit sets before it opens (openGraphSheet).
    var GRAPH_SHEET = 'screenGraphEdit';
    var GRAPH_ED = { forecastAxisNumbers: 'screenGraphHighLow', gridLines: 'screenGraphGridLines',
        gridValues: 'screenGraphGridValues', dayNightShading: 'screenGraphShading' };
    // Its Edit graph row's line (graphEditHint): what the graph's dialog changes, and for a
    // template's graph that editing makes it one of yours.
    var EDIT_GRAPH = 'Change the graph\u2019s lines, rain bars, and colors, on every screen that shows it.';
    var EDIT_TEMPLATE = 'Change the graph\u2019s lines, rain bars, and colors. This makes it one of your graphs.';
    // Its row every screen shares (graph-styles.js SHARED: the scale), while there are several screens.
    var SHARED_BY_SCREENS = 'Every screen shares this.';
    // Its Add chip on a screen with the Calendar, where it fits only without it (the owner's pick,
    // 2026-12-07): what a tap does, under the chips.
    var DAILY_FOR_CAL = 'Adding Daily summary removes the Calendar to make room.';
    var FC_TOO_SMALL = 'Too small for the high and low temperatures';
    var NO_ROOM = 'Too tall for the watch';
    // Stack high and low where the watch stacks them anyway (dailyStackedAnyway).
    var STACKED_ANYWAY = 'Always on with Bold values and Weather icons.';
    var FILL = 'All the room the other rows leave';
    var BARS_FULL = 'That’s the most status bars there can be: the Watch bar and ' + M.MAX_BARS
        + ' more. To make another, delete one you made.';
    // A Delete status bar's Undo while it shows (the Your status bars card).
    var BAR_UNDO = { v: null, t: null };
    // What a screen brings, under Add a screen's cards: with graph styles (a card with a graph of
    // its own names its template under its name: screen-presets.js CARD GRAPHS), and on a watch
    // with one graph (screen-presets.js WHAT A SCREEN BRINGS); Blank's line; under a picked
    // template, what it is; under one of your graphs, why its length cannot be picked here.
    var ADD_FINE = 'A card with a template’s name under it brings that template’s graph. For the other cards, you pick'
        + ' the forecast graph next: one of yours or a template. Your status bars keep what they show.';
    var ADD_FINE_ONE_GRAPH = 'A screen brings its rows. Your graph and your status bars stay as they are.';
    var BLANK_LINE = 'The Watch bar and the clock. You add the rest.';
    var TEMPLATE_FINE = 'A template’s graph becomes one of your graphs only when you edit its lines, rain bars, or colors.';
    // Under a picked card that sets something for every screen (screen-presets.js setsOf), while it
    // changes yours: a Rain radar card's bars from the top (the radar is one graph for all screens).
    var SETS_FINE = { radarBarFrom: 'The rain radar draws its bars from the top on all your screens.' };
    // Change layout (the owner's pick, 2026-11-10): its title, what its cards say first, and its
    // last button.
    var CHANGE_LAYOUT = 'Change layout';
    var RELAYOUT_FINE = 'The screen keeps its name and its place.';
    var USE_LAYOUT = 'Use this layout';
    // A screen's Forecast length (Pebble Time 2, docs/adr/0016: the owner's, 2026-12-07, "set the
    // forecast length of the graph in the screen edit screen"): the forecast graph's row has it as a
    // dropdown beside its size, which opens the row's picker on the lengths, each saying what it
    // shows (the words the graph's dialog had for them); Add a screen picks it too.
    var LENGTH_CAP = 'Forecast length';
    var LENGTH_DESC = {
        '12': 'The next 12 hours, in wider columns.',
        '24': 'The next 24 hours.',
        '48': 'As many hours as your weather provider\'s hourly forecast covers and the graph can fit, in narrow '
            + 'columns. The number of hours depends on the provider and the graph\'s layout.',
        '72': 'Today and the next 2 days, in 3-hour steps, each day named under it.',
        '120': 'Today and the next 4 days, in 3-hour steps, each day named under it.'
    };
    // aplite's Layout choice, its Watchface tab having no screens: the three calendars.
    var APLITE_LAYOUTS = [['Full calendar', 'fullCal'], ['Compact calendar', 'compactCal'], ['No calendar', 'noCal']];

    /**
     * Whether this watch has screens to edit: every watch but aplite (and an unknown one).
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function hasScreens(env) {
        return !(env && env.platform === 'aplite');
    }

    /**
     * Turn a preset into the custom keys of its own cycle (view-cycle.js specToKeys, which
     * compiles back byte for byte), so a first edit moves nothing on the other screens.
     * Mutates S; a custom layout is left as it is.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function ensureCustom(S, env) {
        if (S.layoutPreset === 'custom') { return; }
        Object.assign(S, VC.specToKeys(VC.resolveViewCycle(S, env)));
        S.layoutPreset = 'custom';
        S.customLayoutSeeded = true;
    }

    /**
     * Write the modes the screens need (screens.js deriveModes) into S. A preset's screens
     * follow its modes, so on a watch known to have screens it turns custom first
     * (ensureCustom): a mode worked out from them can then never drop one (the radar turned
     * off, then on again, keeps its screen). A watch that did not say what it is keeps its
     * preset here, as the 2.6 migration does: it might be an aplite, which folds a custom
     * layout to Compact calendar. Only a screen edit makes it custom there (editScreens).
     * aplite keeps its own modes (its page sets both off as it opens, onbuild.js).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function applyModes(S, env) {
        if (!hasScreens(env)) { return; }
        if (env && env.platform) { ensureCustom(S, env); }
        var m = M.deriveModes(S, env);
        S.radarMode = m.radarMode;
        S.healthMode = m.healthMode;
    }

    /**
     * Give a bar that has just come onto a screen its default slots (status-line-catalog.js
     * slotDefault, the ones a new install has) when it would show nothing: every slot Empty, or
     * an item this watch cannot show, as the screen's picture reads it (preview-status-bars.js
     * barCodes, the slots without their sample text). A bar never set up can be stored that way:
     * the 2.6 move stored a health item as Empty where health was off. A bar with a reading of
     * its own, or one a screen showed already, keeps its slots. Mutates S.
     * @param {Object} S Settings.
     * @param {{top: boolean, forecast: boolean, radar: boolean, health: boolean}} before
     *   view-cycle.js barsShown() before the change.
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function fillNewBars(S, before, env) {
        var now = VC.barsShown(S, env);
        Object.keys(now).forEach(function (bar) {
            if (!now[bar] || before[bar]) { return; }
            var slots = PSB.barCodes(S, env, bar);
            var blank = slots.every(function (c) { return c.code === 'empty'; });
            if (blank) { slots.forEach(function (c) { S[c.key] = catalog.slotDefault(c.key, env); }); }
        });
    }

    /**
     * Make one screen edit, the way every one lands: a preset turns custom first
     * (ensureCustom), so the edit changes the very keys the watch runs; then a bar the edit
     * brings onto the screens with nothing to show takes its default slots (fillNewBars), and
     * the modes follow the screens (applyModes). Mutates S.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {function(): boolean} edit Writes the per-view keys; false when it declines
     *   (writing nothing).
     * @returns {boolean} whether the edit was made
     */
    function editScreens(S, env, edit) {
        ensureCustom(S, env);
        var before = VC.barsShown(S, env);
        if (!edit()) { return false; }
        fillNewBars(S, before, env);
        applyModes(S, env);
        // A template's graph no screen draws any more goes with it (graph-styles.js TEMPLATE GRAPHS).
        var kept = GS.pruneTemplates(S);
        if (kept !== (S.graphStyles || '')) { S.graphStyles = kept; }
        return true;
    }

    /**
     * Write one screen's per-view keys into its slot, the screen count growing to hold it.
     * Mutates S.
     * @param {Object} S Settings.
     * @param {number} i View slot.
     * @param {Array<Object>} list The screen.
     * @returns {void}
     */
    function putScreen(S, i, list) {
        Object.assign(S, M.compileKeys(list, i));
        if ((parseInt(S.viewCount, 10) || 1) < i + 1) { S.viewCount = String(i + 1); }
    }

    /**
     * Store one screen (a screen edit: editScreens). Mutates S.
     * @param {Object} S Settings.
     * @param {number} i View slot.
     * @param {Array<Object>} list The screen.
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function writeScreen(S, i, list, env) {
        editScreens(S, env, function () { putScreen(S, i, list); return true; });
    }

    /**
     * The view keys of every slot and the screen count, for Undo, and the graphs' item, which
     * holds a template's graph a deleted screen drew (editScreens drops it with the screen).
     * @param {Object} S Settings.
     * @returns {Object} key -> value
     */
    function snapshot(S) {
        var out = { viewCount: S.viewCount, layoutPreset: S.layoutPreset, customLayoutSeeded: S.customLayoutSeeded };
        if (Object.prototype.hasOwnProperty.call(S, 'graphStyles')) { out.graphStyles = S.graphStyles; }
        for (var i = 0; i < M.MAX_SCREENS; i++) {
            for (var s = 0; s < VIEW_STEMS.length; s++) {
                var key = 'view' + VIEW_STEMS[s] + i;
                if (Object.prototype.hasOwnProperty.call(S, key)) { out[key] = S[key]; }
            }
        }
        return out;
    }

    /**
     * Put a snapshot back. Mutates S.
     * @param {Object} S Settings.
     * @param {Object} snap snapshot().
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function restore(S, snap, env) {
        Object.assign(S, snap);
        applyModes(S, env);
    }

    /**
     * An Undo tapped (a flash holding {text, snap}): its snapshot put back (restore) and the
     * message gone.
     * @param {{v: *, t: *}} box The Undo's box.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {boolean} true, the page repaints
     */
    function takeUndo(box, S, env) {
        if (box.v) { restore(S, box.v.snap, env); }
        kit.unflash(box);
        return true;
    }


    /**
     * New status bar, wherever it is tapped (the Your status bars card, the editor's + New status
     * bar): screens.js makeBar, and a Delete status bar's Undo dropped, since the bar made can be
     * the deleted one's slot (freeBar), which the Undo would write the old bar over.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {?string} the bar made, null for none
     */
    function makeBar(S, env) {
        var made = M.makeBar(S, env);
        if (made) { kit.unflash(BAR_UNDO); }
        return made;
    }

    /**
     * Open a bar's dialog (schema.js barDialog) over whatever shows: the Status bars tab, or the
     * screen editor, which repaints as it closes. A bar New status bar just made opens with its name
     * field ready.
     * @param {string} bar An on-demand.js BARS bar.
     * @param {boolean} rename Whether the name field opens ready to type.
     * @param {string} kicker Where it opens from (the dialog's kicker).
     * @param {?function(): void} onClose Called after it closes: the editor's repaint, so it also
     *     marks a dialog over the editor, whose focus then goes back to nothing on the page.
     * @returns {void}
     */
    function openBar(bar, rename, kicker, onClose) {
        if (UI.ctx && UI.ctx.openDialog) {
            UI.ctx.openDialog(M.barSheet(bar), { rename: rename, kicker: kicker, onClose: onClose,
                overlay: Boolean(onClose) });
        }
    }

    /**
     * Copy one slot's view keys onto another (a screen moving a slot up or down). Mutates S.
     * @param {Object} S Settings.
     * @param {number} from The slot copied.
     * @param {number} to The slot written.
     * @returns {void}
     */
    function copyView(S, from, to) {
        for (var s = 0; s < VIEW_STEMS.length; s++) {
            S['view' + VIEW_STEMS[s] + to] = S['view' + VIEW_STEMS[s] + from];
        }
    }

    /**
     * Delete a flick screen: the screens after it move up a slot, keys and all. Mutates S.
     * @param {Object} S Settings.
     * @param {number} i View slot (1 or 2).
     * @param {?Object} env Platform env.
     * @returns {boolean} whether a screen went
     */
    function deleteScreen(S, i, env) {
        return editScreens(S, env, function () {
            var n = parseInt(S.viewCount, 10) || 1;
            if (i < 1 || i >= n) { return false; }
            for (var j = i; j < n - 1; j++) { copyView(S, j + 1, j); }
            S.viewCount = String(n - 1);
            return true;
        });
    }

    /**
     * Delete a flick screen and offer its Undo (the Screens card's ✕, the editor's Delete
     * screen). A preset turns custom first, so the Undo's snapshot holds the very keys the
     * delete shifts, and putting it back cannot lose a screen to the modes it changed.
     * Mutates S.
     * @param {Object} S Settings.
     * @param {number} i View slot (1 or 2).
     * @param {?Object} env Platform env.
     * @returns {boolean} whether a screen went
     */
    function deleteWithUndo(S, i, env) {
        ensureCustom(S, env);
        var snap = snapshot(S), name = M.nameOf(S, i);
        if (!deleteScreen(S, i, env)) { return false; }
        showToast(name + ' deleted.', snap);
        return true;
    }

    /**
     * Put a new screen in at a slot: the screens from that slot on move down one, keys and
     * all, and the new one starts at the default position with its place's name (a list has
     * neither, compileKeys leaves viewAlign as stored, and a slot a deleted screen left can
     * still hold its). Mutates S.
     * @param {Object} S Settings.
     * @param {number} at View slot (1 or 2).
     * @param {Array<Object>} list The screen.
     * @param {?Object} env Platform env.
     * @returns {boolean} whether it went in (no fourth screen, never before the Default)
     */
    function insertScreen(S, at, list, env) {
        return editScreens(S, env, function () {
            var n = parseInt(S.viewCount, 10) || 1;
            if (n >= M.MAX_SCREENS || at < 1 || at > n) { return false; }
            for (var j = n; j > at; j--) { copyView(S, j - 1, j); }
            S['viewAlign' + at] = 'clock';
            S['viewName' + at] = '';
            S.viewCount = String(n + 1);
            putScreen(S, at, list);
            return true;
        });
    }

    /**
     * Set the stored per-view keys of a slot (viewKeys' shape): a key a screen never had stays
     * absent. Mutates S.
     * @param {Object} S Settings.
     * @param {number} i View slot.
     * @param {Object<string, *>} keys Stem -> value.
     * @returns {void}
     */
    function setViewKeys(S, i, keys) {
        VIEW_STEMS.forEach(function (stem) {
            var key = 'view' + stem + i;
            if (keys[stem] === undefined) { delete S[key]; } else { S[key] = keys[stem]; }
        });
    }

    /**
     * The stored per-view keys of a slot, by stem.
     * @param {Object} S Settings.
     * @param {number} i View slot.
     * @returns {Object<string, *>}
     */
    function viewKeys(S, i) {
        var out = {};
        VIEW_STEMS.forEach(function (stem) { out[stem] = S['view' + stem + i]; });
        return out;
    }

    /**
     * Move a screen to another place (the Screens card's drag and arrow keys): the screens in
     * between shift a place, keys and all, their names and graphs too. The top screen is the
     * Default, which always shows the clock (the watch keeps it): a screen moved there without
     * one gets it, and one with no room for it, its forecast graph at its full size
     * (fitsFullGraph), stays where it was. The Default has no
     * viewClockOff, so the screen that leaves the top shows the clock it had. Mutates S.
     * @param {Object} S Settings.
     * @param {number} from The screen's place.
     * @param {number} to Its new place.
     * @param {?Object} env Platform env.
     * @returns {string} '' when it moved (or had nowhere to go), else why it stayed
     */
    function moveScreen(S, from, to, env) {
        var why = '';
        editScreens(S, env, function () {
            var lists = M.screensOf(S, env), n = lists.length, order = [], x;
            if (from === to || from < 0 || to < 0 || from >= n || to >= n) { return false; }
            for (x = 0; x < n; x++) { order.push(x); }
            order.splice(to, 0, order.splice(from, 1)[0]);
            var top = lists[order[0]], clock = M.idxOf(top, 'clock') < 0;
            if (clock) {
                top = M.add(top, 'clock');
                if (!fitsFullGraph(top, 0, env)) { why = M.nameOf(S, order[0]) + NO_ROOM_FOR_CLOCK; return false; }
            }
            var keys = order.map(function (o) { return viewKeys(S, o); });
            keys.forEach(function (k, slot) {
                k.ClockOff = slot > 0 ? Boolean(k.ClockOff) : undefined;
                setViewKeys(S, slot, k);
            });
            if (clock) { putScreen(S, 0, top); }
            return true;
        });
        return why;
    }

    /**
     * Name a screen (the editor's title): '' for its place's name. Mutates S.
     * @param {Object} S Settings.
     * @param {number} i View slot.
     * @param {*} text The name typed.
     * @returns {void}
     */
    function renameScreen(S, i, text) {
        var name = M.cleanName(text);
        S['viewName' + i] = name === NAMES[i] ? '' : name;
    }

    /**
     * A screen's name that no other screen has: the name, else the name with the first free
     * number ("Classic 2"), so a screen added twice is told apart.
     * @param {Object} S Settings (the screen in slot n already).
     * @param {?Object} env Platform env.
     * @param {string} name The name it would have.
     * @param {number} n Its slot.
     * @returns {string}
     */
    function freeName(S, env, name, n) {
        var taken = M.screensOf(S, env).map(function (l, i) { return i === n ? '' : M.nameOf(S, i); });
        if (taken.indexOf(name) === -1) { return name; }
        for (var k = 2; taken.indexOf(name + ' ' + k) !== -1; k++) { /* the first free number */ }
        return name + ' ' + k;
    }

    // ── Add a screen ────────────────────────────────────────────────────────
    //
    // THE GRAPHS. A screen with a forecast graph, on a watch with graph styles, draws the graph
    // picked after its layout (the owner's, 2026-11-10: roll through them under the screen's
    // picture): one of yours, or a template's at the length picked (screen-presets.js templates).
    // A graph goes by its value, as the graph pickers name it: '1' to '6' one of yours (its index
    // plus one), else a template's id.

    /**
     * Add a screen's roll of graphs (the owner's, 2026-11-10): yours first, by their names, then
     * the templates in the New graph sheet's order (screen-presets.js templates); none on a watch
     * with one graph, where every screen keeps it. Each is what a screen's forecast graph draws
     * with it: `k` your graph's index (-1 for a template's), `look` the template ('' for yours).
     * @param {Object} N Settings as stored.
     * @param {?Object} env Platform env.
     * @returns {Array<{v: string, name: string, k: number, look: string}>}
     */
    function rollItems(N, env) {
        if (env && !env.graphStyles) { return []; }
        return GSP.existing(N).map(function (k) { return { v: String(k + 1), name: GS.name(N, k), k: k, look: '' }; })
            .concat(PRESETS.templates(env).map(function (look) { return { v: look.id, name: look.label, k: -1, look: look.id }; }));
    }

    /**
     * A graph Add a screen can put on a screen's forecast graph, by its value (THE GRAPHS): one the
     * roll offers (rollItems), or your first graph on a watch with one graph, which keeps it.
     * @param {Object} N Settings as stored (graph-styles-page.js asStored).
     * @param {?Object} env Platform env.
     * @param {string} v '1' to '6' one of yours, else a template's id; '' your first graph.
     * @returns {?{k: number, look: string}} k: your graph's index, -1 for a template's; null for one
     *   this watch cannot draw (a graph you do not have, a template without graph styles)
     */
    function graphOfValue(N, env, v) {
        var items = rollItems(N, env), val = String(v || '1'), it = items[rollIndex(items, val)];
        if (!items.length) { return val === '1' ? { k: 0, look: '' } : null; }
        return it ? { k: it.k, look: it.look } : null;
    }

    /**
     * The name a screen Add a screen adds takes (freeName tells it apart): Blank none (its place's),
     * a kind's own screen name where it has one (screen-presets.js KINDS screen: "5-day forecast",
     * "Radar + forecast"), a layout's screen (KINDS layouts: its card is named after its calendar)
     * its template's or your graph's own name (Forecast for a graph still on its default name), the
     * others their kind's.
     * @param {Object} N Settings as stored.
     * @param {?Object} env Platform env.
     * @param {Object} kind A screen-presets.js KINDS entry.
     * @param {string} look The template its forecast graph draws, '' for none.
     * @param {number} k The graph its forecast graph draws (-1 for none).
     * @returns {string}
     */
    function screenName(N, env, kind, look, k) {
        if (!kind.graph) { return ''; }
        if (kind.screen) { return kind.screen; }
        if (!kind.layouts) { return kind.name; }
        if (look) { return PRESETS.template(look, env).label; }
        return (k >= 0 && GS.parse(N).names[k]) || kind.name;
    }

    /**
     * One screen Add a screen can add: a kind on a calendar and, for a screen with a forecast
     * graph, the graph it draws (graphOfValue) at its Forecast length, as the screen it adds after
     * the others, or, for Change layout (the owner's pick, 2026-11-10), in screen `into`'s place,
     * keeping its name. A template's graph is a template graph at the length picked
     * (graph-styles-page.js templateGraph: never one of the six, so no screen waits for a free
     * graph; the screen it replaces lets its own go), which is the screen's length too; one of
     * yours is at the length picked, 24 hours without (a graph newly put on a screen: screens.js
     * NEW_LENGTH). A card with a graph of its own (screen-presets.js CARD GRAPHS) brings its
     * template at its length, whatever graph and length are asked, with its own changes and its
     * display values (screen-presets.js cardGraph). `W` is the settings with it added, which its
     * picture draws (the radar on where the screen shows it, as adding it turns it on; what the
     * card sets for every screen, as adding it sets it: screen-presets.js setsOf, a Rain radar
     * card's bars from the top; the modes the screens need with it: applyModes, so its picture
     * draws the radar as the watch will).
     * @param {Object} N Settings as stored (graph-styles-page.js asStored).
     * @param {?Object} env Platform env.
     * @param {Array<Array<Object>>} lists The screens.
     * @param {Object} kind A screen-presets.js KINDS entry.
     * @param {string} cal Its calendar: '' | '2' | '3' | screen-presets.js DENSE.
     * @param {?{k: number, look: string}} g Its forecast graph (graphOfValue); null for your first.
     * @param {string} span Its Forecast length (graph-styles.js LENGTHS): a template's own without
     *   (or one its template does not offer: screen-presets.js spanOptions), 24 hours for yours.
     * @param {number} [into] The screen it takes the place of (Change layout); after the others
     *   without.
     * @returns {{id: string, kind: Object, name: string, look: string, cal: string, span: string,
     *   list: Array<Object>, graph: ?{k: number, values: Object}, k: number, W: Object, n: number}}
     *   k: the graph its forecast graph draws (-1 for none); span: its Forecast length ('' for no
     *   forecast graph)
     */
    function addChoice(N, env, lists, kind, cal, g, span, into) {
        var n = into >= 0 ? into : lists.length, list = PRESETS.screenOf(kind, cal), at = M.idxOf(list, 'fc');
        // The screen it replaces names no graph any more, so its template's graph is free again.
        var base = N;
        if (n < lists.length) { base = Object.assign({}, N); base['viewStyle' + n] = '1'; }
        var look = at < 0 ? '' : kind.look || (g ? g.look : '');
        var offered = look ? PRESETS.spanOptions(look, env, N).map(function (o) { return o[1]; }) : GS.LENGTHS;
        var len = kind.len || (offered.indexOf(String(span || '')) !== -1 ? String(span) : look ? '' : M.NEW_LENGTH);
        var graph = look ? GSP.templateGraph(base, env, look, len) : null;
        // Its display (docs/adr/0017): a template's look's, else what the screen it replaces showed
        // of its own; a screen added after the others has none of its own. A card with a graph of its
        // own sets its values over it (screen-presets.js cardGraph).
        var was = n < lists.length ? lists[n][M.idxOf(lists[n], 'fc')] : null;
        if (at >= 0) { GD.onBlock(list[at], graph ? GD.ofValues(graph.values) : GD.ofBlock(was)); }
        if (graph) { PRESETS.cardGraph(kind, graph.values, list[at]); }
        var k = at < 0 ? -1 : graph ? graph.k : g ? g.k : 0;
        if (k > 0) { list[at].style = GS.codeOf(k); }
        if (at >= 0) { list[at].len = graph ? String(graph.values.forecastHours) : len; }
        var W = Object.assign({}, base);
        if (graph) { W.graphStyles = GS.withTemplate(W, graph.k, look, graph.values); }
        if (PRESETS.showsRadar(kind, cal)) { W.radarEnabled = true; }
        Object.assign(W, PRESETS.setsOf(kind));
        ensureCustom(W, env);
        putScreen(W, n, list);
        applyModes(W, env);
        W['viewAlign' + n] = 'clock';
        var name = n < lists.length ? N['viewName' + n] || '' : screenName(N, env, kind, look, k);
        W['viewName' + n] = name;
        return { id: kind.id, kind: kind, name: name, look: look, cal: cal,
            span: at >= 0 ? list[at].len : '', list: list, graph: graph, k: k, W: W, n: n };
    }

    /**
     * Add a screen's cards: each kind this watch can draw, a layout's once per calendar it can have
     * (screen-presets.js cards; each fits every watch it is offered, with every calendar,
     * test/page/layout/config-screen-presets.test.js), each as addChoice reads it with your first
     * graph, or with its own (screen-presets.js CARD GRAPHS). None with three screens already, but
     * for Change layout, which replaces one.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {number} [into] The screen Change layout replaces; none without.
     * @returns {Array<Object>}
     */
    function addChoices(S, env, into) {
        var N = GSP.asStored(S), lists = M.screensOf(N, env), replace = into >= 0 && into < lists.length;
        if (!replace && lists.length >= M.MAX_SCREENS) { return []; }
        return PRESETS.cards(env).map(function (card) {
            return addChoice(N, env, lists, card.kind, card.cal, null, '', replace ? into : -1);
        });
    }

    /**
     * The screen Add a screen would add (addChoice): a kind on a calendar, drawing graph v at a
     * length; null with three screens already, for no such kind, one the watch cannot draw, a
     * calendar it cannot have or a graph it cannot draw.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {string} id A kind's id.
     * @param {string} cal Its calendar ('' | '2' | '3' | screen-presets.js DENSE).
     * @param {string} [v] Its forecast graph (graphOfValue): your first without.
     * @param {string} [span] Its Forecast length (addChoice): a template's own, or 24 hours for
     *   yours, without.
     * @param {number} [into] The screen Change layout replaces; none without.
     * @returns {?Object} addChoice's result, with `why`: why it cannot be added, its graph making
     *   more metrics than the watch shows ('' when it can)
     */
    function addPreview(S, env, id, cal, v, span, into) {
        var N = GSP.asStored(S), lists = M.screensOf(N, env), kind = PRESETS.byId(id);
        var replace = into >= 0 && into < lists.length;
        if ((!replace && lists.length >= M.MAX_SCREENS) || !(kind && PRESETS.drawable(kind, env))) { return null; }
        var cals = PRESETS.calendars(kind, env);
        if ((cal || kind.cals) && !cals.some(function (c) { return c[1] === (cal || ''); })) { return null; }
        var g = PRESETS.rolls(kind) ? graphOfValue(N, env, v) : null;
        if (PRESETS.rolls(kind) && !g) { return null; }
        var c = addChoice(N, env, lists, kind, cal || '', g, span || '', replace ? into : -1);
        // The top screen always shows the clock (the watch keeps it).
        if (c.n === 0 && M.idxOf(c.list, 'clock') < 0) { return null; }
        c.why = c.k >= 0 && env && env.graphStyles && GSP.screenOverflows(c.W, env, c.n, c.k) ? GSP.limitDesc(c.W, env, c.k) : '';
        return c;
    }

    /**
     * Add the screen a kind stands for after the others (addPreview): on its calendar, drawing
     * graph v where it has a forecast graph, a template's graph stored first (graph-styles.js
     * TEMPLATE GRAPHS), the rain radar turned on where the screen shows it, what the card sets for
     * every screen set once it is in (screen-presets.js setsOf: a Rain radar card's bars from the
     * top), the screen named after its graph or its kind (screenName, freeName). With `into`
     * (Change layout, the owner's pick, 2026-11-10) it takes that screen's place instead, its name
     * and place kept, and a template's graph only it drew goes (editScreens). Mutates S.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {string} id A kind's id.
     * @param {string} [cal] Its calendar ('' | '2' | '3' | screen-presets.js DENSE); the Default
     *   screen's without, for a kind that has one (its first where it cannot have the Default's).
     * @param {string} [v] Its forecast graph (graphOfValue): your first without.
     * @param {string} [span] Its Forecast length (addChoice): a template's own, or 24 hours for
     *   yours, without.
     * @param {number} [into] The screen it replaces (Change layout); after the others without.
     * @returns {number} the new screen's slot, -1 for none (no room, it cannot be added, no such kind
     *   or graph)
     */
    function addChosen(S, env, id, cal, v, span, into) {
        var kind = PRESETS.byId(id);
        if (cal === undefined && kind && PRESETS.calendars(kind).length) {
            var own = PRESETS.calOf(M.screensOf(S, env)[0]), cals = PRESETS.calendars(kind, env).map(function (x) { return x[1]; });
            cal = cals.indexOf(own) !== -1 ? own : cals[0];
        }
        var c = addPreview(S, env, id, cal || '', v, span, into);
        if (!c || c.why) { return -1; }
        var replace = c.n < M.screensOf(S, env).length;
        var held = S.graphStyles;
        if (c.graph) {
            GSP.settle(S);
            held = S.graphStyles;
            S.graphStyles = GS.withTemplate(S, c.graph.k, c.look, c.graph.values);
        }
        var turnOn = PRESETS.showsRadar(kind, c.cal) && S.radarEnabled === false;
        if (turnOn) { setRadarEnabled(S, true, env); }
        if (replace) {
            editScreens(S, env, function () {
                putScreen(S, c.n, M.copy(c.list));
                S['viewAlign' + c.n] = 'clock';
                return true;
            });
            Object.assign(S, PRESETS.setsOf(kind));
            return c.n;
        }
        if (!insertScreen(S, c.n, M.copy(c.list), env)) {
            if (turnOn) { setRadarEnabled(S, false, env); }
            if (c.graph) { S.graphStyles = held; }
            return -1;
        }
        Object.assign(S, PRESETS.setsOf(kind));
        S['viewName' + c.n] = c.name ? freeName(S, env, c.name, c.n) : '';
        return c.n;
    }

    /**
     * A screen's rows in a line, for its row on the Screens card: what it shows, a bar by its
     * name (screens.js blockName), the Watch bar left out (most screens keep it).
     * @param {Array<Object>} list The screen.
     * @param {Object} S Settings.
     * @returns {string}
     */
    function contents(list, S) {
        var names = list.filter(function (b) { return b.k !== 'strip'; }).map(function (b) {
            return M.blockName(b, S) + (b.k === 'radar' && S.radarEnabled === false ? ' (off)' : '');
        });
        return names.length ? names.join(' · ') : 'Nothing yet';
    }

    /**
     * The view as the watch draws it now: with the rain radar off, the radar graph folds as
     * it does without radar data (the forecast or the calendar in its place) and the bars
     * stay (view-cycle.js resolveForFit).
     * @param {?Object} spec The compiled view.
     * @param {Object} S Settings.
     * @returns {?Object}
     */
    function drawnView(spec, S) {
        if (!spec || S.radarEnabled !== false) { return spec; }
        return VC.resolveForFit(spec, false, true);
    }

    /**
     * A screen's picture as the watch draws it now (drawnView), or its bare screen ("Nothing
     * to show") when nothing is on it: the editor's, and the setup's Screens and Forecast steps'.
     * @param {Object} S Settings.
     * @param {number} i View slot.
     * @param {?Object} env Platform env.
     * @param {Object} [userData] Page userData (the palette).
     * @param {string} prefix What its graphs' ids start with, unique on the page.
     * @param {Array<?Object>} [cycle] VC.screensCycle(S, env), when the caller has it already.
     * @returns {{svg: string, label: string}}
     */
    function screenPicture(S, i, env, userData, prefix, cycle) {
        var spec = (cycle || VC.screensCycle(S, env))[i] || null;
        if (!spec) { return PW.viewScreen(S, env, i, userData); }
        return PW.screenSvg(drawnView(spec, S), i, S, env, userData || {}, env && env.platform === 'emery' ? 1 : 0,
            new Date(), prefix);
    }

    /**
     * Does a screen fit the watch it is edited for? What the user picks may leave a filling
     * forecast graph 2 rows on the Pebble Time 2 (screens.js fits).
     * @param {Array<Object>} list The screen.
     * @param {number} i View slot.
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function fitsWatch(list, i, env) {
        return M.fits(list, i, (env && env.platform) || '', UI.ctx ? UI.ctx.S : null);
    }

    /**
     * Does a screen fit the watch with its filling forecast graph at its full 3 rows (screens.js
     * fits' fullGraph)? The room the choices the page makes by itself keep, so they make the
     * screens they always made: Daily summary's add chain (dailyAdded) and the clock a screen moved
     * to the top takes (moveScreen). A graph gets smaller only for what the user picks (the owner,
     * 12 Dec: "The forecast can't just get smaller?"; docs/adr/0015, its 2026-12-12 amendment).
     * @param {Array<Object>} list The screen.
     * @param {number} i View slot.
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function fitsFullGraph(list, i, env) {
        return M.fits(list, i, (env && env.platform) || '', UI.ctx ? UI.ctx.S : null, true);
    }

    /**
     * Does a change leave a screen no taller for the watch than it is, as fitsWatch counts it
     * (screens.js overBy)? It fits after it, or misses by no more than before: on a screen too
     * tall already, what makes it no taller is how to make room, so it is never refused.
     * @param {Array<Object>} before The screen as it is.
     * @param {Array<Object>} after The screen with the change.
     * @param {number} i View slot.
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function noTaller(before, after, i, env) {
        var family = (env && env.platform) || '', S = UI.ctx ? UI.ctx.S : null;
        return M.overBy(after, i, family, S) <= Math.max(0, M.overBy(before, i, family, S));
    }

    // ── Your status bars (screens.js THE NAMES) ────────────────────────────

    /**
     * The places of the screens that show a status bar (the Watch bar: its strip).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {string} bar An on-demand.js BARS bar.
     * @param {Array<?Object>} [cycle] VC.screensCycle(S, env), when the caller has it already.
     * @returns {number[]}
     */
    function barPlaces(S, env, bar, cycle) {
        return M.placesWhere(S || {}, env, function (list) {
            return list.some(function (b) { return M.barOfBlock(b) === bar; });
        }, cycle);
    }

    /**
     * Where a bar shows, by the screens' names: "On Default and Steps", "On no screen" (under
     * its picture in its dialog).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {string} bar An on-demand.js BARS bar.
     * @param {Array<?Object>} [cycle] VC.screensCycle(S, env), when the caller has it already.
     * @returns {string}
     */
    function barWhere(S, env, bar, cycle) {
        return GSP.onScreens(barPlaces(S, env, bar, cycle).map(function (i) { return M.nameOf(S, i); }));
    }

    // ── New status bar and Delete status bar (Pebble Time 2) ────────────────

    /**
     * How many of your bars there are, of the most a watch with bars 4 to 6 has: "4 of 6 status bars".
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {string}
     */
    function barCount(S, env) {
        return M.yourBars(S, env).length + ' of ' + M.MAX_BARS + ' status bars';
    }

    /**
     * A bar's name committed in its dialog's title (onChange 'barRenamed', on each bar's name
     * key): trimmed and cut as names are kept (screens.js cleanName); its own name, or none,
     * stores '' (so it reads as its own name); one another bar has takes a number (freeName).
     * @param {Object} S Settings.
     * @param {*} oldValue The name before.
     * @param {string} value The name typed.
     * @param {?Object} env Platform env.
     * @param {string} key The bar's name key ('<prefix>Name').
     * @returns {void}
     */
    function barRenamed(S, oldValue, value, env, key) {
        var bar = null, name = M.cleanName(value);
        M.yourBars(S, env).forEach(function (b) { if (M.barNameKey(b) === key) { bar = b; } });
        if (!bar) { S[key] = name; return; }
        var own = M.KINDS[M.KIND_OF_BAR[bar]].name;
        var taken = M.yourBars(S, env).filter(function (b) { return b !== bar; })
            .map(function (b) { return M.barName(S, b); }).concat([M.barName(S, 'top')]);
        S[key] = !name || name === own ? '' : M.freeName(taken, name);
    }

    /**
     * Delete status bar (a made bar's dialog): the bar unmade and every screen's row that showed it off
     * (screens.js unmakeBar), the modes worked out again, and an Undo shown in the Your status bars card
     * for five seconds. The dialog closes with its bar gone (the engine closes a dialog whose
     * section no longer shows).
     * @param {Object} S Settings.
     * @param {string} bar 'bar4' | 'bar5' | 'bar6'
     * @param {?Object} env Platform env.
     * @returns {boolean} whether a bar went
     */
    function deleteBar(S, bar, env) {
        var name = M.barName(S, bar), snap = M.unmakeBar(S, bar, env);
        if (!snap) { return false; }
        applyModes(S, env);
        kit.flash(BAR_UNDO, { text: name + ' deleted.', snap: snap }, 5000, renderPage);
        return true;
    }

    // ── The Your status bars card and a bar's dialog (the Status bars tab) ───

    /**
     * The alerts placed on a bar, for its row on the Your status bars card: the icons the bar's dialog's
     * Alerts row shows (alerts-page.js onDemandBarIcons: "Left" and "Right", each with its
     * icons), '' with none placed or on a watch without alerts (aplite).
     * @param {Object} S Live settings.
     * @param {?Object} env Platform env.
     * @param {string} bar An on-demand.js BARS bar.
     * @returns {string} HTML
     */
    function barAlerts(S, env, bar) {
        var icons = env && env.onDemand && PConf && PConf.hintResolvers ? PConf.hintResolvers.get('onDemandBarIcons') : null;
        return icons ? icons(S, env, { bar: bar, where: '' }) : '';
    }

    /**
     * The Your status bars card (block 'barsList', the owner's pick, 2026-11-09), in the page's shared
     * parts (kit): a line per bar, the Watch bar first and then your bars (screens.js yourBars),
     * each its name, the screens that show it (none on aplite, which has one) and the alerts
     * placed on it (barAlerts; the owner's ask, 2026-11-09: seen without opening the bar); under
     * it the bar's picture, dimmed while no screen shows it; and the red arrow of a row that
     * opens a screen of its own, in the middle of the whole row. The whole row is one button that
     * opens the bar's dialog (schema.js barDialog; the owner's, 2026-11-14: a tap on a slot of
     * the picture used to open that slot's picker, which hid the bar's other settings). Then New
     * status bar with how many bars
     * there are (Pebble Time 2), or with six why there is none, and the Undo after a Delete status bar.
     * @param {Object} S Live settings.
     * @param {?Object} env Platform env.
     * @returns {string} HTML
     */
    function barsCard(S, env) {
        var st = S || {}, cycle = hasScreens(env) ? VC.screensCycle(st, env) : null;
        var h = ['top'].concat(M.yourBars(st, env)).map(function (bar) {
            var name = M.barName(st, bar), places = cycle ? barPlaces(st, env, bar, cycle) : null;
            var where = !places ? '' : places.length ? places.map(function (i) { return M.nameOf(st, i); }).join(', ')
                : 'No screen';
            var sheet = M.barSheet(bar), alerts = barAlerts(st, env, bar);
            return '<div class="ui-row bl-bar"><button type="button" class="bl-open" data-edit-sheet="' + sheet + '">'
                + '<span class="bl-main"><span class="bl-name"><span class="bl-line"><span class="ui-n">' + esc(name) + '</span>'
                + (where ? '<span class="ui-d">' + esc(where) + '</span>' : '') + '</span>'
                + (alerts ? '<span class="ui-d bl-al"><span class="bl-al-cap">Alerts</span><span class="bl-al-runs">' + alerts
                    + '</span></span>' : '') + '</span>'
                + PSB.barPicture(st, env, bar, { dim: Boolean(places && !places.length) }) + '</span>'
                + '<span class="bl-go" aria-hidden="true">' + kit.navArrow() + '</span></button></div>';
        }).join('');
        if (M.freeBar(st, env)) {
            h += kit.newRow('New status bar', barCount(st, env), { 'data-action': 'newBar' });
        } else if (env && env.extraBars) {
            h += '<div class="ui-row ui-foot">' + esc(BARS_FULL) + '</div>';
        }
        if (BAR_UNDO.v) { h += kit.undoToast(BAR_UNDO.v.text, { 'data-action': 'undoDeleteBar' }); }
        ensureStyle();
        return '<div class="ui-list">' + h + '</div>';
    }

    /**
     * A bar's dialog's picture (block 'barPicture', pinned above it): the bar as the watch draws
     * it, large, and where it shows under it. The dialog's sheet id names the bar (screens.js
     * barOfSheet).
     * @param {Object} S Live settings.
     * @param {?Object} env Platform env.
     * @param {?Object} userData Page userData (unused).
     * @param {{sheet: string}} [opts] The dialog it is pinned above (engine renderEditModal).
     * @returns {string} HTML ('' outside a bar's dialog)
     */
    function barDialogPicture(S, env, userData, opts) {
        var bar = M.barOfSheet(opts && opts.sheet);
        if (!bar) { return ''; }
        ensureStyle();
        return '<div class="bl-pin">' + PSB.barPicture(S || {}, env, bar, { big: true })
            + (hasScreens(env) ? '<div class="ui-d">' + esc(barWhere(S || {}, env, bar)) + '</div>' : '') + '</div>';
    }

    // ── Styles ──────────────────────────────────────────────────

    // Add a screen's roll (the owner's ask, 2026-11-10: "the graphs need to be larger" than the
    // mockup's 96 px): each graph ROLL_W px wide. The graphs ROLL_NEAR either side of the one
    // picked draw their pictures as it opens, the rest FILL_STEP at a time after it, nearest first,
    // FILL_GAP ms (a frame) apart (fillPictures); a tap's graph rolls to the middle for at most
    // ROLL_MS, while the graphs it passes stay unpicked. A roll the user scrolls picks its graph once
    // it comes to rest: at the WebView's scrollend, else SETTLE_MS after its last scroll (onRollScroll).
    var ROLL_W = 156, ROLL_NEAR = 2, FILL_STEP = 3, FILL_GAP = 16, ROLL_MS = 700, SETTLE_MS = 150;
    // Add a screen's cards: the pictures of the first CARDS_NOW cards of a row draw as it opens, the
    // others a moment later (addCards), FILL_STEP a frame.
    var CARDS_NOW = 2;
    // The cards' and the editor's own look. Their lists, red arrows, folding chevrons, New rows,
    // Undo, notes, chips, Delete screen, the editor's header and the icons are the page's shared
    // parts (kit: config-ui/lib/ui.js, their look in shell.html); the editor's card is the
    // page's .card.
    var CSS = ''
        // The Screens card: a row per screen in the shared list, its ≡ (two screens or more), its
        // name over what it shows and the red arrow, then the ✕ of any but the first.
        + '.scr-row{position:relative;display:flex;align-items:stretch;background:var(--card);transition:transform .16s ease}'
        + '.scr-main{flex:1;min-width:0;display:flex;align-items:center;gap:12px;padding:14px 8px 14px 16px;border:none;'
        + 'background:none;text-align:left;cursor:pointer;color:var(--lbl);font:inherit}'
        + '.scr-main.g{padding-left:0}'
        + '.scr-mid{flex:1;min-width:0;display:block}'
        + '.scr-mid>span{display:block}'
        + '.scr-mid .ui-d{margin-top:1px}'
        + '.scr-x,.scr-xpad{flex:none;width:46px}'
        + '.scr-x{display:flex;align-items:center;justify-content:center;border:none;border-left:1px solid var(--row-line);'
        + 'background:none;color:var(--muted);cursor:pointer}'
        // The card's ≡: a row lifts and follows it, the others make room.
        + '.scr-row.lift{z-index:5;transition:none;background:var(--bg);border-radius:10px;'
        + 'box-shadow:0 12px 26px rgba(0,0,0,.3),0 0 0 1px var(--card-line)}'
        + '.scr-list.dragging{-webkit-user-select:none;user-select:none}'
        + '.scr-grip{flex:none;width:42px;display:flex;align-items:center;justify-content:center;margin:0;padding:0 0 0 4px;'
        + 'border:none;background:none;color:var(--faint);cursor:grab;touch-action:none;-webkit-appearance:none;appearance:none}'
        + '.scr-grip:focus-visible{outline:2px solid var(--link);outline-offset:-6px;border-radius:12px}'
        + '.scr-pill{display:inline-block;margin-left:8px;padding:2px 7px;border-radius:999px;background:var(--ctl);'
        + 'color:var(--muted);font:700 10.5px/1.3 Inter,system-ui,sans-serif;vertical-align:1px}'
        // The Your status bars card: a row is one button (its dialog), a bar's name line and its
        // alerts over its picture, and the red arrow in a column of its own, in the middle of the
        // whole row as on a nav row.
        + '.bl-bar{padding:0}'
        + '.bl-open{display:flex;align-items:stretch;gap:8px;width:100%;margin:0;padding:10px 16px 12px;border:none;'
        + 'background:none;color:var(--lbl);text-align:left;font:inherit;cursor:pointer;-webkit-appearance:none;appearance:none}'
        + '.bl-main{display:block;flex:1 1 auto;min-width:0}'
        + '.bl-name{display:block;margin:0 0 7px;padding:3px 0}'
        + '.bl-line{display:flex;align-items:center;gap:8px}'
        + '.bl-line .ui-n{flex:1 1 auto;min-width:0}'
        + '.bl-line .ui-d{flex:0 1 auto;min-width:0;max-width:55%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
        // Alerts, then the sides' icon runs, a wrapped run lined up under the first.
        + '.bl-al{display:flex;align-items:flex-start;gap:8px;margin-top:4px}'
        + '.bl-al-cap{flex:none}'
        + '.bl-al-runs{flex:1 1 auto;min-width:0}'
        + '.bl-go{flex:none;display:flex;align-items:center;justify-content:flex-end;width:22px}'
        // A bar's dialog's picture: the bar, large, where it shows under it.
        + '.bl-pin{display:grid;gap:8px}'
        + '.bl-pin .ui-d{text-align:center}'
        // Daily summary's editor's picture: its screen a CSS pixel for each of the watch's (the
        // picture's 12 px bezel aside), why it is too tall under it.
        + '.ds-pin{display:grid;justify-items:center;gap:10px}'
        + '.ds-pin .se-pic-card{width:224px;max-width:100%}'
        + '.ds-pin .ui-note{justify-self:stretch}'
        // The editor: a full-screen view (the wizard's pattern) under a dialog's header.
        + '#screenEditor{position:fixed;top:0;left:0;right:0;bottom:0;z-index:1000;display:flex;flex-direction:column;'
        + 'max-width:460px;margin:0 auto;background:var(--bg);color:var(--fg);font-family:Inter,system-ui,sans-serif}'
        // While the editor is open (body.se-open), the page's own animations under it pause (the
        // header's steam and bell, a spinner): unseen, they still repainted the page every frame,
        // the main thread's largest load while Add a screen's rows were flung (ADR 0018).
        + 'body.se-open>.topbar *,body.se-open>#scroll *,body.se-open>#tabs *{animation-play-state:paused!important}'
        + '#screenEditor .se-body{flex:1;min-height:0;overflow-y:auto;padding:4px 16px 28px;display:flex;flex-direction:column;gap:12px}'
        + '#screenEditor .se-body>*{flex:none}'
        + '#screenEditor .se-body>.card{margin:0}'
        + '.se-pic{display:flex;justify-content:center}'
        // Change layout, centred under the picture.
        + '.se-relayout{display:flex;justify-content:center;margin:10px 0 2px}'
        + '.se-pic-card{display:block;width:148px;border-radius:13px;overflow:hidden;line-height:0;'
        + 'box-shadow:0 8px 20px rgba(0,0,0,.28),0 0 0 1px var(--card-line)}'
        + '.se-pic-card svg{display:block;width:100%;height:auto}'
        // A row: its ≡, its name, the calendar's rows or a graph's size (a dropdown), its ✕.
        // Where the name and the dropdowns do not fit side by side, the dropdowns go under it.
        + '.se-row{position:relative;display:grid;grid-template-columns:40px minmax(0,1fr) 44px;align-items:center;'
        + 'background:var(--card);transition:transform .16s ease}'
        + '.se-row+.se-row{border-top:1px solid var(--row-line)}'
        + '.se-row.lift{z-index:5;transition:none;background:var(--bg);border-radius:10px;'
        + 'box-shadow:0 12px 26px rgba(0,0,0,.3),0 0 0 1px var(--card-line)}'
        + '.se-list.dragging{-webkit-user-select:none;user-select:none}'
        + '.se-grip{align-self:stretch;display:flex;align-items:center;justify-content:center;margin:0;padding:0;border:none;'
        + 'background:none;color:var(--faint);cursor:grab;touch-action:none;-webkit-appearance:none;appearance:none}'
        + '.se-grip:focus-visible{outline:2px solid var(--link);outline-offset:-6px;border-radius:12px}'
        + '.se-grip.off{cursor:default}'
        // The name and its controls are spaced by margins, as gap would space them, for the WebViews
        // before Chrome 84 and iOS 14.5, whose flex boxes drop gap. A margin of 3px over and under
        // each keeps 6px between the name and the controls that go under it; the name keeps 10px
        // from the controls beside it (a row without controls gives it the whole width), and the
        // controls 6px from each other. The controls that go under the name start where it does.
        + '.se-mid{min-width:0;min-height:52px;display:flex;flex-wrap:wrap;align-items:center;padding:5px 0}'
        + '.se-name{flex:1 1 auto;min-width:0;margin:3px 10px 3px 0;font:600 14px Inter,system-ui,sans-serif;color:var(--lbl);'
        + 'word-wrap:break-word;overflow-wrap:anywhere}'
        + '.se-name:last-child{margin-right:0}'
        + '.se-ctl{flex:0 1 auto;min-width:0;max-width:100%;display:flex;margin:3px 0 3px auto}'
        + '.se-ctl>*+*{margin-left:6px}'
        + '.se-ctl .sel-wrap{flex:0 1 auto;min-width:0}'
        + '.se-x{width:44px;height:44px;display:flex;align-items:center;justify-content:center;border:none;background:none;'
        + 'color:var(--muted);cursor:pointer}'
        + '.se-x .ui-ic{width:16px;height:16px}'
        + '.se-sub{grid-column:1/-1;padding:0 14px 12px 40px}'
        + '.se-off{font-size:12.5px;color:var(--lbl);display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline}'
        + '.se-link{border:none;background:none;padding:0;color:var(--link);font:700 12.5px Inter,system-ui,sans-serif;cursor:pointer}'
        // How to reorder, under the rows; the Add groups under it, each its caption over its chips.
        + '.se-hint{border-top:1px solid var(--row-line)}'
        + '.se-adds{display:grid;gap:14px;padding:12px 14px 14px;border-top:1px solid var(--row-line)}'
        + '.se-add{display:grid;gap:7px}'
        // Add a screen (the owner's, 2026-11-10: the layout first, then the graph; 11 Dec: the
        // combinations, docs/adr/0018): Blank across the top, its picture beside its name; then
        // each heading over its cards, a row of them that scrolls sideways out to the body's edges
        // (a card 42 % of its width, so two and a bit of the next show and it reads as a row to
        // scroll; it flings freely, with no snapping, see .sa-rail; its margins space them, as gap
        // would, for the WebViews whose flex boxes drop gap), each its picture over its name. A card
        // picked: its screen big, under it the roll of graphs (a strip scrolled sideways out to the
        // body's edges, each graph's picture over its name, larger than the mockup's, the owner's
        // ask; the one in the middle, under the red mark, on the picture, "Your graph" or
        // "Template" under its name: it settles on one, scroll-snap), then the legend of what it
        // draws, its Calendar or Forecast length (a segmented control), why it cannot be added and
        // Add screen.
        + '.sa-group{display:grid;gap:8px;min-width:0}'
        + '.sa-group+.sa-group{margin-top:8px}'
        + '.sa-group>.ui-cap{padding:0 4px}'
        // A row flings freely and rests where its fling ends (the owner, 11 Dec: "when i swipe and
        // want to scroll quickly it always stops very fast"; ADR 0018). Chrome ends a fling in a
        // scroll container that snaps on a short curve of its own, to the snap position it guesses
        // from the fling's first frames (on Android each frame 0.9 of the last), often the next
        // card or the one after; proximity snaps the same here, as a card is always within a third
        // of the row's width. Its scroll-padding brings a card the keyboard focuses in 16px from
        // the edge.
        + '.sa-rail{display:flex;align-items:stretch;min-width:0;margin:0 -16px;padding:2px 0 6px 16px;overflow-x:auto;'
        + 'overflow-y:hidden;scroll-padding:0 16px;-webkit-overflow-scrolling:touch;'
        + 'scrollbar-width:none;overscroll-behavior-x:contain}'
        + '.sa-rail::-webkit-scrollbar{display:none}'
        + '.sa-rail::after{content:"";flex:0 0 16px}'
        + '.sa-rail>.sa-card{flex:0 0 42%;min-width:128px;max-width:184px}'
        + '.sa-rail>.sa-card+.sa-card{margin-left:10px}'
        // A card contains its layout and paint: the WebView repaints the sheet as a row's fling
        // comes to rest, and redraws a contained card from what it drew before, not its picture
        // anew (ADR 0018: 6 to 7 times less paint as each fling ends). Its ring is its own
        // box-shadow, which its containment doesn't clip.
        + '.sa-card{display:flex;flex-direction:column;gap:9px;min-width:0;margin:0;padding:10px;border:none;'
        + 'border-radius:14px;background:var(--card);box-shadow:0 0 0 1px var(--card-line);color:var(--lbl);'
        + 'text-align:left;font:inherit;cursor:pointer;-webkit-appearance:none;appearance:none;contain:layout paint}'
        + '.sa-card.sa-wide{flex-direction:row;align-items:center;gap:14px}'
        + '.sa-pic{display:block;width:100%;border-radius:9px;overflow:hidden;line-height:0;'
        + 'box-shadow:0 0 0 1px var(--card-line)}'
        + '.sa-wide .sa-pic{flex:none;width:76px}'
        + '.sa-pic svg{display:block;width:100%;height:auto}'
        + '.sa-txt{display:grid;align-content:start;gap:4px;min-width:0;padding:0 2px}'
        + '.sa-n{font:700 13.5px/1.25 Inter,system-ui,sans-serif;color:var(--lbl)}'
        + '.sa-d{font-size:12.5px;line-height:1.4;color:var(--hint)}'
        + '.sa-fine{padding:2px 4px;font-size:12px;line-height:1.45;color:var(--hint)}'
        + '.sa-cfg{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}'
        + '.sa-bigwrap{display:flex;justify-content:center}'
        + '.sa-big{width:224px;border-radius:16px;overflow:hidden;line-height:0;box-shadow:0 0 0 1px var(--card-line)}'
        + '.sa-big svg{display:block;width:100%;height:auto}'
        + '.sa-roll{position:relative;min-width:0;margin:0 -16px}'
        + '.sa-caret{position:absolute;left:50%;top:0;z-index:1;width:0;height:0;margin-left:-7px;'
        + 'border-left:7px solid transparent;border-right:7px solid transparent;border-top:8px solid #FA4A35}'
        + '.sa-reel{position:relative;display:flex;align-items:flex-start;gap:12px;overflow-x:auto;overflow-y:hidden;'
        + 'padding:12px calc(50% - ' + (ROLL_W / 2) + 'px) 4px;scroll-snap-type:x mandatory;'
        + '-webkit-overflow-scrolling:touch;scrollbar-width:none}'
        + '.sa-reel::-webkit-scrollbar{display:none}'
        + '.sa-g{flex:0 0 auto;width:' + ROLL_W + 'px;display:grid;gap:7px;justify-items:center;margin:0;padding:0;'
        + 'border:none;background:none;color:var(--hint);font:600 13px/1.2 Inter,system-ui,sans-serif;'
        + 'scroll-snap-align:center;cursor:pointer;-webkit-appearance:none;appearance:none}'
        + '.sa-th{display:block;width:100%;border-radius:10px;overflow:hidden;line-height:0;'
        + 'box-shadow:0 0 0 1px var(--card-line);opacity:.55;transition:opacity .15s,box-shadow .15s}'
        + '.sa-th svg{display:block;width:100%;height:auto}'
        + '.sa-g.on{color:var(--lbl)}'
        + '.sa-g.on .sa-th{opacity:1;box-shadow:0 0 0 2px #FA4A35}'
        + '.sa-g:focus-visible{outline:none}'
        + '.sa-g:focus-visible .sa-th{box-shadow:0 0 0 2px var(--link)}'
        + '.sa-gt{visibility:hidden;margin-top:-4px;font-weight:500;font-size:12px;color:var(--hint)}'
        + '.sa-g.on .sa-gt{visibility:visible}'
        + '.sa-sep{flex:0 0 1px;align-self:stretch;margin:4px 0 40px;background:var(--row-line)}'
        + '.sa-sel{display:grid;justify-items:center;gap:6px;text-align:center}'
        + '.sa-legend{margin-top:2px}'
        + '.sa-foot{display:grid;gap:12px}'
        + '.sa-row{display:grid;gap:9px}'
        + '.sa-lbl{font:700 12.5px/1.3 Inter,system-ui,sans-serif;color:var(--lbl);padding:0 3px}'
        + '.sa-why,.sa-gap{padding:0 3px;font-size:12.5px;line-height:1.45;color:var(--hint)}'
        + '.sa-add{width:100%;min-height:44px;margin-top:2px;border:none;border-radius:12px;'
        + 'background:linear-gradient(135deg,#FA4A35,#D93A24);color:#FFFFFF;font:700 15px Inter,system-ui,sans-serif;'
        + 'box-shadow:0 4px 14px rgba(250,74,53,.35);cursor:pointer}'
        + '.sa-add[disabled]{opacity:.4;box-shadow:none;cursor:default}';

    /**
     * Put the styles on the page once.
     * @returns {void}
     */
    function ensureStyle() {
        if (typeof document === 'undefined' || !document.getElementById || document.getElementById('scr-style')) { return; }
        var el = document.createElement('style');
        el.id = 'scr-style';
        el.textContent = CSS + LEGEND.CSS;
        document.head.appendChild(el);
    }

    // ── The Screens card ────────────────────────────────────────────────────

    // The page's live state (onReady), the card's Undo toast, why a move snapped back, and the
    // card's drag in progress.
    var UI = { ctx: null, toast: { v: null, t: null }, note: { v: null, t: null }, drag: null };

    /**
     * Repaint the settings page (a flash going).
     * @returns {void}
     */
    function renderPage() {
        if (UI.ctx) { UI.ctx.render(); }
    }

    /**
     * The Screens card's rows, in the page's shared parts (kit): one per screen, its name (the
     * top one's "Default" pill when it has a name of its own) over what it shows and the red
     * arrow of a row that opens a screen of its own (the editor); with two screens or more a ≡
     * that drags it (the arrow keys move it too) and the line that says so; a ✕ on each flick
     * screen; Add screen while there are fewer than three; why a move snapped back; the Undo
     * after a delete. The card draws it in its rows' place, above Bold values (schema.js), so it
     * comes in a .blockrow of its own, the padding its list's rows reach over (shell.html .ui-list),
     * as the engine wraps a section's block.
     * @param {Object} S Live settings.
     * @param {?Object} env Platform env.
     * @returns {string} HTML ('' on aplite)
     */
    function screensCard(S, env) {
        if (!hasScreens(env)) { return ''; }
        ensureStyle();
        var s = S || {}, lists = M.screensOf(s, env), many = lists.length > 1;
        var rows = lists.map(function (list, i) {
            var name = esc(M.nameOf(s, i));
            var pill = i === 0 && M.nameOf(s, 0) !== NAMES[0] ? '<span class="scr-pill">' + NAMES[0] + '</span>' : '';
            return '<div class="ui-row scr-row" data-scr-row="' + i + '">'
                + (many ? '<button type="button" class="scr-grip" data-scr-grip="' + i + '" aria-label="Move ' + name
                    + ' (arrow keys)" aria-describedby="scrHint">' + kit.icon('grip') + '</button>' : '')
                + '<button type="button" class="scr-main' + (many ? ' g' : '') + '" data-action="openScreen" data-action-arg="' + i
                + '"><span class="scr-mid"><span class="ui-n">' + name + pill + '</span><span class="ui-d">'
                + esc(contents(list, s)) + '</span></span>' + kit.navArrow() + '</button>'
                + (i > 0 ? '<button type="button" class="scr-x" data-action="deleteScreen" data-action-arg="' + i
                    + '" aria-label="Delete ' + name + '">' + kit.icon('x') + '</button>' : '<span class="scr-xpad" aria-hidden="true"></span>')
                + '</div>';
        }).join('');
        var add = lists.length < M.MAX_SCREENS ? kit.newRow('Add screen', '', { 'data-action': 'addScreen' }) : '';
        var hint = many ? '<div class="ui-row ui-foot" id="scrHint">' + REORDER_HINT + '</div>' : '';
        var note = UI.note.v ? kit.note(UI.note.v) : '';
        var toast = UI.toast.v ? kit.undoToast(UI.toast.v.text, { 'data-action': 'undoDeleteScreen' }) : '';
        return '<div class="blockrow"><div class="ui-list scr-list">' + rows + add + hint + note + toast
            + '</div></div>';
    }

    /**
     * Say why a move snapped back, under the card, for four seconds.
     * @param {string} text Why.
     * @returns {void}
     */
    function showNote(text) {
        kit.flash(UI.note, text, 4000, renderPage);
    }

    /**
     * Move a screen from the card (its drag, its arrow keys) and repaint: the page, and a reason
     * under the card when the move snapped back.
     * @param {number} from The screen's place.
     * @param {number} to Its new place.
     * @returns {string} '' when it moved, else why it stayed (moveScreen)
     */
    function cardMove(from, to) {
        var ctx = UI.ctx, why = moveScreen(ctx.S, from, to, ctx.ENV);
        if (why) { showNote(why); } else { UI.note.v = null; }
        UI.toast.v = null;
        ctx.render();
        return why;
    }

    /**
     * A press on a card row's ≡: the row lifts and follows the pointer (startDrag).
     * @param {PointerEvent} e The press.
     * @returns {void}
     */
    function onCardPointerDown(e) {
        var g = e.target && e.target.closest ? e.target.closest('[data-scr-grip]') : null;
        if (!g || !UI.ctx || UI.drag || (e.button !== undefined && e.button !== 0)) { return; }
        var listEl = g.closest('.scr-list');
        if (!listEl) { return; }
        UI.drag = startDrag(e, g, Number(g.getAttribute('data-scr-grip')), listEl,
            Array.prototype.slice.call(listEl.querySelectorAll('[data-scr-row]')));
    }

    /**
     * @param {PointerEvent} e A move.
     * @returns {void}
     */
    function onCardPointerMove(e) {
        if (UI.drag && e.pointerId === UI.drag.id) { followPointer(UI.drag, e); }
    }

    /**
     * The drop: the screen takes its new place, or stays with the reason (cardMove).
     * @param {PointerEvent} e The release (or the cancel).
     * @returns {void}
     */
    function onCardPointerUp(e) {
        var d = UI.drag;
        if (!d || e.pointerId !== d.id) { return; }
        UI.drag = null;
        endDrag(d);
        if (d.to !== d.j && UI.ctx) { cardMove(d.j, d.to); }
    }

    /**
     * ArrowUp / ArrowDown on a focused ≡ move its screen a place; the ≡ keeps the focus.
     * @param {KeyboardEvent} e The key.
     * @returns {void}
     */
    function onCardKeydown(e) {
        var g = e.target && e.target.closest ? e.target.closest('[data-scr-grip]') : null;
        if (!g || !UI.ctx || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) { return; }
        e.preventDefault();
        var i = Number(g.getAttribute('data-scr-grip')), to = e.key === 'ArrowUp' ? i - 1 : i + 1;
        if (to < 0 || to >= M.screensOf(UI.ctx.S, UI.ctx.ENV).length) { return; }
        var at = cardMove(i, to) ? i : to;
        var again = document.querySelector('[data-scr-grip="' + at + '"]');
        if (again) { again.focus(); }
    }

    /**
     * Show the Undo toast for five seconds.
     * @param {string} text Its line.
     * @param {Object} snap What Undo puts back.
     * @returns {void}
     */
    function showToast(text, snap) {
        kit.flash(UI.toast, { text: text, snap: snap }, 5000, renderPage);
    }

    // ── The editor ──────────────────────────────────────────────────────────

    // The overlay's state: what it shows ('edit' a screen, or 'add': Add a screen), the slot,
    // the row whose picker is open and which one ('len' its Forecast length, else its Rows or
    // Size), the snap-back message, the drag in progress,
    // the name's input while the title is being renamed; Add a screen's pick while it shows one (a
    // new one for each card picked: its kind, calendar, graph and length, addPick, and how far the
    // cards were scrolled down then, backToCards), the graph last picked while it is open (a
    // layout picked after another keeps it: backToCards), whether its cards and the picked
    // screen's places are drawn (renderAdd: once while it is open, as nothing under the overlay
    // changes what they are drawn from) and that drawing (a token: the pictures fillPictures draws
    // for it go into it alone), the pick those places were last set up for (a new one's graph is
    // put in the roll's middle), the roll's graphs (drawRoll: drawn with the first screen picked
    // that picks its forecast graph, kept while it is open) and the roll's scroll (the time a tap's
    // graph has to roll to the middle, the frame asked for).
    // into: the screen Change layout replaces while Add a screen's cards show for it, -1 while they
    // add one.
    var ED = { overlay: null, mode: 'edit', i: 0, sizeRow: -1, sizeKey: '', toast: { v: null, t: null }, drag: null, nameEl: null,
        pick: null, graph: null, drawn: false, drawing: null, frame: null, items: null, roll: { timer: null, settle: null }, into: -1 };

    /**
     * A size as its dropdown and its picker read it: "2 rows", "Fill", "5 days".
     * @param {string} v The calendar's rows, a graph's size ('2' | '3' | '4' | 'fill') or Daily
     *     summary's days ('3' | '5').
     * @param {Object} [b] The row's block.
     * @returns {string}
     */
    function sizeLabel(v, b) {
        if (b && M.isDaily(b)) { return v + ' days'; }
        return v === 'fill' ? 'Fill' : v + ' rows';
    }

    /**
     * The style a forecast block draws: its own while it exists, else the first
     * (graph-styles-page.js drawnBy).
     * @param {Object} b The forecast block.
     * @param {Object} S Settings.
     * @returns {number} A style index.
     */
    function blockStyle(b, S) {
        return GSP.drawnBy(S, b);
    }

    /**
     * The template graph screen i's forecast graph draws (a screen Add a screen added: the
     * owner's, 2026-11-10), as its row reads it.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Array<Object>} list The screen.
     * @returns {number} its index, -1 where the screen draws one of your graphs or none
     */
    function templateOf(S, env, list) {
        var at = M.idxOf(list, 'fc'), k = at < 0 || !(env && env.graphStyles) ? -1 : blockStyle(list[at], S);
        return GS.isTemplate(k) ? k : -1;
    }

    /**
     * The option a row's Rows, Size or Days picker sets: the calendar's rows, a graph's size,
     * Daily summary's days (on its row as on the forecast graph's its length, and in its editor
     * too: the owner, 2026-12-07, "the daily summary should keep its drop down for the days").
     * @param {Object} b A block.
     * @returns {?{key: string, values: Array<string>, cap: string}} null for a row without one
     */
    function sizeOf(b) {
        if (b.k === 'cal') { return { key: 'rows', values: M.CAL_ROWS, cap: 'Rows' }; }
        if (M.isDaily(b)) { return { key: 'days', values: M.DAILY_DAYS, cap: 'Days' }; }
        return M.isGraph(b) ? { key: 'size', values: M.GRAPH_SIZES, cap: 'Size' } : null;
    }

    /**
     * The option the forecast graph's Forecast length picker sets (docs/adr/0016): on a watch with
     * a length per screen (env.forecastSpan: Pebble Time 2) only.
     * @param {Object} b A block.
     * @param {?Object} env Platform env.
     * @returns {?{key: string, values: Array<string>, cap: string}} null for another row or watch
     */
    function lengthOpt(b, env) {
        return b.k === 'fc' && env && env.forecastSpan ? { key: 'len', values: GS.LENGTHS, cap: LENGTH_CAP } : null;
    }

    /**
     * The Forecast length a screen's forecast graph draws: its own, else the one its graph stores
     * (graph-styles-page.js blockLength, off the settings as stored).
     * @param {Object} S Settings.
     * @param {Object} b The forecast block.
     * @returns {string} one of graph-styles.js LENGTHS
     */
    function lengthNow(S, b) {
        return GSP.blockLength(GSP.asStored(S), b);
    }

    /**
     * A Forecast length as its dropdown and its picker name it for the graph a block draws
     * (forecast-span-hours.js spanLabel: the long span by the hours that graph shows, with the
     * screen's own High and low: docs/adr/0017): "24 h", "66 h", "5 days".
     * @param {Object} S Settings.
     * @param {Object} b The forecast block.
     * @param {string} v A length (graph-styles.js LENGTHS).
     * @param {?Object} env Platform env.
     * @returns {string}
     */
    function lengthLabel(S, b, v, env) {
        var Sk = GS.atLength(GSP.styleSettings(S, blockStyle(b, GSP.asStored(S))), v);
        return spanHours.spanLabel(env && env.graphStyles ? GD.over(Sk, GD.ofBlock(b)) : Sk, env);
    }

    /**
     * The row whose picker is open (ED.sizeRow) on the screen being edited, with the option it
     * sets (ED.sizeKey): its Rows or Size, or the forecast graph's Forecast length.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {?{list: Array<Object>, j: number, b: Object, opt: Object}} null when the row is
     *   gone or has no such picker
     */
    function sizeRow(S, env) {
        var list = M.screensOf(S || {}, env)[ED.i] || [], b = list[ED.sizeRow];
        var opt = !b ? null : ED.sizeKey === 'len' ? lengthOpt(b, env) : sizeOf(b);
        return opt ? { list: list, j: ED.sizeRow, b: b, opt: opt } : null;
    }

    /**
     * The value a row's picker shows as picked: its rows or size, or the Forecast length its
     * forecast graph draws (lengthNow: its own, else its graph's).
     * @param {Object} S Settings.
     * @param {{b: Object, opt: Object}} r sizeRow's result.
     * @returns {string}
     */
    function pickedOf(S, r) {
        return r.opt.key === 'len' ? lengthNow(S, r.b) : r.b[r.opt.key];
    }

    /**
     * The row's picker's options (options resolver 'screenRowSizeOptions'): the calendar's 2 or 3
     * rows, a graph's 2, 3 or 4 rows or Fill, or the forecast graph's Forecast lengths, each
     * saying what it shows (LENGTH_DESC). A size the watch has no room for is greyed out, and so
     * are the forecast graph's 2 rows (no room for both its high and low: screens.js), each saying
     * why. So is a length that would make the screen taller (noTaller, as Daily summary's editor
     * weighs its picks), which none does in practice: a length never changes a screen's height (a
     * days graph's weekdays stand where an hourly graph's hours do), so on a screen too tall
     * already every length can be picked.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {Array} [label, value, meta]
     */
    function sizeOptions(S, env) {
        var r = sizeRow(S, env);
        if (!r) { return []; }
        var now = pickedOf(S, r), len = r.opt.key === 'len';
        return r.opt.values.map(function (v) {
            var after = v === now ? null : M.setOption(r.list, r.j, r.opt.key, v);
            var why = !after ? ''
                : r.b.k === 'fc' && r.opt.key === 'size' && v === '2' ? FC_TOO_SMALL
                : r.opt.key === 'days' ? (dailyRoom(S, env, 'days', v) ? '' : NO_ROOM)
                : !(len ? noTaller(r.list, after, ED.i, env) : fitsWatch(after, ED.i, env)) ? NO_ROOM : '';
            return [len ? lengthLabel(S, r.b, v, env) : sizeLabel(v, r.b), v, why ? { desc: why, disabled: true }
                : len ? { desc: LENGTH_DESC[v] } : v === 'fill' ? { desc: FILL } : {}];
        });
    }

    /**
     * The row's picker's title (display resolver 'screenRowSizeTitle'): "Calendar rows",
     * "Forecast graph size", "Forecast length".
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {string} '' with no row (the select's own label stands)
     */
    function sizeTitle(S, env) {
        var r = sizeRow(S, env);
        if (!r) { return ''; }
        return r.opt.key === 'len' ? LENGTH_CAP : M.blockName(r.b, S) + ' ' + r.opt.cap.toLowerCase();
    }

    /**
     * A pick in the row's picker (onChange 'screenRowSizePicked'): the row takes it (screens.js
     * setOption: a graph set to Fill turns a filling other into 3 rows; a Forecast length is the
     * screen's own from then on). A greyed-out option, and the one the row has, are never taken.
     * @param {Object} S Settings.
     * @param {*} oldValue The pick before.
     * @param {string} value The option picked.
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function sizePicked(S, oldValue, value, env) {
        if (!ED.overlay) { return; }
        var r = sizeRow(S, env), v = String(value || '');
        var ok = sizeOptions(S, env).some(function (o) { return o[1] === v && !o[2].disabled; });
        if (!r || !ok || pickedOf(S, r) === v) { return; }
        writeScreen(S, ED.i, M.setOption(r.list, r.j, r.opt.key, v), env);
    }

    // ── Daily summary's editor (the owner's ask, 2026-12-07) ────────────────
    //
    // Its Edit opens a dialog over the screen editor (custom-layout-schema.js dailySection): the
    // screen's picture pinned on top, live, then the screen's Days (5 or 3), Weather icons,
    // Weekdays, Bold values and Stack high and low, page-only rows that land on the screen's Daily
    // summary row (screens.js setOption) as each changes, so the picture, the editor and Save see
    // them at once. What the watch has no room for is greyed out, as in the Rows and Size picker:
    // 5 days, Weather icons, Weekdays, Bold values or Stack high and low turned on where they would
    // make the screen too tall (Bold values counts the room for each high over its low beside the
    // icon: at 3 days with the icons, 52 px of 38; Stack high and low prints each high over its
    // low: at 5 days under the icon, 72 px of 55), each saying why, and so is a row turned off that
    // would: Bold values off at 5 days with the icons and the screen's own Stack high and low (each
    // pair goes from beside its icon to under it, 55 px to 72). What leaves the screen no taller
    // never is: it is how to make room. Its × puts back what it changed (the dialog's own snapshot).

    /**
     * Open Daily summary's editor for the screen in ED.i: its page-only rows set from the row
     * first, then the dialog over the editor, its kicker the screen's name.
     * @param {Object} S Settings.
     * @param {Object} b The screen's Daily summary block.
     * @returns {void}
     */
    function openDaily(S, b) {
        if (!UI.ctx || !UI.ctx.openDialog) { return; }
        S[DAILY_ED.days] = b.days === '3' ? '3' : '5';
        S[DAILY_ED.icons] = dailyOn(b, 'icons');
        S[DAILY_ED.wd] = dailyOn(b, 'wd');
        S[DAILY_ED.bold] = dailyOn(b, 'bold');
        S[DAILY_ED.stack] = dailyStackShown(b);
        UI.ctx.openDialog(DAILY_SHEET, { kicker: M.nameOf(S, ED.i), onClose: renderEditor, overlay: true });
    }

    /**
     * The screen in ED.i and its Daily summary row.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {?{list: Array<Object>, j: number, b: Object}} null without one
     */
    function dailyRow(S, env) {
        var list = M.screensOf(S || {}, env)[ED.i] || [], j = M.idxOf(list, 'daily');
        return j >= 0 ? { list: list, j: j, b: list[j] } : null;
    }

    /**
     * What a switch of Daily summary's editor reads off the screen's row (openDaily): Weather icons
     * and Weekdays on unless stored off, Bold values and Stack high and low off unless stored on.
     * @param {Object} b The screen's Daily summary block.
     * @param {string} key 'icons' | 'wd' | 'bold' | 'stack'
     * @returns {boolean}
     */
    function dailyOn(b, key) {
        return key === 'icons' || key === 'wd' ? b[key] !== false : b[key] === true;
    }

    /**
     * Whether the watch has room for the screen's Daily summary row's option: it leaves the screen
     * no taller than it is (noTaller), counted as the fit check counts it, turned on or off. Bold
     * values off makes it taller at 5 days with the icons and the screen's own Stack high and low
     * (each high over its low goes from beside its icon to under it, 55 px to 72). What makes it
     * shorter (3 days, a row turned off, nearly always) is how to make room, so it is never refused,
     * even on a screen too tall already.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {string} key 'days' | 'icons' | 'wd' | 'bold' | 'stack'
     * @param {(string|boolean)} value Its new value.
     * @returns {boolean} false with no row
     */
    function dailyRoom(S, env, key, value) {
        var r = dailyRow(S, env);
        return Boolean(r) && noTaller(r.list, M.setOption(r.list, r.j, key, value), ED.i, env);
    }

    /**
     * The Days row's options (options resolver 'dailyDaysOptions'): 5 days and 3 days, a count the
     * watch has no room for greyed out, saying why.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {Array} [label, value, meta]
     */
    function dailyDaysOptions(S, env) {
        return M.DAILY_DAYS.map(function (v) {
            var label = v + ' days';
            return dailyRoom(S, env, 'days', v) ? [label, v, {}] : [label, v, { desc: NO_ROOM, disabled: true }];
        });
    }

    /**
     * A switch the watch has no room to flip (when resolver 'dailyNoRoom', args.key 'icons', 'wd',
     * 'bold' or 'stack'): turned on, or turned off, it would make the screen taller than the watch
     * has room for (dailyRoom), so it is greyed out as it stands.
     * @param {Object} S Settings (the dialog's evaluation context).
     * @param {?Object} env Platform env.
     * @param {{key: string}} args The row's option.
     * @returns {boolean}
     */
    function dailyNoRoom(S, env, args) {
        var r = dailyRow(S, env);
        return Boolean(r) && !dailyRoom(S, env, args.key, !dailyOn(r.b, args.key));
    }

    /**
     * Why a row is greyed out (hint resolver 'dailyNoRoomHint'): "Too tall for the watch" while
     * dailyNoRoom holds, else none.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {{key: string}} args The row's option.
     * @returns {(string|undefined)}
     */
    function dailyNoRoomHint(S, env, args) {
        return dailyNoRoom(S, env, args) ? esc(NO_ROOM) : undefined;
    }

    /**
     * A change in Daily summary's editor (onChange 'dailyPicked', args.key 'days', 'icons', 'wd',
     * 'bold' or 'stack'): the screen's row takes it, unless the watch has no room for it (its row
     * then reads the row's own value again).
     * @param {Object} S Settings.
     * @param {*} oldValue The value before.
     * @param {(string|boolean)} value The value picked.
     * @param {?Object} env Platform env.
     * @param {string} key The page-only row's key.
     * @param {{key: string}} args The row's option.
     * @returns {void}
     */
    function dailyPicked(S, oldValue, value, env, key, args) {
        var r = dailyRow(S, env), opt = args && args.key;
        if (!r || !opt) { return; }
        var v = opt === 'days' ? (String(value) === '3' ? '3' : '5') : Boolean(value);
        if (!dailyRoom(S, env, opt, v) || (opt === 'stack' && dailyStackedAnyway(r.b))) {
            S[key] = opt === 'stack' ? dailyStackShown(r.b) : opt === 'days' ? r.b.days : dailyOn(r.b, opt);
            return;
        }
        if (r.b[opt] === v) { return; }
        var list = M.setOption(r.list, r.j, opt, v);
        writeScreen(S, ED.i, list, env);
        // Days, Weather icons and Bold values decide whether the watch stacks them anyway.
        S[DAILY_ED.stack] = dailyStackShown(list[r.j]);
    }

    /**
     * Whether the watch draws each high over its low whatever the screen's Stack high and low says
     * (daily-summary-look.js first): with Bold values and Weather icons, the icon beside its high
     * over its low, at 3 days and at 5.
     * @param {Object} b The screen's Daily summary block.
     * @returns {boolean}
     */
    function dailyStackedAnyway(b) {
        var look = (b.days === '3' ? 3 : 5) | (b.icons !== false ? DSL.LOOK.ICONS : 0)
            | (b.bold === true ? DSL.LOOK.BOLD : 0);
        return Boolean(DSL.first(look) & DSL.LOOK.STACKED);
    }

    /**
     * What Stack high and low reads in Daily summary's editor: what the watch draws, the screen's
     * own, or on where the watch stacks them anyway (dailyStackedAnyway).
     * @param {Object} b The screen's Daily summary block.
     * @returns {boolean}
     */
    function dailyStackShown(b) {
        return b.stack === true || dailyStackedAnyway(b);
    }

    /**
     * Stack high and low greyed out (when resolver 'dailyStackLocked'): where the watch has no room
     * for it (dailyNoRoom), or where it stacks them anyway, so the switch changes nothing.
     * @param {Object} S Settings (the dialog's evaluation context).
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function dailyStackLocked(S, env) {
        var r = dailyRow(S, env);
        return Boolean(r) && (dailyStackedAnyway(r.b) || dailyNoRoom(S, env, { key: 'stack' }));
    }

    /**
     * Why Stack high and low is greyed out (hint resolver 'dailyStackHint'): always on with Bold
     * values and Weather icons, or too tall for the watch; else none, and the row's own hint.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {(string|undefined)}
     */
    function dailyStackHint(S, env) {
        var r = dailyRow(S, env);
        if (r && dailyStackedAnyway(r.b)) { return esc(STACKED_ANYWAY); }
        return dailyNoRoomHint(S, env, { key: 'stack' });
    }

    /**
     * Daily summary's editor's picture (block 'dailyPicture', pinned above it): the screen in
     * ED.i as the watch draws it, at the watch's own size, and under it why it is too tall, as the
     * screen editor says it.
     * @param {Object} S Live settings.
     * @param {?Object} env Platform env.
     * @param {?Object} userData Page userData (the palette).
     * @param {{sheet: string}} [opts] The dialog it is pinned above.
     * @returns {string} HTML ('' outside Daily summary's editor)
     */
    function dailyDialogPicture(S, env, userData, opts) {
        return opts && opts.sheet === DAILY_SHEET ? sheetPicture(S, env, userData, 'ds') : '';
    }

    /**
     * The picture a dialog over the screen editor pins (Daily summary's editor, the forecast
     * graph's sheet): the screen in ED.i as the watch draws it, at the watch's own size, and under
     * it why it is too tall, as the screen editor says it.
     * @param {Object} S Live settings.
     * @param {?Object} env Platform env.
     * @param {?Object} userData Page userData (the palette).
     * @param {string} tag What its graphs' ids start with, unique on the page.
     * @returns {string} HTML
     */
    function sheetPicture(S, env, userData, tag) {
        var St = S || {}, cycle = VC.screensCycle(St, env), list = M.screensOf(St, env, cycle)[ED.i] || [];
        ensureStyle();
        return '<div class="ds-pin"><span class="se-pic-card" role="img" aria-label="'
            + esc(M.nameOf(St, ED.i) + ': ' + contents(list, St)) + '">'
            + screenPicture(St, ED.i, env, userData, tag + ED.i + '-', cycle).svg + '</span>'
            + (fitsWatch(list, ED.i, env) ? '' : kit.note(TOO_TALL)) + '</div>';
    }

    // ── The forecast graph's sheet (Pebble Time 2, docs/adr/0017) ──────────
    // The forecast graph row's Edit opens a sheet over the screen editor (custom-layout-schema.js
    // graphSection; the owner's asks of 2026-12-11: "an option to edit the moved out options per
    // screen per graph.. like we do for the daily summary"): the screen's picture pinned on top,
    // live, then the screen's High and low (its options by the screen's own length: no On axis at
    // 3 or 5 days, ADR 0014), Grid lines, Grid line values (beside High and low On axis Right and
    // Off alone: forecast-axis.js BESIDE THE AXIS) and Day / night shading, page-only rows
    // that land on the screen's forecast block (screens.js setOption, by the graph's keys:
    // graph-display.js) as each changes, so the picture, the editor and Save see them at once and a
    // value changed becomes the screen's own (On axis picked takes Grid line values Right with it in
    // place of Left, Both or Auto: graphPicked); under More options the scale every screen shares;
    // then Edit graph, the graph's dialog over the sheet as the screen shows the graph (its lines,
    // rain bars and colors), a template's graph made one of yours first. Its × puts back what it
    // and the graph's dialog changed (the dialog's own snapshot).

    /**
     * Open the forecast graph's sheet for the screen in ED.i: its page-only rows set from what the
     * screen's forecast graph shows first (graph-styles-page.js blockDisplay), then the dialog over
     * the editor, its kicker the screen's name.
     * @param {Object} S Settings.
     * @param {Object} b The screen's forecast block.
     * @returns {void}
     */
    function openGraphSheet(S, b) {
        if (!UI.ctx || !UI.ctx.openDialog) { return; }
        var shown = GSP.blockDisplay(S, b);
        Object.keys(GRAPH_ED).forEach(function (key) { S[GRAPH_ED[key]] = shown[key]; });
        UI.ctx.openDialog(GRAPH_SHEET, { kicker: M.nameOf(S, ED.i), onClose: renderEditor, overlay: true });
    }

    /**
     * The screen in ED.i and its forecast graph's row.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {?{list: Array<Object>, j: number, b: Object}} null without one
     */
    function graphRow(S, env) {
        var list = M.screensOf(S || {}, env)[ED.i] || [], j = M.idxOf(list, 'fc');
        return j >= 0 ? { list: list, j: j, b: list[j] } : null;
    }

    /**
     * The settings the forecast graph of the screen in ED.i draws (graph-styles-page.js
     * screenSettings: its graph at its length, its own display over it), which the sheet's rows
     * read (forecast-hints.js, args.screen).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {Object}
     */
    function graphSheetSettings(S, env) {
        var St = S || {};
        return GSP.screenSettings(St, env, VC.screensCycle(St, env)[ED.i]);
    }

    /**
     * A change in the sheet (onChange 'screenGraphPicked', args.key a graph key: graph-display.js
     * KEYS): the screen's forecast block takes it as its own. High and low picked On axis takes Grid
     * line values Right with it where the screen read Left, Both or Auto, its own or its graph's
     * (graph-display.js axisPicked; the owner's, 2026-12-11), so what it stores is the side the
     * sheet shows, and the sheet's row follows.
     * @param {Object} S Settings.
     * @param {*} oldValue The value before.
     * @param {(string|boolean)} value The value picked.
     * @param {?Object} env Platform env.
     * @param {string} key The page-only row's key.
     * @param {{key: string}} args The graph key it sets.
     * @returns {void}
     */
    function graphPicked(S, oldValue, value, env, key, args) {
        var r = graphRow(S, env), opt = args && args.key;
        var d = VC.GRAPH_DISPLAY.filter(function (x) { return x.key === opt; })[0];
        if (!r || !d) { return; }
        var v = typeof d.values[0] === 'boolean' ? Boolean(value) : String(value);
        if (d.values.indexOf(v) === -1 || r.b[opt] === v) { return; }
        var next = M.setOption(r.list, r.j, opt, v);
        if (opt === forecastAxis.KEYS.numbers) {
            var Sk = graphSheetSettings(S, env), own = GD.axisPicked(GD.ofBlock(next[r.j]), Sk, env);
            GD.onBlock(next[r.j], own);
            S[GRAPH_ED[forecastAxis.KEYS.gridValues]] = forecastAxis.gridChoice(GD.over(Sk, own));
        }
        writeScreen(S, ED.i, next, env);
    }

    /**
     * The sheet's picture (block 'screenGraphPicture', pinned above it): sheetPicture.
     * @param {Object} S Live settings.
     * @param {?Object} env Platform env.
     * @param {?Object} userData Page userData (the palette).
     * @param {{sheet: string}} [opts] The dialog it is pinned above.
     * @returns {string} HTML ('' outside the sheet)
     */
    function graphDialogPicture(S, env, userData, opts) {
        return opts && opts.sheet === GRAPH_SHEET ? sheetPicture(S, env, userData, 'gs') : '';
    }

    /**
     * The tail of a row every screen shares (hint resolver 'screenGraphShared': the scale in the
     * sheet), while there are several screens.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {string}
     */
    function graphShared(S, env) {
        return hasScreens(env) && M.screensOf(S || {}, env).length > 1 ? SHARED_BY_SCREENS : '';
    }

    /**
     * Edit graph's line (hint resolver 'screenGraphEditHint'): what the graph's dialog changes; for
     * a template's graph that editing makes it one of yours, or, with no room for another graph,
     * why it can't.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {string}
     */
    function graphEditHint(S, env) {
        var r = graphRow(S, env);
        if (!r || templateOf(S, env, r.list) < 0) { return esc(EDIT_GRAPH); }
        return esc(GS.freeSlot(GSP.asStored(S)) < 0 ? NO_GRAPH_ROOM : EDIT_TEMPLATE);
    }

    /**
     * Whether the screen's graph draws a feels-like or dew point line (when resolver
     * 'screenGraphTempLine': the scale row's gate, forecast-axis.js tempAxisLineDrawn).
     * @param {Object} S Settings (the show-when context).
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function graphTempLine(S, env) {
        return forecastAxis.tempAxisLineDrawn(graphSheetSettings(S, env), env);
    }

    /**
     * Edit graph (action 'screenGraphEditGraph'): the graph the screen in ED.i draws, its dialog
     * over the sheet, drawing it as the screen shows it (its length and its own display:
     * graph-styles-page.js openGraph's nested). A template's graph is made one of yours first (the
     * owner's, 2026-11-10: a template's graph counts toward the six once it is edited), unless
     * there is no room for another (the row says so: graphEditHint).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function editGraphHere(S, env) {
        var r = graphRow(S, env);
        if (!r) { return; }
        var len = lengthNow(S, r.b), own = GD.ofBlock(r.b), t = templateOf(S, env, r.list);
        var k = t >= 0 ? GSP.adoptTemplate(S, t) : blockStyle(r.b, S);
        if (k < 0) { return; }
        GSP.openGraph(S, k, false, { nested: true, length: len, display: own });
    }

    /**
     * Whether the screens pick among several graphs (graph styles, Pebble Time 2): then the
     * forecast graph comes in by a chip per graph (graphOffers), switches by one (switchOffers)
     * and its row names its graph.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function manyGraphs(S, env) {
        return Boolean(env && env.graphStyles) && GS.count(S) > 1;
    }

    /**
     * A row's name in the list: with several graphs the forecast graph's is its graph's ("Long"),
     * and a template's graph is its template's ("Outdoor"), as a status bar's is its bar's; any
     * other row's is its kind's (screens.js blockName).
     * @param {Object} b A block.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {string}
     */
    function rowName(b, S, env) {
        if (b.k !== 'fc' || !(env && env.graphStyles)) { return M.blockName(b, S); }
        var k = blockStyle(b, S);
        return manyGraphs(S, env) || GS.isTemplate(k) ? GSP.graphName(S, env, k) : M.blockName(b, S);
    }

    /**
     * One row of the list (the owner's picks, 2026-11-09): its ≡, its name, the calendar's rows
     * or a graph's size as a dropdown that opens its picker, before a forecast graph's size its
     * Forecast length the same way (Pebble Time 2, the owner's ask, 2026-12-07: docs/adr/0016),
     * a status bar's Edit (the Watch bar's too), which opens the bar's dialog over the editor
     * (the owner's pick, 2026-11-10), the forecast graph's Edit after its size, which opens its
     * sheet over the editor on the Pebble Time 2 (the owner's ask, 2026-12-11: openGraphSheet, a
     * template's graph made yours by its Edit graph: editGraphHere), elsewhere the graph's dialog
     * (the owner's ask, 2026-11-10), Daily summary's Edit, which opens its editor over the editor
     * (the owner's ask, 2026-12-07: openDaily), and its ✕. Which bar or graph a row is was picked by its Add chip. The ≡
     * drags the row, and the arrow keys move it while it has the focus. The Watch bar's row does
     * not move; the Default screen's Clock has no ✕.
     * @param {Array<Object>} list The screen.
     * @param {number} j The row.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {string} HTML
     */
    function rowHtml(list, j, S, env) {
        var b = list[j], fixed = !moves(b), keepClock = ED.i === 0 && b.k === 'clock';
        var name = rowName(b, S, env), size = sizeOf(b), ctl = '';
        if (lengthOpt(b, env)) {
            var span = lengthLabel(S, b, lengthNow(S, b), env);
            ctl = kit.dropdown(span, { 'data-se': 'len', 'data-j': j, 'aria-haspopup': 'dialog',
                'aria-label': LENGTH_CAP + ': ' + span });
        }
        if (size) {
            var shown = sizeLabel(b[size.key], b);
            ctl += kit.dropdown(shown, { 'data-se': 'size', 'data-j': j, 'aria-haspopup': 'dialog',
                'aria-label': size.cap + ': ' + shown });
        } else if (M.barOfBlock(b)) {
            ctl = kit.editButton('Edit', { 'data-se': 'editbar', 'data-j': j, 'aria-haspopup': 'dialog',
                'aria-label': 'Edit ' + name });
        }
        if (M.isDaily(b)) {
            ctl += kit.editButton('Edit', { 'data-se': 'editdaily', 'data-j': j, 'aria-haspopup': 'dialog',
                'aria-label': 'Edit ' + name });
        }
        var template = b.k === 'fc' && templateOf(S, env, list) >= 0;
        if (b.k === 'fc') {
            ctl += kit.editButton('Edit', { 'data-se': 'editgraph', 'data-j': j,
                'aria-haspopup': 'dialog', 'aria-label': 'Edit ' + name });
        }
        var h = '<div class="se-row" role="listitem" data-j="' + j + '">';
        h += fixed ? '<span class="se-grip off" aria-hidden="true"></span>'
            : '<button type="button" class="se-grip" data-grip="' + j + '" title="Drag to move" aria-label="Move ' + esc(name)
                + ' (arrow keys)">' + kit.icon('grip') + '</button>';
        h += '<div class="se-mid"><span class="se-name">' + esc(name) + '</span>' + (ctl ? '<span class="se-ctl">' + ctl + '</span>' : '')
            + '</div>';
        h += keepClock ? '<span class="se-x" aria-hidden="true"></span>'
            : '<button type="button" class="se-x" data-se="rm" data-j="' + j + '" aria-label="Remove ' + esc(name) + '">'
                + kit.icon('x') + '</button>';
        if (b.k === 'radar' && S.radarEnabled === false) {
            h += '<div class="se-sub se-off"><span>' + RADAR_OFF + '</span>'
                + '<button type="button" class="se-link" data-se="radaron">Turn on</button></div>';
        }
        // A template's graph (Add a screen's): what that means; its sheet's Edit graph makes it yours.
        if (template) {
            h += '<div class="se-sub se-off"><span>' + esc(TEMPLATE_NOTE) + '</span></div>';
        }
        return h + '</div>';
    }

    /**
     * The screen with the forecast graph added at its place (screens.js add), drawing graph g.
     * @param {Array<Object>} list A screen.
     * @param {number} g A graph (a style index; the first is no field of the block).
     * @returns {Array<Object>} the new screen
     */
    function withGraph(list, g) {
        var next = M.add(list, 'fc');
        if (g > 0) { next[M.idxOf(next, 'fc')].style = GS.codeOf(g); }
        return next;
    }

    /**
     * The forecast graph's Add chips while there are several graphs (the owner's ask,
     * 2026-11-09: a chip per graph): each graph by its name, greyed out (off) where screen i
     * drawing it would make the screens show more metrics than the watch can
     * (graph-styles-page.js screenOverflows, as Add a screen reads a preset's graph), with the
     * settings that would make (W: a tap on it says why, addTap). null with one graph: the
     * Forecast graph chip stands.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {number} i View slot.
     * @param {Array<Object>} list The screen (it has no forecast graph).
     * @returns {?Array<{se: string, k: string, g: number, label: string, off: boolean, W: Object}>}
     */
    function graphOffers(S, env, i, list) {
        if (!manyGraphs(S, env)) { return null; }
        var N = GSP.asStored(S);
        return GSP.existing(N).map(function (g) {
            var W = Object.assign({}, N);
            ensureCustom(W, env);
            putScreen(W, i, withGraph(list, g));
            return { se: 'add', k: 'fc', g: g, label: GS.name(N, g), off: GSP.screenOverflows(W, env, i, g), W: W };
        });
    }

    /**
     * The screen with its forecast graph drawing graph g instead (a Switch graph chip): the row
     * keeps its place, its size, the Forecast length it draws and the display it shows (lengthNow,
     * graph-styles-page.js blockDisplay: the screen's own from then on, as one stored before the
     * length and the display were the screen's read them off the graph it drew; docs/adr/0016,
     * 0017).
     * @param {Array<Object>} list A screen with a forecast graph.
     * @param {number} g A graph (a style index; the first is no field of the block).
     * @param {string} len The Forecast length its forecast graph draws now.
     * @param {Object} display What its forecast graph shows now, by the graph's keys.
     * @returns {Array<Object>} the new screen
     */
    function switchedTo(list, g, len, display) {
        var next = M.copy(list), fc = next[M.idxOf(next, 'fc')];
        if (g > 0) { fc.style = GS.codeOf(g); } else { delete fc.style; }
        fc.len = len;
        GD.onBlock(fc, display);
        return next;
    }

    /**
     * The Switch graph chips (the owner's ask, 2026-11-09: the other graphs stay offered once the
     * screen has its forecast graph): with several graphs, a chip for each graph screen i does not
     * draw, greyed out (off) where drawing it in its place would make the screens show more
     * metrics than the watch can, with the settings that would make (W), as graphOffers reads
     * an Add chip. None while the screen has no forecast graph: graphOffers' chips add one. A
     * screen drawing a template's graph is offered your graphs even while you have one.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {number} i View slot.
     * @param {Array<Object>} list The screen.
     * @returns {Array<{se: string, k: string, g: number, label: string, off: boolean, W: Object,
     *   next: Array<Object>}>} next: the screen with it in place (switchedTo)
     */
    function switchOffers(S, env, i, list) {
        var at = M.idxOf(list, 'fc');
        if (at < 0 || !(manyGraphs(S, env) || templateOf(S, env, list) >= 0)) { return []; }
        var N = GSP.asStored(S), now = GSP.drawnBy(N, list[at]), len = GSP.blockLength(N, list[at]);
        var shown = GSP.blockDisplay(N, list[at]);
        return GSP.existing(N).filter(function (g) { return g !== now; }).map(function (g) {
            var W = Object.assign({}, N), next = switchedTo(list, g, len, shown);
            ensureCustom(W, env);
            putScreen(W, i, next);
            return { se: 'switch', k: 'fc', g: g, label: GS.name(N, g), off: GSP.screenOverflows(W, env, i, g), W: W,
                next: next };
        });
    }

    /**
     * Which of the editor's Add groups (ADD_GROUPS) an offer's chip sits in: the status bars (the
     * Watch bar and New status bar among them), the graphs, the graphs to switch to, the calendar
     * and the clock.
     * @param {{se: string, k: (string|undefined)}} o An offer (addOffers).
     * @returns {string} 'bars' | 'graphs' | 'switch' | 'rows'
     */
    function addGroupOf(o) {
        var b = { k: o.k };
        if (o.se === 'switch') { return 'switch'; }
        return o.se === 'newbar' || o.k === 'strip' || M.isBar(b) ? 'bars' : M.isGraph(b) ? 'graphs' : 'rows';
    }

    /**
     * Whether a row moves: every row but the Watch bar, which stays at the top.
     * @param {Object} b A block.
     * @returns {boolean}
     */
    function moves(b) {
        return b.k !== 'strip';
    }

    /**
     * The screen with Daily summary added (screens.js add): with 5 days, or with 3 where only 3
     * fit, with the screen's Bold values off where only that fits (3 days bold count the room for
     * each high over its low beside the icon), and then with its Stack high and low off where only
     * that fits (each high over its low: at 5 days 72 px, at 3 days 52); on a screen with the
     * Calendar where none fits beside it, without the Calendar, at the days that fit there (the
     * owner's pick, 2026-12-07: the chip shows anyway, and a tap removes the Calendar to make
     * room). The screen's own Bold values and Stack high and low come with it (stored for the
     * screen: screens.js fits). Each step keeps the screen's forecast graph at its full size
     * (fitsFullGraph): a choice the page makes, not the user, never makes it smaller. Beside a
     * forecast graph of 3 or 5 days it takes the graph's days and keeps them (the owner, 12 Dec:
     * "when adding a daily summary to a screen, it should match the existing graph lengths").
     * @param {Object} S Settings.
     * @param {Array<Object>} list The screen.
     * @param {number} i View slot.
     * @param {?Object} env Platform env.
     * @returns {?{next: Array<Object>, cal: boolean}} cal: the Calendar removed; null where it
     *   fits neither way
     */
    function dailyAdded(S, list, i, env) {
        var at = M.idxOf(list, 'cal'), bases = at >= 0 ? [list, M.remove(list, at)] : [list];
        var days = graphDays(S, list);
        for (var t = 0; t < bases.length; t++) {
            var next = M.add(bases[t], 'daily'), j = M.idxOf(next, 'daily');
            if (days) {
                next = M.setOption(next, j, 'days', days);
            } else if (!fitsFullGraph(next, i, env)) {
                next = M.setOption(next, j, 'days', '3');
            }
            if (!fitsFullGraph(next, i, env)) { next = M.setOption(next, j, 'bold', false); }
            if (!fitsFullGraph(next, i, env)) { next = M.setOption(next, j, 'stack', false); }
            if (fitsFullGraph(next, i, env)) { return { next: next, cal: t > 0 }; }
        }
        return null;
    }

    /**
     * The days of a screen's forecast graph, as Daily summary's Days names them: '3' or '5' for a
     * graph of 3 or 5 days (its shown length: lengthNow), else null (24 hours, or no forecast graph).
     * @param {Object} S Settings.
     * @param {Array<Object>} list The screen.
     * @returns {?string}
     */
    function graphDays(S, list) {
        var fc = list[M.idxOf(list, 'fc')];
        var len = fc ? lengthNow(S, fc) : '';
        return len === '72' ? '3' : len === '120' ? '5' : null;
    }

    /**
     * Each screen's Daily summary Bold values, stored at the page's first visit (onLoad): a screen
     * that has none takes the Bold values switch as it is stored (view-cycle.js dailyBoldOf, as the
     * phone reads it until then), so a summary that was bold stays bold, and from then on the
     * switch no longer moves it: a summary's Bold values is its own, in its editor (the owner, 7
     * Dec). A known Pebble Time 2 only (env.graphStyles), the one watch that draws Daily summary.
     * @param {{env: ?Object, get: function(string): *, set: function(string, *)}} ctx The load
     *   hook's context.
     * @returns {void}
     */
    function keepDailyBold(ctx) {
        if (!(ctx.env && ctx.env.graphStyles)) { return; }
        var S = {};
        S[VC.BOLD_VALUES_KEY] = ctx.get(VC.BOLD_VALUES_KEY);
        for (var i = 0; i < NAMES.length; i++) {
            var key = VC.DAILY_KEYS.bold + i;
            if (typeof ctx.get(key) !== 'boolean') { ctx.set(key, VC.dailyBoldOf(S, i)); }
        }
    }

    /**
     * What the editor's Add groups offer screen i (the owner's ask, 2026-11-09: a chip for each
     * thing, no pickers): every row the screen can take and the watch has room for (screens.js
     * addable, fitsWatch), in their order, each status bar by its name; New status bar after the
     * bars while it can make one for the screen (Pebble Time 2); with several graphs a chip per
     * graph in the forecast graph's place (graphOffers), or, while the screen has its forecast
     * graph, a chip per graph to switch it to (switchOffers). Daily summary comes as dailyAdded
     * makes it: on a screen with the Calendar it can take the Calendar's place (cal). The chips are
     * drawn from it, each in its group (addGroupOf), and a tap is taken only when it matches one.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {number} i View slot.
     * @param {Array<Object>} list The screen.
     * @returns {Array<{se: string, label: string, off: boolean, k: (string|undefined), g: (number|undefined),
     *   W: (Object|undefined), next: (Array<Object>|undefined), cal: (boolean|undefined)}>} W: a
     *   graph chip's settings with it added (graphOffers); next: the screen a row's chip makes;
     *   cal: Daily summary's chip removes the Calendar
     */
    function addOffers(S, env, i, list) {
        var out = [];
        M.addable(list, env, S).forEach(function (k) {
            if (k === 'daily') {
                var d = dailyAdded(S, list, i, env);
                if (d) { out.push({ se: 'add', k: k, label: M.blockName({ k: k }, S), off: false, next: d.next, cal: d.cal }); }
                return;
            }
            var next = M.add(list, k);
            if (!fitsWatch(next, i, env)) { return; }
            var graphs = k === 'fc' ? graphOffers(S, env, i, list) : null;
            out = out.concat(graphs || [{ se: 'add', k: k, label: M.blockName({ k: k }, S), off: false, next: next }]);
        });
        var free = M.newBarFor(list, S, env);
        if (free && fitsWatch(M.add(list, M.KIND_OF_BAR[free]), i, env)) {
            out.push({ se: 'newbar', label: 'New status bar', off: false });
        }
        return out.concat(switchOffers(S, env, i, list));
    }

    /**
     * The Add groups under the rows (ADD_GROUPS), each with its caption over a chip per offer
     * (addOffers), and under the chips what a tap does where it does more than add: Daily
     * summary's taking the Calendar's place. A greyed-out graph's chip still takes a tap, which
     * says why (addTap): the owner's, 2026-11-09, the Graphs tab explains the limit in full.
     * @param {Array<Object>} offers What the groups offer.
     * @returns {string} HTML ('' when they offer nothing)
     */
    function addRowHtml(offers) {
        var groups = ADD_GROUPS.map(function (grp) {
            var mine = offers.filter(function (o) { return addGroupOf(o) === grp.id; });
            if (!mine.length) { return ''; }
            var cap = grp.capOf ? grp.capOf(mine) : grp.cap;
            var chips = mine.map(function (o) {
                return kit.chip(o.label, { 'data-se': o.se, 'data-k': o.k, 'data-g': o.g },
                    { icon: o.se === 'switch' ? 'swap' : 'plus', dim: o.off });
            }).join('');
            var cal = mine.some(function (o) { return o.cal; });
            return '<div class="se-add" role="group" aria-labelledby="seAdd-' + grp.id + '"><span class="ui-cap" id="seAdd-'
                + grp.id + '">' + esc(cap) + '</span><div class="ui-chips">' + chips + '</div>'
                + (cal ? '<span class="ui-d">' + esc(DAILY_FOR_CAL) + '</span>' : '') + '</div>';
        }).join('');
        return groups ? '<div class="se-adds">' + groups + '</div>' : '';
    }

    /**
     * The editor's body for the screen in ED.i.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Object} [userData] Page userData (the palette).
     * @returns {string} HTML
     */
    function editorBody(S, env, userData) {
        var i = ED.i, cycle = VC.screensCycle(S, env), list = M.screensOf(S, env, cycle)[i] || [];
        var note = !cycle[i] ? NOTHING_YET : !fitsWatch(list, i, env) ? TOO_TALL : '';
        var pic = screenPicture(S, i, env, userData, 'se' + i + '-', cycle).svg;
        // The page's own card (the engine's .card and header), how to reorder under its rows while
        // two rows or more can move (as the Screens card says it), the Add groups, and Delete
        // screen under the card, as a dialog's Delete (kit.deleteButton).
        var movable = list.filter(moves).length;
        return '<div class="se-pic"><span class="se-pic-card" role="img" aria-label="' + esc(M.nameOf(S, i) + ': ' + contents(list, S))
            + '">' + pic + '</span></div>'
            // Change layout (the owner's pick, 2026-11-10): Add a screen's cards for this screen.
            + '<div class="se-relayout">' + kit.chip(CHANGE_LAYOUT, { 'data-se': 'relayout', 'aria-haspopup': 'dialog' },
                { icon: 'swap' }) + '</div>'
            + (note ? kit.note(note) : '')
            + '<div class="card se-card"><div class="cardHdr"><span class="ttlwrap"><span class="ttl" id="seTtl">Top to bottom</span>'
            + '</span></div><div class="se-list" id="seList" role="list" aria-labelledby="seTtl">'
            + list.map(function (b, j) { return rowHtml(list, j, S, env); }).join('') + '</div>'
            + (movable > 1 ? '<div class="ui-foot se-hint">' + esc(ROWS_HINT) + '</div>' : '')
            + addRowHtml(addOffers(S, env, i, list))
            + '</div>'
            + (i > 0 ? kit.deleteButton('Delete screen', { 'data-se': 'delscreen' }) : '');
    }

    /**
     * Add a screen's body, in two layers drawn once while it is open: its cards (addCards) and,
     * over them while a screen is picked, that screen's places (pickFrame), which renderPick fills
     * at each change; the cards hidden under it, so ‹ shows them again as they were. The roll of
     * graphs is drawn with the first screen picked that picks its forecast graph (drawRoll;
     * screen-presets.js rolls) and kept, hidden under a screen without one or with a graph of its
     * own; a screen picked anew has its graph put in the roll's middle, where the roll has it marked
     * already: the last pick's, which a new one starts on (ED.graph).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Object} [userData] Page userData (the palette).
     * @returns {void}
     */
    function renderAdd(S, env, userData) {
        if (!ED.drawn) {
            ED.drawing = {};
            ED.overlay.querySelector('[data-se-body]').innerHTML = '<div data-sa-cards>' + addCards(S, env, userData)
                + '</div><div data-sa-pick>' + pickFrame() + '</div>';
            ED.drawn = true;
            var reel = ED.overlay.querySelector('[data-sa-roll]');
            if (reel.addEventListener) {
                reel.addEventListener('scroll', function () { onRollScroll(reel); });
                reel.addEventListener('scrollend', onRollRest);
            }
        }
        var pick = ED.pick;
        ED.overlay.querySelector('[data-sa-cards]').style.display = pick ? 'none' : '';
        ED.overlay.querySelector('[data-sa-pick]').style.display = pick ? '' : 'none';
        if (!pick) { return; }
        var fc = PRESETS.rolls(PRESETS.byId(pick.id));
        if (fc && !ED.items) { ED.items = drawRoll(S, env, userData); }
        var rolls = fc && ED.items.length > 0;
        ED.overlay.querySelector('[data-sa-rollwrap]').style.display = rolls ? '' : 'none';
        if (ED.frame !== pick) {
            ED.frame = pick;
            if (rolls) { centreOn(pick.v, false); }
        }
        renderPick(S, env, userData);
    }

    /**
     * Add a screen's cards (the owner's, 2026-11-10: the layout first, then its graph; Blank still
     * the first; 11 Dec: the combinations, docs/adr/0018): Blank across the top, then each heading
     * (screen-presets.js GROUPS) over its cards in a row that scrolls sideways, each card
     * (addChoices) the picture of the screen it adds, with your graph or its own, over its name;
     * under them, what a screen brings. The first CARDS_NOW pictures of a row draw now, the others
     * hold their ground (the first picture's: every screen picture shares its frame, screen-frame.js)
     * until fillPictures draws them, so the sheet opens at once.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Object} [userData] Page userData (the palette).
     * @returns {string} HTML
     */
    function addCards(S, env, userData) {
        var choices = addChoices(S, env, ED.into), later = [], first = '';
        var groups = PRESETS.GROUPS.map(function (grp) {
            var cards = choices.filter(function (c) { return c.kind.group === grp.id; }).map(function (c, x) {
                var tag = 'sa-' + c.id + '-' + (c.cal || '0') + '-';
                var draw = function () { return screenPicture(c.W, c.n, env, userData, tag).svg; };
                var pic = '';
                if (x < CARDS_NOW || !first) {
                    pic = draw();
                    first = first || pic;
                } else {
                    later.push({ sel: '[data-sa-pic="' + tag + '"]', draw: draw });
                    pic = SF.ground(first);
                }
                return addCard(c, tag, pic);
            }).join('');
            if (!cards) { return ''; }
            return grp.name ? '<div class="sa-group" role="group" aria-labelledby="saGrp-' + grp.id + '"><span class="ui-cap" '
                + 'id="saGrp-' + grp.id + '">' + esc(grp.name) + '</span><div class="sa-rail">' + cards + '</div></div>'
                : '<div class="sa-group">' + cards + '</div>';
        }).join('');
        fillPictures(later);
        return groups + '<div class="sa-fine">' + esc((ED.into >= 0 ? RELAYOUT_FINE + ' ' : '')
            + (env && env.graphStyles ? ADD_FINE : ADD_FINE_ONE_GRAPH)) + '</div>';
    }

    /**
     * One of Add a screen's cards: the picture of the screen it adds (screenPicture, or its ground
     * until it is drawn) over its name (screen-presets.js cardName) and, for a card with a graph of
     * its own, its template's name (screen-presets.js cardSub); Blank's beside its name and what it
     * is; what a screen reader hears after its name (screen-presets.js cardSaid: Dense's calendar).
     * @param {Object} c An addChoice result.
     * @param {string} tag Its picture's place (data-sa-pic), unique on the page.
     * @param {string} pic Its picture: SVG markup.
     * @returns {string} HTML
     */
    function addCard(c, tag, pic) {
        var kind = c.kind, blank = !kind.graph, said = PRESETS.cardSaid(kind, c.cal);
        var sr = said ? '<span class="sr-only">, ' + esc(said) + '</span>' : '', sub = blank ? BLANK_LINE : PRESETS.cardSub(kind);
        return '<button type="button" class="sa-card' + (blank ? ' sa-wide' : '') + '" data-se="pick" data-id="' + c.id
            + '" data-cal="' + c.cal + '"><span class="sa-pic" aria-hidden="true" data-sa-pic="' + tag + '">' + pic + '</span>'
            + '<span class="sa-txt"><span class="sa-n">' + esc(PRESETS.cardName(kind, c.cal)) + sr + '</span>'
            + (sub ? '<span class="sa-d">' + esc(sub) + '</span>' : '') + '</span></button>';
    }

    /**
     * Draw the pictures left to draw (addCards' `later`: the cards after each row's first CARDS_NOW;
     * rollHtml's: the roll's graphs away from the one picked), FILL_STEP at a time, each step a
     * frame after the last, so the screen shows and takes taps at once. Their places stay while Add
     * a screen is open (‹ hides them); a step for an overlay closed since, gone on to a screen it
     * added, or drawn anew since (ED.drawing), does nothing.
     * @param {Array<{sel: string, draw: function(): string}>} later Each picture's place and what
     *     draws it, in the order to draw them.
     * @returns {void}
     */
    function fillPictures(later) {
        var overlay = ED.overlay, drawing = ED.drawing;
        /** One step: the next pictures into their places, then the next step. */
        function step() {
            if (ED.overlay !== overlay || ED.mode !== 'add' || ED.drawing !== drawing) { return; }
            later.splice(0, FILL_STEP).forEach(function (x) {
                var el = overlay.querySelector(x.sel);
                if (el) { el.innerHTML = x.draw(); }
            });
            if (later.length) { setTimeout(step, FILL_GAP); }
        }
        if (later.length) { setTimeout(step, FILL_GAP); }
    }

    /**
     * A screen Add a screen can add as it shows it: its picture (screenPicture) and the legend of
     * what its graphs draw (screen-legend.js groups), read off the one cycle of its settings.
     * @param {Object} c An addChoice result.
     * @param {?Object} env Platform env.
     * @param {Object} [userData] Page userData (the palette).
     * @param {string} prefix What its graphs' ids start with, unique on the page.
     * @returns {{pic: {svg: string, label: string, bg: string}, legend: Array<Object>}}
     */
    function addShown(c, env, userData, prefix) {
        var cycle = VC.screensCycle(c.W, env);
        return { pic: screenPicture(c.W, c.n, env, userData, prefix, cycle),
            legend: LEGEND.groups(drawnView(cycle[c.n] || null, c.W), c.W, env, userData) };
    }

    /**
     * Back from a picked screen (‹, Escape) to Add a screen's cards, scrolled where they were, its
     * graph and length kept for the next screen picked (ED.graph).
     * @returns {void}
     */
    function backToCards() {
        var pick = ED.pick;
        if (pick.v) { ED.graph = { v: pick.v, span: pick.span }; }
        ED.pick = null;
        renderEditor();
        ED.overlay.querySelector('[data-se-body]').scrollTop = pick.cardsAt;
    }

    /**
     * The screen picked as the screen it adds (addPreview on ED.pick).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {?Object} addChoice's result; null with no pick, no room, or one that cannot be
     */
    function addPick(S, env) {
        return ED.pick ? addPreview(S, env, ED.pick.id, ED.pick.cal, ED.pick.v, ED.pick.span, ED.into) : null;
    }

    /**
     * A row of Add a screen's picked screen: its name over a segmented control (the page's .seg,
     * one equal segment per option), the picked option on.
     * @param {string} label The row's name.
     * @param {string} act What a tap does (data-se): 'acal' | 'aspan'.
     * @param {Array<Array<string>>} options [label, value] pairs.
     * @param {string} value The option picked.
     * @returns {string} HTML
     */
    function segRow(label, act, options, value) {
        return '<div class="sa-row"><div class="sa-lbl" id="sa-' + act + '">' + esc(label) + '</div>'
            + '<div class="seg full" role="group" aria-labelledby="sa-' + act + '">' + options.map(function (o) {
                var on = o[1] === value;
                return '<button type="button" data-se="' + act + '" data-v="' + esc(o[1]) + '"' + (on ? ' class="on"' : '')
                    + ' aria-pressed="' + on + '">' + esc(o[0]) + '</button>';
            }).join('') + '</div></div>';
    }

    /**
     * The value's place in the roll, -1 for none.
     * @param {Array<{v: string}>} items rollItems.
     * @param {string} v A graph's value.
     * @returns {number}
     */
    function rollIndex(items, v) {
        for (var x = 0; x < items.length; x++) { if (items[x].v === v) { return x; } }
        return -1;
    }

    /**
     * Add a screen's picked screen, its places (the owner's, 2026-11-10: the screen big, under it
     * the graphs to roll through): its picture, the roll of graphs (drawRoll; hidden for a screen
     * without a forecast graph and on a watch with one graph), then the legend of what it draws,
     * its choices and Add screen, which renderPick fills. The roll sits right under the picture, so
     * nothing that changes as it rolls moves it.
     * @returns {string} HTML
     */
    function pickFrame() {
        return '<div class="sa-cfg"><div class="sa-bigwrap" data-sa-big></div><div class="sa-roll" role="group" '
            + 'aria-label="Graph" data-sa-rollwrap><span class="sa-caret" aria-hidden="true"></span>'
            + '<div class="sa-reel" data-sa-roll></div></div><div class="sa-sel" data-sa-sel></div>'
            + '<div class="sa-foot" data-sa-foot></div></div>';
    }

    /**
     * Draw Add a screen's roll (rollHtml) into its place, for the graphs this watch offers
     * (rollItems), the pictures left to draw drawn after it (fillPictures).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Object} [userData] Page userData (the palette).
     * @returns {Array<Object>} the roll's graphs (rollItems): none on a watch with one graph
     */
    function drawRoll(S, env, userData) {
        var items = rollItems(GSP.asStored(S), env), later = [];
        if (items.length) {
            ED.overlay.querySelector('[data-sa-roll]').innerHTML = rollHtml(items, S, env, userData, later);
            fillPictures(later);
        }
        return items;
    }

    /**
     * Add a screen's roll (the owner's, 2026-11-10: "a row of all available graphs", larger than the
     * mockup's): each graph (rollItems) its picture over its name and whose it is, side by side, a
     * line between yours and the templates; the one picked marked, in the middle under the red
     * mark, and its "Your graph" or "Template" alone shown (the owner's ask, 2026-11-10: its name
     * once, there). The pictures ROLL_NEAR either side of it are drawn now; the others hold their
     * graph's ground (screen-frame.js ground) until fillPictures draws them (`later`, nearest
     * first).
     * @param {Array<Object>} items rollItems.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Object} [userData] Page userData (the palette).
     * @param {Array<Object>} later Takes the pictures left to draw.
     * @returns {string} HTML: the roll's graphs
     */
    function rollHtml(items, S, env, userData, later) {
        var at = Math.max(0, rollIndex(items, ED.pick.v)), away = [];
        var pic = thumbOf(S, env, userData, items[at].v), ground = SF.ground(pic);
        var h = items.map(function (it, x) {
            var on = x === at, near = Math.abs(x - at) <= ROLL_NEAR;
            if (!near) { away.push(x); }
            return (x > 0 && !it.look !== !items[x - 1].look ? '<span class="sa-sep" aria-hidden="true"></span>' : '')
                + '<button type="button" class="sa-g' + (on ? ' on' : '') + '" data-se="agraph" data-sa-g="' + esc(it.v)
                + '" data-v="' + esc(it.v) + '" aria-pressed="' + on + '"><span class="sa-th" aria-hidden="true" data-sa-th="'
                + esc(it.v) + '">' + (on ? pic : near ? thumbOf(S, env, userData, it.v) : ground) + '</span><span class="sa-gn">'
                + esc(it.name) + '</span><span class="sa-gt">' + (it.look ? 'Template' : 'Your graph') + '</span></button>';
        }).join('');
        away.sort(function (a, b) { return Math.abs(a - at) - Math.abs(b - at) || a - b; }).forEach(function (x) {
            var v = items[x].v;
            later.push({ sel: '[data-sa-th="' + v + '"]', draw: function () { return thumbOf(S, env, userData, v); } });
        });
        return h;
    }

    /**
     * A graph's picture in the roll, by its value (graph-styles-page.js valuePicture: as the
     * Graphs tab draws it, a template at its own length). It draws no legend: the one under the
     * row is the picked graph's (the owner's ask, 2026-11-10: the legend only once, under the row).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Object} [userData] Page userData (the palette).
     * @param {string} v A graph's value (THE GRAPHS).
     * @returns {string} SVG markup
     */
    function thumbOf(S, env, userData, v) {
        return GSP.valuePicture(S, env, v, userData, 'sa-th-' + v, { bare: true });
    }

    /**
     * Fill the picked screen's places (pickFrame) for the pick as it is now: its picture big, which
     * names the graph picked to a screen reader (the roll shows its name, once: rollHtml), or the
     * card's own (screen-presets.js cardSub); the legend of what the screen draws and what the
     * weather service leaves out (screen-legend.js); then Health's and Rain radar's Calendar, the
     * Forecast length of a graph picked in the roll on a watch with one per screen (a template's its
     * own lengths, yours every one: the screen's to pick; a card with a graph of its own has its
     * length), why it cannot be added, if it cannot, Add screen, under it what the card changes for
     * every screen, where it changes yours (SETS_FINE), and under a template what it is.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Object} [userData] Page userData (the palette).
     * @returns {void}
     */
    function renderPick(S, env, userData) {
        var big = ED.overlay.querySelector('[data-sa-big]'), sel = ED.overlay.querySelector('[data-sa-sel]');
        var foot = ED.overlay.querySelector('[data-sa-foot]'), c = addPick(S, env);
        if (!c) { big.innerHTML = sel.innerHTML = foot.innerHTML = ''; return; }
        var kind = c.kind, N = GSP.asStored(S), shown = addShown(c, env, userData, 'sa-big-');
        var items = PRESETS.rolls(kind) ? ED.items : [], item = items[rollIndex(items, ED.pick.v)];
        var gap = LEGEND.gapNote(shown.legend, N.provider), cals = kind.layouts ? [] : PRESETS.calendars(kind, env);
        var graph = item ? item.name : PRESETS.cardSub(kind);
        big.innerHTML = '<div class="sa-big" role="img" aria-label="' + esc(PRESETS.cardName(kind, c.cal)
            + (graph ? ', ' + graph : '') + ': ' + shown.pic.label) + '">' + shown.pic.svg + '</div>';
        sel.innerHTML = '<div class="sa-legend">' + LEGEND.rowsHtml(shown.legend, shown.pic.bg) + '</div>'
            + (gap ? '<div class="sa-gap">' + esc(gap) + '</div>' : '');
        var h = cals.length ? segRow('Calendar', 'acal', cals, c.cal) : '';
        if (item && env && env.forecastSpan) {
            h += segRow(LENGTH_CAP, 'aspan', c.look ? PRESETS.spanOptions(c.look, env, N)
                : spanHours.spanOptions(GS.settingsFor(N, c.k), env), c.span);
        }
        var sets = PRESETS.changesOf(kind, N).map(function (key) {
            return SETS_FINE[key] ? '<div class="sa-fine">' + esc(SETS_FINE[key]) + '</div>' : '';
        }).join('');
        foot.innerHTML = h + (c.why ? '<div class="sa-why" role="status">' + esc(c.why) + '</div>' : '')
            + '<button type="button" class="sa-add" data-se="addnow"' + (c.why ? ' disabled' : '') + '>'
            + (ED.into >= 0 ? USE_LAYOUT : 'Add screen') + '</button>' + sets
            + (c.look ? '<div class="sa-fine">' + esc(TEMPLATE_FINE) + '</div>' : '');
    }

    /**
     * Pick graph v in the roll (a tap, the arrow keys, or the roll come to rest on it): the picture
     * and what follows it drawn for it, at the length it starts on (a template's own, 24 hours for
     * yours: addChoice).
     * `roll` rolls it to the middle, the graphs it passes on the way left unpicked until it gets
     * there, or for ROLL_MS (ED.roll.timer).
     * @param {string} v A graph's value (THE GRAPHS).
     * @param {boolean} [roll] Roll it to the middle.
     * @returns {void}
     */
    function choose(v, roll) {
        if (!ED.pick || !UI.ctx || v === ED.pick.v) { return; }
        var prev = ED.pick.v;
        if (roll) {
            clearTimeout(ED.roll.timer);
            ED.roll.timer = setTimeout(function () { ED.roll.timer = null; }, ROLL_MS);
            centreOn(v, true);
        }
        ED.pick.v = v;
        ED.pick.span = '';
        markRoll(prev, v);
        renderPick(UI.ctx.S, UI.ctx.ENV, UI.ctx.USERDATA);
    }

    /**
     * Mark the graph picked in the roll, the one picked before unmarked, without drawing it anew
     * (it may be rolling).
     * @param {string} prev The value picked before.
     * @param {string} v The value picked now.
     * @returns {void}
     */
    function markRoll(prev, v) {
        var reel = ED.overlay.querySelector('[data-sa-roll]');
        if (!reel) { return; }
        [[prev, false], [v, true]].forEach(function (x) {
            var it = x[0] ? reel.querySelector('[data-sa-g="' + x[0] + '"]') : null;
            if (!it) { return; }
            if (x[1]) { it.classList.add('on'); } else { it.classList.remove('on'); }
            it.setAttribute('aria-pressed', String(x[1]));
        });
    }

    /**
     * Roll graph v to the roll's middle: smoothly where the WebView can, else at once.
     * @param {string} v A graph's value.
     * @param {boolean} smooth Roll it, rather than put it there.
     * @returns {void}
     */
    function centreOn(v, smooth) {
        var reel = ED.overlay ? ED.overlay.querySelector('[data-sa-roll]') : null;
        var it = reel ? reel.querySelector('[data-sa-g="' + v + '"]') : null;
        if (!it || typeof it.offsetLeft !== 'number' || !reel.clientWidth) { return; }
        var left = it.offsetLeft - (reel.clientWidth - it.offsetWidth) / 2;
        if (smooth && typeof reel.scrollTo === 'function') {
            reel.scrollTo({ left: left, behavior: 'smooth' });
        } else {
            reel.scrollLeft = left;
        }
    }

    /**
     * The graph in the roll's middle: the one whose picture's middle is nearest it.
     * @param {Element} reel The roll.
     * @returns {string} its value, '' for none
     */
    function centredValue(reel) {
        var r = reel.getBoundingClientRect(), mid = r.left + r.width / 2, best = '', least = Infinity;
        var items = reel.querySelectorAll('[data-sa-g]');
        for (var x = 0; x < items.length; x++) {
            var b = items[x].getBoundingClientRect(), d = Math.abs(b.left + b.width / 2 - mid);
            if (d < least) { least = d; best = items[x].getAttribute('data-sa-g'); }
        }
        return best;
    }

    /**
     * The roll scrolled. Nothing is picked while it moves (ADR 0018): a graph marked mid-fling
     * starts its picture's transition, which cut a fast fling short in Chrome, and drawing the screen
     * of every graph the roll passed held the phone's main thread. Where the WebView tells when a
     * scroll comes to rest (scrollend), onRollRest waits for that; elsewhere it runs SETTLE_MS after
     * the roll's last scroll.
     * @param {Element} reel The roll.
     * @returns {void}
     */
    function onRollScroll(reel) {
        if ('onscrollend' in reel) { return; }
        clearTimeout(ED.roll.settle);
        ED.roll.settle = setTimeout(onRollRest, SETTLE_MS);
    }

    /**
     * The roll came to rest: the graph in its middle is picked (choose), unless a tap's graph is
     * rolling there (ED.roll.timer: until it arrives, or for ROLL_MS).
     * @returns {void}
     */
    function onRollRest() {
        clearTimeout(ED.roll.settle);
        ED.roll.settle = null;
        var reel = ED.overlay && ED.mode === 'add' && ED.pick ? ED.overlay.querySelector('[data-sa-roll]') : null;
        var v = reel && reel.getBoundingClientRect ? centredValue(reel) : '';
        if (!v) { return; }
        if (ED.roll.timer) {
            if (v !== ED.pick.v) { return; }
            clearTimeout(ED.roll.timer);
            ED.roll.timer = null;
        }
        choose(v, false);
    }

    /**
     * The overlay's header, a dialog's (kit.header): ‹ back to the page (the edits stay: the
     * page's Save and Revert decide), the kicker over the title, and Done. The title is the
     * screen's name with the pencil that renames it, or "Add a screen" (no pencil, no Done).
     * While the name is renamed (ED.nameEl) the header is its field with OK and a repaint
     * leaves it alone, so typing goes on.
     * @param {Object} S Settings.
     * @param {boolean} [renaming] Draw the name field (startRename).
     * @returns {void}
     */
    function renderHeader(S, renaming) {
        if (ED.nameEl) { return; }
        var add = ED.mode === 'add', kind = add && ED.pick ? PRESETS.byId(ED.pick.id) : null;
        // Change layout: Add a screen's cards for screen ED.i, ‹ back to its editor.
        var into = add && ED.into >= 0, what = into ? CHANGE_LAYOUT : 'Add a screen';
        var name = kind ? PRESETS.cardName(kind, ED.pick.cal) : add ? what : M.nameOf(S, ED.i);
        ED.overlay.querySelector('[data-se-head]').innerHTML = kit.header({
            titleId: 'seTitle', title: name, kicker: kind ? what : into ? M.nameOf(S, ED.i) : 'Screens',
            way: { glyph: '&#8249;', label: 'Back', at: { 'data-se': kind ? 'addback' : into ? 'relayoutback' : 'close' } },
            pen: add ? null : { 'data-se': 'rename' },
            done: add ? null : { 'data-se': 'close' },
            rename: renaming ? { at: { 'data-se-name': true }, okAt: { 'data-se': 'renameok' }, label: 'Screen name',
                maxlength: M.NAME_MAX, placeholder: NAMES[ED.i] || '', value: name } : null
        });
    }

    /**
     * Rename the screen: the title becomes its name field, focused and selected, with OK in
     * Done's place (as every rename on the page). OK, Enter or leaving it stores the name,
     * Escape keeps the old one (endRename).
     * @param {Object} S Settings.
     * @returns {void}
     */
    function startRename(S) {
        renderHeader(S, true);
        var input = ED.nameEl = ED.overlay.querySelector('[data-se-name]');
        input.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') { e.preventDefault(); endRename(input.value); }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endRename(null); }
        });
        input.addEventListener('blur', function (e) {
            var to = e.relatedTarget;
            if (to && to.getAttribute && to.getAttribute('data-se') === 'renameok') { return; }
            endRename(input.value);
        });
        input.focus();
        input.select();
        backSteps.sync();
    }

    /**
     * End the rename: the name typed stored (renameScreen), or with null nothing changed; the
     * focus back on the pencil.
     * @param {?string} text The name typed, or null to cancel.
     * @returns {void}
     */
    function endRename(text) {
        if (!ED.nameEl || !ED.overlay || !UI.ctx) { return; }
        ED.nameEl = null;
        if (text !== null) {
            renameScreen(UI.ctx.S, ED.i, text);
            UI.ctx.render();
        }
        renderEditor();
        var b = ED.overlay.querySelector('[data-se="rename"]');
        if (b) { b.focus(); }
    }

    /**
     * Paint the overlay (the editor, keeping its scroll position, or Add a screen: renderAdd).
     * @returns {void}
     */
    function renderEditor() {
        if (!ED.overlay || !UI.ctx) { return; }
        var ctx = UI.ctx, body = ED.overlay.querySelector('[data-se-body]');
        renderHeader(ctx.S);
        if (ED.mode === 'add') {
            renderAdd(ctx.S, ctx.ENV, ctx.USERDATA);
        } else {
            var top = body.scrollTop;
            ED.drawn = false;
            body.innerHTML = editorBody(ctx.S, ctx.ENV, ctx.USERDATA);
            body.scrollTop = top;
        }
        // Why a move went back: the page's toast (shell.html .toast), for three seconds.
        var t = ED.overlay.querySelector('[data-se-toast]');
        t.textContent = ED.toast.v || '';
        t.className = ED.toast.v ? 'toast show' : 'toast';
        backSteps.sync();
    }

    /**
     * Say why something did not happen in the editor (a move that snapped back, a greyed-out
     * chip): the page's toast, shown at once, for three seconds unless asked for longer.
     * @param {string} text Why.
     * @param {number} [ms] How long it shows.
     * @returns {void}
     */
    function editorToast(text, ms) {
        kit.flash(ED.toast, text, ms || 3000, renderEditor);
        renderEditor();
    }

    /**
     * Store the screen being edited and repaint the editor and the page under it.
     * @param {Array<Object>} list The new screen.
     * @returns {void}
     */
    function commit(list) {
        var ctx = UI.ctx;
        writeScreen(ctx.S, ED.i, list, ctx.ENV);
        renderEditor();
        ctx.render();
    }

    /**
     * Close the editor (‹ and Done alike: the edits are already on the page, whose Save and
     * Revert decide).
     * @returns {void}
     */
    function closeEditor() {
        if (!ED.overlay) { return; }
        if (ED.overlay.parentNode) { ED.overlay.parentNode.removeChild(ED.overlay); }
        document.body.classList.remove('se-open');
        // Add a screen closed without adding one changed nothing: the page stays as drawn.
        var changed = ED.mode !== 'add' || ED.into >= 0;
        ED.overlay = null;
        ED.drawn = false;
        ED.drag = null;
        ED.nameEl = null;
        document.removeEventListener('keydown', onKeydown);
        if (UI.ctx && changed) { UI.ctx.render(); }
        backSteps.sync();
    }

    /**
     * How many layers the editor has open, for the phone's Back (back-steps.js): the overlay, then
     * Change layout's cards over the screen's editor, a screen picked in Add a screen, the name
     * being typed.
     * @returns {number}
     */
    function editorLayers() {
        if (!ED.overlay) { return 0; }
        var add = ED.mode === 'add';
        return 1 + (add && ED.into >= 0 ? 1 : 0) + (add && ED.pick ? 1 : 0) + (ED.nameEl ? 1 : 0);
    }

    /**
     * Close the editor's top layer, as its ‹ does (the phone's Back, Escape): the name being typed
     * (kept, as leaving the field keeps it), a picked screen back to Add a screen's cards, Change
     * layout's cards back to the screen's editor, else the editor.
     * @returns {void}
     */
    function editorBack() {
        if (ED.nameEl) { endRename(ED.nameEl.value); return; }
        if (ED.mode === 'add' && ED.pick) { backToCards(); return; }
        if (ED.mode === 'add' && ED.into >= 0) { relayoutBack(); return; }
        closeEditor();
    }

    /**
     * Move a row (its drag, its arrow keys): stored, or put back with the rule the move would
     * break, said for three seconds.
     * @param {Array<Object>} list The screen.
     * @param {number} j The row.
     * @param {number} to Its new place.
     * @returns {number} the row's place after the move, -1 when it snapped back
     */
    function editorMove(list, j, to) {
        var next = M.move(list, j, to), why = M.problem(next);
        if (why) { editorToast(why); return -1; }
        commit(next);
        return M.idxOf(next, list[j].k);
    }

    /**
     * The editor's keys (not under a dialog, nor while the name is renamed): Escape closes its top
     * layer (editorBack); ArrowUp / ArrowDown on a focused ≡ move its row a place (editorMove), the
     * ≡ keeping the focus.
     * @param {KeyboardEvent} e The key.
     * @returns {void}
     */
    function onKeydown(e) {
        if (ED.nameEl || !UI.ctx) { return; }
        var modal = document.getElementById('modal');
        if (modal && modal.open) { return; }
        if (e.key === 'Escape') { editorBack(); return; }
        // ArrowLeft / ArrowRight on a graph in Add a screen's roll pick the one beside it, rolled
        // to the middle, the focus going along.
        var r = e.target && e.target.closest ? e.target.closest('[data-sa-g]') : null;
        if (r && ED.mode === 'add' && ED.pick && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            e.preventDefault();
            var to = ED.items[rollIndex(ED.items, r.getAttribute('data-sa-g')) + (e.key === 'ArrowLeft' ? -1 : 1)];
            if (!to) { return; }
            choose(to.v, true);
            var next = ED.overlay.querySelector('[data-sa-g="' + to.v + '"]');
            if (next && next.focus) { next.focus({ preventScroll: true }); }
            return;
        }
        var g = e.target && e.target.closest ? e.target.closest('[data-grip]') : null;
        if (!g || !ED.overlay || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) { return; }
        e.preventDefault();
        var dir = e.key === 'ArrowUp' ? -1 : 1, j = Number(g.getAttribute('data-grip')), to = j + dir;
        var list = M.screensOf(UI.ctx.S, UI.ctx.ENV)[ED.i] || [];
        if (to < 0 || to >= list.length) { return; }
        var at = editorMove(list, j, to);
        var again = ED.overlay.querySelector('[data-grip="' + (at >= 0 ? at : j) + '"]');
        if (again) { again.focus(); }
    }

    /**
     * Turn the rain radar on or off (Setup's Rain radar picker, a screen's Rain radar row, the
     * setup's Rain radar screen): its source stays as stored, the Rain radar picker shows Off or
     * that source (radarSourceValue), and the modes follow.
     * @param {Object} S Settings.
     * @param {boolean} on On or off.
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function setRadarEnabled(S, on, env) {
        S.radarEnabled = on;
        S.radarSource = radarSourceValue(S);
        applyModes(S, env);
    }

    /**
     * A tap on an Add chip, taken only when it matches one the Add groups offer (addOffers): a
     * greyed-out one says why for five seconds and adds nothing; any other adds the row at its
     * place (screens.js add, as addOffers made it), a graph's chip drawing that graph (withGraph); + New status bar
     * makes an empty bar for the screen (newBarHere); a Switch graph chip puts its graph in the
     * forecast graph's place (switchedTo).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Array<Object>} list The screen being edited.
     * @param {Element} t The chip.
     * @returns {void}
     */
    function addTap(S, env, list, t) {
        var se = t.getAttribute('data-se'), k = t.getAttribute('data-k'), g = t.getAttribute('data-g');
        var hit = addOffers(S, env, ED.i, list).filter(function (o) {
            return o.se === se && (o.k || null) === k && (o.g === undefined ? null : String(o.g)) === g;
        })[0];
        if (!hit) { return; }
        if (hit.off) { editorToast(GSP.limitDesc(hit.W, env, hit.g, hit.label), 5000); return; }
        if (se === 'newbar') { newBarHere(S, env, list); return; }
        commit(hit.g === undefined || se === 'switch' ? hit.next : withGraph(list, hit.g));
    }

    /**
     * + New status bar in the editor (Pebble Time 2): an empty bar made (makeBar) and put on the
     * screen at a bar's place, then its dialog opened over the editor with its name field ready.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Array<Object>} list The screen being edited.
     * @returns {void}
     */
    function newBarHere(S, env, list) {
        var made = makeBar(S, env);
        if (!made) { return; }
        commit(M.add(list, M.KIND_OF_BAR[made]));
        openBar(made, true, M.nameOf(S, ED.i), renderEditor);
    }

    /**
     * The value Add a screen's roll has a forecast block's graph by (THE GRAPHS), with the screen's
     * Forecast length (graph-styles-page.js blockLength): what Change layout's roll starts on, so
     * the screen keeps its graph and its length unless another is picked.
     * @param {Object} S Settings as stored.
     * @param {?Object} env Platform env.
     * @param {Object} fc The forecast block.
     * @returns {{v: string, span: string}}
     */
    function graphValueOf(S, env, fc) {
        var k = env && env.graphStyles ? blockStyle(fc, S) : 0;
        return { v: GS.isTemplate(k) ? GS.lookOf(S, k) : String(k + 1), span: GSP.blockLength(S, fc) };
    }

    /**
     * Change layout (the owner's pick, 2026-11-10: a screen takes a layout and a graph the way a
     * new one does): Add a screen's cards for the screen being edited, the roll starting on the
     * graph it draws; the screen picked takes its place (addNow).
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Array<Object>} list The screen.
     * @returns {void}
     */
    function startRelayout(S, env, list) {
        var at = M.idxOf(list, 'fc');
        ED.mode = 'add';
        ED.into = ED.i;
        ED.pick = null;
        ED.graph = at >= 0 ? graphValueOf(GSP.asStored(S), env, list[at]) : null;
        ED.drawn = false;
        ED.frame = null;
        ED.items = null;
        ED.overlay.querySelector('[data-se-body]').scrollTop = 0;
        renderEditor();
    }

    /**
     * Back from Change layout's cards (‹, Escape) to the screen's editor, nothing changed.
     * @returns {void}
     */
    function relayoutBack() {
        ED.mode = 'edit';
        ED.into = -1;
        ED.pick = null;
        renderEditor();
    }

    /**
     * Add a screen's screen after the others, or Change layout's in the place of the screen it
     * replaces (addChosen), its editor next; nothing where it cannot be.
     * @param {string} id A kind's id.
     * @param {string} cal Its calendar.
     * @param {string} v Its forecast graph (THE GRAPHS).
     * @param {string} span Its Forecast length ('' for its graph's start: addChoice).
     * @returns {void}
     */
    function addNow(id, cal, v, span) {
        var ctx = UI.ctx, slot = addChosen(ctx.S, ctx.ENV, id, cal, v, span, ED.into);
        if (slot < 0) { return; }
        UI.toast.v = null;
        ED.pick = null;
        ED.into = -1;
        ED.mode = 'edit';
        ED.i = slot;
        ED.overlay.querySelector('[data-se-body]').scrollTop = 0;
        renderEditor();
        ctx.render();
    }

    /**
     * The editor's taps: close, rename, Add a screen's pick, remove, an Add chip (addTap), a
     * row's dropdown (its picker), a bar's Edit (its dialog), turn the radar on, delete the
     * screen. A tap a drag ends in is no tap.
     * @param {MouseEvent} e The click.
     * @returns {void}
     */
    function onClick(e) {
        var t = e.target && e.target.closest ? e.target.closest('[data-se]') : null;
        if (!t || !UI.ctx || ED.drag) { return; }
        var ctx = UI.ctx, S = ctx.S, env = ctx.ENV;
        var act = t.getAttribute('data-se'), j = Number(t.getAttribute('data-j'));
        var list = M.screensOf(S, env)[ED.i] || [];
        if (act === 'close') { closeEditor(); return; }
        if (act === 'rename') { startRename(S); return; }
        if (act === 'renameok') { if (ED.nameEl) { endRename(ED.nameEl.value); } return; }
        // Add a screen's card: Blank goes in at once; another shows its screen big, on its card's
        // calendar (Rain radar's from none, Health's from its card's), with the graph picked last
        // while it is open, else your first (the roll's first: graph-styles.js exists), or its own
        // graph (screen-presets.js CARD GRAPHS); ‹ goes back to the cards where they were.
        if (act === 'pick') {
            var kind = PRESETS.byId(t.getAttribute('data-id'));
            if (!kind) { return; }
            if (!kind.graph) { addNow(kind.id, '', '', ''); return; }
            var g = PRESETS.rolls(kind) ? ED.graph || { v: '1', span: '' } : null;
            var body = ED.overlay.querySelector('[data-se-body]');
            ED.pick = { id: kind.id, cal: t.getAttribute('data-cal') || '', v: g ? g.v : '', span: g ? g.span : '',
                cardsAt: body.scrollTop || 0 };
            body.scrollTop = 0;
            renderEditor();
            return;
        }
        if (act === 'addback') { backToCards(); return; }
        if (act === 'relayout') { startRelayout(S, env, list); return; }
        if (act === 'relayoutback') { relayoutBack(); return; }
        // A graph in the roll: picked, and rolled to the middle.
        if (act === 'agraph') { choose(t.getAttribute('data-v') || '', true); return; }
        if (act === 'acal' || act === 'aspan') {
            if (!ED.pick || t.disabled) { return; }
            if (act === 'acal') { ED.pick.cal = t.getAttribute('data-v') || ''; } else { ED.pick.span = t.getAttribute('data-v') || ''; }
            renderEditor();
            return;
        }
        // Add screen (Use this layout): the screen added after the others, or in the place of the
        // one Change layout replaces (addChosen), its editor next.
        if (act === 'addnow') {
            if (!t.disabled && ED.pick) { addNow(ED.pick.id, ED.pick.cal, ED.pick.v, ED.pick.span); }
            return;
        }
        if (act === 'rm') { commit(M.remove(list, j)); return; }
        if (act === 'add' || act === 'newbar' || act === 'switch') { addTap(S, env, list, t); return; }
        if (act === 'radaron') { setRadarEnabled(S, true, env); renderEditor(); ctx.render(); return; }
        // The forecast graph's Edit: on the Pebble Time 2 its sheet over the editor (High and low,
        // the grid lines and the night shading, docs/adr/0017, and Edit graph); elsewhere the one
        // graph's dialog over the editor. The editor repaints as either closes.
        if (act === 'editgraph') {
            if (!list[j] || list[j].k !== 'fc') { return; }
            if (env && env.graphStyles) { openGraphSheet(S, list[j]); return; }
            GSP.openGraph(S, 0, false, { kicker: M.nameOf(S, ED.i), onClose: renderEditor, length: lengthNow(S, list[j]) });
            return;
        }
        // Daily summary's Edit: its editor over the editor, which repaints as it closes.
        if (act === 'editdaily') {
            if (M.isDaily(list[j])) { openDaily(S, list[j]); }
            return;
        }
        // A status bar's Edit: the bar's dialog over the editor, which repaints as it closes.
        if (act === 'editbar') {
            var bar = M.barOfBlock(list[j]);
            if (bar) { openBar(bar, false, M.nameOf(S, ED.i), renderEditor); }
            return;
        }
        // A row's Rows or Size, or the forecast graph's Forecast length: its picker opens over the
        // editor (the page's select sheet, a top-layer dialog), its pick lands through
        // screenRowSizePicked.
        if (act === 'size' || act === 'len') {
            var size = !list[j] ? null : act === 'len' ? lengthOpt(list[j], env) : sizeOf(list[j]);
            if (!size) { return; }
            ED.sizeRow = j;
            ED.sizeKey = size.key;
            S[SCREEN_SIZE] = act === 'len' ? lengthNow(S, list[j]) : list[j][size.key];
            ctx.openSheet(SCREEN_SIZE, function () { renderEditor(); });
            return;
        }
        if (act === 'delscreen') {
            var i = ED.i;
            closeEditor();
            deleteWithUndo(S, i, env);
            ctx.render();
        }
    }

    // ── Dragging a row (the editor's rows, the Screens card's screens) ─────

    /**
     * Start a drag by a handle: its row lifts to follow the pointer (followPointer), the others
     * make room (shiftRows).
     * @param {PointerEvent} e The press.
     * @param {Element} grip The handle (it captures the pointer).
     * @param {number} j The row's index.
     * @param {Element} listEl The list.
     * @param {Array<Element>} rows Its rows, in order.
     * @returns {Object} the drag
     */
    function startDrag(e, grip, j, listEl, rows) {
        e.preventDefault();
        var d = { j: j, to: j, rows: rows, y0: e.clientY, id: e.pointerId, listEl: listEl,
            rects: rows.map(function (r) { return r.getBoundingClientRect(); }) };
        try { grip.setPointerCapture(e.pointerId); } catch (err) { /* an old WebView */ }
        rows[j].classList.add('lift');
        listEl.classList.add('dragging');
        return d;
    }

    /**
     * Move the other rows out of the way of the dragged one's new place.
     * @param {Object} d The drag.
     * @returns {void}
     */
    function shiftRows(d) {
        var order = [], x;
        for (x = 0; x < d.rows.length; x++) { if (x !== d.j) { order.push(x); } }
        order.splice(d.to, 0, d.j);
        var y = d.rects[0].top;
        order.forEach(function (r) {
            if (r !== d.j) {
                var dy = y - d.rects[r].top;
                d.rows[r].style.transform = dy ? 'translateY(' + dy + 'px)' : '';
            }
            y += d.rects[r].height;
        });
    }

    /**
     * The dragged row follows the pointer; its new place is the rows above its middle.
     * @param {Object} d The drag.
     * @param {PointerEvent} e The move.
     * @returns {void}
     */
    function followPointer(d, e) {
        var dy = e.clientY - d.y0, r0 = d.rects[d.j];
        d.rows[d.j].style.transform = 'translateY(' + dy + 'px)';
        var center = r0.top + r0.height / 2 + dy, to = 0;
        for (var x = 0; x < d.rects.length; x++) {
            if (x !== d.j && d.rects[x].top + d.rects[x].height / 2 < center) { to++; }
        }
        if (to !== d.to) { d.to = to; shiftRows(d); }
    }

    /**
     * Put the rows back where they were drawn (the caller stores the move and repaints).
     * @param {Object} d The drag.
     * @returns {void}
     */
    function endDrag(d) {
        d.rows[d.j].classList.remove('lift');
        d.listEl.classList.remove('dragging');
        d.rows.forEach(function (r) { r.style.transform = ''; });
    }

    /**
     * A press on an editor row's handle: the row follows the pointer (startDrag), and a drop
     * that breaks a rule snaps back with the reason.
     * @param {PointerEvent} e The press.
     * @returns {void}
     */
    function onPointerDown(e) {
        var g = e.target && e.target.closest ? e.target.closest('[data-grip]') : null;
        if (!g || (e.button !== undefined && e.button !== 0)) { return; }
        var listEl = ED.overlay.querySelector('#seList');
        ED.drag = startDrag(e, g, Number(g.getAttribute('data-grip')), listEl, Array.prototype.slice.call(listEl.children));
    }

    /**
     * @param {PointerEvent} e A move.
     * @returns {void}
     */
    function onPointerMove(e) {
        if (ED.drag && e.pointerId === ED.drag.id) { followPointer(ED.drag, e); }
    }

    /**
     * Drop: store the move, or snap back with the rule it breaks.
     * @param {PointerEvent} e The release (or the cancel).
     * @returns {void}
     */
    function onPointerUp(e) {
        var d = ED.drag;
        if (!d || e.pointerId !== d.id) { return; }
        endDrag(d);
        // The click a drag ends in is not a tap on the row.
        setTimeout(function () { ED.drag = null; }, 0);
        if (d.to === d.j || !UI.ctx) { return; }
        editorMove(M.screensOf(UI.ctx.S, UI.ctx.ENV)[ED.i] || [], d.j, d.to);
    }

    /**
     * Open the editor on a screen.
     * @param {number} i View slot.
     * @returns {void}
     */
    function openEditor(i) {
        openOverlay('edit', i);
    }

    /**
     * Open Add a screen (Blank and the screens this watch can draw: screen-presets.js cards).
     * @returns {void}
     */
    function openAdd() {
        openOverlay('add', 0);
    }

    /**
     * Open the full-screen overlay: the editor on a screen, or Add a screen.
     * @param {string} mode 'edit' | 'add'
     * @param {number} i View slot (the editor's).
     * @returns {void}
     */
    function openOverlay(mode, i) {
        if (ED.overlay || !UI.ctx || typeof document === 'undefined') { return; }
        ensureStyle();
        ED.mode = mode;
        ED.i = i;
        ED.into = -1;
        ED.sizeRow = -1;
        ED.sizeKey = '';
        ED.toast.v = null;
        ED.nameEl = null;
        ED.pick = null;
        ED.graph = null;
        ED.drawn = false;
        ED.frame = null;
        ED.items = null;
        clearTimeout(ED.roll.timer);
        clearTimeout(ED.roll.settle);
        ED.roll.timer = ED.roll.settle = null;
        var overlay = document.createElement('div');
        overlay.id = 'screenEditor';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'seTitle');
        overlay.innerHTML = '<div data-se-head></div><div class="se-body" data-se-body></div>'
            + '<div class="toast" role="status" data-se-toast></div>';
        document.body.appendChild(overlay);
        document.body.classList.add('se-open');
        ED.overlay = overlay;
        overlay.addEventListener('click', onClick);
        overlay.addEventListener('pointerdown', onPointerDown);
        overlay.addEventListener('pointermove', onPointerMove);
        overlay.addEventListener('pointerup', onPointerUp);
        overlay.addEventListener('pointercancel', onPointerUp);
        document.addEventListener('keydown', onKeydown);
        renderEditor();
    }

    // ── Setup's Rain radar picker ───────────────────────────────────────────

    /**
     * The Rain radar picker's value as the page opens: Off while the radar is off, else its
     * source (display resolver, initFrom).
     * @param {Object} S Settings.
     * @returns {string}
     */
    function radarSourceValue(S) {
        return (S && S.radarEnabled === false) ? 'off' : ((S && S.radarProvider) || 'rainbow');
    }

    /**
     * A pick: Off turns the radar off and keeps the source; a source turns it on (onChange).
     * @param {Object} S Settings (radarSource already set).
     * @param {*} oldValue The previous pick.
     * @param {*} newValue The pick.
     * @param {?Object} env Platform env.
     * @returns {void}
     */
    function radarSourcePicked(S, oldValue, newValue, env) {
        if (newValue !== 'off') { S.radarProvider = newValue; }
        setRadarEnabled(S, newValue !== 'off', env);
    }

    /**
     * The radarMode Save stores for these settings (screens.js deriveModes, as the onSubmit hook
     * below writes it): the page's one reading of whether the phone fetches the rain radar, for
     * what asks between Saves (the radar key's check here, the call budgets in blocks.js). The
     * stored radarMode can lag until Save (a rain tick on the Alerts tab moves it). Whether the
     * radar is on at all is the switch, radarEnabled: the picker, the "turn it on" notes and
     * the key rows read that, so a key can go in before a screen uses the radar.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {string} 'off' | 'countdown' | 'status' | 'graph'
     */
    function radarModeToSave(S, env) {
        if (!hasScreens(env)) { return (S && S.radarMode) || 'graph'; }   // aplite: its own, as Save keeps it
        return M.deriveModes(S || {}, env).radarMode;
    }

    /**
     * The Battery saver's pause, for the Update interval's hint, while it is on.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {{staticHint: string}} args The row's own hint.
     * @returns {string}
     */
    function batterySaverPauseHint(S, env, args) {
        var s = S || {};
        var own = (args && args.staticHint) || '';
        if (s.sleepNightEnabled === false) { return own; }
        var from = parseInt(s.sleepStartHour, 10), to = parseInt(s.sleepEndHour, 10);
        if (isNaN(from)) { from = 0; }
        if (isNaN(to)) { to = 7; }
        var pause = 'Paused ' + from + ':00–' + to + ':00 by the Battery saver.';
        return own ? own + ' ' + pause : pause;
    }

    // ── Registration (the webview; a no-op under Node without the page) ─────

    if (PConf) {
        if (PConf.blocks) {
            PConf.blocks.register('screensCard', screensCard);
            PConf.blocks.register('barsList', barsCard);
            PConf.blocks.register('barPicture', barDialogPicture);
            PConf.blocks.register('dailyPicture', dailyDialogPicture);
            PConf.blocks.register('screenGraphPicture', graphDialogPicture);
        }
        if (PConf.hooks && PConf.hooks.onLoad) { PConf.hooks.onLoad(keepDailyBold); }
        if (PConf.hooks && PConf.hooks.onReady) {
            PConf.hooks.onReady(function (ctx) {
                UI.ctx = ctx;
                // The Screens card's ≡: dragged, or moved with the arrow keys.
                if (typeof document !== 'undefined' && document.addEventListener) {
                    document.addEventListener('pointerdown', onCardPointerDown);
                    document.addEventListener('pointermove', onCardPointerMove);
                    document.addEventListener('pointerup', onCardPointerUp);
                    document.addEventListener('pointercancel', onCardPointerUp);
                    document.addEventListener('keydown', onCardKeydown);
                }
            });
        }
        if (PConf.hooks && PConf.hooks.onRevert) {
            // Revert puts the page back as it opened: the Undo of a deleted screen or status bar
            // would write the settings from before the delete back over it, and a note on why a
            // move went back speaks of a move no longer there.
            PConf.hooks.onRevert(function () {
                kit.unflash(UI.toast);
                kit.unflash(BAR_UNDO);
                kit.unflash(UI.note);
            });
        }
        if (PConf.hooks && PConf.hooks.onSubmit) {
            // Save writes the modes the screens need, whatever changed them (a screen, the
            // radar, a slot's health item, the rain alert's ticks).
            PConf.hooks.onSubmit(function (ctx) {
                if (!UI.ctx || !hasScreens(ctx.env)) { return; }
                var m = M.deriveModes(UI.ctx.S, ctx.env);
                ctx.set('radarMode', m.radarMode);
                ctx.set('healthMode', m.healthMode);
            });
        }
        backSteps.add({ depth: editorLayers, close: editorBack });
        PConf.actions = PConf.actions || {};
        PConf.actions.openScreen = function (arg) { openEditor(parseInt(arg, 10) || 0); };
        PConf.actions.addScreen = function () {
            openAdd();
            return false;
        };
        PConf.actions.deleteScreen = function (arg, S, env) {
            deleteWithUndo(S, parseInt(arg, 10) || 0, env);
            return true;
        };
        // New status bar, Delete status bar and its Undo (the Status bars tab, Pebble Time 2): New status bar makes an
        // empty bar and opens its dialog, its name field ready.
        PConf.actions.newBar = function (arg, S, env) {
            var made = makeBar(S, env);
            if (made) { openBar(made, true, 'Your status bars', null); }
            return !made;
        };
        PConf.actions.deleteBar = function (arg, S, env) { return deleteBar(S, String(arg || ''), env); };
        PConf.actions.undoDeleteBar = function (arg, S, env) { return takeUndo(BAR_UNDO, S, env); };
        PConf.actions.undoDeleteScreen = function (arg, S, env) { return takeUndo(UI.toast, S, env); };
        // The forecast graph's sheet's Edit graph: the graph's dialog over it.
        PConf.actions.screenGraphEditGraph = function (arg, S, env) {
            editGraphHere(S, env);
            return false;
        };
        if (PConf.displayResolvers) { PConf.displayResolvers.register('radarSourceValue', radarSourceValue); }
        if (PConf.attentionResolvers) {
            // The Rain radar picker's key check (key-status.js keyAttention, on radarProvider):
            // nothing to ask while no radar call is made (the radar off, or nothing on the
            // screens and no rain alert on a shown bar needing it: radarModeToSave).
            PConf.attentionResolvers.register('radarKeyAttention', function (S, env) {
                var fn = PConf.attentionResolvers.get('keyAttention');
                return (!S || !fn || radarModeToSave(S, env) === 'off') ? null : fn(S, env, { picker: 'radarProvider' });
            });
        }
        if (PConf.onChange) {
            PConf.onChange.register('radarSourcePicked', radarSourcePicked);
            PConf.onChange.register('screenRowSizePicked', sizePicked);
            PConf.onChange.register('dailyPicked', dailyPicked);
            PConf.onChange.register('screenGraphPicked', graphPicked);
            PConf.onChange.register('barRenamed', barRenamed);
        }
        // Your status bars by name (screens.js barName): their dialogs' titles and their slot pickers'.
        if (PConf.displayResolvers) {
            PConf.displayResolvers.register('barName', function (S, env, args) { return M.barName(S, args.bar); });
            PConf.displayResolvers.register('barSlotTitle', function (S, env, args) {
                return M.barName(S, args.bar) + ' · ' + args.label;
            });
            PConf.displayResolvers.register('screenRowSizeTitle', sizeTitle);
        }
        if (PConf.optionsResolvers) {
            PConf.optionsResolvers.register('apliteLayouts', function () { return APLITE_LAYOUTS.slice(); });
            PConf.optionsResolvers.register('screenRowSizeOptions', sizeOptions);
            PConf.optionsResolvers.register('dailyDaysOptions', dailyDaysOptions);
        }
        if (PConf.hintResolvers) {
            PConf.hintResolvers.register('batterySaverPauseHint', batterySaverPauseHint);
            PConf.hintResolvers.register('dailyNoRoomHint', dailyNoRoomHint);
            PConf.hintResolvers.register('dailyStackHint', dailyStackHint);
            PConf.hintResolvers.register('screenGraphShared', graphShared);
            PConf.hintResolvers.register('screenGraphEditHint', graphEditHint);
        }
        if (PConf.whenResolvers) {
            PConf.whenResolvers.register('manyScreens', function (S, env) {
                return hasScreens(env) && M.screensOf(S, env).length > 1;
            });
            PConf.whenResolvers.register('dailyNoRoom', dailyNoRoom);
            PConf.whenResolvers.register('dailyStackLocked', dailyStackLocked);
            PConf.whenResolvers.register('screenGraphTempLine', graphTempLine);
        }
    }

    var api = {
        CSS: CSS,
        NAMES: NAMES,
        APLITE_LAYOUTS: APLITE_LAYOUTS,
        TOO_TALL: TOO_TALL,
        NOTHING_YET: NOTHING_YET,
        NO_ROOM_FOR_CLOCK: NO_ROOM_FOR_CLOCK,
        NO_GRAPH_ROOM: NO_GRAPH_ROOM,
        TEMPLATE_NOTE: TEMPLATE_NOTE,
        LENGTH_CAP: LENGTH_CAP,
        LENGTH_DESC: LENGTH_DESC,
        lengthNow: lengthNow,
        REORDER_HINT: REORDER_HINT,
        ROWS_HINT: ROWS_HINT,
        hasScreens: hasScreens,
        ensureCustom: ensureCustom,
        applyModes: applyModes,
        editScreens: editScreens,
        writeScreen: writeScreen,
        snapshot: snapshot,
        restore: restore,
        deleteScreen: deleteScreen,
        insertScreen: insertScreen,
        moveScreen: moveScreen,
        renameScreen: renameScreen,
        addChoices: addChoices,
        addPreview: addPreview,
        addChosen: addChosen,
        rollItems: rollItems,
        freeName: freeName,
        contents: contents,
        drawnView: drawnView,
        screenPicture: screenPicture,
        setRadarEnabled: setRadarEnabled,
        radarModeToSave: radarModeToSave,
        screensCard: screensCard,
        editorBody: editorBody,
        radarSourceValue: radarSourceValue,
        radarSourcePicked: radarSourcePicked,
        barRenamed: barRenamed,
        barsCard: barsCard,
        barDialogPicture: barDialogPicture,
        dailyDialogPicture: dailyDialogPicture,
        dailyDaysOptions: dailyDaysOptions,
        dailyPicked: dailyPicked,
        keepDailyBold: keepDailyBold,
        DAILY_SHEET: DAILY_SHEET,
        DAILY_ED: DAILY_ED,
        GRAPH_SHEET: GRAPH_SHEET,
        GRAPH_ED: GRAPH_ED,
        graphSheetSettings: graphSheetSettings,
        graphPicked: graphPicked,
        DAILY_FOR_CAL: DAILY_FOR_CAL,
        batterySaverPauseHint: batterySaverPauseHint
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.ScreensPage = api; }
})();
