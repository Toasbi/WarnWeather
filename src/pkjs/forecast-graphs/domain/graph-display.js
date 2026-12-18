// src/pkjs/forecast-graphs/domain/graph-display.js — ES5. A screen's graph display (Pebble Time 2,
// docs/adr/0017; the owner's, 2026-12-11: "we move the graph ui settings out of the graph tab"):
// High and low, Grid lines, Grid line values and Day / night shading, which each screen sets for
// the forecast graph it shows, as it sets the graph's Forecast length (docs/adr/0016). THE one
// reading and writing of them: for the phone's records (graph-styles.js graphsIn, pairSettings),
// the settings page's pictures (graph-styles-page.js screenSettings), the screen editor's forecast
// graph sheet (screens-page.js), setup's looks (wizard.js) and telemetry.
//
// THE MODEL. view-cycle.js GRAPH_DISPLAY names the four: each a setting of the graph (its key, as
// forecast-axis.js and the shading name it), the screen's per-view key that stores it
// (viewHighLow<i>, viewGridLines<i>, viewGridValues<i>, viewShading<i>) and the values it takes.
// A screen stores a value of its own, or none ('' or absent): a value it stores none of reads the
// one its graph stores (graph-styles.js GOVERNED keeps the four as each graph's stored value, which
// no row edits any more), so a screen stored before the display was the screen's, and a preset's,
// draws what it drew, and no watch changes. On the page a screen's forecast block carries them by
// the graph's keys (screens.js), its view as graphDisplay (view-cycle.js buildCustomCycle). A value
// is read the way the watch reads it (drawn: forecast-axis.js numbers, gridLines and gridChoice,
// and shading below).
//
// THE ENTRY POINTS. Reading: ofScreen (a screen's own values, off its keys), ofView (off a compiled
// view), ofBlock (off a screen's forecast block), ofValues (the display among a graph's values: a
// setup look's, a template graph's), over (a graph's settings with a screen's own values laid over
// them: what the screen's graph draws) and drawn (the four values a graph's settings draw).
// Writing: onBlock (a forecast block's own values, before the screen is written: screens.js
// compileKeys stores them) and write (a screen's keys, for code that writes them without a block:
// graph-styles.js deleteStyle). axisPicked settles the values a pick of High and low stores (the
// forecast graph sheet's; setup's looks lay their own side on: wizard-forecast.js SETUP'S GRID
// LINES): beside High and low On axis, Grid line values Right in
// place of Left, Both or Auto (forecast-axis.js BESIDE THE AXIS). viewKeys names a screen's keys.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated <script> in
// the settings-page webview (scripts/build-config-page.js APP_FILES, after view-cycle.js,
// forecast-axis.js and forecast-span-hours.js, which it reads at load, and ahead of
// graph-styles.js, which reads window.GraphDisplay at its), which has no require().
(function () {
    var node = typeof require !== 'undefined';
    var VC = node ? require('../../layout/domain/view-cycle.js') : window.VIEW_CYCLE;
    var forecastAxis = node ? require('./forecast-axis.js') : window.ForecastAxis;
    // A days graph draws a stored On axis On graph (forecast-span-hours.js axisDrawn).
    var spanHours = node ? require('../../weather/domain/forecast-span-hours.js') : window.ForecastSpanHours;

    var DISPLAY = VC.GRAPH_DISPLAY;
    // The graph's keys, in GRAPH_DISPLAY's order.
    var KEYS = DISPLAY.map(function (d) { return d.key; });
    var SHADING = 'dayNightShading';

    /**
     * @param {?Object} o An object.
     * @param {string} k A key.
     * @returns {boolean} whether o holds k itself
     */
    function has(o, k) {
        return Boolean(o) && Object.prototype.hasOwnProperty.call(o, k);
    }

    /**
     * The per-view keys of screen i, in GRAPH_DISPLAY's order.
     * @param {number} i The screen, 0 to 2.
     * @returns {string[]}
     */
    function viewKeys(i) {
        return DISPLAY.map(function (d) { return d.view + i; });
    }

    /**
     * The display among a set of a graph's values: each of the four it holds that the setting takes,
     * by the graph's key.
     * @param {?Object} values A graph's values (a setup look's, a template graph's), or a screen's
     *   forecast block (screens.js).
     * @returns {?Object} graph key -> value, null for none
     */
    function ofValues(values) {
        var out = null;
        DISPLAY.forEach(function (d) {
            if (!has(values, d.key) || d.values.indexOf(values[d.key]) === -1) { return; }
            out = out || {};
            out[d.key] = values[d.key];
        });
        return out;
    }

    /**
     * Screen i's own values, off its per-view keys (view-cycle.js graphDisplayOf).
     * @param {?Object} S Settings.
     * @param {number} i The screen, 0 to 2.
     * @returns {?Object} graph key -> value, null while it has none of its own
     */
    function ofScreen(S, i) {
        return VC.graphDisplayOf(S, i);
    }

    /**
     * A compiled view's own values (view-cycle.js buildCustomCycle's graphDisplay).
     * @param {?Object} v A compiled view.
     * @returns {?Object} graph key -> value, null for none
     */
    function ofView(v) {
        return ofValues(v && v.graphDisplay);
    }

    /**
     * A screen's forecast block's own values (screens.js).
     * @param {?Object} fc The block.
     * @returns {?Object} graph key -> value, null for none
     */
    function ofBlock(fc) {
        return ofValues(fc);
    }

    /**
     * Make a forecast block hold exactly these values as its own (the valid ones), dropping the
     * rest: screens.js compileKeys then stores them. Mutates the block, as the screens' writers
     * mutate their copies.
     * @param {Object} fc A forecast block (a copy the caller owns).
     * @param {?Object} values Graph key -> value; null drops them all.
     * @returns {Object} the block
     */
    function onBlock(fc, values) {
        var own = ofValues(values) || {};
        KEYS.forEach(function (key) {
            if (has(own, key)) { fc[key] = own[key]; } else { delete fc[key]; }
        });
        return fc;
    }

    /**
     * Write screen i's per-view keys: exactly these values as its own (the valid ones), '' for the
     * rest. Mutates S.
     * @param {Object} S Settings.
     * @param {number} i The screen, 0 to 2.
     * @param {?Object} values Graph key -> value; null for none of its own.
     * @returns {void}
     */
    function write(S, i, values) {
        var own = ofValues(values) || {};
        DISPLAY.forEach(function (d) {
            S[d.view + i] = has(own, d.key) ? own[d.key] : '';
        });
    }

    /**
     * Day / night shading as the watch reads a graph's settings: on unless stored off, an absent
     * value on (the flat CLAY_DAY_NIGHT_SHADING tuple's rule, clay-payload.js, and the record's
     * flag, graph-style-wire.js).
     * @param {?Object} Sk A graph's settings.
     * @returns {boolean}
     */
    function shading(Sk) {
        return has(Sk, SHADING) ? Boolean(Sk[SHADING]) : true;
    }

    /**
     * A graph's settings with a screen's own values laid over them (THE MODEL): the settings the
     * screen's forecast graph draws. The settings themselves while they hold each of those values
     * already (no own values: every screen stored before the display was the screen's).
     * @param {Object} Sk A graph's settings (graph-styles.js settingsFor, at a length).
     * @param {?Object} own The screen's own values (ofScreen, ofView, ofBlock), or null.
     * @returns {Object}
     */
    function over(Sk, own) {
        var lay = ofValues(own);
        if (!lay) { return Sk; }
        var differs = KEYS.some(function (key) { return has(lay, key) && Sk[key] !== lay[key]; });
        return differs ? Object.assign({}, Sk, lay) : Sk;
    }

    /**
     * The four values a graph's settings draw, each read as the watch reads it: High and low
     * (forecast-axis.js numbers: junk reads On axis), Grid lines (on only when stored true), Grid
     * line values as chosen (gridChoice: Auto until a side is picked) and Day / night shading
     * (shading).
     * @param {?Object} Sk A graph's settings (over's, for a screen's).
     * @returns {Object} graph key -> value, all four
     */
    function drawn(Sk) {
        var out = {};
        out[forecastAxis.KEYS.numbers] = forecastAxis.numbers(Sk);
        out[forecastAxis.KEYS.gridLines] = forecastAxis.gridLines(Sk);
        out[forecastAxis.KEYS.gridValues] = forecastAxis.gridChoice(Sk);
        out[SHADING] = shading(Sk);
        return out;
    }

    /**
     * Whether two graphs' settings show their graph alike: the same High and low, Grid lines and
     * Day / night shading, and while the grid lines show, the same Grid line values (a dormant
     * choice draws nothing).
     * @param {?Object} a A graph's settings.
     * @param {?Object} b Another's.
     * @returns {boolean}
     */
    function sameLook(a, b) {
        var x = drawn(a), y = drawn(b);
        return KEYS.every(function (key) {
            if (key === forecastAxis.KEYS.gridValues && !x[forecastAxis.KEYS.gridLines]) { return true; }
            return x[key] === y[key];
        });
    }

    /**
     * The own values a pick of High and low stores on a screen (the forecast graph sheet's;
     * forecast-axis.js BESIDE THE AXIS, the owner's, 2026-12-11): while the screen's graph
     * draws its high and low On axis with them, Grid line values as the graph draws them there,
     * Right (Off where they are Off), in place of a Left, Both or Auto the screen reads, its own or
     * its graph's. What is stored is then what the sheet shows, and a later On graph or Off keeps
     * the values on the right. A days graph draws a stored On axis On graph (forecast-span-hours.js
     * axisDrawn), where every side is free: its values stay as they are.
     * @param {?Object} own The screen's own values with the pick (graph key -> value), or null.
     * @param {Object} Sk The settings the screen's graph draws at its length, under them
     *   (graph-styles-page.js screenSettings: its own values from before the pick laid over, which
     *   own holds too).
     * @param {?Object} env Platform env.
     * @returns {?Object} own, or a copy of its values with Grid line values Right
     */
    function axisPicked(own, Sk, env) {
        var drawnSk = spanHours.axisDrawn(over(Sk, own), env);
        if (forecastAxis.numbers(drawnSk) !== forecastAxis.AXIS) { return own; }
        var side = forecastAxis.gridValues(drawnSk);
        if (forecastAxis.gridChoice(drawnSk) === side) { return own; }
        var out = Object.assign({}, ofValues(own));
        out[forecastAxis.KEYS.gridValues] = side;
        return out;
    }

    var api = {
        KEYS: KEYS,
        viewKeys: viewKeys,
        ofValues: ofValues,
        ofScreen: ofScreen,
        ofView: ofView,
        ofBlock: ofBlock,
        onBlock: onBlock,
        write: write,
        shading: shading,
        over: over,
        drawn: drawn,
        sameLook: sameLook,
        axisPicked: axisPicked
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/forecast-axis.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.GraphDisplay = api;
    }
})();
