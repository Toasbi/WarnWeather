// src/pkjs/forecast-graphs/domain/line-style.js — ES5. The graph's colours: three metric lines, the area fill
// and its flag, the five night colours and the night flag, and the per-line marker
// styles. All settings-derived, never weather-derived, so they ride the Clay settings
// message. This is the reading; forecast-graphs/domain/graph-wire.js (phone only) packs it for one
// watch, and the settings page's preview draws from the same resolution.
//
// DESIGN LOG: docs/adr/0003-graph-colour-model.md — the key vocabulary, why the
// built-ins are derived rather than listed, why the night tint cascades at resolve
// time, the wire layout, and the accepted trade-offs. Comments here are invariants
// only; put the reasoning in the ADR.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated
// <script> in the settings-page webview (build-config-page.js's APP_FILES), which has
// no require().
(function () {
    // Needed at load time (the tables below are built from them); both are concatenated
    // BEFORE this file in the page bundle, so they resolve either way.
    var COLORS = (typeof require !== 'undefined')
        ? require('../../theme/domain/pebble-colors') : window.PebbleColors;
    var resolveInkLib = (typeof require !== 'undefined')
        ? require('../../theme/domain/resolve-ink.js') : window.ResolveInk;
    var resolveInk = resolveInkLib.resolveInk;
    var drawsColor = resolveInkLib.drawsColor;
    var isLightPolarity = resolveInkLib.isLightPolarity;
    var effectiveTheme = resolveInkLib.effectiveTheme;

    // Metric → line stroke colour per platform class. `light` is an OPTIONAL light-polarity
    // override, tested with hasOwnProperty (GColorBlack is falsy); without one a metric
    // keeps its `color` in every colour-capable theme. gust is absent on purpose — its
    // colour depends on rainBarColor, so lineColorFor resolves it. Rationale for each
    // hue, and why feels goes Black on light: ADR-0003 §6.
    // Moving a built-in in these three tables reaches new installs and resets alone: an
    // existing install keeps the colour seedDefaults stored until a migration of its own
    // moves it. ADR-0003 §4 lists the moved ones and their migrations.
    var LINE_COLORS = {
        precip_prob: { color: COLORS.GColorCyan,       light: COLORS.GColorDukeBlue },
        cloud:       { color: COLORS.GColorBabyBlueEyes, light: COLORS.GColorLiberty },
        wind:        { color: COLORS.GColorYellow,     light: COLORS.GColorChromeYellow },
        uv:          { color: COLORS.GColorMagenta,    light: COLORS.GColorPurple },
        pressure:    { color: COLORS.GColorOrange },
        feels:       { color: COLORS.GColorLightGray,  light: COLORS.GColorBlack },
        dew:         { color: COLORS.GColorCadetBlue,  light: COLORS.GColorMidnightGreen }
    };
    // Metric → area-fill colour per platform class. Colour fills are a darker shade of the
    // line so the line always reads brighter; the `light` arm is a BRIGHTER tint instead,
    // since the dark shades read too heavy on white. B&W has no range: always LightGray.
    // (0x55FFFF is GColorElectricBlue — GColorCyan is 0x00FFFF.) ADR-0003 §6.
    var FILL_COLORS = {
        precip_prob: { color: COLORS.GColorDukeBlue,   light: COLORS.GColorElectricBlue, bw: COLORS.GColorLightGray },
        cloud:       { color: COLORS.GColorLiberty,    light: COLORS.GColorBabyBlueEyes, bw: COLORS.GColorLightGray },
        wind:        { color: COLORS.GColorArmyGreen,  light: COLORS.GColorYellow,       bw: COLORS.GColorLightGray },
        uv:          { color: COLORS.GColorPurple,     light: COLORS.GColorShockingPink, bw: COLORS.GColorLightGray },
        gust:        { color: COLORS.GColorDarkGray,   light: COLORS.GColorLightGray,    bw: COLORS.GColorLightGray },
        pressure:    { color: COLORS.GColorWindsorTan, light: COLORS.GColorRajah,        bw: COLORS.GColorLightGray },
        // feels and dew never fill (resolveGraphColors pins fillOn false), so no AREA
        // layer is ever built from these rows — they exist so the wire's shape stays total.
        feels:       { color: COLORS.GColorLightGray,  light: COLORS.GColorLightGray,    bw: COLORS.GColorLightGray },
        dew:         { color: COLORS.GColorCadetBlue,  light: COLORS.GColorCadetBlue,    bw: COLORS.GColorLightGray }
    };

    /**
     * Snap one channel onto the Pebble-64 grid. `v >> 6` IS the Pebble level (0x00→0,
     * 0x55→1, 0xAA→2, 0xFF→3 — the same shift rgbToGColor8 uses) and `level * 0x55` is its
     * exact inverse, so a value already on the grid is returned unchanged.
     * @param {number} v 0..255 channel value.
     * @returns {number} The channel as 0x00, 0x55, 0xAA or 0xFF.
     */
    function snapChannel(v) {
        return (v >> 6) * 0x55;
    }

    /**
     * Snap a colour onto the Pebble-64 grid. Applied once, at the parse boundary
     * (colorPick), so every colour this module reasons over is a real Pebble value —
     * which is what lighten()'s level arithmetic needs. Changes no pixel (ADR-0003 §5).
     * @param {number} rgb 0xRRGGBB colour.
     * @returns {number} 0xRRGGBB colour with every channel on the Pebble-64 grid.
     */
    function snapColor(rgb) {
        return (snapChannel((rgb >> 16) & 0xFF) << 16)
             | (snapChannel((rgb >> 8) & 0xFF) << 8)
             | snapChannel(rgb & 0xFF);
    }

    /**
     * One Pebble level brighter per channel, saturating at 0xFF (level 3 has nowhere left
     * to go). Only ever fed grid values — a NIGHT_AREA_COLORS constant or a snapped pick —
     * so the level arithmetic is exact.
     * @param {number} rgb 0xRRGGBB colour.
     * @returns {number} The same colour one Pebble level brighter per channel.
     */
    function lighten(rgb) {
        return (lightenChannel((rgb >> 16) & 0xFF) << 16)
             | (lightenChannel((rgb >> 8) & 0xFF) << 8)
             | lightenChannel(rgb & 0xFF);
    }

    /**
     * @param {number} v 0..255 channel value, expected to be on the Pebble-64 grid.
     * @returns {number} The next Pebble level up, or 0xFF when already at the top.
     */
    function lightenChannel(v) {
        return Math.min((v >> 6) + 1, 3) * 0x55;
    }

    // Night base/hatch for the FILLED area on DARK polarity: hand-tuned pairs, keyed by
    // METRIC. Keying on the day fill colour instead is what made an
    // unlisted metric render precip-blue in the C. Hand-tuned per hue, NOT products of
    // lighten() — ADR-0003 §5. Kept as pure pairs: nightAreaColorsFor hands an entry
    // straight back, so an extra key here would ride out into a caller's pair.
    var NIGHT_AREA_COLORS = {
        precip_prob: { base: COLORS.GColorOxfordBlue,     hatch: COLORS.GColorDukeBlue },
        cloud:       { base: COLORS.GColorOxfordBlue,     hatch: COLORS.GColorLiberty },
        wind:        { base: COLORS.GColorArmyGreen,      hatch: COLORS.GColorLimerick },
        uv:          { base: COLORS.GColorImperialPurple, hatch: COLORS.GColorPurple },
        gust:        { base: COLORS.GColorDarkGray,       hatch: COLORS.GColorLightGray },
        pressure:    { base: COLORS.GColorWindsorTan,     hatch: COLORS.GColorOrange },
        feels:       { base: COLORS.GColorLightGray,      hatch: COLORS.GColorWhite },
        dew:         { base: COLORS.GColorMidnightGreen,  hatch: COLORS.GColorCadetBlue }
    };
    // The same night area on LIGHT polarity — a BASE per metric, not a pair, because the
    // hatch comes from deriveNightPair. That is deliberate: these five were
    // eyeballed on hardware as *stored tints*, which is the path that derives, so deriving
    // is what reproduces what was signed off. A hand-written pair here would repaint it.
    // A metric absent from this table keeps its dark pair in both polarities; feels and
    // dew are absent because they never fill, so no light base of its own is reachable. ADR-0003 §5.
    //
    // The light theme draws none of the derived hatches: over a base in the fill's own colour
    // the area's hatch is the full-height night hatch's colour (nightAreaHatch; the owner,
    // 12 Dec), so gust's, which saturates at white, no longer lands on its LightGray
    // underlay. The bases are colours the user approved on hardware: ask before changing one.
    var NIGHT_AREA_LIGHT_BASE = {
        precip_prob: COLORS.GColorCyan,
        cloud:       COLORS.GColorBabyBlueEyes,
        wind:        COLORS.GColorRajah,
        uv:          COLORS.GColorShockingPink,
        gust:        COLORS.GColorLightGray,
        pressure:    COLORS.GColorRajah
    };
    // Full-height night hatch / day line. The day line's polarity swap lives in its B&W arm
    // (forecast_layer.c), so both polarities send DarkGray from here.
    var NIGHT_HATCH_DEFAULT = COLORS.GColorDarkGray;
    var NIGHT_DAY_LINE_DEFAULT = COLORS.GColorDarkGray;

    // --- The graph-colour key vocabulary: 'gc' + slug + role + polarity ---------
    // Concrete per-polarity values, no "auto" sentinel. ADR-0003 §1-§2.

    // The graph metrics, the colour keys' scopes. The settings page names and orders them
    // (page/forecast-graphs/forecast-metrics.js, the same eight: test/forecast-graphs/domain/line-style.test.js); no reader
    // depends on this order.
    var GRAPH_METRICS = ['precip_prob', 'cloud', 'wind', 'uv', 'gust', 'pressure', 'feels', 'dew'];
    // Metric id -> the CamelCase key fragment, and the two scopes that are no metric. The ids
    // are snake_case wire values and would make unreadable key names ('gcPrecip_probLineDark').
    var METRIC_SLUG = {
        precip_prob: 'Precip', cloud: 'Cloud', wind: 'Wind', uv: 'Uv',
        gust: 'Gust', pressure: 'Pressure', feels: 'Feels', dew: 'Dew',
        night: 'Night', temp: 'Temp'
    };
    // The metrics drawn on the TEMPERATURE axis: scaled against the joint band they
    // share with the temp curve (forecast-series.js) and at its curve inset
    // (clay-payload.js), so the gap between the curves is real. None of them fills.
    // Any forecast line may carry one: every line has its own inset byte.
    var TEMP_AXIS_METRIC_IDS = ['feels', 'dew'];
    var TEMP_AXIS_METRICS = {};
    (function () {
        for (var i = 0; i < TEMP_AXIS_METRIC_IDS.length; i++) {
            TEMP_AXIS_METRICS[TEMP_AXIS_METRIC_IDS[i]] = true;
        }
    })();

    /**
     * @param {*} metric A metric id.
     * @returns {boolean} True for a metric drawn on the temperature axis (feels, dew).
     */
    function isTempAxisMetric(metric) {
        return typeof metric === 'string'
            && Object.prototype.hasOwnProperty.call(TEMP_AXIS_METRICS, metric);
    }
    // 'Night' is the night FILL TINT — the base nightAreaColorsFor derives the pair from.
    var METRIC_ROLES = ['Line', 'Fill', 'Night'];
    // What the full-height band owns, under the pseudo-scope 'night'. 'Boundary' is the day
    // line: the name its stored gcNightBoundary* keys keep from the dusk/dawn lines before it.
    var NIGHT_ROLES = ['Hatch', 'Boundary'];
    // What the temperature's line owns, under the pseudo-scope 'temp': its own colour, the one below
    // freezing and the one from 30 °C up (TEMP_STEPS).
    var TEMP_ROLES = ['Line', 'Cold', 'Hot'];
    // Where the line changes colour, in each unit; a step's own row has the warmer colour. The watch
    // has the same two (temp_axis_pad.h).
    var TEMP_STEPS = { c: { cold: 0, hot: 30 }, f: { cold: 32, hot: 86 } };
    // The temperature's built-ins (why these: ADR-0003 §10). The watch draws the same three until
    // the phone has sent its own (persist.c persist_get_temp_colors).
    var TEMP_COLORS = {
        Line: { color: COLORS.GColorRed,            light: COLORS.GColorRed },
        Cold: { color: COLORS.GColorWhite,          light: COLORS.GColorBlack },
        Hot:  { color: COLORS.GColorFashionMagenta, light: COLORS.GColorFashionMagenta }
    };

    // Metric-id membership set. Built from GRAPH_METRICS so a new metric is a one-line
    // change there and nowhere else.
    var IS_GRAPH_METRIC = {};
    (function () {
        var i;
        for (i = 0; i < GRAPH_METRICS.length; i++) { IS_GRAPH_METRIC[GRAPH_METRICS[i]] = true; }
    }());

    /**
     * Is this scope one of the graph metrics? OWN keys only — a bare object literal answers
     * truthy for every Object.prototype name. This does NOT make graphColorDefault total
     * for such a name; the three colour tables have the same hole (ADR-0003 §3, unreached).
     * @param {string} scope Candidate metric id.
     * @returns {boolean} True only for a member of GRAPH_METRICS.
     */
    function isGraphMetric(scope) {
        return Object.prototype.hasOwnProperty.call(IS_GRAPH_METRIC, scope);
    }

    /**
     * The storage key one graph colour lives under.
     * @param {string} scope A metric id from GRAPH_METRICS, 'night' for the full-height band or
     *   'temp' for the temperature's line.
     * @param {string} role 'Line'|'Fill'|'Night' for a metric; 'Hatch'|'Boundary' for 'night';
     *   'Line'|'Cold'|'Hot' for 'temp'.
     * @param {string} suffix Polarity, 'Dark' or 'Light' (renderContextFor's `suffix`).
     * @returns {string} e.g. 'gcPrecipLineDark', 'gcNightHatchLight', 'gcTempColdDark'.
     */
    function graphColorKey(scope, role, suffix) {
        return 'gc' + (METRIC_SLUG[scope] || scope) + role + suffix;
    }

    /**
     * The roles one scope actually gets a KEY for — the settings page's row list.
     * The temperature-axis metrics (feels, dew) are Line-only: they never fill
     * (resolveGraphColors pins fillOn false for them), so a Fill or a night-tint row would
     * offer a colour nothing can paint.
     * @param {string} scope A metric id from GRAPH_METRICS, 'night' or 'temp'.
     * @returns {string[]} The roles, in row order.
     */
    function graphColorRoles(scope) {
        if (scope === 'night') { return NIGHT_ROLES; }
        if (scope === 'temp') { return TEMP_ROLES; }
        return isTempAxisMetric(scope) ? ['Line'] : METRIC_ROLES;
    }

    /**
     * Every graph-colour key. 50 keys: six metrics x three roles x two polarities, the Line
     * pairs of feels and dew, the night band's two pairs and the temperature's three.
     *
     * The schema builds its rows from graphColorRoles per scope; the tests check them against
     * this list, so a new metric or role cannot be added without something failing.
     * @returns {string[]} The keys.
     */
    function graphColorKeys() {
        var keys = [];
        var scopes = GRAPH_METRICS.concat(['night', 'temp']);
        var i, j, roles;
        for (i = 0; i < scopes.length; i++) {
            roles = graphColorRoles(scopes[i]);
            for (j = 0; j < roles.length; j++) {
                keys.push(graphColorKey(scopes[i], roles[j], 'Dark'));
                keys.push(graphColorKey(scopes[i], roles[j], 'Light'));
            }
        }
        return keys;
    }

    /**
     * Every setting of the Graph colors dialog: the colours and Color by temperature. A graph style
     * holds them (graph-styles.js GOVERNED), the dialog's reset puts them back and setup's looks
     * leave them as they are.
     * @returns {string[]} The keys.
     */
    function graphColorSettings() {
        return graphColorKeys().concat([COLOR_BY_TEMP_KEY]);
    }

    /**
     * The built-in colour for one (scope, role, polarity) on a COLOUR render — the schema
     * default, and what graphColorIsDefault compares a stored colour against.
     *
     * DERIVED, never transcribed: every answer comes back out of the three resolvers the
     * renderer itself uses, so editing LINE_COLORS / FILL_COLORS / NIGHT_AREA_COLORS moves
     * the default with it and gust needs no special case (ADR-0003 §3). The appearance
     * contract is pinned in test/forecast-graphs/domain/line-style.test.js, not by a second table here.
     *
     * `suffix` alone names the theme because this is the colour arm: renderContextFor
     * reports isColor true only for 'dark' and 'light', so Dark <-> 'dark' exactly.
     *
     * TOTAL over scopes and roles — an unknown scope falls through to lineColorFor, which
     * is itself total. Callers must NOT add a `||` fallback: GColorBlack is 0x000000.
     *
     * @param {string} scope A metric id from GRAPH_METRICS, 'night' or 'temp'.
     * @param {string} role See graphColorKey.
     * @param {string} suffix 'Dark' or 'Light'.
     * @param {Object} [settings] Clay settings blob; only rainBarColor is read (gust).
     * @returns {number} 0xRRGGBB colour on the Pebble-64 grid.
     */
    function graphColorDefault(scope, role, suffix, settings) {
        var theme = suffix === 'Light' ? 'light' : 'dark';
        if (scope === 'temp') {
            return (TEMP_COLORS[role] || TEMP_COLORS.Line)[theme === 'light' ? 'light' : 'color'];
        }
        if (scope === 'night' && (role === 'Hatch' || role === 'Boundary')) {
            return role === 'Hatch' ? NIGHT_HATCH_DEFAULT : NIGHT_DAY_LINE_DEFAULT;
        }
        if (isGraphMetric(scope) && role === 'Night') { return nightAreaColorsFor(scope, null, theme).base; }
        if (isGraphMetric(scope) && role === 'Fill') { return fillColorFor(scope, true, theme); }
        return lineColorFor(scope, settings || {}, true, theme);
    }

    /**
     * Is the stored colour for one key still the built-in? True when nothing parseable is
     * stored, and when the stored value equals graphColorDefault.
     *
     * gust/Line/Dark answers true for EITHER of its two built-ins (White with multicolour
     * bars, LightGray with solid white ones) so a solid-bar install seeded with White keeps
     * resolving through rainBarColor instead of painting white on white — ADR-0003 §6.
     *
     * @param {Object} settings Clay settings blob.
     * @param {string} scope A metric id from GRAPH_METRICS, 'night' or 'temp'.
     * @param {string} role See graphColorKey.
     * @param {string} suffix 'Dark' or 'Light'.
     * @returns {boolean} True when the user has not moved this colour off its built-in.
     */
    function graphColorIsDefault(settings, scope, role, suffix) {
        var stored = colorPick((settings || {})[graphColorKey(scope, role, suffix)]);
        if (stored === null) { return true; }
        if (scope === 'gust' && role === 'Line' && suffix === 'Dark') {
            return stored === COLORS.GColorWhite || stored === COLORS.GColorLightGray;
        }
        return stored === graphColorDefault(scope, role, suffix, settings);
    }

    /**
     * The colour one graph-colour key resolves to on a COLOUR render: the stored colour, or
     * the built-in when the key is unset or still sitting on it. The built-in arm is not
     * redundant with "just return the stored value" — gust/Line/Dark resolves through
     * rainBarColor rather than through whatever White/LightGray the blob happens to hold.
     * @param {Object} settings Clay settings blob.
     * @param {string} scope A metric id from GRAPH_METRICS, 'night' or 'temp'.
     * @param {string} role See graphColorKey.
     * @param {string} suffix 'Dark' or 'Light'.
     * @returns {number} 0xRRGGBB colour on the Pebble-64 grid.
     */
    function graphColorResolve(settings, scope, role, suffix) {
        var stored = colorPick((settings || {})[graphColorKey(scope, role, suffix)]);
        return (stored === null || graphColorIsDefault(settings, scope, role, suffix))
            ? graphColorDefault(scope, role, suffix, settings)
            : stored;
    }

    /**
     * The night tint for a metric's filled area: the user's own pick, else the fill colour
     * they chose, else null for the metric's hand-tuned built-in triple.
     *
     * THE CASCADE LIVES HERE, at resolve time, and nowhere else — the settings page must
     * never write one graph-colour key on behalf of another, or a carried tint and a chosen
     * one become the same bytes and intent stops being answerable (ADR-0003 §4). Blobs the
     * 1.15.0 page already wrote that way are healed on upgrade by settings/domain/migrations/graph-colors.js'
     * migrateCarriedGraphNightTints.
     *
     * Returning null rather than the base is deliberate: nightAreaColorsFor answers null
     * with the hand-tuned triple verbatim, while a concrete base runs the derive recipe.
     *
     * @param {Object} settings Clay settings blob (gc&lt;Metric&gt;Night and gc&lt;Metric&gt;Fill).
     * @param {string} metric A metric id from GRAPH_METRICS.
     * @param {string} suffix 'Dark' or 'Light'.
     * @returns {number|null} 0xRRGGBB tint, or null for the metric's built-in triple.
     */
    function graphNightTint(settings, metric, suffix) {
        if (!graphColorIsDefault(settings, metric, 'Night', suffix)) {
            return graphColorResolve(settings, metric, 'Night', suffix);   // claimed
        }
        if (!graphColorIsDefault(settings, metric, 'Fill', suffix)) {
            return graphColorResolve(settings, metric, 'Fill', suffix);    // carried
        }
        return null;                                                       // built-in
    }

    /**
     * Did the user CHOOSE this colour, as opposed to being handed it? Telemetry's 'default'
     * vs '#RRGGBB' report reads this.
     *
     * There is exactly one way a stored colour is not a choice — being the built-in. Now
     * that the cascade resolves rather than writes, a value in a tint key got there because
     * someone picked it (ADR-0003 §4).
     *
     * @param {Object} settings Clay settings blob.
     * @param {string} scope A metric id from GRAPH_METRICS, 'night' or 'temp'.
     * @param {string} role See graphColorKey.
     * @param {string} suffix 'Dark' or 'Light'.
     * @returns {boolean} True when the stored colour is the user's own pick.
     */
    function graphColorIsPicked(settings, scope, role, suffix) {
        return !graphColorIsDefault(settings, scope, role, suffix);
    }

    // --- The ordered forecast lines -----------------------------------------
    // ONE home for the per-line eligibility rule its consumers used to restate
    // by hand: a line draws iff its metric is set, not 'off', and not the
    // STORED pick of any EARLIER line (earlier wins; the settings page's
    // display-snap resolves collisions the same way).
    // Consumers: forecast-series.js (the bake), preview-forecast.js (the
    // settings preview — which must match the bake pixel for pixel), and the
    // pickers' exclusion lists via the schema's resolver args.
    // `styleKey` is the line's style picker (the per-line marker styles below).
    var FORECAST_LINES = [
        { key: 'secondaryLine', styleKey: 'secondaryLineStyle' },
        { key: 'thirdLine', styleKey: 'thirdLineStyle' },
        { key: 'fourthLine', styleKey: 'fourthLineStyle' },
        { key: 'fifthLine', styleKey: 'fifthLineStyle' }
    ];
    // The graph styles' spare row (Pebble Time 2, graph-styles.js THE UNION): the weather
    // message's fifth metric row, which no graph's own line is. When the screens' graphs draw
    // five series between them, the settings copy the weather bake reads (weather/
    // graph-style-wire.js weatherSettings) names the fifth under this key. No settings item
    // stores it, so the settings page never has it. The walks that ask what the bake draws
    // (effectiveLineMetric, firstDrawnLine, line-alert.js drawnMetrics) read it after the four
    // lines, as BAKE_LINES.
    var SPARE_LINE = { key: 'spareLine' };
    var BAKE_LINES = FORECAST_LINES.concat([SPARE_LINE]);
    // Style key -> the metric key of the line it styles.
    var LINE_OF_STYLE = {};
    (function () {
        for (var i = 0; i < FORECAST_LINES.length; i++) {
            LINE_OF_STYLE[FORECAST_LINES[i].styleKey] = FORECAST_LINES[i].key;
        }
    })();

    /**
     * The metric one forecast line actually draws: its stored metric, or null
     * when the line is off or repeating an earlier line's stored pick. The spare
     * row (SPARE_LINE) reads the same way, after the four lines.
     * @param {Object} settings Clay settings blob.
     * @param {string} key secondaryLine|thirdLine|fourthLine|fifthLine|spareLine.
     * @returns {string|null} The drawn metric, or null for line-off.
     */
    function effectiveLineMetric(settings, key) {
        var s = settings || {};
        for (var i = 0; i < BAKE_LINES.length; i++) {
            var line = BAKE_LINES[i];
            if (line.key !== key) { continue; }
            var m = s[key];
            if (!m || m === 'off') { return null; }
            for (var j = 0; j < i; j++) {
                if (s[BAKE_LINES[j].key] === m) { return null; }
            }
            return m;
        }
        return null;
    }

    /**
     * The first forecast line the watch draws whose metric passes `test`: THE one walk
     * for "which line draws metric X" (forecast-axis.js, forecast-series.js and the
     * settings page's when-resolvers.js hostLine). A line draws its effectiveLineMetric;
     * the Third and Fourth metric lines (fourthLine / fifthLine) count only with
     * `allLines`, where the watch draws them (WW_LINE_STYLE). It takes that fact as a
     * boolean because each caller reads it its own way. The bake's spare row (SPARE_LINE,
     * set in the bake's settings copy only) counts after them, with `allLines` too.
     * @param {Object} settings Clay settings blob.
     * @param {boolean} allLines Whether the watch draws all four lines.
     * @param {function(string): boolean} test Asked with each drawn metric.
     * @returns {?string} secondaryLine|thirdLine|fourthLine|fifthLine|spareLine, or null.
     */
    function firstDrawnLine(settings, allLines, test) {
        for (var i = 0; i < BAKE_LINES.length; i++) {
            if (i >= 2 && !allLines) { break; }
            var key = BAKE_LINES[i].key;
            var m = effectiveLineMetric(settings, key);
            if (m !== null && test(m)) { return key; }
        }
        return null;
    }

    // --- Per-line marker styles (wire bytes [9..11]) -----------------------
    // One setting per configurable line, six values: 'line' (thin solid),
    // 'bold' (thick solid), 'dots' (square dots), 'x' (little x marks), and
    // 'stripeTop' / 'stripeBottom' (a thin band of hourly cells along that edge
    // of the plot, shaded by value). The wire byte packs kind | (field << 2);
    // the kind bits are chart.h's ChartLineStyle values (0 solid, 1 dots, 2 x,
    // 3 stripe — never renumber either side). The field is the stroke width for
    // solid kinds (odd widths only: the SDK rounds even stroke widths down) and
    // the edge for the stripe (1 = top, 0 = bottom). A watch that predates the
    // stripe folds kind 3 to a solid line (persist.h line_style_kind).
    var LINE_STYLE_KINDS = { line: 0, bold: 0, dots: 1, x: 2, stripeTop: 3, stripeBottom: 3 };
    var LINE_STYLE_WIDTHS = { line: 1, bold: 3, stripeTop: 1 };
    // Defaults reproduce the pre-feature look: solid 1 px main line, dotted
    // second line — and the third and fourth metric lines as x marks. None is a
    // stripe, so every default suits every metric (a stripe needs an intensity
    // metric, metricAllowsStripe below). The fourth debuted as a top stripe
    // until 1.23.1; settings/domain/migrations/line-styles.js' migrateFifthLineStyleDefault moves the
    // seeded 'stripeTop' of a fourth line that is off onto 'x'. persist.c's
    // persist_get_fifth_line_style mirrors this default for an unset slot.
    var LINE_STYLE_DEFAULTS = {
        secondaryLineStyle: 'line',
        thirdLineStyle: 'dots',
        fourthLineStyle: 'x',
        fifthLineStyle: 'x'
    };

    // --- Which metrics a stripe can show -----------------------------------
    // A stripe shades each hour by HOW MUCH of the metric there is, so it reads
    // only for an intensity with a real zero: the rain-chance and cloud-cover
    // percentages, the UV index, wind and gusts. Not feels-like or dew point
    // (drawn against today's temperature band: no zero, and "more" is not
    // "stronger") and not pressure (band-scaled; its trend is the story, not its
    // size). THE one source: the settings page's style options (forecast-hints.js
    // 'lineStyleOptions') and its fill-row gate, the bake (lineStyleValue — the
    // wire's style bytes, the fill flag, the top-stripe band), the settings
    // preview and telemetry all ask here, so none of them can draw or report a
    // stripe the others would not.
    var STRIPE_METRIC_IDS = ['precip_prob', 'cloud', 'wind', 'gust', 'uv'];
    var STRIPE_METRICS = {};
    (function () {
        for (var i = 0; i < STRIPE_METRIC_IDS.length; i++) {
            STRIPE_METRICS[STRIPE_METRIC_IDS[i]] = true;
        }
    })();

    /**
     * Can a line of this metric be drawn as a stripe?
     * @param {*} metric A metric id.
     * @returns {boolean} True for an intensity metric (STRIPE_METRIC_IDS).
     */
    function metricAllowsStripe(metric) {
        return typeof metric === 'string'
            && Object.prototype.hasOwnProperty.call(STRIPE_METRICS, metric);
    }

    /**
     * Is this style value one of the two stripes? OWN keys only on the kind table.
     * @param {*} style A style value.
     * @returns {boolean} True for 'stripeTop' and 'stripeBottom'.
     */
    function isStripeValue(style) {
        return Object.prototype.hasOwnProperty.call(LINE_STYLE_KINDS, style)
            && LINE_STYLE_KINDS[style] === 3;
    }

    /**
     * Is this style value a solid line, thin or thick (not marks, not a stripe)? OWN keys only
     * on the kind table.
     * @param {*} style A style value.
     * @returns {boolean} True for 'line' and 'bold'.
     */
    function isSolidValue(style) {
        return Object.prototype.hasOwnProperty.call(LINE_STYLE_KINDS, style)
            && LINE_STYLE_KINDS[style] === 0;
    }

    /**
     * The style a line falls back to when its metric cannot be a stripe: its
     * built-in when that is not a stripe, else a thin line. The same answer the
     * settings page's display-snap gives (the item default when the options still
     * carry it, else the first option, 'line'), so the page shows what the watch draws.
     * @param {string} key secondaryLineStyle|thirdLineStyle|fourthLineStyle|fifthLineStyle.
     * @returns {string} A non-stripe style value.
     */
    function nonStripeStyle(key) {
        var d = LINE_STYLE_DEFAULTS[key];
        return isStripeValue(d) ? 'line' : d;
    }

    /**
     * The effective style value for one line-style key: the stored value when
     * it is a known style, else the key's built-in default — and never a stripe
     * for a line whose metric cannot be one (metricAllowsStripe): that resolves to
     * nonStripeStyle, so a stored stripe left over from another metric can never
     * reach the watch. OWN keys only on the kind table — a bare object literal
     * answers truthy for every Object.prototype name.
     * @param {Object} settings Clay settings blob (the style key and its line's metric).
     * @param {string} key secondaryLineStyle|thirdLineStyle|fourthLineStyle|fifthLineStyle.
     * @returns {string} 'line'|'bold'|'dots'|'x'|'stripeTop'|'stripeBottom'.
     */
    function lineStyleValue(settings, key) {
        var s = settings || {};
        var v = Object.prototype.hasOwnProperty.call(LINE_STYLE_KINDS, s[key])
            ? s[key] : LINE_STYLE_DEFAULTS[key];
        if (isStripeValue(v) && !metricAllowsStripe(s[LINE_OF_STYLE[key]])) {
            return nonStripeStyle(key);
        }
        return v;
    }

    /**
     * Is this line drawn as a stripe (either edge) rather than a stroke or marks?
     * @param {Object} settings Clay settings blob.
     * @param {string} key secondaryLineStyle|thirdLineStyle|fourthLineStyle|fifthLineStyle.
     * @returns {boolean} True for 'stripeTop' and 'stripeBottom'.
     */
    function isStripeStyle(settings, key) {
        return isStripeValue(lineStyleValue(settings, key));
    }

    /**
     * The packed wire/persist byte for one line-style key (layout above).
     * @param {Object} settings Clay settings blob.
     * @param {string} key secondaryLineStyle|thirdLineStyle|fourthLineStyle|fifthLineStyle.
     * @returns {number} kind | (field << 2) — stroke width, or the stripe's edge.
     */
    function lineStyleByte(settings, key) {
        var v = lineStyleValue(settings, key);
        var width = Object.prototype.hasOwnProperty.call(LINE_STYLE_WIDTHS, v)
            ? LINE_STYLE_WIDTHS[v] : 0;
        return LINE_STYLE_KINDS[v] | (width << 2);
    }

    /**
     * What this watch is ACTUALLY rendering — the ONE authority every graph-colour consumer
     * asks instead of re-deriving it. Never re-derive these three: the wire and telemetry
     * did once and diverged (ADR-0003 §8).
     *
     * `theme` is the FOLDED theme (aplite has the light polarity compiled out, so resolving
     * off settings.theme would send black lines to a black background). `isColor` is the
     * EFFECTIVE colour flag — colour hardware only counts when the theme isn't B&W, so
     * `caps.color` is the DISPLAY's colour capability and the bw/bw-light fold is applied
     * here, exactly as it is for a real watch. `suffix` is the polarity half of every key
     * name, off the folded theme, so the pick that is read is the pick that is painted.
     *
     * The target comes as its capabilities, so the phone (config-ui computeEnv of the
     * connected watch: forecast-graphs/domain/graph-wire.js, telemetry) and the settings page (its own
     * env) ask the one question the same way.
     *
     * @param {Object} settings Clay settings blob; only `theme` is read.
     * @param {{color: boolean, themePolarity: boolean}} caps config-ui computeEnv() facts,
     *   or any object carrying these two: whether the target renders in colour at all, and
     *   whether it ships the light polarity (false folds light→dark).
     * @returns {{theme: string, isColor: boolean, suffix: string}} The render context.
     */
    function renderContextFor(settings, caps) {
        var theme = effectiveTheme((settings || {}).theme || 'dark', Boolean(caps.themePolarity));
        return {
            theme: theme,
            isColor: drawsColor(caps, theme),
            suffix: isLightPolarity(theme) ? 'Light' : 'Dark'
        };
    }

    /**
     * Line/dot colour for a metric, resolved for the platform + theme. Both isColor and
     * theme must come from renderContextFor() — the EFFECTIVE flag and the FOLDED theme, so
     * bw/bw-light take the `!isColor` arm and never reach the light-variant branch.
     * TOTAL: an unknown metric answers the theme foreground. ADR-0003 §6.
     * @param {string} metric precip_prob|wind|gust|uv.
     * @param {Object} settings Clay settings (reads rainBarColor for gust).
     * @param {boolean} isColor Effective colour display?
     * @param {string} [theme] 'dark'|'light'|'bw'|'bw-light'; defaults to 'dark' (no flip) when omitted.
     * @returns {number} 0xRRGGBB colour.
     */
    function lineColorFor(metric, settings, isColor, theme) {
        theme = theme || 'dark';
        var result;
        if (!isColor) {
            result = COLORS.GColorWhite;
        } else if (metric === 'gust') {
            // Gust dodges whichever grey the rain bars use — the one built-in that reads
            // another live setting. Light polarity is black either way (ADR-0003 §6);
            // White falls through to resolveInk, which flips it there.
            result = (!isLightPolarity(theme) && settings.rainBarColor === 'white')
                ? COLORS.GColorLightGray
                : COLORS.GColorWhite;
        } else {
            var entry = LINE_COLORS[metric];
            if (!entry) {
                result = COLORS.GColorWhite;
            } else if (isLightPolarity(theme) && entry.hasOwnProperty('light')) {
                // Presence, not truthiness: GColorBlack is 0x000000, so `entry.light &&`
                // silently drops a black light-variant back to the dark colour.
                result = entry.light;
            } else {
                result = entry.color;
            }
        }
        return resolveInk(result, theme);
    }

    /**
     * Area-fill colour for a metric, resolved for the platform + theme. B&W ignores theme
     * (always LightGray); the light-polarity arm is the brighter tint. NOT total — answers
     * undefined for an unknown metric, so callers must handle that explicitly.
     * @param {string} metric precip_prob|wind|gust|uv.
     * @param {boolean} isColor Colour display?
     * @param {string} [theme] 'dark'|'light'|'bw'|'bw-light'; defaults to 'dark' (no light variant) when omitted.
     * @returns {number|undefined} 0xRRGGBB colour, or undefined for an unknown metric.
     */
    function fillColorFor(metric, isColor, theme) {
        theme = theme || 'dark';
        var entry = FILL_COLORS[metric];
        if (!entry) { return undefined; }
        if (!isColor) { return entry.bw; }
        return isLightPolarity(theme) ? entry.light : entry.color;
    }

    /**
     * Read one graph-colour setting. The page writes a '#RRGGBB' STRING, but a numeric
     * defaultValue or a hand-written fixture can seed an int, so tolerate both. null means
     * "nothing usable stored"; every caller answers that with the built-in.
     *
     * THE snap boundary: every colour this module hands out is on the Pebble-64 grid
     * because it passed through here. Defensive (page swatches already are), but fixtures
     * and older blobs need not be, and lighten() is only exact on grid values.
     *
     * @param {*} v Stored setting value.
     * @returns {number|null} 0xRRGGBB on the Pebble-64 grid, or null when nothing parses.
     */
    function colorPick(v) {
        if (typeof v === 'number' && isFinite(v)) { return snapColor(v); }
        if (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v)) {
            return snapColor(parseInt(v.charAt(0) === '#' ? v.slice(1) : v, 16));
        }
        return null;
    }

    /**
     * The night base/hatch for the filled area under the night hours.
     *
     * A tint equal to the metric's built-in base returns that polarity's built-in pair
     * VERBATIM rather than re-deriving it: half of the DARK pairs do not survive a
     * round-trip through deriveNightPair, so re-deriving would repaint blobs nobody has
     * touched. (The light built-ins are derived by construction, so there the two agree.)
     *
     * @param {string} metric The secondary line's metric (precip_prob|wind|gust|uv|pressure|feels|dew).
     * @param {number|null} tint The 0xRRGGBB night-fill tint, or null for the built-in.
     * @param {string} [theme] 'dark'|'light'|'bw'|'bw-light'; defaults to 'dark' (the
     *   hand-tuned pairs) when omitted.
     * @returns {{base: number, hatch: number}} Two 0xRRGGBB colours.
     */
    function nightAreaColorsFor(metric, tint, theme) {
        // TOTAL: an unknown metric (a blob naming a metric this build dropped) takes the
        // precip entry, which is the arm forecast_layer.c fell through to. OWN keys only —
        // a bare object literal answers truthy for every Object.prototype name.
        var has = Object.prototype.hasOwnProperty;
        var key = has.call(NIGHT_AREA_COLORS, metric) ? metric : 'precip_prob';
        // Presence, not truthiness — a light base of GColorBlack is 0x000000. The light
        // built-in IS deriveNightPair applied to its base, so the short-circuit below
        // compares against the base the polarity in hand actually paints.
        var builtin = (isLightPolarity(theme || 'dark') && has.call(NIGHT_AREA_LIGHT_BASE, key))
            ? deriveNightPair(NIGHT_AREA_LIGHT_BASE[key])
            : NIGHT_AREA_COLORS[key];
        if (tint === null || tint === undefined || tint === builtin.base) { return builtin; }
        return deriveNightPair(tint);
    }

    /**
     * The night pair for an arbitrary tint: the hatch one Pebble level above its underlay.
     * This is NOT the recipe the DARK built-ins came from — half of them do not survive a
     * round-trip through it, which is why nightAreaColorsFor returns those verbatim.
     * ADR-0003 §5.
     * @param {number} tint 0xRRGGBB base, on the Pebble-64 grid.
     * @returns {{base: number, hatch: number}} Two 0xRRGGBB colours.
     */
    function deriveNightPair(tint) {
        return { base: tint, hatch: lighten(tint) };
    }

    /**
     * The filled area's night hatch, decided here once: the watch draws the colour it is sent
     * and the settings preview draws the same (ADR-0003 §7). Over a night base in the fill's
     * own colour only a hatch shows the night, so the area keeps one: the dark pair's own on a
     * dark theme, and on a light one the full-height night hatch's colour (Dark gray unless
     * picked), the dots the watch drew there before the base covered the night hatch (the
     * owner, 12 Dec). Over any other base it has none, sent as the base's own colour: dots in
     * the colour they are drawn over draw nothing, so the watch needs no test of its own.
     * @param {{base: number, hatch: number}} area nightAreaColorsFor's pair.
     * @param {number} fill The fill colour a colour render draws.
     * @param {number} nightHatch The resolved full-height night hatch colour.
     * @param {string} theme The folded theme (renderContextFor).
     * @returns {number} 0xRRGGBB colour on the Pebble-64 grid.
     */
    function nightAreaHatch(area, fill, nightHatch, theme) {
        if (area.base !== fill) { return area.base; }
        return isLightPolarity(theme) ? nightHatch : area.hatch;
    }

    /**
     * Resolve the four night colours for the wire.
     *
     * No B&W arm and no isColor gate, deliberately: a B&W watch or bw/bw-light theme
     * discards all four and paints from its own constants, so a "B&W-honest" set was
     * bytes no watch ever read. These bytes describe colours that render mode ignores.
     *
     * @param {Object} settings Clay settings blob (the gcNightHatch / gcNightBoundary keys
     *   and the gc&lt;Metric&gt;Night / gc&lt;Metric&gt;Fill pair, both polarities).
     * @param {{suffix: string, theme: string}} cx renderContextFor() result — the polarity
     *   suffix and theme are read from the FOLDED theme, so an aplite light install looks
     *   up the Dark colours it can paint.
     * @param {string} metric The secondary line's metric, which keys the night area.
     * @returns {{hatch: number, dayLine: number, areaBase: number, areaHatch: number}}
     *   Four 0xRRGGBB colours; areaHatch equals areaBase where the area draws no hatch.
     */
    function resolveNightColors(settings, cx, metric) {
        var area = nightAreaColorsFor(metric, graphNightTint(settings, metric, cx.suffix), cx.theme);
        var hatch = graphColorResolve(settings, 'night', 'Hatch', cx.suffix);
        // Against the fill a colour render draws (resolveGraphColors' `fill` there), so the tail
        // stays the polarity's on a B&W render too, which discards it.
        var fill = graphColorResolve(settings, metric, 'Fill', cx.suffix);
        return {
            hatch: hatch,
            dayLine: graphColorResolve(settings, 'night', 'Boundary', cx.suffix),
            areaBase: area.base,
            areaHatch: nightAreaHatch(area, fill, hatch, cx.theme)
        };
    }

    /**
     * Resolve the graph's line styling from settings alone (no weather data), for a target
     * described by its capabilities: the connected watch on the phone (forecast-graphs/domain/graph-wire.js
     * packs this answer, with config-ui computeEnv of the watch) and the platform the
     * settings page previews. One body, so the preview and the wire run the SAME
     * resolution rather than two copies of it (ADR-0003 §8).
     *
     * CONTRACT: every colour handed back is 0xRRGGBB on the Pebble-64 grid, so nothing
     * downstream has to quantize again.
     *
     * @param {Object} settings Clay settings blob (theme, secondaryLine, thirdLine,
     *   fourthLine, fifthLine, secondaryLineFill, secondaryLineStyle, rainBarColor,
     *   colorByTemp and the gc* graph-colour keys).
     * @param {{color: boolean, themePolarity: boolean, lineStyles: boolean}} caps config-ui
     *   computeEnv() facts, or any object carrying these three; see renderContextFor.
     *   `lineStyles` is the WW_LINE_STYLE mirror: only an explicit false (aplite) ignores
     *   the stored styles, so a stripe picked on a colour watch paired to the same phone
     *   cannot switch an aplite fill off.
     * @returns {{secondary: number, fill: number, third: number, fourth: number,
     *   fifth: number, fillOn: boolean, night: Object, temp: Object}} Four 0xRRGGBB line
     *   colours, the fill colour, the resolved fill flag, the night colours (see
     *   resolveNightColors) and the temperature's (see resolveTempColors).
     */
    function resolveGraphColors(settings, caps) {
        var cx = renderContextFor(settings, caps);
        var secMetric = settings.secondaryLine;
        var thirdMetric = settings.thirdLine;
        /**
         * One line/fill colour, for the metric that owns it and the polarity this watch
         * actually renders. A B&W render reads NO stored colour — these three bytes are
         * still painted there (unlike the night tail), from the built-in B&W arms, which is
         * where resolveInk's white -> black flip lives. A colour render needs no flip: the
         * light-polarity built-ins are already concrete per-polarity values.
         *
         * @param {string} scope The metric this colour belongs to.
         * @param {string} role 'Line' or 'Fill'.
         * @returns {number} 0xRRGGBB colour on the Pebble-64 grid.
         */
        function resolved(scope, role) {
            if (!cx.isColor) {
                // fillColorFor is not total; lineColorFor is, so it answers for both roles.
                // Explicit undefined check, not `||` — GColorBlack is 0x000000.
                var bw = role === 'Fill' ? fillColorFor(scope, false, cx.theme) : undefined;
                return bw === undefined ? lineColorFor(scope, settings, false, cx.theme) : bw;
            }
            return graphColorResolve(settings, scope, role, cx.suffix);
        }
        return {
            secondary: resolved(secMetric, 'Line'),
            fill: resolved(secMetric, 'Fill'),
            third: resolved(thirdMetric, 'Line'),
            fourth: resolved(settings.fourthLine, 'Line'),
            fifth: resolved(settings.fifthLine, 'Line'),
            night: resolveNightColors(settings, cx, secMetric),
            temp: resolveTempColors(settings, cx.suffix),
            fillOn: mainLineFills(settings, caps)
        };
    }

    /**
     * Whether the Main metric's line fills the area under it: THE authoritative gate on
     * feels/dew never filling (ADR-0003 §6) — the config UI also hides and clears the toggle,
     * but a blob stored before that landed, or any future caller, still cannot turn it on. A
     * stripe-styled main line has no curve to fill below, so it never fills either (only an
     * explicit lineStyles false, aplite, ignores the stored style). The fill flag the wire
     * packs (resolveGraphColors) and the words the settings page describes a graph with
     * (page/settings/wizard/wizard-forecast.js) both read it.
     * @param {Object} settings Clay settings (secondaryLine, secondaryLineFill,
     *   secondaryLineStyle).
     * @param {?{lineStyles: boolean}} caps computeEnv() facts; none reads as a watch that
     *   draws the styles.
     * @returns {boolean}
     */
    function mainLineFills(settings, caps) {
        var styled = !(caps && caps.lineStyles === false);
        return Boolean(settings.secondaryLineFill) && !isTempAxisMetric(settings.secondaryLine)
            && !(styled && isStripeStyle(settings, 'secondaryLineStyle'));
    }

    // The graph's switch Color by temperature.
    var COLOR_BY_TEMP_KEY = 'colorByTemp';

    /**
     * Whether a graph's temperature line has colours of its own below freezing and from 30 °C
     * (86 °F) up: on unless it was switched off, so a graph stored before the switch has them too.
     * @param {Object} settings Clay settings (colorByTemp).
     * @returns {boolean}
     */
    function colorByTemp(settings) {
        return settings[COLOR_BY_TEMP_KEY] !== false;
    }

    /**
     * The colours the temperature's line draws in, by its value (TEMP_STEPS): the picked ones, or
     * the line's own at every temperature while Color by temperature is off, which is all the watch
     * needs to know of the switch. No B&W arm, as for the night colours (resolveNightColors): a
     * Black & White render draws the line in its one ink and reads none of the three.
     * @param {Object} settings Clay settings blob (colorByTemp and the gcTemp* keys).
     * @param {string} suffix 'Dark' or 'Light' (renderContextFor's `suffix`).
     * @returns {{cold: number, line: number, hot: number}} Three 0xRRGGBB colours.
     */
    function resolveTempColors(settings, suffix) {
        var line = graphColorResolve(settings, 'temp', 'Line', suffix);
        var steps = colorByTemp(settings);
        return {
            cold: steps ? graphColorResolve(settings, 'temp', 'Cold', suffix) : line,
            line: line,
            hot: steps ? graphColorResolve(settings, 'temp', 'Hot', suffix) : line
        };
    }

    var api = {
        renderContextFor: renderContextFor,
        resolveGraphColors: resolveGraphColors,
        mainLineFills: mainLineFills,
        COLOR_BY_TEMP_KEY: COLOR_BY_TEMP_KEY,
        colorByTemp: colorByTemp,
        TEMP_STEPS: TEMP_STEPS,
        GRAPH_METRICS: GRAPH_METRICS,
        METRIC_SLUG: METRIC_SLUG,
        METRIC_ROLES: METRIC_ROLES,
        NIGHT_ROLES: NIGHT_ROLES,
        graphColorKey: graphColorKey,
        graphColorRoles: graphColorRoles,
        graphColorKeys: graphColorKeys,
        graphColorSettings: graphColorSettings,
        graphColorDefault: graphColorDefault,
        graphColorIsDefault: graphColorIsDefault,
        graphNightTint: graphNightTint,
        graphColorIsPicked: graphColorIsPicked,
        FORECAST_LINES: FORECAST_LINES,
        SPARE_LINE: SPARE_LINE,
        BAKE_LINES: BAKE_LINES,
        TEMP_AXIS_METRIC_IDS: TEMP_AXIS_METRIC_IDS,
        isTempAxisMetric: isTempAxisMetric,
        effectiveLineMetric: effectiveLineMetric,
        firstDrawnLine: firstDrawnLine,
        LINE_STYLE_DEFAULTS: LINE_STYLE_DEFAULTS,
        STRIPE_METRIC_IDS: STRIPE_METRIC_IDS,
        metricAllowsStripe: metricAllowsStripe,
        isStripeValue: isStripeValue,
        isSolidValue: isSolidValue,
        lineStyleValue: lineStyleValue,
        lineStyleByte: lineStyleByte,
        isStripeStyle: isStripeStyle,
        LINE_COLORS: LINE_COLORS,
        FILL_COLORS: FILL_COLORS,
        colorPick: colorPick,
        lineColorFor: lineColorFor,
        fillColorFor: fillColorFor,
        nightAreaColorsFor: nightAreaColorsFor,
        lighten: lighten
    };

    // Dual-context export — mirrors the tail of src/pkjs/alerts/domain/status-thresholds.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.LineStyle = api;
    }
})();
