// src/pkjs/page/forecast-graphs/graphs-schema.js — ES5, PKJS-parsed. The forecast graphs: the list
// of your graphs, a graph's dialog, its lines' dialogs and its colors'.
// The graph-colour vocabulary: the storage key behind every picker, the roles each
// metric actually owns, and the built-in colour each one defaults to. All of it comes
// from line-style.js — the module that RESOLVES these keys for the watch's wire
// (forecast-graphs/domain/graph-wire.js packs its answer) — so the settings page cannot offer a colour
// the renderer doesn't know, miss one it does, or carry a transcribed default hex that
// drifts away from what the graph paints.
var lineStyle = require('../../forecast-graphs/domain/line-style.js');
// The lines' Visible values keys (line-alert.js): a pick there can add a metric to the screens.
var LINE_ALERT = require('../../alerts/domain/line-alert.js');
// Bars from [Bottom | Top]: the values, from the module whose reading the wire packs
// (forecast-graphs/domain/graph-wire.js).
var DRAW_FROM = require('../../forecast-graphs/domain/draw-from.js');
// The forecast's left axis options (emery only): their keys and values.
var FORECAST_AXIS = require('../../forecast-graphs/domain/forecast-axis.js');
// The long time span's whole hours (the Forecast card's intro names the most it shows).
var spanHours = require('../../weather/domain/forecast-span-hours.js');
var NAME_MAX = require('../../layout/domain/screens.js').NAME_MAX;
var rainBarHints = require('./rain-bar-hints.js');
var BARS_TOP_HINT = rainBarHints.BARS_TOP_HINT;
var MULTICOLOR_HINT = rainBarHints.MULTICOLOR_HINT;
var WHITE_HINT = rainBarHints.WHITE_HINT;
var SCALE_NOTE = rainBarHints.SCALE_NOTE;
var BW_LEGEND = rainBarHints.BW_LEGEND;
// The gates and copy links the schema's modules share.
var gates = require('../settings/schema-gates.js');
var COLOR_THEME_WHEN = gates.COLOR_THEME_WHEN;
var LINE_STYLES_WHEN = gates.LINE_STYLES_WHEN;
var GRAPH_STYLES_WHEN = gates.GRAPH_STYLES_WHEN;
var DATA_SOURCES_LINK = gates.DATA_SOURCES_LINK;
var alsoWhen = gates.alsoWhen;
// The Forecast tab's line rows (page/forecast-graphs/forecast-lines-schema.js): the rows each metric
// picker carries (Line style, Draw from, the graph scales, Visible values), the metric
// pickers' derived hint and the two stripe styles the Area fill row reads.
var forecastLines = require('./forecast-lines-schema.js');
var METRIC_HINT_FROM = forecastLines.METRIC_HINT_FROM;
var STRIPE_STYLES = forecastLines.STRIPE_STYLES;
var lineStyleCopy = forecastLines.lineStyleCopy;
var lineFromCopies = forecastLines.lineFromCopies;
var WIND_SCALE_HINTS_KPH = forecastLines.WIND_SCALE_HINTS_KPH;
var WIND_SCALE_HINTS_MPH = forecastLines.WIND_SCALE_HINTS_MPH;
var WIND_SCALE_HINTS_KNOTS = forecastLines.WIND_SCALE_HINTS_KNOTS;
var windScaleCopy = forecastLines.windScaleCopy;
var pressureScaleCopy = forecastLines.pressureScaleCopy;
var lineShowCopy = forecastLines.lineShowCopy;

// Every watch without graph styles (all but the Pebble Time 2, and one the page cannot name): its one
// graph's dialog keeps Day / night shading, which the Pebble Time 2 sets on each screen
// (docs/adr/0017).
var NO_GRAPH_STYLES_WHEN = {not: GRAPH_STYLES_WHEN};

// The ten rows of the Graph colors dialog, each opening its own sheet. The temperature, which
// every graph draws, comes first, then the eight metrics, labelled and ordered exactly like the
// metric pickers offer them (forecast-metrics.js, their one table — a user reads the two lists
// together), then the full-height night band. `scope` is line-style.js' vocabulary: 'temp', a
// metric id or 'night'.
// A row is NOT gated on the metric being selected — its colours are configurable before
// it is picked, and the feels row simply has fewer pickers in its sheet.
var FORECAST_METRICS = require('./forecast-metrics.js');
var GRAPH_COLOR_ROWS = [{scope: 'temp', sheetId: 'gcTemp', label: 'Temperature'}]
    .concat(FORECAST_METRICS.METRICS.map(function (m) {
        return {scope: m.id, sheetId: 'gc' + lineStyle.METRIC_SLUG[m.id], label: m.label};
    }), [{scope: 'night', sheetId: 'gcNight', label: 'Night shading'}]);
