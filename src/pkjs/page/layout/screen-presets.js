// src/pkjs/page/layout/screen-presets.js — ES5. The screens Add a screen offers, as cards in groups (the
// owner's five, 2026-11-09, then many more; 2026-11-10: the layout first, then the graph; 11 Dec:
// "the actual main goal is to show most available options and combinations, because the user
// doesnt know all the combinations. important is the mix between different daily summary or the
// different calender sizes and the different graph sizes", docs/adr/0018): Blank, the Watch bar
// and the clock with the rest yours to add (the owner's, 2026-11-10: still the first), then a
// group for each graph: the 24-hour forecast, the 3-day and the 5-day forecast, Rain radar and
// Health, each group a row of cards that scrolls sideways (screens-page.js). Setup's Screens step
// adds its screens from the same lists (page/settings/wizard/wizard-screens.js), and its Layout step
// the Daily summary layouts (dailyListOf). Each kind's `group` is the heading Add a screen lists it
// under.
//
// THE GROUPS: Blank, then a group for each graph, each a row of cards in KINDS' order, but for a
// layout's cards, which go around the group's others by their calendar (CARD_RANK). The owner's
// words that shaped a group or a card stand beside it in KINDS.
//
// THE APP'S PRESETS' SCREENS (the owner's, 12 Dec: "Also make the screens in the presets selectable
// in the layouts selection if they don't already exist there"). Every screen of the app's presets
// (settings/domain/app-presets.js) is a card's: one with the same rows in the same order (the Watch
// bar or not, the calendar, the clock, the bars, the graphs, Daily summary's place, days and
// values) at a forecast length of the same group (hours, 3 days or 5 days), whatever its graph
// draws. Those no card showed have a card each, as the presets show them: Daily summary above the
// clock without the Watch bar, bold, over 24 hours; over the 5-day graph without its icons, bold
// and stacked, then the same with the Health bar in the Watch bar's place, without its icons and
// with them; the Rain radar above the clock under its bar, in the Watch bar's place; the health
// graph over its Health bar. The first four bring Clean's graph, which is the presets' (the rain
// chance's line over its shaded area, Solid bars), with the presets' display values. A bar 4 to 6
// on a preset's screen, which only New status bar makes and no card brings, stands for the card's
// bar in its place: the Rain radar and its bar above the clock with a bar of yours under the clock
// is that card's.
// test/page/layout/app-preset-screens.test.js holds every screen of the app's presets to a card.
//
// A SCREEN'S ROWS (screenOf): the Watch bar, a calendar of none, two or three rows, the clock, the
// graph's bar and the graph filling the rest (listOf; screens.js THE LIST), or Daily summary above
// the clock (in the calendar's seat), over the graph (between the clock and the graph, the Forecast
// bar at the bottom) or under it (dailyListOf). A screen neither makes is its kind's own `rows`,
// copied: Blank's Watch bar and clock; a second graph under the clock and the Forecast bar, two
// rows over the forecast graph (UNDER_SIZE), or above the clock without the Watch bar, three rows
// in the calendar's seat (UPPER_SIZE; screens.js: one row sits there), the Health graph's over its
// bar, or two rows under its bar in the Watch bar's place (UNDER_SIZE), the Rain radar's; Daily
// summary above the clock without the Watch bar; the health graph over its bar; and the 5-day
// screens of Daily summary over the graph with the Health bar in the Watch bar's place
// (healthBarOver). A screen whose rows leave no seat for a calendar has none
// (calendars). A ROUND WATCH (env.round, the Pebble Round 2: docs/adr/0019) has its graph in the
// middle, so a calendar goes under the graph there, and Dense's forecast bar over it (listOf). A
// kind that puts something above the clock, where the circle is too narrow for it, or leaves its
// graph no place in the middle is a rectangular watch's alone (`rect`), and so is Daily summary
// under a 3-day graph: the circle narrows there, so its columns are not the graph's, and the
// weekdays would show twice. The round watch has kinds of its own in their place (needs 'round'):
// Daily summary over the 3-day graph, in the graph's columns, and a second graph under the
// forecast. Dense (the owner's ask,
// 2026-11-10: more status bars at once) is the compact
// calendar with the radar bar right under it and the graph's own bar under the clock (the forecast
// bar under the Rain radar's), on a watch with the rain radar. Every card fits on every watch that
// is offered it (test/page/layout/config-screen-presets.test.js).
//
// WHAT A SCREEN BRINGS. Its rows, and on a watch with graph styles (Pebble Time 2) the graph its
// forecast graph draws, as a template graph (graph-styles.js TEMPLATE GRAPHS: none of your six
// until you edit it, and it goes with the screen): a card that picks its graph next (rolls) one of
// yours or a template's at the length picked (screens-page.js: your graphs, then the templates,
// wizard-forecast.js LOOKS, the Graphs tab's); a card of the 3-day and 5-day groups, and Daily
// summary above the clock, its own (CARD GRAPHS). The bars it shows are yours: adding a screen
// changes no bar's slots (a bar shown for the first time takes its default slots, as every screen
// edit does), and the Watch bar stays as it is. A watch with one graph keeps that graph on every
// screen, so a screen there brings its rows alone. A Rain radar card also hangs the radar's bars
// from the top (`sets`: Bars from Top, the owner's, 11 Dec: "The rain radar bars should be drawn
// top to bottom"), which is one setting for every screen that shows the radar (setsOf).
//
// CARD GRAPHS (the owner's, 11 Dec). A card's own graph is its template (`look`: Clean or
// Stripes) at its length (`len`: 24 hours, 3 or 5 days), with the kind's changes over it (`over`:
// Stripes without clouds draws the rain chance alone as its stripe; Stripes with its rain bars from
// the bottom stands them on the graph's bottom), its rain bars Multicolor where the rain chance
// draws as a stripe and Solid elsewhere ("it should only be multi color when the precipitation
// percentage is in a top or bottom stripe, so it doesnt clash with the color there. otherwise solid
// is okay"), and its display values (`display`): Grid lines on, their values on both sides, and
// High and low On graph on a 3-day graph, Off on the others (the owner's 3-day cards under the
// graph and 5-day cards over it set them so; the group's other cards take its values); a card made
// for a screen of the app's presets shows it as its preset does (above the clock: Grid lines
// without their values, High and low On graph; THE APP'S PRESETS' SCREENS). They are written
// through one place, writeDisplay, onto the screen's forecast graph row: the screen holds how it
// shows its graph (graph-display.js, docs/adr/0017), the graph its lines and colors. Daily
// summary's Bold values is on with 3 days and off with 5 (the owner's 3-day and 5-day cards), its
// Weather icons and Weekdays on and its Stack high and low off, but where a card turns one off or
// on (`summary`: Weekdays off, a 3-day card's Bold values off, or as an app's preset has them).
// Right over or under its days graph with its Weekdays off, the graph keeps its ticks alone too
// (docs/adr/0015), so such a card names no day.
//
// WHAT A SCREEN SHOWS. A card shows its screen with your graph, or its own (CARD GRAPHS), its name
// over its template's, with what sets it apart from the card of that template beside it (cardSub:
// "Clean, no weekdays"); the screen picked shows the graph picked, with the legend of what its
// graphs draw (page/layout/screen-legend.js, read off the picture's settings); a card's picture
// shows its calendar, which Dense names to a screen reader too (cardSaid), and what it sets for
// every screen (setsOf: a Rain radar card's radar draws its bars from the top).
//
// WHICH ONES A WATCH GETS. Only the ones it can draw (offered): Blank and the forecast screen on
// every watch, Dense and the Rain radar group on one with the rain radar, the Health group on one
// with health, the cards with a graph of their own (the 3-day and 5-day groups, Daily summary above
// the clock) on a known Pebble Time 2 alone (fail closed: an unknown watch may draw no Daily summary,
// screens.js capable), and the 5-day ones with the Health bar only where the watch has health too;
// the templates on a watch with graph styles (templates). aplite has no screens.
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings-page
// webview (scripts/build-config-page.js' APP_FILES, after screens.js and ahead of the modules that
// bind window.ScreenPresets while their bodies run: screens-page.js and wizard-screens.js), which
// has no require(). At load it reads the screens model (screens.js), ahead of it; the graph modules
// it reads for a card's graph (line-style.js, forecast-axis.js) and the looks (wizard-forecast.js)
// load after it, so it reads them when asked.
(function () {
    var node = typeof require !== 'undefined';
    // The rows' names (screens.js blockName).
    var M = node ? require('../../layout/domain/screens.js') : window.Screens;
    // The env facts a card with a graph of its own needs (config-ui/lib/platform.js computeEnv):
    // graph styles for its template graph and Daily summary, a Forecast length for its days.
    var OWN_GRAPH = ['graphStyles', 'forecastSpan'];
    // Its display values (CARD GRAPHS): Grid lines on, their values on both sides, High and low Off
    // (GRID) or On graph (GRID_HIGH_LOW, on a 3-day graph).
    var GRID = { gridLines: true, gridValues: 'both', highLow: 'off' };
    var GRID_HIGH_LOW = { gridLines: true, gridValues: 'both', highLow: 'graph' };
    // Stripes without the clouds' stripe: the rain chance alone along the top.
    var NO_CLOUDS = { secondaryLine: 'precip_prob', secondaryLineStyle: 'stripeTop', thirdLine: 'off' };
    // Stripes with its rain bars from the bottom: Multicolor still, the rain chance being a stripe
    // (cardGraph).
    var BARS_FROM_BOTTOM = { rainBarFrom: 'bottom' };
    // Daily summary with its Weekdays off, or its Bold values off: over its days' values (dailyListOf).
    var NO_WEEKDAYS = { wd: false };
    var NO_BOLD = { bold: false };
    // Daily summary as the app's presets show it over a 5-day graph (THE APP'S PRESETS' SCREENS): its
    // Weather icons off and its Bold values and Stack high and low on (healthBarOver turns the icons on).
    var NO_ICONS_STACKED = { icons: false, bold: true, stack: true };
    // The display of the app's presets' 24-hour screen with Daily summary above the clock: Grid
    // lines on without their values, High and low On graph.
    var GRID_NO_VALUES = { gridLines: true, gridValues: 'off', highLow: 'graph' };
    // What a Rain radar card sets for every screen (setsOf): the radar's bars from the top (the
    // owner's, 11 Dec: "The rain radar bars should be drawn top to bottom"; draw-from.js radarBarFrom).
    var RADAR_FROM_TOP = { radarBarFrom: 'top' };
    // A screen with nothing but the Watch bar and the clock: Blank.
    var BLANK = [{ k: 'strip' }, { k: 'clock' }];
    // A second graph's rows, the forecast filling the rest under the clock on every watch (the fit
    // test): three at the top, in the calendar's seat; two under a bar, the Forecast bar under the
    // clock or its own in the Watch bar's place.
    var UPPER_SIZE = '3';
    var UNDER_SIZE = '2';
    // Each graph's bar, the row over it.
    var BAR_OF = { fc: 'fcbar', health: 'healthbar', radar: 'radarbar' };
    // Daily summary's places, as their cards are named.
    var ABOVE = 'Daily summary above the clock';
    var OVER = 'Daily summary over the graph';
    var UNDER = 'Daily summary under the graph';
    // The 3-day and 5-day groups' cards bring their own graph (CARD GRAPHS): Clean at the group's
    // length, its high and low On graph at 3 days and Off at 5, and Daily summary under a 3-day graph
    // and over a 5-day one (near), over both on a round watch (A SCREEN'S ROWS). Each card names what
    // it changes. A Classic card would draw as the Clean one beside it (Solid bars, the high and low
    // set by the card), so there is none.
    var DAYS3 = { graph: 'fc', needs: OWN_GRAPH, group: 'days3', look: 'clean', len: '72', display: GRID_HIGH_LOW };
    var DAYS5 = { graph: 'fc', needs: OWN_GRAPH, group: 'days5', look: 'clean', len: '120', display: GRID };
    var UNDER3 = like(DAYS3, { name: UNDER, daily: 'under', days: '3', rect: true });
    var OVER3 = like(DAYS3, { name: OVER, daily: 'over', days: '3', needs: OWN_GRAPH.concat(['round']) });
    var OVER5 = like(DAYS5, { name: OVER, daily: 'over', days: '5' });
    // OVER5's screens of the app's presets with the Health bar at the top, in rows of their own
    // (healthBarOver).
    var OVER5_HEALTH_BAR = like(DAYS5, { name: OVER, needs: OWN_GRAPH.concat(['health']), rect: true,
        note: 'Health bar at the top' });
    // In the order Add a screen lists them, but for a layout's cards, which go around the others of
    // their group by their calendar (cards, CARD_RANK). `graph` is the graph the screen shows (screens.js
    // kinds; none on Blank), the forecast graph on a screen of two graphs; `daily` Daily summary's place
    // (dailyListOf) with its `days` and the values the card sets over its days' (`summary`); `needs`
    // names the env facts (config-ui/lib/platform.js computeEnv) the watch must have, `rect` that a round
    // watch has no room for it (A SCREEN'S ROWS); `group` the heading it is listed under (GROUPS). `layouts`: its cards are its layouts, one per calendar (cards; all of
    // them, or its `cals`), named after it (cardName); another kind's calendar is picked after its card,
    // which shows none, or each of its `cardCals` (one card each, named after it too: Health's and Rain
    // radar's). `rows` are the screen's rows as they are, for a screen neither listOf nor dailyListOf
    // makes (A SCREEN'S ROWS). A card with a `look` brings its own graph (CARD GRAPHS) at `len`, with
    // `over` and `display`, named `sub`, or after its template and its `note`, under its name
    // (cardSub); the others pick the graph next (rolls). `sets` is what the card sets for every
    // screen (setsOf).
    var KINDS = [
        { id: 'blank', name: 'Blank', graph: '', rows: BLANK, needs: [], group: 'start' },
        { id: 'forecast', name: 'Forecast', graph: 'fc', needs: [], group: 'day', layouts: true },
        { id: 'dayTop', name: ABOVE, graph: 'fc', daily: 'top', days: '5', needs: ['graphStyles'], rect: true, group: 'day',
            look: 'clean', len: '24', display: GRID },
        // A screen of the app's presets (THE APP'S PRESETS' SCREENS): Daily summary above the clock, its Bold values
        // and Stack high and low on, without the Watch bar.
        { id: 'dayTopNoStrip', name: ABOVE, graph: 'fc', needs: ['graphStyles'], rect: true, group: 'day', look: 'clean',
            note: 'bold values, no Watch bar', len: '24', display: GRID_NO_VALUES,
            rows: [{ k: 'daily', days: '5', icons: true, wd: true, bold: true, stack: true }, { k: 'clock' }, { k: 'fcbar' },
                { k: 'fc', size: 'fill' }] },
        like(UNDER3, { id: 'days3Under' }),
        like(UNDER3, { id: 'days3UnderStripes', look: 'stripes' }),
        // The owner's, 11 Dec: "the stripe template should add another layout where the bars come from the bottom".
        like(UNDER3, { id: 'days3UnderStripesBottom', look: 'stripes', over: BARS_FROM_BOTTOM,
            note: 'bars from the bottom' }),
        // Clean with its Weekdays off, then its Bold values (the owner's, 11 Dec: "the daily summary should also
        // show options where the weekdays are disabled and where the bold values are disabled").
        like(UNDER3, { id: 'days3UnderNoWeekdays', summary: NO_WEEKDAYS, note: 'no weekdays' }),
        like(UNDER3, { id: 'days3UnderNoBold', summary: NO_BOLD, note: 'no bold values' }),
        // A round watch's, one for each of the five.
        like(OVER3, { id: 'days3Over' }),
        like(OVER3, { id: 'days3OverStripes', look: 'stripes' }),
        like(OVER3, { id: 'days3OverStripesBottom', look: 'stripes', over: BARS_FROM_BOTTOM,
            note: 'bars from the bottom' }),
        like(OVER3, { id: 'days3OverNoWeekdays', summary: NO_WEEKDAYS, note: 'no weekdays' }),
        like(OVER3, { id: 'days3OverNoBold', summary: NO_BOLD, note: 'no bold values' }),
        like(DAYS3, { id: 'days3Top', name: ABOVE, daily: 'top', days: '3', rect: true }),
        like(DAYS3, { id: 'days3Cal', name: '3-day forecast', layouts: true, cals: ['2', '3'] }),
        like(OVER5, { id: 'days5Over' }),
        // The owner's, 11 Dec: "this daily summary should be without weekdays enabled...just so we have more variety".
        like(OVER5, { id: 'days5OverStripes', look: 'stripes', summary: NO_WEEKDAYS, note: 'no weekdays' }),
        like(OVER5, { id: 'days5OverStripesBottom', look: 'stripes', over: BARS_FROM_BOTTOM,
            note: 'bars from the bottom' }),
        // Without the clouds' stripe (the owner's, 11 Dec: "they're pretty dominant").
        like(OVER5, { id: 'days5OverRain', look: 'stripes', over: NO_CLOUDS, sub: 'Stripes without clouds' }),
        like(OVER5, { id: 'days5OverNoWeekdays', summary: NO_WEEKDAYS, note: 'no weekdays' }),
        // Three screens of the app's presets (THE APP'S PRESETS' SCREENS), the second and third with the Health bar in
        // the Watch bar's place, the third with the Weather icons.
        like(OVER5, { id: 'days5OverStacked', summary: NO_ICONS_STACKED, note: 'no icons, stacked bold values' }),
        like(OVER5_HEALTH_BAR, { id: 'days5OverHealthBar', rows: healthBarOver(false) }),
        like(OVER5_HEALTH_BAR, { id: 'days5OverHealthBarIcons', note: 'Health bar at the top, weather icons',
            rows: healthBarOver(true) }),
        like(DAYS5, { id: 'days5Top', name: ABOVE, daily: 'top', days: '5', rect: true }),
        like(DAYS5, { id: 'days5Cal', name: '5-day forecast', layouts: true, cals: ['2', '3'] }),
        // The Rain radar row as the Health one (the owner's, 11 Dec: "i want a compact calendar rain
        // radar version similar to the health and calendar as well"): the radar alone on the compact
        // calendar, then on none, then above the clock, then under it.
        { id: 'radar', name: 'Rain radar', graph: 'radar', needs: ['radar'], group: 'radar', cardCals: ['2', ''],
            sets: RADAR_FROM_TOP },
        { id: 'radarfc', name: 'Rain radar above the clock', graph: 'fc', needs: ['radar'], rect: true, group: 'radar',
            sets: RADAR_FROM_TOP,
            rows: [{ k: 'radar', size: UPPER_SIZE }, { k: 'clock' }, { k: 'fcbar' }, { k: 'fc', size: 'fill' }] },
        { id: 'radarUnder', name: 'Rain radar under the clock', graph: 'fc', needs: ['radar'], rect: true, group: 'radar',
            sets: RADAR_FROM_TOP,
            rows: [{ k: 'strip' }, { k: 'clock' }, { k: 'fcbar' }, { k: 'radar', size: UNDER_SIZE }, { k: 'fc', size: 'fill' }] },
        // A round watch's two graphs: the forecast in the middle, the radar under it.
        { id: 'fcradar', name: 'Rain radar under the forecast', graph: 'fc', needs: ['radar', 'round'], group: 'radar',
            sets: RADAR_FROM_TOP,
            rows: [{ k: 'strip' }, { k: 'clock' }, { k: 'fcbar' }, { k: 'fc', size: 'fill' }, { k: 'radar', size: UNDER_SIZE }] },
        // A screen of the app's presets (THE APP'S PRESETS' SCREENS): the radar above the clock, two rows under its bar
        // in the Watch bar's place.
        { id: 'radarfcBar', name: 'Rain radar and its bar above the clock', graph: 'fc', needs: ['radar'], rect: true,
            group: 'radar', sets: RADAR_FROM_TOP,
            rows: [{ k: 'radarbar' }, { k: 'radar', size: UNDER_SIZE }, { k: 'clock' }, { k: 'fcbar' }, { k: 'fc', size: 'fill' }] },
        // In the owner's order (11 Dec: "the layout for health should show first: a compact calender layout, where
        // instead of the forecast graph the health graph is shown.. then the no calender view with health, then
        // health graph above the clock WITHOUT watch bar and the forecast graph below the clock"), then a screen of
        // the app's presets (THE APP'S PRESETS' SCREENS).
        { id: 'health', name: 'Health', graph: 'health', needs: ['health'], group: 'health', cardCals: ['2', ''] },
        // With its bar between it and the clock (the owner's, 11 Dec: "health graph above the clock should also show
        // the health bar between health graph and clock").
        { id: 'healthfc', name: 'Health graph above the clock', graph: 'fc', needs: ['health'], rect: true, group: 'health',
            rows: [{ k: 'health', size: UPPER_SIZE }, { k: 'healthbar' }, { k: 'clock' }, { k: 'fcbar' },
                { k: 'fc', size: 'fill' }] },
        { id: 'healthUnder', name: 'Health graph under the clock', graph: 'fc', needs: ['health'], rect: true, group: 'health',
            rows: [{ k: 'strip' }, { k: 'clock' }, { k: 'fcbar' }, { k: 'health', size: UNDER_SIZE }, { k: 'fc', size: 'fill' }] },
        // A round watch's, as the radar's.
        { id: 'fchealth', name: 'Health graph under the forecast', graph: 'fc', needs: ['health', 'round'], group: 'health',
            rows: [{ k: 'strip' }, { k: 'clock' }, { k: 'fcbar' }, { k: 'fc', size: 'fill' }, { k: 'health', size: UNDER_SIZE }] },
        { id: 'healthBarUnder', name: 'Health bar under the graph', graph: 'health', needs: ['health'], group: 'health',
            rows: [{ k: 'strip' }, { k: 'clock' }, { k: 'health', size: 'fill' }, { k: 'healthbar' }] }
    ];
    // Add a screen's headings, in order, each over the cards of its group: Blank under none, then
    // the graphs' (THE GROUPS).
    var GROUPS = [{ id: 'start', name: '' }, { id: 'day', name: '24-hour forecast' }, { id: 'days3', name: '3-day forecast' },
        { id: 'days5', name: '5-day forecast' }, { id: 'radar', name: 'Rain radar' }, { id: 'health', name: 'Health' }];
    // Where Daily summary goes beside a days graph (near): under a 3-day one, over a 5-day one (the
    // owner's cards, 11 Dec), and setup's Daily summary layout with it.
    var NEAR = { '3': 'under', '5': 'over' };
    // A screen's calendars: [name, rows] ('' for none, DENSE for the compact one with the radar bar
    // under it): the forecast screen's cards, by their names (LAYOUT_NAME, Dense's said in full to a
    // screen reader: cardSaid), placed in their group by CARD_RANK; Health's and Rain radar's
    // Calendar choice, in this order, by the first.
    var DENSE = 'dense';
    var CALENDARS = [['None', ''], ['Compact', '2'], ['Full', '3'], ['Dense', DENSE]];
    // Where a layout's card goes in its group, by its calendar (the owner's, 11 Dec: "no calendar
    // options should come last... first compact and then daily summary in the columns layouts"):
    // the compact calendar's before the group's other cards (OTHERS: Daily summary's, in KINDS'
    // order), the full calendar's, Dense's and No calendar's after them.
    var CARD_RANK = { '2': 0, '3': 2, dense: 3, '': 4 };
    var OTHERS = 1;
    var LAYOUT_NAME = { '': 'No calendar', '2': 'Compact calendar', '3': 'Full calendar', dense: 'Dense' };
    // The rain bars' colours (resolve-ink.js): Multicolor, and Solid.
    var MULTICOLOR = 'multicolor';
    var SOLID = 'white';

    /**
     * Whether a watch can draw a kind: it has every fact the kind needs, and the room for a `rect`
     * one. An unknown watch (no env) is capable, as the page reads one everywhere, of all but a card
     * with a graph of its own (a `look`), which only a known Pebble Time 2 or Round 2 draws, and a
     * round watch's own.
     * @param {Object} kind A KINDS entry.
     * @param {?Object} env Platform env.
     * @returns {boolean}
     */
    function drawable(kind, env) {
        if (!env) { return !kind.look && kind.needs.indexOf('round') === -1; }
        if (kind.rect && env.round) { return false; }
        return kind.needs.every(function (fact) { return Boolean(env[fact]); });
    }

    /**
     * The kinds this watch can draw, in Add a screen's order.
     * @param {?Object} env Platform env.
     * @returns {Array<Object>}
     */
    function offered(env) {
        return KINDS.filter(function (kind) { return drawable(kind, env); });
    }

    /**
     * A kind like another (a group's base in KINDS), with its own fields over it.
     * @param {Object} base The fields it shares.
     * @param {Object} own Its own.
     * @returns {Object} a new KINDS entry
     */
    function like(base, own) {
        return Object.assign({}, base, own);
    }

    /**
     * A kind by its id.
     * @param {string} id A kind's id.
     * @returns {?Object}
     */
    function byId(id) {
        for (var i = 0; i < KINDS.length; i += 1) { if (KINDS[i].id === id) { return KINDS[i]; } }
        return null;
    }

    /**
     * A screen's rows (A SCREEN'S ROWS above).
     * @param {string} graph The graph it shows: 'fc' | 'health' | 'radar'.
     * @param {string} cal Its calendar's rows: '' (none), '2' or '3', or DENSE.
     * @param {?Object} [env] Platform env: a round watch's calendar goes under the graph.
     * @returns {Array<Object>} a new list
     */
    function listOf(graph, cal, env) {
        var list = [{ k: 'strip' }], bar = BAR_OF[graph], fill = { k: graph, size: 'fill' };
        if (env && env.round) {
            // Dense: the radar bar over the graph, the graph's own under it (view-cycle.js roundWalk's
            // automatic order, which the presets draw too).
            var under = cal === DENSE ? { k: graph === 'radar' ? BAR_OF.fc : bar } : null;
            list.push({ k: 'clock' }, { k: under ? BAR_OF.radar : bar }, fill);
            if (under) { list.push(under); }
            if (cal) { list.push({ k: 'cal', rows: cal === DENSE ? '2' : cal }); }
            return M.forWatch(list, env);
        }
        if (cal === DENSE) {
            // The radar bar under the compact calendar, the graph's own under the clock: the
            // forecast bar under the Rain radar's, whose bar is up top.
            list.push({ k: 'cal', rows: '2' }, { k: BAR_OF.radar });
            if (graph === 'radar') { bar = BAR_OF.fc; }
        } else if (cal) {
            list.push({ k: 'cal', rows: cal });
        }
        return list.concat([{ k: 'clock' }, { k: bar }, fill]);
    }

    /**
     * A forecast screen with Daily summary (A SCREEN'S ROWS): above the clock ('top', in the
     * calendar's seat), over the graph ('over': between the clock and the graph, the Forecast bar
     * at the bottom) or under it ('under'), its Bold values on with 3 days and off with 5, its
     * Weather icons and Weekdays on and its Stack high and low off, but for the values a card
     * sets (CARD GRAPHS).
     * @param {string} place 'top' | 'over' | 'under'.
     * @param {string} days Its days: '3' | '5'.
     * @param {{icons: boolean, wd: boolean, bold: boolean, stack: boolean}} [own] Its Weather icons,
     *   Weekdays, Bold values or Stack high and low, over its days' (a KINDS `summary`).
     * @param {?Object} [env] Platform env: the rows are the same, the list a round watch's.
     * @returns {Array<Object>} a new list
     */
    function dailyListOf(place, days, own, env) {
        var daily = Object.assign({ k: 'daily', days: days === '3' ? '3' : '5', icons: true, wd: true, bold: days === '3',
            stack: false }, own || {});
        var fc = { k: 'fc', size: 'fill' };
        return M.forWatch(place === 'top' ? [{ k: 'strip' }, daily, { k: 'clock' }, { k: BAR_OF.fc }, fc]
            : place === 'over' ? [{ k: 'strip' }, { k: 'clock' }, daily, fc, { k: BAR_OF.fc }]
            : [{ k: 'strip' }, { k: 'clock' }, { k: BAR_OF.fc }, fc, daily], env);
    }

    /**
     * Where Daily summary goes beside a days graph on this watch (NEAR): over it on a round one,
     * where it has the graph's columns (A SCREEN'S ROWS).
     * @param {string} days The graph's days: '3' | '5'.
     * @param {?Object} [env] Platform env.
     * @returns {string} 'over' | 'under' (dailyListOf's `place`)
     */
    function near(days, env) {
        return env && env.round ? 'over' : NEAR[days];
    }

    /**
     * A 5-day screen of the app's presets (THE APP'S PRESETS' SCREENS): Daily summary over the graph
     * with its Bold values and Stack high and low on (dailyListOf), the Health bar in the Watch bar's
     * place.
     * @param {boolean} icons Its Weather icons.
     * @returns {Array<Object>} a new list
     */
    function healthBarOver(icons) {
        var rows = dailyListOf('over', '5', like(NO_ICONS_STACKED, { icons: icons }));
        rows[0] = { k: BAR_OF.health };
        return rows;
    }

    /**
     * A kind's screen with a calendar (A SCREEN'S ROWS): a copy of its own rows where it has them
     * (Blank's and the screens of two graphs among them: no calendar then), else Daily summary's
     * where it has one, else its graph on the calendar.
     * @param {Object} kind A KINDS entry.
     * @param {string} cal Its calendar's rows: '' | '2' | '3' | DENSE.
     * @param {?Object} [env] Platform env (listOf).
     * @returns {Array<Object>} a new list
     */
    function screenOf(kind, cal, env) {
        return kind.rows ? M.forWatch(M.copy(kind.rows), env)
            : kind.daily ? dailyListOf(kind.daily, kind.days, kind.summary, env) : listOf(kind.graph, cal, env);
    }

    /**
     * The calendars a kind can have: every one, Dense only on a watch with the rain radar (an
     * unknown one too), a kind's `cals` alone where it names them; none where its screen leaves no
     * seat for one, as its rows say when one is asked for (Blank, a screen of two graphs or with
     * Daily summary, a kind's own rows: the seat or the room is taken).
     * @param {Object} kind A KINDS entry.
     * @param {?Object} [env] Platform env.
     * @returns {Array<Array<string>>} [name, rows] pairs
     */
    function calendars(kind, env) {
        if (M.idxOf(screenOf(kind, '2'), 'cal') === -1) { return []; }
        if (kind.cals) { return CALENDARS.filter(function (c) { return kind.cals.indexOf(c[1]) !== -1; }); }
        return !env || env.radar ? CALENDARS : CALENDARS.filter(function (c) { return c[1] !== DENSE; });
    }

    /**
     * The calendars a kind's cards show, a card each: a layout's every one it can have, a kind's
     * `cardCals` in their order (Health's and Rain radar's: the compact calendar, then none), the others' none
     * (their calendar is picked after the card, from None).
     * @param {Object} kind A KINDS entry.
     * @param {?Object} env Platform env.
     * @returns {Array<string>} '' | '2' | '3' | DENSE
     */
    function cardCalendars(kind, env) {
        var can = calendars(kind, env).map(function (c) { return c[1]; });
        if (kind.layouts) { return can; }
        return kind.cardCals ? kind.cardCals.filter(function (cal) { return can.indexOf(cal) !== -1; }) : [''];
    }

    /**
     * Add a screen's cards on this watch, in its order: each kind it can draw (offered), a kind
     * with `layouts` once per calendar it can have (the owner's, 2026-11-10: the layout first, its
     * graph after it), Health's and Rain radar's alone on each of their `cardCals`, the others once
     * (their calendar is picked after them too); in each group the compact calendar's layout first and
     * the full calendar's, Dense's and No calendar's last (CARD_RANK), the others in KINDS' order
     * between them (Health's and Rain radar's in the owner's). Sorted on the group, the rank and the place before, so
     * an old WebView's unstable sort keeps the order too.
     * @param {?Object} env Platform env.
     * @returns {Array<{kind: Object, cal: string}>} cal: '' | '2' | '3' | DENSE
     */
    function cards(env) {
        var out = [], groups = GROUPS.map(function (grp) { return grp.id; });
        offered(env).forEach(function (kind) {
            cardCalendars(kind, env).forEach(function (cal) {
                out.push({ kind: kind, cal: cal, group: groups.indexOf(kind.group),
                    rank: kind.layouts ? CARD_RANK[cal] : OTHERS, at: out.length });
            });
        });
        out.sort(function (a, b) { return a.group - b.group || a.rank - b.rank || a.at - b.at; });
        return out.map(function (c) { return { kind: c.kind, cal: c.cal }; });
    }

    /**
     * A card's name: a layout's by its calendar ("Compact calendar", "Dense"), as are the health
     * graph's and the radar's alone (`cardCals`: "No calendar" under the Health heading), the others'
     * their own.
     * @param {Object} kind A KINDS entry.
     * @param {string} cal Its calendar's rows: '' | '2' | '3' | DENSE.
     * @returns {string}
     */
    function cardName(kind, cal) {
        return kind.layouts || kind.cardCals ? LAYOUT_NAME[cal] || LAYOUT_NAME[''] : kind.name;
    }

    /**
     * The line under a card's name: the graph it brings (CARD GRAPHS), by its `sub` or its
     * template's name ("Clean"), then what sets the card apart from the one of that template beside
     * it, its `note` ("Clean, no weekdays"); '' for a card that picks its graph next, or none.
     * @param {Object} kind A KINDS entry.
     * @returns {string}
     */
    function cardSub(kind) {
        if (kind.sub || !kind.look) { return kind.sub || ''; }
        var look = looks().lookOf(kind.look);
        return look ? look.label + (kind.note ? ', ' + kind.note : '') : '';
    }

    /**
     * What a screen reader hears after a card's name, which leaves it out: Dense's calendar, the
     * compact one with the radar bar; '' for every other card.
     * @param {Object} kind A KINDS entry.
     * @param {string} cal Its calendar's rows: '' | '2' | '3' | DENSE.
     * @returns {string}
     */
    function cardSaid(kind, cal) {
        return kind.layouts && cal === DENSE ? 'compact calendar and radar bar' : '';
    }

    /**
     * Whether a kind's screen shows the rain radar, its graph among the screen's rows or, Dense, its
     * bar (adding it turns the radar on).
     * @param {Object} kind A KINDS entry.
     * @param {string} [cal] Its calendar: DENSE shows the radar bar, on a kind that can have it.
     * @returns {boolean}
     */
    function showsRadar(kind, cal) {
        return M.idxOf(screenOf(kind, ''), 'radar') !== -1
            || (cal === DENSE && calendars(kind).some(function (c) { return c[1] === DENSE; }));
    }

    /**
     * What a card sets for every screen (WHAT A SCREEN BRINGS): a Rain radar card's radar bars from
     * the top, the radar being one graph for all of them; nothing for the others.
     * @param {Object} kind A KINDS entry.
     * @returns {Object<string, *>} settings key -> value, a new object
     */
    function setsOf(kind) {
        return Object.assign({}, kind.sets || {});
    }

    /**
     * The settings a card would change for every screen (setsOf): those it sets to a value other
     * than yours.
     * @param {Object} kind A KINDS entry.
     * @param {Object} S Settings.
     * @returns {Array<string>} their keys
     */
    function changesOf(kind, S) {
        var sets = setsOf(kind);
        return Object.keys(sets).filter(function (key) { return (S || {})[key] !== sets[key]; });
    }

    /**
     * Whether a kind's screen picks its forecast graph after its card (the roll: one of yours or a
     * template), where it has one and brings none of its own (CARD GRAPHS).
     * @param {Object} kind A KINDS entry.
     * @returns {boolean}
     */
    function rolls(kind) {
        return kind.graph === 'fc' && !kind.look;
    }

    /**
     * A screen's calendar: its rows, '' without one.
     * @param {?Array<Object>} list A screen.
     * @returns {string} '' | '2' | '3'
     */
    function calOf(list) {
        var c = M.idxOf(list || [], 'cal');
        return c < 0 ? '' : (list[c].rows === '3' ? '3' : '2');
    }

    /**
     * A screen's rows by kind and size: its calendar left out, or kept (its rows then).
     * @param {Array<Object>} l A screen.
     * @param {boolean} [cal] Keep the calendar.
     * @returns {string}
     */
    function bare(l, cal) {
        return l.filter(function (x) { return cal || x.k !== 'cal'; })
            .map(function (x) { return x.k + ':' + (x.size || x.rows || ''); }).join('|');
    }

    /**
     * The graph a screen of these kinds shows, read off its rows (its calendar and its graph's
     * style aside): '' for a screen of the user's own.
     * @param {?Array<Object>} list A screen.
     * @returns {string} 'fc' | 'health' | 'radar' | ''
     */
    function graphOf(list) {
        var seen = bare(list || []);
        for (var graph in BAR_OF) {
            if (Object.prototype.hasOwnProperty.call(BAR_OF, graph) && bare(listOf(graph, '')) === seen) { return graph; }
        }
        return '';
    }

    /**
     * Daily summary's place on a screen of dailyListOf, read off its rows (its days, its graph and
     * Daily summary's look aside): '' for any other screen.
     * @param {?Array<Object>} list A screen.
     * @returns {string} 'top' | 'over' | 'under' | ''
     */
    function placeOf(list) {
        var seen = bare(list || [], true), places = ['top', 'over', 'under'];
        for (var i = 0; i < places.length; i += 1) {
            if (bare(dailyListOf(places[i], '5'), true) === seen) { return places[i]; }
        }
        return '';
    }

    /**
     * The setup's looks, the templates a forecast screen's graph can be (page/settings/wizard/wizard-forecast.js
     * LOOKS, their one definition), read when asked: they load after this file in the page.
     * @returns {Object}
     */
    function looks() {
        return node ? require('../settings/wizard/wizard-forecast.js') : window.WizardForecast;
    }

    /**
     * The forecast lines' readings (forecast-graphs/domain/line-style.js), read when asked: it
     * loads after this file in the page.
     * @returns {Object}
     */
    function lineStyle() {
        return node ? require('../../forecast-graphs/domain/line-style.js') : window.LineStyle;
    }

    /**
     * A screen's graph display (forecast-graphs/domain/graph-display.js), read when asked: it loads
     * after this file in the page.
     * @returns {Object}
     */
    function graphDisplay() {
        return node ? require('../../forecast-graphs/domain/graph-display.js') : window.GraphDisplay;
    }

    /**
     * Whether a graph draws the rain chance as a stripe, along the top or the bottom: the line that
     * draws it (line-style.js effectiveLineMetric) in a stripe's style.
     * @param {Object} values A graph's settings.
     * @returns {boolean}
     */
    function rainInStripe(values) {
        var LS = lineStyle();
        return LS.FORECAST_LINES.some(function (line) {
            return LS.effectiveLineMetric(values, line.key) === 'precip_prob' && LS.isStripeStyle(values, line.styleKey);
        });
    }

    /**
     * A card's display values (CARD GRAPHS): Grid lines, Grid line values and High and low, every
     * card's through this one place, onto the screen's forecast graph row as its own (graph-display.js
     * onBlock, docs/adr/0017); Day / night shading stays as the row has it, else as the graph draws it.
     * The graph's values are left as they are. Mutates fc.
     * @param {Object} values The template graph's values.
     * @param {Object} fc The screen's forecast graph row (screens.js 'fc').
     * @param {{gridLines: boolean, gridValues: string, highLow: string}} display The card's.
     * @returns {void}
     */
    function writeDisplay(values, fc, display) {
        var GD = graphDisplay();
        var own = Object.assign({}, GD.ofValues(values) || {}, GD.ofBlock(fc) || {});
        own.gridLines = display.gridLines;
        own.gridValues = display.gridValues;
        own.forecastAxisNumbers = display.highLow;
        GD.onBlock(fc, own);
    }

    /**
     * The graph a card brings (CARD GRAPHS), from its template's values at its length
     * (graph-styles-page.js templateGraph): the kind's changes over them (`over`), the rain bars
     * Multicolor where the rain chance draws as a stripe and Solid elsewhere, and its display
     * values onto the screen's row (writeDisplay). A kind without a `look` leaves them as they are.
     * Mutates values and fc.
     * @param {Object} kind A KINDS entry.
     * @param {Object} values The template graph's values.
     * @param {Object} fc The screen's forecast graph row.
     * @returns {Object} values
     */
    function cardGraph(kind, values, fc) {
        if (!kind.look) { return values; }
        Object.assign(values, kind.over || {});
        values.rainBarColor = rainInStripe(values) ? MULTICOLOR : SOLID;
        writeDisplay(values, fc, kind.display);
        return values;
    }

    /**
     * The templates a screen's forecast graph can draw on this watch, in the New graph sheet's
     * order (wizard-forecast.js templates): every one on a watch with graph styles (an unknown
     * watch has them) but Days where the watch draws no days graph, none elsewhere, where every
     * screen keeps your graph.
     * @param {?Object} env Platform env.
     * @returns {Array<Object>} LOOKS entries
     */
    function templates(env) {
        return !env || env.graphStyles ? looks().templates(env) : [];
    }

    /**
     * A template by its id, where this watch can draw it (templates).
     * @param {string} id A template's id.
     * @param {?Object} env Platform env.
     * @returns {?Object} its LOOKS entry
     */
    function template(id, env) {
        return templates(env).filter(function (look) { return look.id === id; })[0] || null;
    }

    /**
     * A template's lengths as Add a screen's Forecast length names them (wizard-forecast.js
     * lookSpanOptions: the long span by the hours it shows), where this watch can draw it and has
     * a Forecast length; none elsewhere.
     * @param {string} id A template's id.
     * @param {?Object} env Platform env.
     * @param {?Object} S The user's settings (the weather service).
     * @param {number} [w] The graph's columns on a round watch (watch-layout.js graphWidth).
     * @returns {Array<Array<string>>} [label, value] pairs
     */
    function spanOptions(id, env, S, w) {
        return template(id, env) ? looks().lookSpanOptions(id, env, S, w) : [];
    }

    var api = {
        KINDS: KINDS,
        GROUPS: GROUPS,
        CALENDARS: CALENDARS,
        DENSE: DENSE,
        BLANK: BLANK,
        near: near,
        drawable: drawable,
        offered: offered,
        byId: byId,
        listOf: listOf,
        dailyListOf: dailyListOf,
        screenOf: screenOf,
        calendars: calendars,
        cards: cards,
        cardName: cardName,
        cardSub: cardSub,
        cardSaid: cardSaid,
        showsRadar: showsRadar,
        setsOf: setsOf,
        changesOf: changesOf,
        rolls: rolls,
        calOf: calOf,
        graphOf: graphOf,
        placeOf: placeOf,
        writeDisplay: writeDisplay,
        cardGraph: cardGraph,
        templates: templates,
        template: template,
        spanOptions: spanOptions
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/forecast-axis.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.ScreenPresets = api;
    }
})();
