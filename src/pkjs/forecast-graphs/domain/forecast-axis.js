// src/pkjs/forecast-graphs/domain/forecast-axis.js — ES5. The forecast graph's axis options (emery only;
// High and low, its scale, and the grid lines: each screen's forecast graph sheet in the screen
// editor since docs/adr/0017, the scale one setting for every screen): THE
// one reading of those settings, for the wire (clay-payload.js graphOptionsWord, the graph style
// record's grid byte), the bake (forecast-series.js: the numbers' values), the
// hours sent (forecast-span.js: 24 h on the whole screen), the render signature, telemetry,
// the settings page's gate (when-resolvers.js tempAxisLineDrawn) and the forecast preview, so
// they can never disagree.
//
// THE SETTINGS (High and low, called Left axis values until ADR 0013; the owner's, 2026-10-09:
// where the hi/lo numbers go, and whether they name the feels-like and dew point lines too).
//   forecastAxisNumbers 'axis' | 'graph' | 'off'
//                       the hi/lo temperature numbers: On axis, in the label strip beside the
//                       axis line on the left (today); On graph, the hi one under the point
//                       it names and the lo one over its own, outlined in the background
//                       colour, with no axis; Off, none and no
//                       axis. On graph and Off draw no left axis at all: the graph starts at
//                       the screen's left edge (src/c/layers/forecast_layer.c).
//   forecastAxisScale   true | false       the numbers name the temperature SCALE's ends: the
//                       lowest and highest value of the temperature and of every drawn
//                       feels-like or dew point line (the lines that share its axis), not only
//                       the air temperature's.
// An absent key or junk reads the shipped default ('axis' / false), which is today's graph, so
// no migration is needed. The 2.2.0 betas stored the default place as 'beside': it reads as
// junk, so as 'axis', the same place under its new name. Their "Axis line" and "Number
// outline" rows are gone (the owner's call: both are implied by where the numbers go, the axis
// line On axis, the outline On graph): their stored forecastAxisLine / forecastAxisOutline
// keys are ignored.
//
// DORMANT VALUES. The scale only matters while numbers are drawn and a feels-like or dew
// point line is (tempAxisLineDrawn). A dormant value is kept, but read as its default here, so
// the wire bits stay canonical (all zero exactly when the graph is today's) and a dormant flip
// resends nothing. The bake alone doesn't (bakesScale): with High and low Off it still puts the
// scale's ends in TEMP_MIN / TEMP_MAX, which the watch places its grid lines and the rows its
// temperature line changes color at by, so that graph's record rides to say so (scaleUnsaid).
//
// THE WATCH. emery only. The wire bits ride the CLAY_LARGE_GRAPH_FONT int (bit 0 Larger graph
// fonts, bits 2, 3 and 5 these; src/c/appendix/config.h GRAPH_OPT_*), which only emery's C
// reads. The 144 px watches keep the left axis (the owner's call, 2026-11-07): emery's numbers
// On graph (forecast_numbers.h and its callers) measured 2144 B of basalt's 64 KB image, and
// basalt's lowest free heap would fall from about 5.0 KB to 2.8 KB, under its 4.5 KB gate
// (scripts/check-64k-size.sh). Porting them waits for that much image to be reclaimed there. Bits 1 and 4 (the betas' axis line off and outline off) are retired, reserved and
// never sent. An UNKNOWN platform (no watchInfo) is capable, as everywhere on the Clay message,
// so a watchInfo hiccup cannot reset an emery's options; a KNOWN non-emery watch is sent
// nothing of this. The scale bake (TEMP_MIN / TEMP_MAX) and the 24 h span's 26 hours change
// only for a KNOWN emery: every platform prints those keys.
//
// THE NUMBERS IN BOLD (numbersBold; the owner's, 2026-12-06). While Bold values is on (a
// Watchface setting, status-thresholds.js boldAll, not a Left axis option), the hi/lo numbers
// print in the bold face of the graph label font, On axis and On graph, on every watch whose
// settings page offers the switch: every watch but aplite. The wire carries it in bit 1 of
// CLAY_LINE_STYLE_UINT8's flags (graph-wire.js), the settings page's pictures of the watch
// draw and measure the numbers with it (preview-forecast.js), and the long span's label counts
// the wider label strip (forecast-span-hours.js plotWidth).
//
// GRID LINES (ADR 0013; the owner's, 2026-12-06). Each screen's, with High and low
// (forecastAxisNumbers), in its forecast graph sheet (docs/adr/0017: graph-display.js), else its
// graph style's stored value (graph-styles.js GOVERNED):
//   gridLines   true | false     the temperature's grid lines: dotted every 5 °C or 10 °F,
//                                dashed at 0 and every 20 °C or 40 °F. Off unless stored
//                                exactly true.
//   gridValues  'auto' | 'left' | 'right' | 'both' | 'off'
//                                where the lines' numbers stand. 'auto' (the default, and
//                                what junk reads as) stays stored until the user picks a
//                                side, and resolves where High and low leaves room: 'right'
//                                with it On axis or On graph, 'left' with it Off; on a 3- or
//                                5-day graph 'both' (forecast-span-hours.js axisDrawn; the
//                                owner, 2026-12-19).
// BESIDE THE AXIS (the owner's, 2026-12-11: "when the high low is shown on the axis, then the
// gridline values should only [offer] none or right, because it would clash with the values on
// the graph on the left side"). With High and low On axis the values stand Right or nowhere
// (GRID_ON_AXIS): the graph draws a stored Left, Both or Auto as Right there (gridValues), so no
// stored setting, a screen's own, its graph's, a look's or one stored before, ever puts them by the
// axis strip's high and low. The screen's forecast graph sheet offers those two alone there
// (forecast-hints.js gridValuesOptions), and a pick of On axis stores Right in their place
// (graph-display.js axisPicked). A days graph draws a stored On axis On graph and Auto Both
// (forecast-span-hours.js axisDrawn), which the readers apply first: a stored side stays.
// A known emery alone draws them (isEmery): they ride the graph style record's grid byte
// (graph-style-wire.js packRecord, gridByte), which only a known emery is sent. While the
// lines are off the byte is 0, the values dormant, so a dormant flip resends nothing.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated
// <script> in the settings-page webview (scripts/build-config-page.js' APP_FILES, after
// line-style.js and status-thresholds.js, which it reads at load, and ahead of
// preview-forecast.js and when-resolvers.js, which read window.ForecastAxis at theirs), which
// has no require().
(function () {
    var lineStyle = (typeof require !== 'undefined')
        ? require('./line-style.js') : window.LineStyle;
    var statusThresholds = (typeof require !== 'undefined')
        ? require('../../alerts/domain/status-thresholds.js') : window.StatusThresholds;

    // The settings keys (schema.js' Left axis card).
    var KEYS = {
        numbers: 'forecastAxisNumbers',
        scale: 'forecastAxisScale',
        gridLines: 'gridLines',
        gridValues: 'gridValues'
    };
    // The numbers' three places.
    var AXIS = 'axis';
    var GRAPH = 'graph';
    var OFF = 'off';
    var NUMBERS = [AXIS, GRAPH, OFF];
    // The CLAY_LARGE_GRAPH_FONT word's bits. Lockstep with src/c/appendix/config.h GRAPH_OPT_*
    // (test/forecast-graphs/domain/forecast-axis.test.js). LARGE_FONT is Larger graph fonts' (clay-payload.js); the
    // rest are this module's, AXIS_MASK. RETIRED: the betas' axis line off (0x02) and outline
    // off (0x10), reserved, never renumbered, never sent.
    var BIT = {
        LARGE_FONT: 0x01,
        NUMS_GRAPH: 0x04,
        NUMS_OFF: 0x08,
        SCALE: 0x20
    };
    var RETIRED_BITS = 0x12;
    // Grid line values: the stored default, and the four places a side resolves to, in the
    // order of their wire codes (the grid byte's bits 1-2: 0 Left, 1 Right, 2 Both, 3 Off).
    var GRID_AUTO = 'auto';
    var GRID_PLACES = ['left', 'right', 'both', 'off'];
    // The places beside High and low On axis (BESIDE THE AXIS), in GRID_PLACES' order: the first
    // is where Left, Both and Auto go there.
    var GRID_ON_AXIS = ['right', 'off'];
    // The grid byte (graph_style.h GS_GRID): bit 0 the lines on, bits 1-2 the values' place,
    // bits 3-5 the metric (0 the temperature, the only one this version draws), bits 6-7 0.
    var GRID = {
        ON: 0x01,
        PLACE_SHIFT: 1,
        METRIC_SHIFT: 3,
        METRIC_TEMP: 0
    };
    var AXIS_MASK = 0xFE;

    /**
     * The numbers' setting: 'axis', 'graph' or 'off'; 'axis' for an absent or junk value (the
     * betas' 'beside' included): the graph as it was before the key existed. A new install
     * stores the shipped default, 'graph' since 2.6 (schema.js; seedDefaults writes it), and an
     * existing install that lacks the key is backfilled 'axis' (clay-settings.js upgradeBackfill).
     * @param {?Object} s Clay settings.
     * @returns {string}
     */
    function numbers(s) {
        var v = (s || {})[KEYS.numbers];
        return NUMBERS.indexOf(v) >= 0 ? v : AXIS;
    }

    /**
     * The scale setting: on only when stored exactly true.
     * @param {?Object} s Clay settings.
     * @returns {boolean}
     */
    function scale(s) {
        return (s || {})[KEYS.scale] === true;
    }

    /**
     * Whether the watch is a KNOWN emery (the bake's and the settings page's test).
     * @param {?Object} env config-ui/lib/platform.js computeEnv() result.
     * @returns {boolean}
     */
    function isEmery(env) {
        return Boolean(env) && env.platform === 'emery';
    }

    /**
     * Whether the Clay word carries the options: emery, or an unknown platform (capable, the
     * Clay message's rule). False for a KNOWN non-emery watch.
     * @param {?Object} env config-ui/lib/platform.js computeEnv() result.
     * @returns {boolean}
     */
    function carried(env) {
        return !env || !env.platform || env.platform === 'emery';
    }

    /**
     * Whether a feels-like or dew point line is drawn: one of the forecast lines draws a
     * temperature-axis metric (line-style.js firstDrawnLine). The Third and Fourth metric
     * lines (fourthLine / fifthLine) count only where the watch draws them (env.lineStyles,
     * read truthy as when-resolvers.js hostLine reads it), so the settings gate, the wire and
     * the preview agree.
     * @param {?Object} s Clay settings.
     * @param {?Object} env computeEnv() result (only its lineStyles is read).
     * @returns {boolean}
     */
    function tempAxisLineDrawn(s, env) {
        return lineStyle.firstDrawnLine(s, Boolean(env && env.lineStyles),
            lineStyle.isTempAxisMetric) !== null;
    }

    /**
     * The options as drawn, dormant values read as their defaults; every option at its
     * default when `on` is false.
     * @param {?Object} s Clay settings.
     * @param {?Object} env computeEnv() result.
     * @param {boolean} on Whether the options apply at all.
     * @returns {{numbers: string, scale: boolean}}
     */
    function effective(s, env, on) {
        var nums = on ? numbers(s) : AXIS;
        return {
            numbers: nums,
            scale: on && nums !== OFF && scale(s) && tempAxisLineDrawn(s, env)
        };
    }

    /**
     * The options this watch draws: the stored ones on a known emery, else the defaults (the
     * settings preview's reading).
     * @param {?Object} s Clay settings.
     * @param {?Object} env computeEnv() result.
     * @returns {{numbers: string, scale: boolean}}
     */
    function resolved(s, env) {
        return effective(s, env, isEmery(env));
    }

    /**
     * The options' bits of the CLAY_LARGE_GRAPH_FONT word (never bit 0 or a retired bit:
     * within 0x2C): 0 exactly when the graph is today's, and for a known non-emery watch.
     * @param {?Object} s Clay settings.
     * @param {?Object} env computeEnv() result.
     * @returns {number}
     */
    function wireBits(s, env) {
        var a = effective(s, env, carried(env));
        return (a.numbers === GRAPH ? BIT.NUMS_GRAPH : 0)
            | (a.numbers === OFF ? BIT.NUMS_OFF : 0)
            | (a.scale ? BIT.SCALE : 0);
    }

    /**
     * Whether the bake puts the temperature scale's ends in TEMP_MIN / TEMP_MAX: a known emery
     * with the scale stored on. Deliberately blind to the numbers and the lines: with no line
     * drawn the scale's ends are the air's, and a numbers flip never re-bakes them.
     * @param {?Object} s Clay settings.
     * @param {?Object} env computeEnv() result.
     * @returns {boolean}
     */
    function bakesScale(s, env) {
        return isEmery(env) && scale(s);
    }

    /**
     * Whether the bake puts the scale's ends in TEMP_MIN / TEMP_MAX (bakesScale) with none of the
     * graph's wire bits saying so, as High and low is Off: only its record does then (graph_style.h
     * GS_SCALE), which rides for it (graph-styles.js recordsRide).
     * @param {?Object} s Clay settings (a graph's).
     * @param {?Object} env computeEnv() result.
     * @returns {boolean}
     */
    function scaleUnsaid(s, env) {
        return bakesScale(s, env) && tempAxisLineDrawn(s, env) && !resolved(s, env).scale;
    }

    /**
     * The render signature's part (render-signature.js): 'scale' while the option changes
     * what TEMP_MIN / TEMP_MAX hold, else ''. Platform-free (every line counted), like the
     * stripe metrics: at most one redundant fetch on a watch that ignores it.
     * @param {?Object} s Clay settings.
     * @returns {string} '' or 'scale'.
     */
    function signature(s) {
        return (scale(s) && tempAxisLineDrawn(s, { lineStyles: true })) ? 'scale' : '';
    }

    /**
     * Whether the hi/lo numbers print bold (see THE NUMBERS IN BOLD above): Bold values on a
     * watch whose settings page offers the switch (env.thresholds: every watch but aplite, an
     * unknown one included, as the page shows it there). An absent env reads as capable, as in
     * carried(): the long span's plot (forecast-span-hours.js plotWidth) is emery's, and every
     * emery offers it.
     * @param {?Object} s Clay settings.
     * @param {?Object} [env] computeEnv() result.
     * @returns {boolean}
     */
    function numbersBold(s, env) {
        return (!env || Boolean(env.thresholds)) && statusThresholds.boldAll(s);
    }

    /**
     * The Grid lines setting: on only when stored exactly true.
     * @param {?Object} s Clay settings (a graph style's: graph-styles.js settingsFor).
     * @returns {boolean}
     */
    function gridLines(s) {
        return (s || {})[KEYS.gridLines] === true;
    }

    /**
     * Grid line values as stored: a side, or 'auto' for 'auto', absent or junk (the page's
     * control and telemetry read the choice; the graph reads gridValues).
     * @param {?Object} s Clay settings (a graph style's).
     * @returns {string} 'auto', 'left', 'right', 'both' or 'off'
     */
    function gridChoice(s) {
        var v = (s || {})[KEYS.gridValues];
        return GRID_PLACES.indexOf(v) >= 0 ? v : GRID_AUTO;
    }

    /**
     * Grid line values as the graph draws them: beside High and low On axis Right, or Off where
     * stored so (BESIDE THE AXIS: GRID_ON_AXIS); else the stored side, or, for 'auto' and anything
     * else, where High and low leaves room ('right' with it On graph, 'left' with it Off). A days
     * graph's reader passes its settings through forecast-span-hours.js axisDrawn first: a stored
     * On axis draws On graph there, beside which every side is free, and Auto draws Both.
     * @param {?Object} s Clay settings (a graph style's).
     * @returns {string} 'left', 'right', 'both' or 'off'
     */
    function gridValues(s) {
        var v = gridChoice(s), nums = numbers(s);
        if (nums === AXIS) { return GRID_ON_AXIS.indexOf(v) >= 0 ? v : GRID_ON_AXIS[0]; }
        if (v !== GRID_AUTO) { return v; }
        return nums === GRAPH ? 'right' : 'left';
    }

    /**
     * Whether the graph draws grid lines: Grid lines on, on a known emery.
     * @param {?Object} s Clay settings (a graph style's).
     * @param {?Object} env computeEnv() result.
     * @returns {boolean}
     */
    function gridDrawn(s, env) {
        return isEmery(env) && gridLines(s);
    }

    /**
     * The graph style record's grid byte (see GRID LINES above): 0 while the graph draws no
     * grid lines, else bit 0 and the values' place in bits 1-2; the metric (bits 3-5) is the
     * temperature, 0.
     * @param {?Object} s Clay settings (a graph style's).
     * @param {?Object} env computeEnv() result.
     * @returns {number} 0 to 7
     */
    function gridByte(s, env) {
        if (!gridDrawn(s, env)) { return 0; }
        return GRID.ON | (GRID_PLACES.indexOf(gridValues(s)) << GRID.PLACE_SHIFT)
            | (GRID.METRIC_TEMP << GRID.METRIC_SHIFT);
    }

    /**
     * Whether the hi/lo numbers print in the large graph font (GOTHIC_24): Larger graph fonts
     * on, or, with it off, while the graph's grid lines print their values (Grid lines on and
     * Grid line values not Off: ADR 0013, the lines' numbers' size). On axis this sizes the
     * label strip too (forecast-span-hours.js plotWidth). An hourly graph's reading, as the long
     * span's plot model is: on a 5-day graph the lines' numbers print in GOTHIC_18 and the high
     * and low follow Larger graph fonts alone (temp-grid.js hiloLarge, which the preview reads).
     * Env-free like the long span's plot model, which is emery's.
     * @param {?Object} s Clay settings (a graph style's: graph-styles.js settingsFor).
     * @returns {boolean}
     */
    function numbersLarge(s) {
        if (Boolean((s || {}).largeGraphFont)) { return true; }
        return gridLines(s) && gridValues(s) !== 'off';
    }

    var api = {
        KEYS: KEYS,
        GRID_AUTO: GRID_AUTO,
        GRID_PLACES: GRID_PLACES,
        GRID_ON_AXIS: GRID_ON_AXIS,
        GRID: GRID,
        AXIS: AXIS,
        GRAPH: GRAPH,
        OFF: OFF,
        NUMBERS: NUMBERS,
        BIT: BIT,
        RETIRED_BITS: RETIRED_BITS,
        AXIS_MASK: AXIS_MASK,
        numbers: numbers,
        scale: scale,
        isEmery: isEmery,
        carried: carried,
        tempAxisLineDrawn: tempAxisLineDrawn,
        resolved: resolved,
        wireBits: wireBits,
        bakesScale: bakesScale,
        scaleUnsaid: scaleUnsaid,
        signature: signature,
        numbersBold: numbersBold,
        gridLines: gridLines,
        gridChoice: gridChoice,
        gridValues: gridValues,
        gridDrawn: gridDrawn,
        gridByte: gridByte,
        numbersLarge: numbersLarge
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/draw-from.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.ForecastAxis = api;
    }
})();