// What each role is called and explained as inside a sheet. Keyed by line-style.js'
// role names, so a role it stops handing out simply stops being rendered.
var GRAPH_ROLE_LABELS = {
    Line: 'Line',
    // One term for the Main metric's toggle and its colour (direction-neutral: with
    // Draw from on Top the fill hangs with its line).
    Fill: 'Area fill',
    Night: 'Night fill tint',
    Hatch: 'Night hatch',
    Boundary: 'Day line',
    Cold: 'Below freezing',
    Hot: 'Hot'
};
var GRAPH_ROLE_HINTS = {
    Fill: 'Only drawn while this is the Main metric and “Area fill” is on.',
    Night: 'Colors the filled area during the night hours. Until you pick a color here, it uses the fill color.',
    Hatch: 'Only drawn while “Day / night shading” is on.',
    Boundary: 'The line at midnight. Only drawn while “Day / night shading” is on.',
    // The two temperatures are line-style.js TEMP_STEPS'.
    Cold: 'Below 0\u00a0°C (32\u00a0°F).',
    Hot: '30\u00a0°C (86\u00a0°F) and above.'
};

/**
 * One graph colour = TWO picker rows on the same label, gated on the theme's polarity
 * so exactly one is ever visible and a Dark <-> Light switch never loses a tuned set
 * (the colorUSFederal idiom below). The default is the CONCRETE built-in from
 * line-style.js, so the picker opens with the colour the graph draws today already
 * highlighted — there is no "Auto" sentinel to name any more.
 * @param {string} scope A metric id, 'night' or 'temp' (line-style.js' graphColorKey vocabulary).
 * @param {string} role 'Line'|'Fill'|'Night' for a metric; 'Hatch'|'Boundary' for 'night';
 *   'Line'|'Cold'|'Hot' for 'temp'.
 * @returns {Object[]} The two schema items, Dark first.
 */
function graphColorPair(scope, role) {
    var pol = [['dark', 'Dark'], ['light', 'Light']], rows = [], i;
    for (i = 0; i < pol.length; i++) {
        rows.push({
            type: 'color',
            messageKey: lineStyle.graphColorKey(scope, role, pol[i][1]),
            label: GRAPH_ROLE_LABELS[role],
            hint: GRAPH_ROLE_HINTS[role] || null,
            // The INT form, like colorUSFederal below: deriveDefaults seeds the int,
            // the page hydrates it to '#RRGGBB' and parseResponse converts it back.
            // No settings blob is passed — gust's dark line reads rainBarColor at
            // RESOLVE time, and a schema default is a constant, so this row gets the
            // multicolour-bars value; graphColorIsDefault counts BOTH of its built-in
            // greys as "still the default", so a white-bar install is not misread.
            defaultValue: lineStyle.graphColorDefault(scope, role, pol[i][1], null),
            capabilities: ['COLOR'],
            showWhen: {all: [{key: 'theme', eq: pol[i][0]}]}
        });
        // The night tint is the one graph colour whose picker paints something other
        // than its stored value: it cascades from the metric's fill until it is picked
        // in its own right (line-style.js' graphNightTint), so the swatch shown as
        // highlighted has to be the cascaded colour, not the untouched key. The
        // polarity comes from this row's own gate rather than the live theme — the two
        // rows of the pair are edited independently. ('Night' is a metric role only:
        // graphColorRoles('night') is Hatch/Boundary, so the band never lands here.)
        if (role === 'Night') {
            rows[rows.length - 1].displayFrom = {
                resolver: 'graphNightTint',
                args: {scope: scope, suffix: pol[i][1]}
            };
        }
    }
    return rows;
}

/**
 * The Temperature colors sheet's switch, over its pickers: off, the line keeps its one colour and
 * the two others' pickers are gone.
 * @returns {Object} Schema item.
 */
function colorByTempRow() {
    return {
        type: 'toggle',
        messageKey: lineStyle.COLOR_BY_TEMP_KEY,
        label: 'Color by temperature',
        defaultValue: true,
        hint: 'The temperature line changes its color below freezing and when it\'s hot.'
    };
}

/**
 * The header of a colour dialog's card, with the reset of what the card holds at its right as in
 * every card's: never in the dialog's own header (the owner, 23 Dec 2026).
 * @param {{action: string, arg: (string|undefined), label: string}} labelAction The reset.
 * @returns {Object} Schema item.
 */
function colorsHead(labelAction) {
    return {type: 'subheader', text: 'Colors', labelAction: labelAction};
}

