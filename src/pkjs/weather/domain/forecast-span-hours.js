// src/pkjs/weather/domain/forecast-span-hours.js — ES5. The Forecast length row's stored option and the long time
// span's label (Graphs > Forecast > a graph > Other > Forecast length, emery only).
//
// THE STORED OPTION (CHOICES, storedHours, option): '12', '24' or '48'. One reading for the
// hours sent, the render signature and telemetry (forecast-span.js re-exports it), the Time
// span row's values (spanOptions) and the forecast preview's hour axis (preview-axis.js
// axisCadence), here because the settings page cannot load forecast-span.js. A days graph's
// '72' and '120' (DAYS_CHOICES, ADR 0014) are read by storedDays, on emery only, and follow the
// hourly options on the row as "3 days" and "5 days" (spanOptions with the watch's env); a days
// graph draws its high and low On graph or Off (axisDrawn).
//
// THE LABEL: the whole hours the watch will show for the picked weather provider and the
// graph's layout. "58 h" with a full feed at the default layout, "66 h" with the Left axis
// values On graph or Off; "44 h" with OpenWeatherMap's or Weather Underground's short feed at
// the default layout, "40 h" On graph or Off. Only the label moves: the option's stored value
// stays '48' (CHOICES), so the wire, the fetch, telemetry and storage are unchanged.
//
// THE COUNT is the watch's (src/c/appendix/forecast_span.h forecast_span_whole): the hours
// whose bar is wholly on screen. The watch draws every bar and every gap one width (the
// owner's, 2026-11-16), so the pitch is whole px: the smallest that puts the last hour's point
// on or past the plot's last column, held to 3..8 px, and the hours past the edge are cut. A
// full feed stays at the 3 px floor and runs past the edge. wholeHours() is that rule for the
// long class (27..68 hours); scripts/test-c.sh holds it to the watch's count for every n
// 27..68 on every plot width 145..200, and on a round watch 145..244
// (test/c/forecast_span_dump.c, scripts/check-forecast-span-lockstep.js).
//
// THE FEED (feedHours): the hours the provider's adapter delivers for the long span's request.
// OpenWeatherMap's One Call hourly list holds 48 hours (openweathermap.js); Weather
// Underground's 48-hour feed plus the hour in progress, 49 (wunderground.js,
// wu-current-hour-cache.js). Every other adapter reaches the full 68 (hourly-window.js
// MAX_FORECAST_HOURS: Open-Meteo's and Yandex's four days, Met.no's hourly tail, the DWD and
// Tomorrow.io windows), and so does an unknown id. getPayload sends what the adapter holds
// (provider.js payloadEntries), and the watch fits its grid to it.
//
// THE PLOT (plotWidth): W, from the plot's left edge to the screen's right edge. With the
// numbers On axis the plot starts past the label strip: the 198 px layer less the strip and its
// 2 px gap (bottom_view.h BOTTOM_VIEW_LABEL_STRIP_MIN_W / _LABEL_GAP). The strip is the
// forecast's own: the wider of the hi/lo labels plus TEMP_LABEL_PAD (forecast_layer.c
// text_labels_refresh), in the graph label font: GOTHIC_24 with Larger graph fonts or while the
// graph's grid lines print their values (forecast-axis.js numbersLarge, ADR 0013), else GOTHIC_18, in its bold face while Bold values is on (bottom_view.c bottom_view_number_font,
// forecast-axis.js numbersBold), whose digits are 1 px wider. A health graph's step marks size
// the health graph's strip alone (bottom_view.h). The hi/lo labels are taken as two digits, the
// common case: 176 px with Larger graph fonts, 180 px without; 174 px and 178 px in bold. With
// the numbers On graph or Off the forecast claims no strip and spans the whole 200 px screen on
// every view (forecast_layer.c forecast_update_proc).
// A round watch (the Pebble Round 2, env.round) gives each screen's graph the columns the circle
// leaves it on its rows, so there the plot is that frame, less the strip On axis: the caller hands
// the frame's width over for the screen it asks for (page/layout/watch-layout.js graphWidth), and
// ROUND_W, the default screen's, stands where there is none to ask for. "60 h" with a full feed on
// the default screen, "55 h" On axis.
// What only the watch knows moves W a little: a one-digit, negative or three-digit temperature
// moves the count by an hour or so (docs/adr/0004-forecast-span-is-the-data.md, "The long
// option names the hours it shows").
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated
// <script> in the settings-page webview (scripts/build-config-page.js' APP_FILES, after
// forecast-axis.js, which it reads at load, and ahead of forecast-hints.js, graph-styles-page.js
// and screens-page.js, whose Forecast length labels read window.ForecastSpanHours, and
// preview-axis.js, which binds it at load), which has no require().
(function () {
    var forecastAxis = (typeof require !== 'undefined')
        ? require('../../forecast-graphs/domain/forecast-axis.js') : window.ForecastAxis;
    var sourcePlan = (typeof require !== 'undefined') ? require('./source-plan.js') : window.SourcePlan;
    var providerReadings = (typeof require !== 'undefined')
        ? require('./provider-readings.js') : window.ProviderReadings;

    // The long span's full feed: hourly-window.js MAX_FORECAST_HOURS (test/forecast-span-hours
    // .test.js pins the two equal; hourly-window.js is phone-only, so the webview cannot read it).
    var FULL_HOURS = 68;
    // The readings with hourly series the payload sends (forecast-model.js GRAPH_SERIES): the
    // watch is sent the fewest hours any of them holds (payloadEntries).
    var GRAPH_READINGS = ['temperature', 'feels', 'dew', 'rainChance', 'rainAmount', 'wind', 'gust', 'uv', 'cloud',
        'pressure'];
    // The plot's geometry, in px: the whole screen, and the forecast layer (LAYOUT_PAD_X 2 in
    // from its left edge) a strip starts in. Lockstep with test/c/forecast_span_test.c
    // EMERY_SCREEN_W / EMERY_W.
    var SCREEN_W = 200;
    var LAYER_W = 198;
    // The frame a round watch gives the forecast graph on its default screen (THE PLOT;
    // test/weather/domain/forecast-span-hours.test.js holds it to watch-layout.js).
    var ROUND_W = 242;
    // bottom_view.h BOTTOM_VIEW_LABEL_STRIP_MIN_W and BOTTOM_VIEW_LABEL_GAP, forecast_layer.c
    // TEMP_LABEL_PAD.
    var STRIP_MIN_W = 15;
    var STRIP_GAP = 2;
    var LABEL_PAD = 2;
    // A digit's advance in the hi/lo labels' font (the digits are monospace), read from emery's
    // system fonts: GOTHIC_24 with Larger graph fonts, GOTHIC_18 without (forecast_span.h
    // FORECAST_LABEL_ADVANCE(true)); and in its bold face, with Bold values.
    var DIGIT_W = { large: 9, small: 7 };
    var DIGIT_W_BOLD = { large: 10, small: 8 };
    var LABEL_DIGITS = 2;
    // forecast_span.h's long class: a whole px pitch held to FORECAST_SPAN_LONG_PITCH_MIN..MAX,
    // 1 px pads from FORECAST_SPAN_LONG_PAD_FROM.
    var PITCH_MIN = 3;
    var PITCH_MAX = 8;
    var PAD_FROM = 6;
    // forecast_span.h's 24 h class on emery: an 8 px pitch (tick 1, pad 1, bar 5, pad 1:
    // FORECAST_SPAN_DAY_*; a round watch's wider plots take a wider one, dayPitch), 24 slots for 24
    // hours and one per hour past them, of the 24 the phone sends or the 26 with no left axis
    // (forecast-span.js DAY_WIDE_HOURS). Its 12 h class fits FORECAST_SPAN_HALF_SLOTS whole columns
    // to any plot.
    var DAY = { pitch: 8, sent: 24, wideSent: 26 };
    var HALF_SLOTS = 12;
    // The 144 px watches' one grid (forecast_grid.h FORECAST_GRID_DEF at DISPLAY_WIDTH_144): pitch
    // 7 (tick 1, pad 1, bar 4, pad 1) over the plot right of the label strip, which is never
    // narrower than STRIP_MIN_W: the 142 px layer less the strip and its gap.
    var SMALL = { pitch: 7, plot: 142 - STRIP_MIN_W - STRIP_GAP };
    // The stored values, the schema's options (test/weather/domain/forecast-span.test.js pins both). '48' is the
    // long span's token: the first cut stored the long span as '48', so the token stays and
    // nothing migrates. The row labels it with the whole hours the watch will show (spanOptions:
    // "58 h" at the default layout).
    var CHOICES = ['12', '24', '48'];
    // The days graph's lengths (docs/adr/0014-the-days-graph-has-a-series-of-its-own.md): 3 days and
    // 5 days, stored as their hours. Emery only: on any other watch, or an unknown one, a stored one
    // reads as the 24 h default (storedHours does not know them; storedDays reads them).
    var DAYS_CHOICES = ['72', '120'];
    // Their labels on the Forecast length row, after the hourly lengths (spanOptions).
    var DAYS_OPTIONS = [['3 days', DAYS_CHOICES[0]], ['5 days', DAYS_CHOICES[1]]];
    // The 24 h span: the only one off emery, and what an absent or unknown stored value reads
    // as (an install from before the key keeps it: clay-settings.js upgradeBackfill). It is
    // hourly-window.js FORECAST_HOURS, which the webview cannot read
    // (test/weather/domain/forecast-span.test.js pins the two equal).
    var DAY_HOURS = 24;

    /**
     * The span the settings hold, whatever the watch: 12, 24 or 48 (the long span's token); 24
     * for an absent or unknown value.
     * @param {?Object} settings Clay settings.
     * @returns {number} The stored option.
     */
    function storedHours(settings) {
        var v = settings && settings.forecastHours;
        return CHOICES.indexOf(String(v)) !== -1 ? parseInt(v, 10) : DAY_HOURS;
    }

    /**
     * The days a days graph draws (daysOfLength): 3 or 5 for a style stored at 72 or 120 hours on a
     * span watch (a known emery), else 0, an hourly graph.
     * @param {?Object} settings Clay settings, or a graph style's (graph-styles.js settingsFor).
     * @param {?Object} env config-ui/lib/platform.js computeEnv() result.
     * @returns {number} 0, 3 or 5.
     */
    function storedDays(settings, env) {
        return env && env.forecastSpan ? Number(daysOfLength(settings && settings.forecastHours)) : 0;
    }

    /**
     * The days a Forecast length draws, as Daily summary's Days names them: '3' or '5' for a days
     * graph's 72 or 120 hours (DAYS_CHOICES), '' for an hourly length.
     * @param {?(string|number)} len A Forecast length (graph-styles.js LENGTHS), or none.
     * @returns {string} '3' | '5' | ''
     */
    function daysOfLength(len) {
        return DAYS_CHOICES.indexOf(String(len)) === -1 ? '' : String(parseInt(len, 10) / 24);
    }

    /**
     * The settings a graph draws its high and low and its grid line values by: a days graph
     * (storedDays) has no axis strip, so a stored On axis reads as On graph there (ADR 0014), as the
     * phone packs it (graph-style-wire.js packRecord) and the watch reads it (forecast_layer.c
     * forecast_axis_opts), and Grid line values' Auto reads as Both (the owner, 19 Dec: on every 3-
     * and 5-day graph; forecast-axis.js GRID LINES); a stored side stays, with no axis strip to clash
     * with. Any other graph's settings as they are.
     * @param {?Object} settings Clay settings, or a graph style's (graph-styles.js settingsFor).
     * @param {?Object} env config-ui/lib/platform.js computeEnv() result.
     * @returns {?Object} the settings, or a copy with the high and low On graph and Auto Both
     */
    function axisDrawn(settings, env) {
        if (!storedDays(settings, env)) { return settings; }
        var axis = forecastAxis.numbers(settings) === forecastAxis.AXIS;
        var auto = forecastAxis.gridChoice(settings) === forecastAxis.GRID_AUTO;
        if (!axis && !auto) { return settings; }
        var out = Object.assign({}, settings);
        if (axis) { out[forecastAxis.KEYS.numbers] = forecastAxis.GRAPH; }
        if (auto) { out[forecastAxis.KEYS.gridValues] = 'both'; }
        return out;
    }

    /**
     * The option this watch draws, for telemetry: categorical, not the hours sent. The stored
     * 12 / 24 / 48 on a span watch (48 = the long span, whatever its label), else 24.
     * @param {?Object} settings Clay settings.
     * @param {?Object} env config-ui/lib/platform.js computeEnv() result.
     * @returns {number} 12, 24 or 48.
     */
    function option(settings, env) {
        return (env && env.forecastSpan) ? storedHours(settings) : DAY_HOURS;
    }

    /**
     * The whole hours a long feed shows: of `n` hourly entries (27..68) in a plot `w` px wide,
     * the ones whose bar ends on screen. forecast_span.h forecast_span(n, w) and
     * forecast_span_whole, integer for integer.
     * @param {number} n Hours the watch holds (27..68).
     * @param {number} w Plot width in px.
     * @returns {number} Whole hours on screen.
     */
    function wholeHours(n, w) {
        // The smallest whole pitch that puts hour n - 1's point on or past column w - 1
        // (forecast_span_edge_px), held to PITCH_MIN..PITCH_MAX.
        var px = Math.ceil((w - 1) / (n - 1));
        px = Math.min(Math.max(px, PITCH_MIN), PITCH_MAX);
        var pad = px >= PAD_FROM ? 1 : 0;
        var bar = px - 1 - 2 * pad;
        // slot_x_count over the columns a bar can start its pad on and still end on screen.
        var shown = Math.ceil((w - pad - bar) / px);
        return Math.min(shown, n);
    }

    /**
     * The hours a fixed-pitch grid spans: of `n` hourly slots in a plot `w` px wide, the plot's
     * width in hours to the nearest one. The line runs on to the screen's edge, so the last column
     * shows in part: 22.5 hours in emery's 180 px plot read as 23.
     * @param {number} n Hours the watch holds.
     * @param {number} w Plot width in px.
     * @param {{pitch: number}} grid The grid.
     * @returns {number} Hours on screen.
     */
    function gridHours(n, w, grid) {
        return Math.min(n, Math.round(w / grid.pitch));
    }

    /**
     * The 24 h grid's pitch for `n` hourly slots in a plot `w` px wide (forecast_span.h
     * forecast_span): 8 px, or the smallest whole one that puts the last slot's tick on the plot's
     * last column, where 8 px stops short of it. scripts/test-c.sh holds it to the watch's.
     * @param {number} n Hours the watch holds (24..26).
     * @param {number} w Plot width in px.
     * @returns {number} px
     */
    function dayPitch(n, w) {
        return Math.max(DAY.pitch, Math.ceil((w - 1) / (n - 1)));
    }

    /**
     * The hours the forecast graph shows with these settings on this watch: the long span's whole
     * hours for its feed and layout (longHours), 12 at 12 h, and at 24 h what the plot spans at the
     * grid's pitch: 22 beside emery's left axis, 25 with the high and low on the graph or off, 24
     * on a round watch's default screen, 18 on the 144 px watches. The setup's preview draws these
     * hours.
     * @param {?Object} settings Clay settings.
     * @param {?Object} [env] Platform env.
     * @param {number} [w] The graph's frame on a round watch (frameW).
     * @returns {number} Hours on screen.
     */
    function shownHours(settings, env, w) {
        var span = option(settings, env);
        if (span === 48) { return longHours(settings, env, w); }
        if (span === 12) { return HALF_SLOTS; }
        if (!(env && env.forecastSpan)) { return gridHours(DAY_HOURS, SMALL.plot, SMALL); }
        var n = forecastAxis.numbers(settings) !== forecastAxis.AXIS ? DAY.wideSent : DAY.sent;
        var plot = plotWidth(settings, env, w);
        return gridHours(n, plot, { pitch: dayPitch(n, plot) });
    }

    /**
     * The hours the watch is sent for the long span: the fewest any graph reading holds
     * (forecast-model.js payloadEntries), each from its provider while no provider fails
     * (source-plan.js feedsOf, as the fetch lays them on). A reading its provider does not send
     * is filled from Open-Meteo, whose feed reaches the full span; the providers whose feeds
     * stop short send every reading (test/weather/domain/forecast-span-hours.test.js), so each
     * reading counts its provider's feed. The settings page does not know what this watch
     * draws, so a reading only some screens draw counts as drawn: a reading pick for one
     * no screen draws can make the label a little short.
     * @param {?Object} settings Clay settings (reads the provider, the reading picks and
     *   the stored keys).
     * @returns {number} Hours the watch is sent.
     */
    function feedHours(settings) {
        var feeds = sourcePlan.feedsOf(sourcePlan.inputOf(settings), providerReadings.DRAWN_ONLY);
        return Math.min.apply(null, GRAPH_READINGS.map(function (id) {
            return providerReadings.hours(feeds[id]) || FULL_HOURS;
        }));
    }

    /**
     * The width of the frame the forecast graph draws in on a round watch, where it moves with the
     * screen (THE PLOT): the screen's own, or without one the default screen's.
     * @param {?Object} env Platform env.
     * @param {number} [w] The graph's frame on the screen asked for (watch-layout.js graphWidth); 0
     *   or absent where there is none.
     * @returns {number} px; 0 on every other watch, whose frame is one width on every screen
     */
    function frameW(env, w) {
        return env && env.round ? w || ROUND_W : 0;
    }

    /**
     * The forecast plot's width. On axis: the layer less the forecast's own label strip, a
     * two-digit hi/lo label in the graph label font (GOTHIC_24 with Larger graph fonts or while
     * the grid lines print values: forecast-axis.js numbersLarge), bold with Bold values. On
     * graph or Off: the whole screen. On a round watch, both of the graph's frame.
     * @param {?Object} settings Clay settings, a graph style's (reads forecastAxisNumbers,
     *   largeGraphFont, gridLines, gridValues and statusBoldAll).
     * @param {?Object} [env] Platform env.
     * @param {number} [w] The graph's frame on a round watch (frameW).
     * @returns {number} Plot width in px.
     */
    function plotWidth(settings, env, w) {
        var frame = frameW(env, w);
        if (forecastAxis.numbers(settings) !== forecastAxis.AXIS) { return frame || SCREEN_W; }
        var face = forecastAxis.numbersBold(settings) ? DIGIT_W_BOLD : DIGIT_W;
        var digit = forecastAxis.numbersLarge(settings) ? face.large : face.small;
        return (frame || LAYER_W) - Math.max(STRIP_MIN_W, LABEL_DIGITS * digit + LABEL_PAD) - STRIP_GAP;
    }

    /**
     * The long span's whole hours for these settings: the provider's feed in this layout.
     * @param {?Object} settings Clay settings.
     * @param {?Object} [env] Platform env.
     * @param {number} [w] The graph's frame on a round watch (frameW).
     * @returns {number} Whole hours on screen.
     */
    function longHours(settings, env, w) {
        return wholeHours(feedHours(settings), plotWidth(settings, env, w));
    }

    /**
     * The Forecast length row's options: 12 h, 24 h and the long span named by its whole hours, and
     * on a watch that draws days graphs (env.forecastSpan, emery) 3 days and 5 days after them.
     * @param {?Object} settings Clay settings.
     * @param {?Object} [env] Platform env; without it, the hourly lengths alone.
     * @param {number} [w] The graph's frame on a round watch (frameW).
     * @returns {Array.<Array.<string>>} [label, value] pairs.
     */
    function spanOptions(settings, env, w) {
        var out = hourOptions(settings, env, w);
        return env && env.forecastSpan ? out.concat(DAYS_OPTIONS) : out;
    }

    /**
     * The hourly ones of spanOptions, on any watch.
     * @param {?Object} settings Clay settings.
     * @param {?Object} [env] Platform env.
     * @param {number} [w] The graph's frame on a round watch (frameW).
     * @returns {Array.<Array.<string>>} [label, value] pairs.
     */
    function hourOptions(settings, env, w) {
        return [
            ['12 h', CHOICES[0]],
            ['24 h', CHOICES[1]],
            [longHours(settings, env, w) + ' h', CHOICES[2]]
        ];
    }

    /**
     * The stored length as the Forecast length row names it (spanOptions): "12 h", "24 h", the
     * long span by the hours it shows ("66 h", "40 h" with OpenWeatherMap on the same plot), or on
     * a watch that draws days graphs "3 days" or "5 days".
     * @param {?Object} settings Clay settings.
     * @param {?Object} [env] Platform env; without it, a days graph reads as the 24 h default.
     * @param {number} [w] The graph's frame on a round watch (frameW).
     * @returns {string}
     */
    function spanLabel(settings, env, w) {
        var days = storedDays(settings, env);
        if (days) { return DAYS_OPTIONS[DAYS_CHOICES.indexOf(String(days * 24))][0]; }
        var want = String(storedHours(settings)), opts = hourOptions(settings, env, w);
        for (var i = 0; i < opts.length; i++) {
            if (opts[i][1] === want) { return opts[i][0]; }
        }
        return '';
    }

    var api = {
        FULL_HOURS: FULL_HOURS,
        GRAPH_READINGS: GRAPH_READINGS,
        SCREEN_W: SCREEN_W,
        LAYER_W: LAYER_W,
        ROUND_W: ROUND_W,
        STRIP_MIN_W: STRIP_MIN_W,
        STRIP_GAP: STRIP_GAP,
        LABEL_PAD: LABEL_PAD,
        DIGIT_W: DIGIT_W,
        DIGIT_W_BOLD: DIGIT_W_BOLD,
        PITCH_MIN: PITCH_MIN,
        PITCH_MAX: PITCH_MAX,
        PAD_FROM: PAD_FROM,
        CHOICES: CHOICES,
        DAYS_CHOICES: DAYS_CHOICES,
        DAYS_OPTIONS: DAYS_OPTIONS,
        DAY_HOURS: DAY_HOURS,
        storedHours: storedHours,
        storedDays: storedDays,
        daysOfLength: daysOfLength,
        axisDrawn: axisDrawn,
        option: option,
        wholeHours: wholeHours,
        dayPitch: dayPitch,
        feedHours: feedHours,
        plotWidth: plotWidth,
        longHours: longHours,
        shownHours: shownHours,
        hourOptions: hourOptions,
        spanOptions: spanOptions,
        spanLabel: spanLabel
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/forecast-axis.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.ForecastSpanHours = api;
    }
})();