/**
 * One row's colour sheet: a card with every picker that row owns (the temperature's under its
 * switch) and, in its header, the reset for exactly those keys. BOTH gates are set —
 * buildSectionBody and renderEditModal test sec.showWhen first, so capabilities alone would
 * not gate a section. The preview is the dialog's own pinned header (pinBlock), which lets go
 * while the 64-swatch palette is open; a sticky block over the rows (blockBefore) would cover
 * part of the palette on a narrow phone.
 * @param {Object} row An entry of GRAPH_COLOR_ROWS.
 * @returns {Object} A sheetOnly schema section.
 */
function graphColorSheet(row) {
    var temp = row.scope === 'temp';
    var items = temp ? [colorByTempRow()] : [];
    lineStyle.graphColorRoles(row.scope).forEach(function (role) {
        var pair = graphColorPair(row.scope, role);
        // The two steps' pickers show only while the line draws in them (line-style.js colorByTemp).
        if (temp && role !== 'Line') { alsoWhen(pair, {key: lineStyle.COLOR_BY_TEMP_KEY, eq: true}); }
        items = items.concat(pair);
    });
    var keys = items.map(function (item) { return item.messageKey; });
    return {
        sheetOnly: true,
        sheetId: row.sheetId,
        title: row.label + ' colors',
        capabilities: ['COLOR'],
        showWhen: COLOR_THEME_WHEN,
        // The temperature's pins a sample that runs from frost to heat, so every colour shows.
        pinBlock: temp ? 'temperaturePreview' : 'forecastPreview',
        items: [colorsHead({action: 'resetGraphColors', arg: keys.join(','), label: 'Reset to defaults'})]
            .concat(items)
    };
}

/**
 * One row of the Graph colors dialog: label, a preview of the colours behind it, a chevron.
 * @param {Object} row An entry of GRAPH_COLOR_ROWS.
 * @param {boolean} joins Whether the row joins the one above (no divider).
 * @returns {Object} Schema item.
 */
function graphColorRow(row, joins) {
    var item = {
        type: 'sheet',
        sheetId: row.sheetId,
        label: row.label,
        // A `sheet` row has no messageKey, and the engine merges the item's (absent) one
        // UNDER these args — so `scope` is the resolver's ONLY way to know which row it
        // is badging.
        editBadgeFrom: {resolver: 'graphColorSwatch', args: {scope: row.scope}}
    };
    if (joins) { item.joinPrevious = true; }
    return item;
}
// "up to 66": a full feed on the whole screen (High and low On graph or Off). The Forecast length
// is each screen's own (docs/adr/0016), set in the screen editor (screens-page.js), on emery only
// (env.forecastSpan: the 640 / 536 B inboxes of every other watch cannot take the long span).
var FORECAST_INTRO = 'The forecast graph shows up to 24 hours ahead. On Pebble Time 2 each screen sets its own '
    + 'forecast length: 12, 24, or up to ' + String(spanHours.wholeHours(spanHours.FULL_HOURS, spanHours.SCREEN_W))
    + ' hours, or 3 or 5 days. To change it, tap a screen on the Watchface tab, then the length on its forecast '
    + 'graph\'s row. To change the screen\'s High and low, Grid lines, and Day / night shading, tap Edit on that '
    + 'row. Temperature is always drawn, and the metrics and rain bars you pick below are added to it.';
var GRAPH_COLORS_INTRO = 'There is a row for the temperature, one for each metric, and one for the night '
    + 'shading. Each row keeps separate colors for the Dark and the Light theme.';

// The forecast graph's four lines: each a nav row on the Graphs tab (its metric and
// style as the summary, its line colour as the swatch) opening the line's own dialog.
var GRAPH_LINES = [
    {key: 'secondaryLine', sheetId: 'lineMain', label: 'Main metric'},
    {key: 'thirdLine', sheetId: 'lineSecond', label: 'Second metric'},
    {key: 'fourthLine', sheetId: 'lineThird', label: 'Third metric', gate: LINE_STYLES_WHEN},
    {key: 'fifthLine', sheetId: 'lineFourth', label: 'Fourth metric', gate: LINE_STYLES_WHEN}
];
// The colour sheet of each metric, by its id (the Graph colors dialog's rows).
var GRAPH_COLOR_SHEETS = (function () {
    var out = {};
    GRAPH_COLOR_ROWS.forEach(function (row) { out[row.scope] = {sheetId: row.sheetId, label: row.label}; });
    return out;
}());
/**
 * A line's nav row on the Graphs tab.
 * @param {Object} line A GRAPH_LINES entry.
 * @returns {Object} Schema item.
 */
function lineRow(line) {
    var row = {
        type: 'sheet',
        sheetId: line.sheetId,
        label: line.label,
        hintFrom: {resolver: 'lineSummary', args: {lineKey: line.key, main: line.key === 'secondaryLine'}},
        editBadgeFrom: {resolver: 'lineSwatch', args: {lineKey: line.key}}
    };
    if (line.gate) { row.showWhen = line.gate; }
    return row;
}
/**
 * The row in a line's dialog that opens the colours of the metric the line draws (the
 * Graph colors dialog's sheet for that metric, nested): "Precipitation % colors".
 * @param {string} lineKey The line's picker key.
 * @returns {Object} Schema item.
 */
function lineColorsRow(lineKey) {
    return {
        type: 'sheet',
        label: 'Colors',
        editSheetFrom: {resolver: 'lineColorSheet', args: {messageKey: lineKey, sheets: GRAPH_COLOR_SHEETS}},
        labelFrom: {resolver: 'lineColorLabel', args: {lineKey: lineKey, sheets: GRAPH_COLOR_SHEETS}},
        editBadgeFrom: {resolver: 'lineSwatch', args: {lineKey: lineKey, all: true}},
        capabilities: ['COLOR'],
        showWhen: {all: [COLOR_THEME_WHEN, {key: lineKey, ne: 'off'}]}
    };
}
// The rows of a line's dialog whose pick can add a metric to the screens (graph-styles-page.js
// THE LIMIT): a line's metric and style, and a metric's Visible values.
var LIMITED_KEYS = GRAPH_LINES.map(function (l) { return l.key; })
    .concat(GRAPH_LINES.map(function (l) { return l.key + 'Style'; }), LINE_ALERT.METRIC_IDS.map(LINE_ALERT.settingKey));
/**
 * One line's dialog: its metric, style, Draw from, (the Main metric) fill, the scale and
 * Visible values rows its metric has, and its colours — the rows the old Forecast tab
 * stacked under that picker, in that order. The rows stand apart here (their
 * joinPrevious was the four lines' shared card's rhythm), and the graph preview stays
 * pinned above them. A pick that makes the screens show more metrics than the watch can is
 * taken (graph-styles-page.js 'graphLimitPicked', the owner's ask, 2026-11-10), and the
 * dialog's top then asks which line to turn off (its block 'graphLimit').
 * @param {Object} line A GRAPH_LINES entry.
 * @param {Object[]} rows The line's rows, picker first.
 * @returns {Object} Schema section (sheetOnly).
 */
function lineSheet(line, rows) {
    var sec = {
        sheetOnly: true,
        sheetId: line.sheetId,
        title: line.label,
        pinBlock: 'forecastPreview',
        items: rows.map(function (item, i) {
            var copy = Object.assign({}, item);
            delete copy.joinPrevious;
            if (i === 0) { copy.blockBefore = 'graphLimit'; }
            if (LIMITED_KEYS.indexOf(copy.messageKey) !== -1) {
                // First, so it sees the line as it was (the Main metric's fill too) for its Undo.
                copy.onChange = ['graphLimitPicked'].concat(copy.onChange || []);
            }
            return copy;
        }).concat([lineColorsRow(line.key)])
    };
    if (line.gate) { sec.showWhen = line.gate; }
    return sec;
}

/**
 * A graph's dialog (the owner's ask, 2026-11-09: the graphs in a list with their pictures, a
 * graph's settings behind a tap). The Your graphs list opens it on the graph a row picks
 * (graph-styles-page.js openGraph), whose values the page holds in the flat keys while it shows
 * (THE SWAP there), so every row edits that graph; so does a screen's forecast graph sheet's Edit
 * graph, over that sheet. Its preview pinned, then its cards: Lines, Rain bars, Other (every watch
 * but the Pebble Time 2: Day / night shading), Graph colors (colour themes) and, with several
 * graphs, the screens it shows on (block 'graphShowOn') with Delete under them. What the graph
 * draws stays here, its lines and their styles, the rain bars and the colors; how a screen shows
 * it (High and low, Grid lines, Grid line values, Day / night shading) is each screen's on the
 * Pebble Time 2 (docs/adr/0017: custom-layout-schema.js graphSection). Its title is the graph's
 * name, which the pencil renames where a watch has several graphs (the page-only graphStyleName:
 * graph-styles-page.js renameStyle); elsewhere it is the Forecast graph.
 * @returns {Object} Schema section (sheetOnly).
 */
function graphDialog() {
    var bars = [{
        type: 'segmented',
        messageKey: 'barSource',
        label: 'Bars',
        defaultValue: 'rain',
        hintByValue: {rain: 'Adds bars that show how much rain falls in each hour.'},
        // With the bars on, the scale note (colour) or the B&W legend joins the
        // hint (blocks.js colorNoteHint). A days graph's bars are 3-hour sums (ADR 0014).
        hintFrom: {resolver: 'colorNoteHint', args: {colorNote: SCALE_NOTE, bwNote: BW_LEGEND,
            daysHint: 'Adds bars that show how much rain falls in each 3-hour period.'}},
        // Open-Meteo's weather model may bring no precipitation amount: then the bars stay empty
        // until a source of it is picked (weather-sources-page.js weatherAmountBarsTail).
        hintTailFrom: {resolver: 'weatherAmountBarsTail', args: {link: DATA_SOURCES_LINK}},
        options: [['Rain', 'rain'], ['Off', 'off']]
    }, {
        type: 'segmented',
        messageKey: 'rainBarColor',
        label: 'Bar color',
        // The DARK-polarity default. The light polarity starts on Solid instead:
        // resolve-ink.js's barColorDefault owns that pair, and theme-convert.js
        // converts a value still holding this one when the Theme control flips
        // polarity. This cannot become a defaultFrom — a defaults-resolver is
        // handed only `env` (platform facts), and the theme is a settings key.
        defaultValue: 'multicolor',
        hintByValue: {multicolor: MULTICOLOR_HINT, white: WHITE_HINT},
        capabilities: ['COLOR'],
        // VALUE stays 'white' for wire compatibility (the watch resolves it to the
        // right polarity color itself — see rain-tier.js); only the label changes.
        options: [['Multicolor', 'multicolor'], ['Solid', 'white']],
        showWhen: {all: [{key: 'barSource', eq: 'rain'}, COLOR_THEME_WHEN]}
    }, {
        // Bars from [Bottom | Top] (draw-from.js rainBarFrom): while the bars are
        // drawn, on a watch with line styles (the WW_LINE_STYLE mirror the watch's
        // flip sits behind; aplite never hangs them).
        type: 'segmented',
        messageKey: 'rainBarFrom',
        label: 'Bars from',
        defaultValue: DRAW_FROM.BOTTOM,
        hintByValue: {top: BARS_TOP_HINT},
        options: [['Bottom', DRAW_FROM.BOTTOM], ['Top', DRAW_FROM.TOP]],
        showWhen: {all: [{key: 'barSource', eq: 'rain'}, LINE_STYLES_WHEN]}
    }];
    // Other: the graph-wide rows that belong to no line and no bars: on every watch but the Pebble
    // Time 2 Day / night shading, as before. The Pebble Time 2's held the Forecast length alone, and
    // the shading sat in a card of its own under Axis values (the owner's, round 51: "its not as
    // relevant as the forecast length"); both are each screen's now (docs/adr/0016, 0017).
    //
    // The Forecast length (emery only) is each screen's since 2026-12-07 (docs/adr/0016: the
    // screen editor's dropdown on the forecast graph's row, screens-page.js), so it left this
    // dialog. The phone fetches and sends 14, 24 (26 with no left axis) or 68 hourly points
    // (src/pkjs/weather/domain/forecast-span.js) for the longest a screen shows; the watch's grid
    // follows the count each graph's record names and fills the plot's width, so the hours on
    // screen follow the layout (src/c/appendix/forecast_span.h). '48' is the long span's stored
    // token, labelled by the whole hours the watch will show for the weather provider and the
    // layout (forecast-span-hours.js spanOptions); the stored value never moves. The stored
    // forecastHours stays (graphStyleKeys below): what a screen without a length of its own draws.
    // Every other watch keeps 24 h, whatever is stored: the 640 B / 536 B inboxes cannot take
    // the long span's 68-hour bundle and the 64 KB images have no room. A changed length
    // re-fetches (render-signature.js).
    // Day / night shading: on a watch with graph styles (the Pebble Time 2) each screen's since
    // 2026-12-11 (docs/adr/0017: the screen editor's forecast graph sheet, custom-layout-schema.js
    // graphSection), so it left this dialog there. Every other watch has one graph and no records:
    // the switch stays in Other, as before. Its key stays every graph's stored value, what a screen
    // without its own draws (graph-styles.js GOVERNED).
    var shading = [{
        type: 'toggle',
        messageKey: 'dayNightShading',
        label: 'Day / night shading',
        defaultValue: true,
        hint: 'Hatches the hours between sunset and sunrise and draws a line at midnight.',
        // On a colour theme the hint also says where the colours are set.
        hintFrom: {resolver: 'colorNoteHint', args: {
            colorNote: 'Set their colors under Graph colors › Night shading. '
                + 'A color that matches the background hides it.'
        }},
        showWhen: NO_GRAPH_STYLES_WHEN
    }];
    // Axis values (Grid lines, Grid line values, High and low, the scale and Larger graph fonts)
    // were this dialog's card on the Pebble Time 2 (ADR 0013) until 2026-12-11. Grid lines, Grid line
    // values and High and low are each screen's now, and the scale went with them (docs/adr/0017: the
    // screen editor's forecast graph sheet, custom-layout-schema.js graphSection); Larger graph fonts,
    // every graph's labels, went to the Watchface tab's Screens card. Their keys stay every graph's
    // stored values (graphStyleKeys below), what a screen without its own draws.
    // The Graph colors row, a card of its own: one dialog holding one row for the temperature, one
    // per graph metric and one for the night band, each opening that row's colours. B&W watches and
    // themes have no colours to pick, so the card is gone there.
    var colors = [{
        type: 'sheet',
        sheetId: 'graphColors',
        label: 'Graph colors',
        hint: 'Pick the colors of the temperature, each metric, and the night shading.',
        navNote: String(GRAPH_COLOR_ROWS.length),
        capabilities: ['COLOR'],
        showWhen: COLOR_THEME_WHEN
    }];
    return {
        sheetOnly: true,
        sheetId: 'graph',
        id: 'graph',
        // A graph that is gone (its Delete) has no dialog: it closes (graph-styles-page.js graphShown).
        showWhen: {when: 'graphShown'},
        title: 'Forecast graph',
        titleBy: {resolver: 'graphName'},
        rename: {key: 'graphStyleName', label: 'Graph name', placeholderBy: {resolver: 'graphDefaultName'},
            maxlength: NAME_MAX, showWhen: GRAPH_STYLES_WHEN},
        pinBlock: 'forecastPreview',
        // The screens the graph shows on, in the last card (graph-styles-page.js showOnBlock).
        // Each card's rows carry their own gates, and a card with none to show drops out (engine
        // buildCards), so the subheaders need none.
        block: 'graphShowOn',
        items: [{type: 'subheader', text: 'Lines', intro: FORECAST_INTRO}].concat(GRAPH_LINES.map(lineRow),
            [{type: 'subheader', text: 'Rain bars'}], bars,
            // Other: the shading, on every watch without graph styles. On the Pebble Time 2 it has
            // nothing left to show since the Forecast length and the display went to the screens
            // (docs/adr/0016, 0017), so it hides there. Graph colors keeps a card of its own (the
            // untitled subheader) on every watch.
            [{type: 'subheader', text: 'Other', showWhen: NO_GRAPH_STYLES_WHEN}], shading,
            [{type: 'subheader', text: ''}], colors,
            [{type: 'subheader', text: 'Show on'}, {
                // Delete <the graph>, any but the first, under the card as the screen editor's
                // Delete screen (style 'delete', engine buildCards): the dialog closes, and the
                // Your graphs card's Undo puts the graph back (graph-styles-page.js deletePicked).
                type: 'button',
                style: 'delete',
                action: 'deleteGraphStyle',
                label: 'Delete graph',
                labelFrom: {resolver: 'graphDeleteLabel'},
                showWhen: {when: 'graphDeletable'}
            }])
    };
}

/** The graphs' card, then the dialogs of a graph, of its lines and of its colors. */
var SECTIONS = [{
    // The Your graphs card (the owner's ask, 2026-11-09: the graphs in a list with their
    // pictures, a graph's settings behind a tap; page/forecast-graphs/graph-styles-page.js, where a
    // graph is a graph style): a row per graph, one on a watch without graph styles, its
    // picture, name, length and screens, the metrics it draws and the room left for more;
    // a tap opens its dialog (graphDialog). New graph and the Undo of a Delete under the
    // rows (Pebble Time 2). The pick is a page-only key the rows set: the graph the dialog
    // shows, whose values the page swaps into the flat keys while the dialog is open.
    pane: 'forecast',
    id: 'graphStyle',
    // "Your graphs" where a watch has several, no title where it has the one.
    title: '',
    titleBy: {resolver: 'graphListTitle'},
    // "4/5 metrics active" on the right of the header: how many of the watch's five
    // metric rows the graphs on the screens use, with a '?' that lists them and says
    // what counts (graph-styles-page.js metricsNote).
    noteFrom: {resolver: 'graphMetricsNote'},
    items: [{type: 'hidden', messageKey: 'graphStylePick', uiOnly: true, defaultValue: '1'}],
    block: 'graphList'
}, graphDialog(), {
    sheetOnly: true,
    sheetId: 'graphColors',
    title: 'Graph colors',
    capabilities: ['COLOR'],
    showWhen: COLOR_THEME_WHEN,
    intro: GRAPH_COLORS_INTRO,
    pinBlock: 'forecastPreview',
    items: [colorsHead({action: 'resetAllGraphColors', label: 'Reset graph colors to defaults'})]
        .concat(GRAPH_COLOR_ROWS.map(function (row) { return graphColorRow(row, false); }))
}, {
    // Graph styles 2 to 6 (Pebble Time 2): their names and their values of the keys a
    // style holds, one JSON string (src/pkjs/forecast-graphs/domain/graph-styles.js parse). The flat keys are the
    // first style, so an install without the key has one style and nothing migrates.
    // Blob-only: sheetOnly keeps it off the tab; it hydrates and serializes with the blob.
    // With it the page-only picker that has no row of its own: New graph, which draws its
    // templates and graphs (pictureFrom; the card's New graph opens its sheet, a pick makes
    // the graph). Its '' is dormant, so the sheet opens with nothing ticked.
    sheetOnly: true,
    sheetId: 'graphStyleKeys',
    title: 'Graph styles',
    items: [{type: 'hidden', messageKey: 'graphStyles', defaultValue: ''}, {
        // The first graph's Forecast length as stored before the length was each screen's
        // (docs/adr/0016): no row shows it any more. A screen without a length of its own
        // (stored before, and a preset's) still draws it, as each other graph's in
        // graphStyles (graph-styles.js THE LENGTH), so no watch changes; a new install's
        // preset draws the long span, as before.
        type: 'hidden',
        messageKey: 'forecastHours',
        defaultValue: '48'
    }, {
        // The first graph's High and low, Grid lines and Grid line values as stored before they
        // were each screen's (docs/adr/0017): no row shows them any more (the screen editor's
        // forecast graph sheet sets a screen's own). A screen without its own still draws them,
        // as each other graph's in graphStyles (graph-display.js over), so no watch changes.
        // High and low is On graph out of the box since 2.6 (2.6's Clean graph); an existing
        // install that lacks the key keeps its axis (clay-settings.js upgradeBackfill).
        type: 'hidden',
        messageKey: FORECAST_AXIS.KEYS.numbers,
        defaultValue: FORECAST_AXIS.GRAPH
    }, {
        type: 'hidden',
        messageKey: FORECAST_AXIS.KEYS.gridLines,
        defaultValue: false
    }, {
        type: 'hidden',
        messageKey: FORECAST_AXIS.KEYS.gridValues,
        defaultValue: FORECAST_AXIS.GRID_AUTO
    }, {
        // The name the graph dialog's title renames (rename.key): written into graphStyles
        // for the graph the dialog shows (graph-styles-page.js renameStyle). Page-only.
        type: 'hidden',
        messageKey: 'graphStyleName',
        uiOnly: true,
        defaultValue: '',
        onChange: 'graphStyleRenamed'
    }, {
        type: 'select',
        messageKey: 'graphStyleNewFrom',
        uiOnly: true,
        label: 'New graph',
        sheetTitle: 'New graph',
        sheetLead: 'Start from a template. You get your own copy, and the template stays as it is.',
        defaultValue: '',
        dormantValues: [''],
        optionsFrom: {resolver: 'graphStyleStarts'},
        pictureFrom: {resolver: 'graphStylePicture'},
        onChange: 'graphStyleCreate'
    }]
}].concat(GRAPH_COLOR_ROWS.map(graphColorSheet), [
    // The four lines' dialogs: each picker with the rows the old Forecast tab
    // stacked under it (style, Draw from, fill, scales, Visible values).
    lineSheet(GRAPH_LINES[0], [{
        type: 'select',
        messageKey: 'secondaryLine',
        label: 'Metric',
        defaultValue: 'precip_prob',
        hintFrom: METRIC_HINT_FROM,
        optionsFrom: {resolver: 'forecastMetric', args: {key: 'secondaryLine'}},
        onChange: 'forecastMetricFill'
    },
    lineStyleCopy('secondaryLine')
    ].concat(lineFromCopies('secondaryLine'), [{
        type: 'toggle',
        messageKey: 'secondaryLineFill',
        // Direction-neutral: with Draw from on Top the fill hangs with its line.
        label: 'Area fill',
        defaultValue: true,
        // Feels-like and dew point ride the temperature axis rather than a 0..max
        // scale, so "below the line" is not the area between the curve and a
        // meaningful zero — a fill there would flood the plot up to an arbitrary
        // band floor. The row is hidden for it and the 'forecastMetricFill' hook
        // above clears the stored value; forecast-series.js re-forces false at
        // bake time so a settings blob written before this gate still can't fill.
        // A stripe has no curve to fill below either (line-style.js gates
        // fillOn the same way) — unless this watch ignores the styles, or the
        // metric cannot be a stripe: a stored stripe then lies dormant in the
        // style row (dormantValues — it stays stored) and draws as a line, so
        // the metric is read too, not only the stored style.
        showWhen: {all: [
            {key: 'secondaryLine', nin: lineStyle.TEMP_AXIS_METRIC_IDS},
            {any: [{not: LINE_STYLES_WHEN},
                {key: 'secondaryLineStyle', nin: STRIPE_STYLES},
                {key: 'secondaryLine', nin: lineStyle.STRIPE_METRIC_IDS}]}
        ]}
    },
    windScaleCopy('secondaryLine', 'kph', WIND_SCALE_HINTS_KPH),
    windScaleCopy('secondaryLine', 'mph', WIND_SCALE_HINTS_MPH),
    windScaleCopy('secondaryLine', 'knots', WIND_SCALE_HINTS_KNOTS),
    pressureScaleCopy('secondaryLine'),
    lineShowCopy('secondaryLine', 'wind'),
    lineShowCopy('secondaryLine', 'gust'),
    lineShowCopy('secondaryLine', 'uv')])),
    lineSheet(GRAPH_LINES[1], [{
        type: 'select',
        messageKey: 'thirdLine',
        label: 'Metric',
        // Off out of the box since 2.6 (2.6's Clean graph: the rain chance alone; on
        // emery setup then starts a new install on Clean's cloud stripe). An
        // existing install that lacks the key keeps its UV dots (clay-settings.js
        // upgradeBackfill).
        defaultValue: 'off',
        hintFrom: METRIC_HINT_FROM,
        optionsFrom: {resolver: 'forecastMetric', args: {key: 'thirdLine', off: true, exclude: ['secondaryLine']}}
    },
    lineStyleCopy('thirdLine', true)
    ].concat(lineFromCopies('thirdLine'), [
    windScaleCopy('thirdLine', 'kph', WIND_SCALE_HINTS_KPH),
    windScaleCopy('thirdLine', 'mph', WIND_SCALE_HINTS_MPH),
    windScaleCopy('thirdLine', 'knots', WIND_SCALE_HINTS_KNOTS),
    pressureScaleCopy('thirdLine'),
    lineShowCopy('thirdLine', 'wind'),
    lineShowCopy('thirdLine', 'gust'),
    lineShowCopy('thirdLine', 'uv')])),
    lineSheet(GRAPH_LINES[2], [{
        type: 'select',
        messageKey: 'fourthLine',
        label: 'Metric',
        defaultValue: 'off',
        hintFrom: METRIC_HINT_FROM,
        optionsFrom: {resolver: 'forecastMetric', args: {key: 'fourthLine', off: true,
            exclude: ['secondaryLine', 'thirdLine']}},
        // Only watches with enough memory carry a third metric line
        // (LINE_STYLES_WHEN — the WW_LINE_STYLE mirror, fail-open for
        // an unknown platform). Row-level hiding, not option-gating,
        // so the stored value is never display-snapped away on a
        // watch that lacks the line.
        showWhen: LINE_STYLES_WHEN
    },
    lineStyleCopy('fourthLine', true)
    ].concat(lineFromCopies('fourthLine'), [
    windScaleCopy('fourthLine', 'kph', WIND_SCALE_HINTS_KPH),
    windScaleCopy('fourthLine', 'mph', WIND_SCALE_HINTS_MPH),
    windScaleCopy('fourthLine', 'knots', WIND_SCALE_HINTS_KNOTS),
    pressureScaleCopy('fourthLine'),
    lineShowCopy('fourthLine', 'wind'),
    lineShowCopy('fourthLine', 'gust'),
    lineShowCopy('fourthLine', 'uv')])),
    lineSheet(GRAPH_LINES[3], [{
        type: 'select',
        messageKey: 'fifthLine',
        label: 'Metric',
        defaultValue: 'off',
        hintFrom: METRIC_HINT_FROM,
        optionsFrom: {resolver: 'forecastMetric', args: {key: 'fifthLine', off: true,
            exclude: ['secondaryLine', 'thirdLine', 'fourthLine']}},
        // Same row-level gate as the third metric (WW_LINE_STYLE mirror).
        showWhen: LINE_STYLES_WHEN
    },
    lineStyleCopy('fifthLine', true)
    ].concat(lineFromCopies('fifthLine'), [
    windScaleCopy('fifthLine', 'kph', WIND_SCALE_HINTS_KPH),
    windScaleCopy('fifthLine', 'mph', WIND_SCALE_HINTS_MPH),
    windScaleCopy('fifthLine', 'knots', WIND_SCALE_HINTS_KNOTS),
    pressureScaleCopy('fifthLine'),
    lineShowCopy('fifthLine', 'wind'),
    lineShowCopy('fifthLine', 'gust'),
    lineShowCopy('fifthLine', 'uv')]))
]);

module.exports = {SECTIONS: SECTIONS};
