// src/pkjs/page/settings/schema.js — ES5, PKJS-parsed. WarnWeather's settings SoT.
var meta = require('../../../../package.json');
var BMC_BADGE = require('./bmc-badge.js');
var holidayData = require('../calendar/holiday-data.js');
// The per-kind "Show unit" defaults come from the catalog's UNIT_TOGGLES
// table (shared with the baker, the reset, and renderSignature).
var STATUS_LINE_CATALOG = require('../../status-bars/domain/status-line-catalog.js');
// The two-value slots' presentation vocabulary: the separator presets, the UV next-day
// marks and the custom separator's length, from the module that PRINTS them into the
// slot text — so every option label is exactly what the watch will show.
var STATUS_PAIR = require('../../status-bars/domain/status-pair.js');
// The status slots' Icon picks: the Icon row's Default.
var SLOT_ICONS = require('../../status-bars/domain/slot-icons.js');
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
// The keyed sources of the Weather and Radar provider pickers (their names, key sheets and
// key fields): the key sheets are built from it here, and the rows' key-status resolvers
// read it in the page (key-status.js).
var KEY_SOURCES = require('../weather/keys/key-sources.js');
// The custom layout's storage (the per-view keys the screens are written to, in a
// sheetOnly section, and the modes worked out from them) lives in its own module.
var customLayout = require('../layout/custom-layout-schema.js');
// Daily summary's keys (layout/domain/daily-summary.js, ADR 0015): its card's row.
// The gates and copy links the schema's modules share (page/settings/schema-gates.js): the
// named capability and setting gates, the one-pass gateAll, the link that brings a tab to
// the front and the link row a reset rides.
var gates = require('./schema-gates.js');
var HEALTH_SLOT_WHEN = gates.HEALTH_SLOT_WHEN;
var HEALTH_ITEM_WHEN = gates.HEALTH_ITEM_WHEN;
var HR_SLOT_WHEN = gates.HR_SLOT_WHEN;
var SLOT_ICONS_WHEN = gates.SLOT_ICONS_WHEN;
var PLUGINS_WHEN = gates.PLUGINS_WHEN;
var THRESHOLD_WHEN = gates.THRESHOLD_WHEN;
var pollenSourceWhen = gates.pollenSourceWhen;
var feedWhen = gates.feedWhen;
var ON_DEMAND_WHEN = gates.ON_DEMAND_WHEN;
var RADAR_BAR_WHEN = gates.RADAR_BAR_WHEN;
var HEALTH_BAR_WHEN = gates.HEALTH_BAR_WHEN;
var extraBarWhen = gates.extraBarWhen;
var COLOR_THEME_WHEN = gates.COLOR_THEME_WHEN;
var LINE_STYLES_WHEN = gates.LINE_STYLES_WHEN;
var EMERY_WHEN = gates.EMERY_WHEN;
var GRAPH_STYLES_WHEN = gates.GRAPH_STYLES_WHEN;
var DAILY_SUMMARY_WHEN = gates.DAILY_SUMMARY_WHEN;
// The hidden item the saved presets ride a Save in (page/settings/saved-presets-page.js), named once.
var PRESETS_KEY = require('../../settings/domain/private-settings.js').PRESETS_KEY;
// What a preset holds, over My presets and Discover presets alike.
var PRESET_INTRO = 'A preset saves how the watch looks: its screens, graphs, status bars, and colors. It leaves out '
    + 'how the watch behaves and your own settings, such as your location, API keys, and goals.';
// Every watch without graph styles (all but the Pebble Time 2, and one the page cannot name): its one
// graph's dialog keeps Day / night shading, which the Pebble Time 2 sets on each screen
// (docs/adr/0017).
var NO_GRAPH_STYLES_WHEN = {not: GRAPH_STYLES_WHEN};
var gateAll = gates.gateAll;
var alsoWhen = gates.alsoWhen;
var bothWhen = gates.bothWhen;
var sectionLink = gates.sectionLink;
var linkRow = gates.linkRow;
// A kind's level group (its Alert levels or Goals: the header, the slider, the warn look
// and the colours), the group's two voices and the next-day mark options
// (page/alerts/level-rows-schema.js), shared with the Alerts tab's alert sheets.
var levelRowsSchema = require('../alerts/level-rows-schema.js');
var GOAL_VOICE = levelRowsSchema.GOAL_VOICE;
var nextDayMarkOptions = levelRowsSchema.nextDayMarkOptions;
var levelRows = levelRowsSchema.levelRows;
// The Alerts tab's schema (page/alerts/alerts-schema.js): its card and sheets, plus what the
// other tabs show of it (a bar's Alerts row, the rain alert's note, the Bluetooth icon's
// choices) and what the alert slot sheets read (the kinds, their codes, the placement
// leaf).
var alertsSchema = require('../alerts/alerts-schema.js');
var ON_DEMAND = require('../../status-bars/domain/on-demand.js');
// The longest name a bar or a graph keeps (screens.js cleanName).
var SCREENS = require('../../layout/domain/screens.js');
var NAME_MAX = SCREENS.NAME_MAX;
var ALERT_KINDS = alertsSchema.ALERT_KINDS;
var DAYS_OPTIONS = alertsSchema.DAYS_OPTIONS;
var BT_ICON_OPTIONS = alertsSchema.BT_ICON_OPTIONS;
var onDemandRow = alertsSchema.onDemandRow;
// The Forecast tab's line rows (page/forecast-graphs/forecast-lines-schema.js): the rows each metric
// picker carries (Line style, Draw from, the graph scales, Visible values), the metric
// pickers' derived hint and the two stripe styles the Area fill row reads.
var forecastLines = require('../forecast-graphs/forecast-lines-schema.js');
// Where the weather comes from: the Weather row of Setup › Data sources, the Provider's
// options and the notes under it, and the pickers of the Weather dialog's Other sources.
var weatherSources = require('../weather/weather-sources-schema.js');
// The Plugin value slots' dialog, one that each slot opens for itself (its rows' lists and texts
// are plugin-value-page.js').
var pluginValueSchema = require('../status-bars/plugin-value-schema.js');
var appSlotsSchema = require('../status-bars/app-slots-schema.js');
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
var versionLabel = 'v' + meta.version + (meta.buildProfile === 'dev' ? ' (dev)' : '');
var HOURS = (function () {
    var o = [], h;
    for (h = 0; h < 24; h += 1) {
        o.push([(h < 10 ? '0' + h : String(h)) + ':00', String(h)]);
    }
    return o;
})();
// The Bars from rows' one hint, for Top (Bottom, the default, has none).
var BARS_TOP_HINT = 'The more rain, the further down they reach.';

/**
 * The shared sheet envelope every slot-sheet builder returns: a sheetOnly
 * section reachable only through a slot's Edit button, keyed thresh<Stem>, gated on
 * the thresholds capability (aplite compiles the machinery out).
 * @param {string} keyStem Kind key stem, e.g. 'City'.
 * @param {string} title Catalog label of the slot kind.
 * @param {Object[]} items The sheet's rows.
 * @param {string} [sheetId] The id of an item's own dialog rather than the kind's
 *     (status-line-catalog.js editSheet: the Moon phase's, a phone battery slot's);
 *     thresh<Stem> without it.
 * @returns {Object} Schema section.
 */
function sheetOf(keyStem, title, items, sheetId) {
    return {
        sheetOnly: true,
        sheetId: sheetId || 'thresh' + keyStem,
        showWhen: THRESHOLD_WHEN,
        title: title + ' slot',
        items: items
    };
}

/**
 * A slot item's Icon row (status-line-catalog.js iconPick, slot-icons.js): the drawing every slot
 * set to the item draws in place of its own. Default first, then None, no icon (the owner, 6 Dec:
 * "I want to be able to show no icon in a status slot"), then the Plugin value's icons with one
 * form in their groups, a grid of pictures (slot-icon-page.js). Its hint fits every choice, None
 * too. Under its card's More options (the owner, 5 Dec: "visible when click show more option"), in
 * view where it is its card's only row. No item with the row has a Look row that could drop its
 * icon too: the items with a Look (the weather condition, the Moon phase, the batteries, the slots
 * that hold values) take no pick. Only on a watch that draws a pick (SLOT_ICONS_WHEN: every watch
 * but aplite). The phone bakes the pick into the slot's line, so a change reaches the watch when
 * the page closes (status-rebake.js resendStatus).
 * @param {string} code The item's code, e.g. 'temp'.
 * @param {string} name The item as the dialog's title names it, e.g. 'Temperature'.
 * @param {boolean} inView Whether the row is its card's only one, so in view.
 * @param {Object} [gate] A showWhen the row needs besides SLOT_ICONS_WHEN.
 * @returns {Object} The row.
 */
function slotIconRow(code, name, inView, gate) {
    var row = {
        type: 'select',
        messageKey: STATUS_LINE_CATALOG.slotIconKey(code),
        label: 'Icon',
        hint: 'Your choice applies to every slot set to ' + name + '.',
        defaultValue: SLOT_ICONS.DEFAULT,
        sticky: false,
        optionsFrom: {resolver: 'slotIcons'},
        pictureFrom: {resolver: 'slotIconPicture', glyph: true, args: {code: code}},
        pickGrid: true,
        showWhen: gate ? {all: [SLOT_ICONS_WHEN, gate]} : SLOT_ICONS_WHEN
    };
    if (!inView) { row.more = true; }
    return row;
}

// The ten rows of the Graph colors dialog, each opening its own sheet. The temperature, which
// every graph draws, comes first, then the eight metrics, labelled and ordered exactly like the
// metric pickers offer them (forecast-metrics.js, their one table — a user reads the two lists
// together), then the full-height night band. `scope` is line-style.js' vocabulary: 'temp', a
// metric id or 'night'.
// A row is NOT gated on the metric being selected — its colours are configurable before
// it is picked, and the feels row simply has fewer pickers in its sheet.
var FORECAST_METRICS = require('../forecast-graphs/forecast-metrics.js');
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
 * One row's colour sheet: every picker that row owns (the temperature's under its switch),
 * with the reset for exactly those keys beside its title. BOTH gates are set —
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
    return {
        sheetOnly: true,
        sheetId: row.sheetId,
        title: row.label + ' colors',
        capabilities: ['COLOR'],
        showWhen: COLOR_THEME_WHEN,
        // The reset covers the whole sheet, so it rides the sheet's TITLE (renderEditModal
        // seats a section-level labelAction beside the title text). It used to hang off a
        // 'Colors' sub-header, which then sat directly under a title already reading
        // "<Metric> colors" and said the same word twice. blocks.js takes the key list
        // from HERE through data-action-arg and keeps no copy that could drift. Every row's key
        // rides it, both polarities: leaving the hidden one tuned would resurrect old picks on
        // the next theme switch.
        labelAction: {action: 'resetGraphColors',
            arg: items.map(function (item) { return item.messageKey; }).join(','), label: 'Reset to default'},
        // The temperature's pins a sample that runs from frost to heat, so every colour shows.
        pinBlock: temp ? 'temperaturePreview' : 'forecastPreview',
        items: items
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
// The wind/gust slots' direction arrow. The arrow flies DOWNWIND (the way the wind is
// blowing), not the meteorological "comes from" bearing the providers report — the
// phone flips it before baking — so the copy has to say which way it points, or half
// the readers will read it backwards. Shared by both slots: one arrow, two kinds.
var WIND_DIRECTION_HINT = 'Draws an arrow after the speed that points the way the ' +
    'wind is blowing now. No arrow is drawn while Day max shows a peak on its own.';
// The two-value slots — Temperature and the day-max kinds in their "Both" mode — print a
// pair in one slot (12|10, 3/7). How the pair reads is chosen per kind, on the rows
// orderRow() and separatorRows() build below that kind's Value selection. The phone
// bakes the text (status-pair.js, through status-lines.js formatValue) and sanitises the
// custom separator there, authoritatively, so the page stores what was typed and needs
// no hook. An absent key reads as the kind's default (status-pair.js defaultSeparator:
// the bar for temperature, the slash for the day-max kinds).
//
// The formatter's fit rule: a pair wider than its slot's byte cap drops its spaces, and
// one still too wide prints with the kind's default separator; a day-max pair still too
// wide shows the reading alone. The default separator is the fit rule's last step, so
// its own hint would read differently: the Separator row explains every value but the
// default (pairFallbackHints).
/**
 * The Separator row's hints: the fit rule, for every value but the kind's default.
 * @param {string} prefix Key prefix: 'temp' | 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {string} first Sample of the value that leads by default, e.g. '12'.
 * @param {string} second Sample of the other value, e.g. '10'.
 * @param {Array<string>} values Every value the row offers.
 * @returns {Object} hintByValue: value → hint, the default absent.
 */
function pairFallbackHints(prefix, first, second, values) {
    var def = STATUS_PAIR.defaultSeparator(prefix);
    var preset = STATUS_PAIR.SEPARATORS[def];
    // Only a day-max pair can still be too wide in its default form (a mark and two
    // three-digit numbers: '152/»178'); then the slot shows the reading alone.
    var tail = prefix === 'temp' ? '.' : ', and then shows the reading alone.';
    var hint = 'If the pair doesn\'t fit, the slot drops the spaces first, then switches to ' +
        first + preset.mid + second + preset.end + tail;
    var out = {};
    values.forEach(function (value) {
        if (value !== def) { out[value] = hint; }
    });
    return out;
}
// The watch draws slot text in its Gothic system fonts, which cover printable ASCII and
// Latin-1 (the slots already print '°' and '»' from them); the formatter keeps
// only those, then the first two. Spaces are kept, not trimmed: ', ' is a real separator.
/**
 * The Custom separator row's hint. Empty falls back to the kind's default separator.
 * @param {string} prefix Key prefix: 'temp' | 'battery' | 'highLow' | 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {string} first Sample of the value that leads by default, e.g. '12'.
 * @param {string} second Sample of the other value, e.g. '10'.
 * @returns {string} The hint.
 */
function pairCustomHint(prefix, first, second) {
    var def = STATUS_PAIR.defaultSeparator(prefix);
    var preset = STATUS_PAIR.SEPARATORS[def];
    var empty = def === 'slash' ? 'Leave it empty to use the slash'
        : 'Leave it empty to print ' + first + preset.mid + second + preset.end;
    return 'Up to ' + STATUS_PAIR.CUSTOM_MAX_CHARS + ' characters, spaces included. ' +
        empty + '. The watch keeps only the characters its font can draw ' +
        '(printable ASCII and Latin-1).';
}
/**
 * A two-value slot's Order row: which value leads the pair. Shown only in the kind's
 * "Both" mode — the one mode that prints a pair — and joined tight to the row above,
 * the way every group of rows revealed by a control joins that control.
 * @param {string} prefix Key prefix: 'temp' | 'battery' | 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {Array<Array<string>>} orderOptions The order pills as [label, value]; the
 *     first one is the default (the order the slot has always printed).
 * @returns {Object} The Order row.
 */
function orderRow(prefix, orderOptions) {
    return {
        type: 'segmented',
        messageKey: prefix + 'SlotOrder',
        label: 'Order',
        defaultValue: orderOptions[0][1],
        options: orderOptions,
        joinPrevious: true,
        more: true,
        showWhen: {key: prefix + 'SlotDisplay', eq: 'both'}
    };
}
/**
 * Build the rows that shape a two-value slot's separator: the separator dropdown, the
 * custom separator it can reveal, and whether spaces flank the separator. All three
 * show only in the kind's "Both" mode and join tight, like the Order row above them.
 *
 * The presets are labelled by EXAMPLE, built on the kind's own sample numbers from the
 * formatter's table: "12(10)" says what a name like "Brackets" would leave the reader
 * to picture, and it cannot disagree with what the slot prints tight. The labels show
 * the tight forms, the table's own; spacing is the toggle below, over every preset
 * alike, so the dropdown stays one entry per separator instead of doubling (with the
 * toggle on, the slot prints the label's spaced form).
 *
 * @param {string} prefix Key prefix: 'temp' | 'battery' | 'highLow' | 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {string} first Sample of the value that leads by default, e.g. '12'.
 * @param {string} second Sample of the other value, e.g. '10'.
 * @param {Object} [fitHints] The Separator row's hints for a kind whose pair fits its slot
 *     by a rule of its own (the watch battery's: BATTERY_FIT_HINTS); without them, the fit
 *     rule's (pairFallbackHints).
 * @param {boolean} [always] The kind prints its pair in every mode (Today's high and low): its
 *     rows show in view, the custom field while Custom is selected.
 * @returns {Object[]} The separator select, the custom-separator text field, the spacing
 *     toggle.
 */
function separatorRows(prefix, first, second, fitHints, always) {
    var bothWhen = {key: prefix + 'SlotDisplay', eq: 'both'};
    var presets = STATUS_PAIR.SEPARATORS;
    var def = STATUS_PAIR.defaultSeparator(prefix);
    var separators = Object.keys(presets).map(function (value) {
        return [first + presets[value].mid + second + presets[value].end, value];
    }).concat([['Custom', 'custom']]);
    var rows = [{
        // A dropdown, not pills: five choices would be a wide pill row, and the owner
        // asked for a drop-down of presets.
        type: 'select',
        messageKey: prefix + 'SlotSeparator',
        label: 'Separator',
        defaultValue: def,
        hintByValue: fitHints || pairFallbackHints(prefix, first, second,
            separators.map(function (option) { return option[1]; })),
        options: separators,
        joinPrevious: true,
        more: true,
        showWhen: bothWhen
    }, {
        // maxlength is the soft UI cap (the browser counts UTF-16 units); the formatter
        // re-applies the limit after dropping what the font can't draw.
        type: 'text',
        messageKey: prefix + 'SlotSeparatorCustom',
        label: 'Custom separator',
        defaultValue: '',
        attributes: {maxlength: STATUS_PAIR.CUSTOM_MAX_CHARS},
        hint: pairCustomHint(prefix, first, second),
        joinPrevious: true,
        more: true,
        showWhen: {all: [bothWhen, {key: prefix + 'SlotSeparator', eq: 'custom'}]}
    }, {
        // Spacing is orthogonal to the separator — the owner asked for 8/8 or 8 / 8
        // "for all of them" — so it is one toggle, not a spaced twin of every preset.
        // Off by default: an absent key keeps the pair tight. The hint (shown while
        // the toggle is on) gives the spaced form of two separators, the kind's
        // default first, built through the formatter's own spaceAround on the kind's
        // samples, so it says plainly that the toggle covers every separator and
        // cannot drift from what the slot prints.
        type: 'toggle',
        messageKey: prefix + 'SlotSeparatorSpaced',
        label: 'Spaces around separator',
        defaultValue: false,
        hintByValue: {
            'true': 'Adds spaces to any separator: ' +
                [presets[def], presets.brackets].map(function (preset) {
                    var spaced = STATUS_PAIR.spaceAround(preset);
                    return first + spaced.mid + second + spaced.end;
                }).join(', ') + '.'
        },
        joinPrevious: true,
        more: true,
        showWhen: bothWhen
    }];
    if (always) {
        // No mode to wait for and nothing folded away: the separator is the slot's look.
        rows.forEach(function (row) {
            delete row.more;
            delete row.showWhen;
        });
        delete rows[0].joinPrevious;
        rows[1].showWhen = {key: prefix + 'SlotSeparator', eq: 'custom'};
    }
    return rows;
}
/**
 * A day-max slot kind's display rows (UV, wind, gusts, AQI), the sheet's first group
 * (no header, rows joined): the Value selection pills [Now | Day max | Both], the
 * Order and separator rows Both reveals (orderRow, separatorRows), and the mark on a
 * max that has rolled on to tomorrow's peak. In Day max mode the group collapses to
 * Value selection and Tomorrow's peak mark. Global per kind, baked phone-side
 * (status-lines.js formatValue; the numbers are wire-units' dayMaxShown) and on
 * renderSignature(), so a change re-bakes without waiting for the next fetch. The
 * highlight follows the numbers, never their presentation (status-wire.js
 * displayValue).
 *
 * The pills' hint explains the SELECTED mode only — Now gets none (dayMaxHints).
 * Now is the default except where the kind's copy names another: wind and gusts
 * ship on Both (fresh installs and a reset; a stored pick is never rewritten, and
 * clay-settings.js upgradeBackfill gives an upgrader without the key Now). AQI closes
 * the Day max and Both hints on its source's note when that source has no forecast
 * to take a peak from: blocks.js dayMaxHint answers the whole hint then, from the
 * row's own hintByValue entry (the engine's args.staticHint).
 * @param {string} prefix Key prefix: 'uv' | 'wind' | 'gust' | 'aqi'.
 * @param {{noun: string, notes: ?Object, display: ?string}} copy What the kind
 *     measures, without an article ('UV index'), (AQI only) the source notes:
 *     dayMaxHint closes on byValue[S[key] || fallback] (a leading space; no entry, no
 *     note), null for none, and the Value selection default ('current' when absent).
 * @param {string} now Sample current reading for the separator labels, e.g. '3'.
 * @param {string} max Sample peak, e.g. '7'.
 * @returns {Object[]} The rows, in sheet order.
 */
function dayMaxRows(prefix, copy, now, max) {
    var hints = dayMaxHints(copy.noun, now + '/' + max);
    var selection = {
        type: 'segmented',
        messageKey: prefix + 'SlotDisplay',
        label: 'Value selection',
        hintByValue: hints,
        defaultValue: copy.display || 'current',
        options: [['Now', 'current'], ['Day max', 'max'], ['Both', 'both']]
    };
    if (copy.notes) {
        selection.hintFrom = {resolver: 'dayMaxHint', args: {notes: copy.notes}};
    }
    return [selection, orderRow(prefix, [['Now first', 'now'], ['Max first', 'max']])]
        .concat(separatorRows(prefix, now, max), [{
            // The mark on a max that has rolled on to tomorrow's peak — in Day max AND
            // Both, the two modes that print a max. 'raquo' is the '»' the UV slot
            // printed before this row existed, so it stays the default.
            type: 'select',
            messageKey: prefix + 'SlotNextDayMark',
            label: 'Tomorrow\'s peak mark',
            defaultValue: 'raquo',
            hintByValue: {none: 'Tomorrow\'s peak then looks the same as today\'s.'},
            options: nextDayMarkOptions(),
            joinPrevious: true,
            more: true,
            showWhen: {key: prefix + 'SlotDisplay', in: ['max', 'both']}
        }]);
}
/**
 * A day-max kind's Day max and Both hints. Each claim is wire-units dayMaxShown's:
 * today's peak (the rest of today, the current hour included) shows while it is still
 * ahead or happening now; then tomorrow's peak, carrying Tomorrow's peak mark, or —
 * unknown or never above 0 — the reading alone. The Both hint never says which number
 * of the pair the peak is: the Order row below it can put the max first. The closing
 * sentence is status-wire displayValue's: the slot's Alert highlighting judges
 * today's numbers only.
 * @param {string} noun What the kind measures, without an article, e.g. 'UV index'.
 * @param {string} sample The kind's sample pair, e.g. '3/7'.
 * @returns {{max: string, both: string}} The two hints.
 */
function dayMaxHints(noun, sample) {
    var never = ' Tomorrow\'s peak never triggers Alert highlighting.';
    return {
        max: 'Shows the highest ' + noun + ' left today while that peak is still ahead or happening '
            + 'now. After it, the slot shows tomorrow\'s peak with Tomorrow\'s peak mark, or the '
            + 'current reading if tomorrow\'s isn\'t known.' + never,
        both: 'Shows the ' + noun + ' now and the highest left today, like ' + sample + ', while that '
            + 'peak is still ahead or happening now. After it, tomorrow\'s peak takes its place '
            + 'with Tomorrow\'s peak mark, or the current reading shows alone if tomorrow\'s isn\'t '
            + 'known.' + never
    };
}
/**
 * Build a slot kind's "Show unit" row — whether its status slot prints the unit after
 * the number. Only the kinds the PHONE bakes can offer it (status-lines.js formats the
 * text); the watch-formatted kinds — distance, heart rate, sleep, battery % — would
 * need the flag on the wire, so they have no such row.
 *
 * The defaults are per kind and deliberately NOT uniform: a kind that prints its unit
 * today ships ON and one that never did ships OFF, so an upgrade changes nothing on
 * screen until someone flips a switch. Every key rides renderSignature() (render-signature.js),
 * so a flip re-bakes instead of waiting for the next fetch.
 *
 * @param {string} key messageKey, e.g. 'windSlotUnit'.
 * @param {string} withUnit How the slot reads with the unit, e.g. '12kph'.
 * @param {string} without How the same slot reads without it, e.g. '12'.
 * @returns {Object} Toggle item for the kind's edit sheet.
 */
function unitRow(key, withUnit, without) {
    var defaultOn = STATUS_LINE_CATALOG.unitToggleDefault(key);
    return {
        type: 'toggle',
        messageKey: key,
        label: 'Show unit',
        defaultValue: defaultOn,
        // Naming both renderings is the whole hint: "show the unit" alone leaves the
        // reader guessing what the slot ends up looking like, and these slots are
        // narrow enough that the difference is the reason to care. Pass withUnit
        // null for a kind whose unit Setup › Units can change (wind, gusts): naming
        // kph there would read as though this toggle also PICKS the unit, and the
        // engine's only value-dependent hint keys off the item's own value, so the
        // example cannot follow windUnits.
        hint: withUnit
            ? 'Prints the unit after the value: ' + withUnit + ' instead of ' +
                without + '.'
            // Wind and gusts: withUnit drops the unit when it doesn't fit, after the
            // direction arrow's byte is reserved (status-lines.js) — so say when.
            : 'Prints the unit after the value when it fits. In a narrow left or right slot, a pair plus the direction arrow leaves no room for it.'
    };
}
// A goal kind's level edit sheet (sheetOnly — opened from a status slot's Edit button,
// never rendered as a card): its Goals group. sheetOf
// carries the section-level THRESHOLD_WHEN gate: on a watch that can't render
// highlighting the sheet must not exist (belt-and-braces behind the resolver's env
// gate).
/**
 * @param {string} title Catalog label of the slot kind, e.g. 'Steps'.
 * @param {string} keyStem Kind key stem, e.g. 'Steps' (thresh<Stem>Warn/...).
 * @param {string} hint Per-kind unit/scale hint for the slider (HTML allowed).
 * @param {?Object} gate Extra showWhen for the Goals group, or null. Not the Icon row's.
 * @returns {Object} Schema section (sheetOnly).
 */
function goalSlotSheet(title, keyStem, hint, gate) {
    // The Goals switch is the kind's one source of a level: the group's
    // highlight-only rows go inert with it.
    var offWhen = {not: {key: 'thresh' + keyStem + 'On'}};
    // The dialog opens on its Goals, its one card, whose More options end with the slot's Icon
    // row, after the colours: the Icon applies whether the switch is on or off. A pick is no goal,
    // so the row shows wherever a slot can hold the item (HEALTH_ITEM_WHEN), not only where the
    // Goals do (gate: healthMode, which waits for the Save). While the gate hides the Goals, the
    // Icon row is the card's only row, so in view: it folds only while the Goals show.
    var icon = slotIconRow(keyStem.toLowerCase(), title, false, HEALTH_ITEM_WHEN);
    icon.more = gate || true;
    return sheetOf(keyStem, title, levelRows(keyStem, GOAL_VOICE, hint, gate, offWhen).concat([icon]));
}
// An alert kind's slot edit sheet, in two groups. First the kind's own display rows (the
// day-max kinds' Value selection group, the wind slots' direction arrow and unit). Then the
// highlight group under its header: the 'Alert highlighting' switch and the pointer to the
// kind's alert sheet on the Alerts tab, where the levels and colors it uses live. Titled from
// ALERT_KINDS, like that sheet. No gate: an alert kind's slot exists wherever the thresholds do (sheetOf's
// THRESHOLD_WHEN).
/**
 * @param {string} keyStem Alert kind key stem (an ALERT_KINDS entry), e.g. 'Uv'.
 * @param {Object[]} [extraItems] Kind-specific display rows, the sheet's first group,
 *     e.g. the day-max rows and the wind slots' direction arrow. They configure the
 *     SLOT's text, not the highlight — the level-less kinds' dialogs hold such rows
 *     alone.
 * @returns {Object} Schema section (sheetOnly).
 */
function alertSlotSheet(keyStem, extraItems) {
    var title = null, i;
    for (i = 0; i < ALERT_KINDS.length; i++) {
        if (ALERT_KINDS[i].keyStem === keyStem) { title = ALERT_KINDS[i].title; }
    }
    // Runs once at load: a caller naming a kind ALERT_KINDS lacks fails the build/tests
    // here rather than shipping a sheet titled 'null slot'.
    if (title === null) { throw new Error('alertSlotSheet: no ALERT_KINDS entry for ' + keyStem); }
    // Two cards: the slot's own rows (the kind's display rows, then its Icon row under More
    // options, in view where it is the card's only row: Pollen's), then Alert highlighting — its
    // switch, and the row that opens the kind's alert dialog, where the levels and colours the
    // highlight uses are set.
    var own = extraItems || [];
    return sheetOf(keyStem, title, own.concat([slotIconRow(keyStem.toLowerCase(), title, own.length === 0),
        {type: 'subheader', text: 'Alert highlighting'},
        highlightToggle(keyStem), alertLevelsRow(keyStem)]));
}
// A weather kind's slot highlight switch — the watch's enable bit for the kind
// (kindConfig), which styles its STATUS SLOTS only: the alert icon shows on the bars the
// alert's Shows on grid picks and draws its warn look and danger fill whether or not
// this is on. It lives in the slot sheet because that is what it styles; the levels
// and colors it uses live in the kind's alert sheet (the Alerts tab). Like the goal
// header's switch, it writes no numbers: a blank pair already means the kind's seed.
/**
 * @param {string} keyStem Kind key stem, e.g. 'Uv' (thresh<Stem>On).
 * @returns {Object} The slot sheet's 'Alert highlighting' toggle.
 */
function highlightToggle(keyStem) {
    return {
        type: 'toggle',
        messageKey: 'thresh' + keyStem + 'On',
        label: 'Alert highlighting',
        // Fill at danger always; at warn the alert sheet's warn look (none /
        // outline / fill — status_threshold_look). Explains the ON value only; where
        // the levels are set is the info box right below. A toggle's value keys its
        // hint as the string 'true', quoted: a bare reserved word as a key is not ES3.
        hintByValue: {
            'true': 'Fills this slot when the value reaches the danger level, and draws the warn look when it reaches the warn level.'
        },
        defaultValue: false
    };
}
// The five alert kinds' slot dialogs carry this row instead of the levels group, right
// under the 'Alert highlighting' switch: the levels and colors live in ONE place, the
// kind's alert dialog on the Alerts tab, and the row opens it on top of the slot dialog
// (‹ comes back). Its summary is the levels the dialog opens on (blocks.js
// alertLevelsHint, as on the Alerts tab's row). Only where the Alerts exist (aplite has
// neither them nor slot dialogs). A fresh object per call, like every item.
/**
 * @param {string} keyStem Alert kind key stem, e.g. 'Uv'.
 * @returns {Object} The nav row in an alert kind's slot dialog.
 */
function alertLevelsRow(keyStem) {
    return {
        type: 'sheet',
        sheetId: 'alert' + keyStem,
        label: 'Alert levels and colors',
        navNote: 'Alerts',
        hintFrom: {resolver: 'alertLevelsHint', args: {keyStem: keyStem, days: DAYS_OPTIONS, levelsOnly: true}},
        showWhen: ON_DEMAND_WHEN
    };
}
// The dialogs of the three weather slots that draw another kind's glyph, each its own (the
// catalog's sheet, which blocks.js statusSlotEditSheet opens): what the slot shows, a note on where
// its reading can be missing, each only while it is (schema-gates.js feedWhen: where the reading
// comes from with the settings), and the high and low's rows (highLowRows). The phone bakes each
// from the forecast (status-lines.js formatValue).
// The link to Setup › Data sources: its Weather dialog takes a source for a reading a slot or the
// graph's bars go without, and its Rain radar row turns the radar back on. It brings the Data
// sources card into view.
var DATA_SOURCES_LINK = sectionLink('dataSources', 'Setup › Data sources');
/**
 * @param {string} code The item's code, e.g. 'humidity'.
 * @param {string} intro What the slot shows (HTML).
 * @param {Array<{text: string, showWhen: (Object|undefined)}>} [notes] Its introNotes.
 * @param {Object[]} [rows] Its own rows.
 * @returns {Object} The item's sheet (sheetOnly).
 */
function sharingSlotSheet(code, intro, notes, rows) {
    var item = STATUS_LINE_CATALOG.byCode(code);
    var dialog = Object.assign(sheetOf(item.sheet, item.label, rows || [], STATUS_LINE_CATALOG.editSheet(code)),
        {intro: intro});
    if (notes) { dialog.introNotes = notes; }
    return dialog;
}
// Today's high and low's sample pair, its marks as the triangles the watch draws before the
// high and the low (status-pair.js formatHighLow): the labels and hints of its rows.
var HIGH_LOW_SAMPLE = ['▲21', '▼11'];
/**
 * Today's high and low's rows (the owner: "let the user select. by default its |", and "the
 * normal settings which allow showing unit or not"): its separator, in view, as the pair always
 * shows it (separatorRows), and its own Show unit. Its pair narrows by a rule of its own, the
 * same for every separator, which the Separator row's hint says whichever is selected: where the
 * bar would cut it, the watch drops its spaces, then the low's unit, and then shows its high
 * alone (status_short_text.h status_short_step, status-pair.js highLowSteps); and a left or right
 * slot, whose few bytes never hold the units, drops the separator of long values
 * (status-pair.js formatHighLow).
 * @returns {Object[]} The rows, in sheet order.
 */
function highLowRows() {
    var high = HIGH_LOW_SAMPLE[0], low = HIGH_LOW_SAMPLE[1];
    var bar = STATUS_PAIR.SEPARATORS[STATUS_PAIR.defaultSeparator('highLow')].mid;
    var fit = {};
    Object.keys(STATUS_PAIR.SEPARATORS).concat(['custom']).forEach(function (value) {
        fit[value] = 'If the pair doesn\'t fit, the slot drops the spaces first, then the low\'s unit, and then '
            + 'shows the high alone. A left or right slot can also drop the separator, as in '
            + high.charAt(0) + '-12' + low.charAt(0) + '-20.';
    });
    var withUnit = high + '°' + bar + low + '°', without = high + bar + low;
    return separatorRows('highLow', high, low, fit, true).concat([
        Object.assign(unitRow('highLowSlotUnit', withUnit, without), {
            hint: 'Prints the unit after each value: ' + withUnit + ' instead of ' + without
                + '. Only the middle slot has room for it.'
        })]);
}
/**
 * @returns {Object[]} The three sheets, in the slot list's order.
 */
function sharingSlotSheets() {
    return [
        // The owner: "just say its daily high low, nothing more is needed".
        sharingSlotSheet('highLow', 'Shows today\'s high and low temperature.', null,
            highLowRows().concat([slotIconRow('highLow', 'Today\'s high and low', false)])),
        // The Icon row is the humidity's and the precipitation amount's only row, so in view.
        sharingSlotSheet('humidity', 'Shows the relative humidity now, like <b>56%</b>.', null,
            [slotIconRow('humidity', 'Humidity', true)]),
        sharingSlotSheet('rainAmount', 'Shows the precipitation forecast for this hour, in millimeters, like '
            + '<b>0.2mm</b>.', [{
            showWhen: feedWhen('rainAmount', ''),
            text: 'The Open-Meteo weather model you selected doesn\'t send the precipitation amount, so the slot '
                + 'shows <b>--</b>. To show it, select a source for Precipitation amount in ' + DATA_SOURCES_LINK
                + '.'
        }], [slotIconRow('rainAmount', 'Precipitation amount', true)])
    ];
}

// The Sun slot's dialog, which Edit opens beside Sunrise/sunset and Day length (blocks.js
// statusSlotEditSheet), each slot for itself (sheetArgs; the catalog's editSheet): what the two
// show, Sunrise/sunset's Shows with a note that it is the slot's own, and Day length's Icon row.
// Shows is each slot's own (the catalog's sunShowsKey, slot-text.js sunShows), so it shows only
// while the slot holds Sunrise/sunset, and it stores nothing while it is on its default (sticky:
// false). The phone bakes what it picks, so a change reaches the watch when the page closes
// (status-rebake.js resendStatus).
var SUN_SHOWS_WHEN = {key: '@', eq: 'sun'};
// Day length's Icon row, its only row in the dialog (slotIconRow), while the slot holds Day length.
var DAY_LENGTH_WHEN = {key: '@', eq: 'dayLength'};
// The Shows row's labels, its options in the catalog's order (SUN_SHOWS).
var SUN_SHOWS_LABELS = {sun: 'Sunrise and sunset', twilight: 'Dawn and dusk', both: 'Both'};
/**
 * @returns {Object} The Sun slot's sheet (sheetOnly), with every slot as its argument.
 */
function sunSlotSheet() {
    var dialog = Object.assign(sheetOf('Sun', 'Sun', [{
        type: 'segmented',
        messageKey: STATUS_LINE_CATALOG.sunShowsKey('@'),
        label: 'Shows',
        showWhen: SUN_SHOWS_WHEN,
        hintByValue: {
            sun: 'The next sunrise or sunset.',
            twilight: 'The next dawn or dusk: when it gets light in the morning and dark in the evening.',
            both: 'Dawn, sunrise, sunset, and dusk in turn, each until it passes.'
        },
        defaultValue: STATUS_LINE_CATALOG.SUN_SHOWS_DEFAULT,
        sticky: false,
        options: STATUS_LINE_CATALOG.SUN_SHOWS.map(function (shows) { return [SUN_SHOWS_LABELS[shows], shows]; })
    }, {
        type: 'staticText',
        hinted: true,
        showWhen: SUN_SHOWS_WHEN,
        text: 'Each slot has its own Shows, so 2 slots can show different times.'
    }, slotIconRow('dayLength', 'Day length', true, DAY_LENGTH_WHEN)], STATUS_LINE_CATALOG.editSheet('sun')), {
        intro: 'Sunrise/sunset shows the next sunrise or sunset, dawn or dusk, or all 4 in turn, as you select '
            + 'under Shows. Day length shows how long the sun is up today. Your phone works them out from your '
            + 'location.'
    });
    dialog.sheetArgs = STATUS_LINE_CATALOG.everySlotKey();
    return dialog;
}

// The Moon phase slot's dialog (the catalog's editSheet('moon'), which Edit opens beside it:
// blocks.js statusSlotEditSheet). Its Look leads, with the weather condition's options in its order: the
// moon as it looks tonight with the text Shows picks (Icon + text), the text alone (Text) or the
// moon alone (Icon; slot-text.js moonLook). Shows (moonShows) and Name (moonName, the phase's
// name only) show while the Look prints text. Every Moon phase slot shows them alike, and the
// phone bakes them (sky-slots.js), so a change reaches the watch when the page closes
// (status-rebake.js resendStatus). Then the Moon phases card: every phase with its picture and both
// names (blocks.js moonPhaseList), and under them, as a hint, where the moon comes from.
var MOON_TEXT_WHEN = {key: 'moonSlotLook', ne: 'icon'};
/**
 * @returns {Object} The Moon phase slot's sheet (sheetOnly).
 */
function moonSlotSheet() {
    return sheetOf('Moon', 'Moon phase', [{
        type: 'segmented',
        messageKey: 'moonSlotLook',
        label: 'Look',
        hintByValue: {
            both: 'Shows the moon as it looks tonight and the text you pick under Shows.',
            text: 'Shows the text alone.',
            icon: 'Shows the moon alone.'
        },
        defaultValue: 'both',
        options: [['Icon + text', 'both'], ['Text', 'text'], ['Icon', 'icon']]
    }, {
        type: 'segmented',
        messageKey: 'moonSlotShows',
        label: 'Shows',
        showWhen: MOON_TEXT_WHEN,
        hintByValue: {
            phase: 'The phase’s name, like Wan gib for waning gibbous.',
            lit: 'How much of the moon is lit, like 89%.',
            full: 'The day of the next full moon, like Thu or 24 Dec.'
        },
        defaultValue: 'phase',
        options: [['Phase', 'phase'], ['Lit', 'lit'], ['Full moon', 'full']]
    }, {
        type: 'segmented',
        messageKey: 'moonSlotName',
        label: 'Name',
        showWhen: {all: [MOON_TEXT_WHEN, {key: 'moonSlotShows', nin: ['lit', 'full']}]},
        hintByValue: {
            'short': 'Short names, like Wan gib, in every slot. Full shows Waning gibbous in the middle slot.',
            full: 'Full names, like Waning gibbous, in the middle slot. A side slot shows Wan gib.'
        },
        defaultValue: 'short',
        options: [['Short', 'short'], ['Full', 'full']]
    }, {type: 'subheader', text: 'Moon phases'}, {
        type: 'staticText',
        textFrom: {resolver: 'moonPhaseList'}
    }, {
        type: 'staticText',
        hinted: true,
        text: 'Worked out on your phone from the date, with no internet. South of the equator the picture is '
            + 'mirrored, as you see the moon there.'
    }], STATUS_LINE_CATALOG.editSheet('moon'));
}

// The watch battery's dialog (its slot's Edit button opens it in every look: blocks.js
// statusSlotEditSheet). Its Look leads, with the weather condition's options in its order:
// the battery the watch draws and its charge as text after it (Icon + text), the text alone
// (Text) or the battery alone (Icon; slot-text.js batteryLook). The item's setting: every slot
// that holds the watch battery shows it alike. Every other row shows while text prints, in Text and Icon +
// text: the drawn battery alone has no text to set. The text shows the
// percentage, which the watch reads itself, the days it has left, which the Muninn app
// estimates and the phone bakes in (battery-days.js), or both as a pair shaped like the
// temperature slot's (the Order and Separator rows, status-pair.js formatBatteryPair). The
// days need a Pebble app that can read another app's plugin, so Value selection and the
// pair's rows show only there (PLUGINS_WHEN).
//
// The hints under Days left and Both: when the percentage shows instead (battery-days.js
// daysLeft, status_row.c shows_battery_days; after a charge the days from before it stay
// hidden until other days arrive) and, set apart on a line of its own, where the days
// come from. A plain <br> would run that line on as the same paragraph; the gap above it
// keeps it apart. What each mode shows is in the picture of the bar above the rows, so the
// hints leave it out.
var batteryDays = require('../../status-bars/domain/battery-days.js');
var DAYS_SOURCE_LINE = '<span style="display:block;margin-top:6px">The days are an estimate from the ' +
    batteryDays.MUNINN_LINK + ', which has to be on your watch.</span>';
var BATTERY_FALLBACK = ' while the watch charges, your phone is out of reach, or there is no new estimate.';
var BATTERY_DAYS_HINT = 'Shows the percentage instead' + BATTERY_FALLBACK + DAYS_SOURCE_LINE;
var BATTERY_BOTH_HINT = 'Shows the percentage alone' + BATTERY_FALLBACK + DAYS_SOURCE_LINE;
// The watch battery's pair is short (the place of the percentage and at most '99d'): every
// preset fits its slot, spaced too, and only a custom separator of two wide characters can
// outgrow it with its spaces, which it then drops. So that is all its Separator row says
// (test/status-bars/domain/battery-days.test.js walks every form).
var BATTERY_FIT_HINTS = {custom: 'If the pair doesn\'t fit, the slot drops the spaces.'};
// The watch battery's text rows show while its Look prints text: Icon + text and Text (the
// values slot-text.js batteryLook reads as such; anything else is the Icon look).
var BATTERY_TEXT_WHEN = {key: 'batterySlotLook', in: ['both', 'text']};
// While the slot does not show the days (the drawn battery alone, or the percentage), a note
// above the rows names the Muninn plugin they come from and how to show them, ending on the
// steps every how-to for the days ends on (battery-days.js DAYS_STEPS). Once the days show,
// the hint under Days left or Both names Muninn (DAYS_SOURCE_LINE). Only where the days can
// be read (PLUGINS_WHEN). The owner's, 2026-11-23.
var BATTERY_MUNINN_WHEN = bothWhen(PLUGINS_WHEN,
    {any: [{not: BATTERY_TEXT_WHEN}, {key: 'batterySlotDisplay', nin: ['days', 'both']}]});
var BATTERY_MUNINN_NOTE = 'The slot can show how many days your watch has left. The estimate comes from the '
    + 'Muninn plugin, part of the ' + batteryDays.MUNINN_LINK + ', which has to be on your watch. To show the days, '
    + batteryDays.DAYS_STEPS;
/**
 * The watch battery slot's dialog: the Muninn note while the days do not show, then its Look
 * and the rows of the looks that print text (what the text shows, the pair's rows), which
 * follow the Look.
 * @returns {Object} The watch battery slot's sheet (sheetOnly).
 */
function batterySlotSheet() {
    var note = gates.noteCards('Days left from Muninn', BATTERY_MUNINN_NOTE, BATTERY_MUNINN_WHEN);
    var look = {
        // No hint: the picture of the bar above the rows shows what each look draws.
        type: 'segmented',
        messageKey: 'batterySlotLook',
        label: 'Look',
        defaultValue: 'icon',
        options: [['Icon + text', 'both'], ['Text', 'text'], ['Icon', 'icon']]
    };
    var textRows = alsoWhen([{
        // Global, like the temperature slot's: every slot that holds the watch battery
        // shows it alike. The phone bakes the days and the pair's separator (status-lines.js packLine) and it
        // rides renderSignature(), so a change re-bakes without waiting for the next fetch.
        type: 'segmented',
        messageKey: 'batterySlotDisplay',
        label: 'Value selection',
        // The selected mode only; the percentage (the default) needs none.
        hintByValue: {days: BATTERY_DAYS_HINT, both: BATTERY_BOTH_HINT},
        defaultValue: 'percent',
        options: [['Percentage', 'percent'], ['Days left', 'days'], ['Both', 'both']]
    }, orderRow('battery', [['Percentage first', 'percent'], ['Days left first', 'days']])]
        .concat(separatorRows('battery', '80%', '5d', BATTERY_FIT_HINTS)),
        bothWhen(BATTERY_TEXT_WHEN, PLUGINS_WHEN));
    return sheetOf('BatteryPct', 'Watch battery', note.concat([look], textRows));
}

/**
 * One slot's Phone battery dialog: the slot's Look (slot-text.js phoneBatteryLook), the
 * phone's icon before its charge or the charge alone. The Look is the slot's own
 * setting, like its countdown date, so one slot can show the phone's icon and another the
 * charge alone. The engine hands a dialog no word of the slot that opened it, so each slot has
 * a dialog of its own (status-line-catalog.js editSheet), which its Edit button names
 * (blocks.js statusSlotEditSheet). Only where the phone can tell its charge on the slot side;
 * the dialog needs no extra gate, because a slot that can't be chosen never opens it.
 * @param {string} slotKey The slot's settings key, e.g. 'statusForecastLeft'.
 * @returns {Object} Schema section (sheetOnly).
 */
function phoneBatterySlotSheet(slotKey) {
    return sheetOf('PhoneBattery', 'Phone battery', [{
        type: 'segmented',
        messageKey: STATUS_LINE_CATALOG.phoneBatteryLookKey(slotKey),
        label: 'Look',
        // Each slot's own, where most of a slot's settings are every slot's that holds the item.
        hint: 'For this slot only.',
        // 'both': the value a new or deleted bar's slot starts on too (screens.js makeBar).
        defaultValue: STATUS_LINE_CATALOG.PHONE_BATTERY_LOOK_DEFAULT,
        options: [['Icon + text', 'both'], ['Text', 'text']]
    }], STATUS_LINE_CATALOG.editSheet('phoneBattery', slotKey));
}

/**
 * Every slot's Phone battery dialog (phoneBatterySlotSheet), the four bars' and bars 4 to
 * 6's, in the catalog's line order.
 * @returns {Object[]} Schema sections (sheetOnly).
 */
function phoneBatterySheets() {
    return STATUS_LINE_CATALOG.everySlotKey().map(phoneBatterySlotSheet);
}

// Color swatches (5 intensity bands) — shown only in the Multicolor hint.
var SWATCHES = '<span style="display:inline-flex;gap:7px;margin-top:6px;align-items:flex-end;">' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#AAAAAA;margin-bottom:3px;"></span>0.1</span>' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#55FFFF;margin-bottom:3px;"></span>0.5</span>' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#00FF00;margin-bottom:3px;"></span>2</span>' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#FFFF00;margin-bottom:3px;"></span>10</span>' + '<span style="text-align:center;font-size:10px;"><span style="display:block;width:17px;height:8px;border-radius:2px;background:#FF5555;margin-bottom:3px;"></span>40</span>' + '</span>';
// Bar color hint depends on the selected mode (hintByValue): Multicolor shows the swatches; White doesn't.
var MULTICOLOR_HINT = 'Colors each part of a bar by how heavy the rain is:' + SWATCHES;
var WHITE_HINT = 'Shows every bar in a single color.';
// Full-width note between the Bars and Bar color controls (its own staticText) so the prose isn't
// cramped in a control's left column. Color watches only; B/W uses BW_LEGEND.
var SCALE_NOTE = 'The bars don\'t scale linearly. Their height is split into 5 parts, for rain up to 0.1, 0.5, 2, 10, and 40 mm/h, so light drizzle stays visible and heavy rain still has room to grow.';
// B/W watches hide the color picker (no colors to choose), so this stands in for COLOR_LEGEND
// there: text-only, since height is the only encoding (no color steps to show).
var BW_LEGEND = 'The bars don\'t scale linearly. Their height is split into 5 parts, for rain up to 0.1, 0.5, 2, 10, and 40 mm/h.';
// The data sources' credits their terms ask for where their data is picked: Tomorrow.io a
// linked "Powered by Tomorrow.io" (weather-sources-schema.js, beside the Provider's rationale
// that carries it too), the air quality sources theirs (Open-Meteo's model runs on
// Copernicus data; WAQI asks for the agencies its stations belong to), LocationIQ a link. The
// rest are named by their pickers and listed in Setup › Privacy & data sources.
var TOMORROWIO_CREDIT = weatherSources.TOMORROWIO_CREDIT;
var OPENMETEO_AQI_CREDIT = 'Data from Open-Meteo.com and the Copernicus Atmosphere Monitoring Service.';
var WAQI_CREDIT = 'Data from the World Air Quality Index Project and the environmental agencies of its stations.';
var PRIVACY_TEXT = 'While Share anonymous telemetry is on, WarnWeather sends: whether each '
    + 'weather update worked and how long it took, the weather provider, a rough country, the app and watch '
    + 'versions, which settings are used, and how many of each kind of warning the settings page shows. It never '
    + 'sends your location, the places you type, your API keys, '
    + 'or any health data: steps, sleep, and heart rate stay on the watch. Your account and watch are stored only '
    + 'as one-way hashes.';
var CC_BY = '<a target=\'_blank\' href=\'https://creativecommons.org/licenses/by/4.0/\'>CC BY 4.0</a>';
var DATA_SOURCES_TEXT = 'Weather: Open-Meteo.com, MET Norway, Deutscher Wetterdienst (via Bright Sky), OpenWeather, Tomorrow.io, '
    + 'Weather Underground, Yandex Weather.<br>'
    + 'Rain radar: Deutscher Wetterdienst, MET Norway, Rainbow.ai, Tomorrow.io.<br>'
    + 'Air quality: Open-Meteo.com with Copernicus Atmosphere Monitoring Service data, and the World Air Quality '
    + 'Index Project with the environmental agencies of its stations.<br>'
    + 'Pollen: Deutscher Wetterdienst, and Open-Meteo.com with Copernicus Atmosphere Monitoring Service data.<br>'
    + 'Places: town names powered by Esri, place search by Open-Meteo.com (GeoNames) and LocationIQ.com.<br>'
    + 'Public holidays: Nager.Date.<br>'
    + 'Data from Open-Meteo.com, MET Norway, and the Copernicus Atmosphere Monitoring Service is licensed under '
    + CC_BY + ', GeoNames data too. Weather data &copy; OpenWeather.';
// The icon libraries many of the watch's and the page's icons are adapted from, each with its
// copyright holder and licence as scripts/pixel-icons/THIRD_PARTY.md gives them
// (page/status-bars/status-slot-icons.js).
var ICONS_TEXT = 'Many icons are adapted from Tabler Icons &copy; Paweł Kuna (MIT License) and Lucide &copy; '
    + 'Lucide Icons and Contributors (ISC License).';
// The radar picker's options in order. desc (3rd tuple slot) = the short "what it's best at"
// tag under each name in the dropdown, mirroring the weather picker. DWD/Met.no are real
// radar; Rainbow/Tomorrow.io are model nowcasts (Tomorrow.io is the precise, worldwide one).
// Scope lives in the desc + "why" note, not the label (keeps the trigger short). Rainbow
// comes twice, one option per radar source (weather/adapter/radar-factory.js): the shared proxy
// everyone splits ('rainbow') and the user's own key ('rainbowkey').
var RADAR_PROVIDER_OPTIONS = [
    ['DWD', 'dwd', {desc: 'Best radar in Germany · exact spot + nearby'}],
    ['Met.no', 'metno', {desc: 'Best radar in the Nordics · exact spot'}],
    ['Rainbow (limited)', 'rainbow', {desc: 'Worldwide satellite + radar nowcast · no key, every 30 min'}],
    ['Rainbow (own key)', 'rainbowkey', {desc: 'Worldwide satellite + radar nowcast · needs a free key'}],
    ['Tomorrow.io', 'tomorrowio', {desc: 'Precise ML rain nowcast, worldwide · uses your key'}]
];
// The Weather and Radar providers' keyed sources (page/weather/keys/key-sources.js), which their
// key sheets are built from. The key-status resolvers on the pickers' rows read the same
// tables in the page by the picker, so the rows' args name at most the picker.
var PROVIDER_KEYS = KEY_SOURCES.provider.sources;
var RADAR_KEYS = KEY_SOURCES.radarProvider.sources;
// The tomorrow.io key + budget guard live in a key sheet of whichever picker actually uses
// the key: Setup's Tomorrow.io sheet (the key row under the Weather provider) while it is
// the WEATHER provider, the Rain radar pane's Tomorrow.io sheet (the key row under the
// Radar provider) while it is radar-only, so the key never sits with the weather
// provider for a non-weather provider. Both sheets hold the same rows
// (TOMORROWIO_KEY_ROWS) under the same messageKeys, gated apart (like the theme color/B&W
// split). The radar-only gate also needs a running radar (as "Rainbow (own key)"'s sheet
// does): with radar off no Tomorrow.io radar call is made and the picker is hidden.
// The weather sheet's gate is the radar source's sharedSheet condition, and the radar-only
// sheet's its negation, so the sheet the key row under the Radar provider opens while
// Tomorrow.io is both is the one shown, and the other is gated off exactly then.
var TOMORROWIO_SHARED = RADAR_KEYS.tomorrowio.sharedSheet;
var TOMORROWIO_WEATHER_WHEN = {key: TOMORROWIO_SHARED.key, eq: TOMORROWIO_SHARED.eq};
var TOMORROWIO_RADAR_ONLY_WHEN = {all: [{key: 'radarProvider', eq: 'tomorrowio'}, {key: 'radarEnabled', ne: false},
    {key: TOMORROWIO_SHARED.key, ne: TOMORROWIO_SHARED.eq}]};
// "Rainbow (own key)" picked for a running radar: its key sheet's gate. The radarEnabled
// clause keeps the sheet closed with the radar off (Setup › Data sources); while it is on, a
// key can go in before a screen uses the radar. The Save dialog asks for the key only while a
// Rainbow call is made (screens-page.js radarKeyAttention).
var RAINBOW_OWN_KEY_WHEN = {all: [{key: 'radarProvider', eq: 'rainbowkey'}, {key: 'radarEnabled', ne: false}]};
// Setup's Rain radar picker: each source's "why", shown with the picked one. Rainbow's
// terms ask for a "Powered by Rainbow.ai" link wherever its data shows, so both Rainbow
// hints end on it. Off says nothing more than its own line ("No rain radar and no rain
// alert"), so it has none.
var RAINBOW_LINK = 'Powered by <a target=\'_blank\' href=\'https://rainbow.ai\'>Rainbow.ai</a>.';
var RADAR_SOURCE_HINTS = {
    dwd: 'Precise weather radar that shows rain at your exact spot and nearby (about 2 km). Germany only.',
    metno: 'Precise weather radar that shows rain at your exact spot. Nordics only.',
    // "Rainbow (limited)": the calls every user shares are the developer's (the
    // rainbow-nowcast proxy caps them at RAINBOW_MONTHLY_BUDGET upstream calls, DEV.md), so
    // the shared radar refreshes at most every 30 minutes. "Rainbow (own key)" lifts it.
    rainbow: 'Refreshes at most every 30 minutes. ' + RAINBOW_LINK,
    // "Rainbow (own key)": the same nowcast on the user's own Rainbow account.
    rainbowkey: 'A worldwide nowcast from satellite and radar data. It uses your own Rainbow key, so it refreshes at '
        + 'every update. A key is free: Rainbow\'s free plan covers 10,000 calls a month. ' + RAINBOW_LINK,
    // Without a key the amber note under the row says what goes missing, so the hint here
    // only says whose key and whose budget.
    tomorrowio: 'A precise rain nowcast from machine-learning models, worldwide. It uses your tomorrow.io API key '
        + 'and counts against that key\'s call budget. ' + TOMORROWIO_CREDIT
};
// The radar's on-state rows (its key row and its coverage note) and the picker itself: a
// watch with the radar (not aplite).
var RADAR_ON_WHEN = {all: [{env: 'radar'}, {key: 'radarEnabled', ne: false}]};
// A tap-to-copy button (copy icon) for use inside hint HTML: copies `url` via the engine's delegated
// [data-copy] handler and flashes a "Copied" toast. Used instead of a plain link where tapping is
// useless — e.g. a page that 404s on the mobile site, so users copy the URL and open it on desktop.
// `label` is the accessible name / tooltip; `url` is a trusted constant here (not user input).
function copyBtn(url, label) {
    return '<button type="button" class="copybtn" data-copy="' + url + '" title="' + label + '" aria-label="' + label + '">'
        + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        + '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button>';
}

/**
 * Per-slot phone-only target date, shown only while its owning slot is Countdown.
 * @param {string} slotKey Owning status-slot message key.
 * @param {Object} [barWhen] Existing Radar/Health bar visibility predicate.
 * @returns {Object} Date-control schema item.
 */
function countdownDateItem(slotKey, barWhen) {
    return {
        type: 'date',
        messageKey: STATUS_LINE_CATALOG.countdownKey(slotKey),
        label: 'Countdown date',
        defaultFrom: {resolver: 'todayDate'},
        joinPrevious: true,
        showWhen: bothWhen(barWhen, {key: slotKey, eq: 'countdown'})
    };
}

/**
 * One status-bar slot select: the identical five-resolver wiring every slot
 * carries (platform-aware default, row dedupe on pick, edit sheet, Edit-button
 * badge, catalog options) — hand-copied twelve times before this helper.
 * @param {string} slotKey Slot messageKey, e.g. 'statusForecastLeft'.
 * @param {string} position 'left' | 'mid' | 'right'.
 * @param {?Object} barWhen The bar's shared visibility gate (null = always).
 * @param {boolean} joins Whether the row joins the previous one (no divider).
 * @returns {Object} Select item.
 */
function slotItem(slotKey, position, barWhen, joins) {
    var labels = {left: 'Left slot', mid: 'Middle slot', right: 'Right slot'};
    var prefix = slotKey.replace(/(Left|Mid|Right)$/, '');
    var bar = ON_DEMAND.PAGE_BARS.filter(function (b) { return b.prefix === prefix; })[0];
    var item = {
        type: 'select',
        messageKey: slotKey,
        label: labels[position],
        // The picker names the bar too, by its name (screens.js barName).
        sheetTitle: bar.name + ' · ' + labels[position],
        sheetTitleBy: {resolver: 'barSlotTitle', args: {bar: bar.bar, label: labels[position]}},
        defaultFrom: {resolver: 'statusSlotDefault', args: {slotKey: slotKey}},
        onChange: 'dedupeStatusSlot',
        editSheetFrom: {resolver: 'statusSlotEditSheet'},
        editBadgeFrom: {resolver: 'thresholdPenState'},
        optionsFrom: {resolver: 'statusSlot', args: {slotKey: slotKey, position: position}}
    };
    if (barWhen) { item.showWhen = barWhen; }
    if (joins) { item.joinPrevious = true; }
    return item;
}

/**
 * A status bar's seven items: left/mid/right selects, each followed by its countdown
 * companion date row (the slot's own day, shown while the slot holds Date countdown; every
 * other setting of a slot's item is in the dialog its Edit button opens), then its read-only
 * Alerts row (onDemandRow), all sharing the bar's gate. Mid and right join the row above and
 * the Alerts row stands apart; the left slot joins only when the bar opens with its own intro
 * row.
 * @param {string} prefix Slot-key prefix, e.g. 'statusForecast'.
 * @param {?Object} barWhen The bar's shared visibility gate (null = always).
 * @param {boolean} [leftJoins] The left slot joins the previous row too.
 * @returns {Object[]} Seven schema items in render order.
 */
function barSlots(prefix, barWhen, leftJoins) {
    return [
        slotItem(prefix + 'Left', 'left', barWhen, Boolean(leftJoins)),
        countdownDateItem(prefix + 'Left', barWhen),
        slotItem(prefix + 'Mid', 'mid', barWhen, true),
        countdownDateItem(prefix + 'Mid', barWhen),
        slotItem(prefix + 'Right', 'right', barWhen, true),
        countdownDateItem(prefix + 'Right', barWhen),
        onDemandRow(prefix, barWhen)
    ];
}
/**
 * A status bar's dialog (the owner's pick, 2026-11-09): the Status bars tab's Your status bars card
 * lists the bars (screens-page.js barsCard) and a tap on a name opens the bar's dialog
 * (screens.js barSheet). Titled by the bar's name (titleBy: screens.js barName), which the
 * title renames (rename: an OK button stores it; the Watch bar keeps its name); the bar's
 * picture pinned on top with where it shows (block 'barPicture'); then the Slots card, the three
 * slots and the Alerts row, all behind the bar's gate.
 * @param {Object} b The bar's on-demand.js BARS entry.
 * @param {?Object} when The bar's gate (null = always).
 * @param {Array<Object>} [tail] Items after the Alerts row: aplite's Watch bar its icons card, a bar 4
 *   to 6 its Delete status bar (drawn under the Slots card).
 * @returns {Object} Schema section (sheetOnly).
 */
function barDialog(b, when, tail) {
    var sheet = SCREENS.barSheet(b.bar);
    var sec = {
        sheetOnly: true,
        sheetId: sheet,
        id: sheet,
        title: b.name,
        titleBy: {resolver: 'barName', args: {bar: b.bar}},
        pinBlock: 'barPicture',
        items: [{type: 'subheader', text: 'Slots'}].concat(barSlots(b.prefix, when), tail || [])
    };
    // Each bar's name (screens.js THE NAMES): '' for its own, NAME_MAX characters at most, a
    // hidden item of the tab's (barKeysSection). Page-only: never compiled or sent.
    if (b.bar !== 'top') { sec.rename = {key: b.prefix + 'Name', label: 'Status bar name', placeholder: b.name, maxlength: NAME_MAX}; }
    if (when) { sec.showWhen = when; }
    return sec;
}

/**
 * A bar 4 to 6's dialog (Pebble Time 2, made by New status bar): the other bars' dialog, then Delete status bar
 * under its card, as the screen editor's Delete screen (style 'delete', engine buildCards;
 * screens-page.js deleteBar: every screen that shows it drops the row; the Your status bars card's
 * Undo puts it back).
 * @param {Object} b Its on-demand.js BARS entry.
 * @returns {Object} Schema section (sheetOnly).
 */
function extraBarDialog(b) {
    return barDialog(b, extraBarWhen(b.prefix), [{
        type: 'button', style: 'delete', action: 'deleteBar', actionArg: b.bar, label: 'Delete status bar'
    }]);
}

/**
 * The bars' keys with no row of their own: the made flags of bars 4 to 6 (<prefix>Made: New status bar
 * sets one, Delete status bar clears it; the phone reads them, view-cycle.js barMade) and every bar's
 * name but the Watch bar's (<prefix>Name, which a bar's dialog's title renames: screens-page.js
 * barRenamed cleans it). Blob-only: sheetOnly keeps it off the tab.
 * @returns {Object} Schema section (sheetOnly, never opened).
 */
function barKeysSection() {
    return {
        sheetOnly: true,
        sheetId: 'barKeys',
        items: ON_DEMAND.EXTRA_BARS.map(function (b) {
            return {type: 'hidden', messageKey: b.prefix + 'Made', defaultValue: false};
        }).concat(ON_DEMAND.PAGE_BARS.filter(function (b) { return b.bar !== 'top'; }).map(function (b) {
            return {type: 'hidden', messageKey: b.prefix + 'Name', defaultValue: '', onChange: 'barRenamed'};
        }))
    };
}
// The signup link opens in an external browser (target=_blank). The Development > API Keys page 404s on
// tomorrow.io's MOBILE site, so it gets a copy button instead of a (useless-on-mobile) link — users copy
// the URL and open it in desktop-site mode. See copyBtn() + the engine's [data-copy] handler.
var TOMORROWIO_KEY_HINT = '<a target=\'_blank\' href=\'https://app.tomorrow.io/signup\'>Create a free tomorrow.io account</a> (no credit card needed), then open <b>https://app.tomorrow.io/development/keys</b>' + copyBtn('https://app.tomorrow.io/development/keys', 'Copy the API-keys page link') + ', copy your key, paste it here, and tap Test. The free plan is enough. See the call budget below.<br><b>IMPORTANT: On a phone, tomorrow.io\'s mobile site shows an error (404) on the API-keys page. Tap the copy button, then open the link in your browser\'s desktop-site mode.</b>';
var TOMORROWIO_BUDGET_HINT = 'Offers only the update intervals that fit the free plan. Turn it off to pick any interval. Tomorrow.io then rejects the calls over the limit until it resets, and the watch keeps its last data.';
// The rows of both Tomorrow.io key sheets, the weather provider's (Setup › Data sources) and
// the radar-only one (Graphs › Rain radar): the key field with its Test button, then the
// budget guard with the call-budget read-out between the two (blockBefore).
// keySheetSection gives each sheet's copies that sheet's gate.
var TOMORROWIO_KEY_ROWS = [{
    type: 'text',
    messageKey: 'tomorrowioApiKey',
    label: 'API key',
    defaultValue: '',
    suffixAction: 'testTomorrowioKey',
    suffixLabel: 'Test',
    hint: TOMORROWIO_KEY_HINT
}, {
    type: 'toggle',
    messageKey: 'tomorrowioFitBudget',
    label: 'Fit update interval to rate limit',
    defaultValue: true,
    joinPrevious: 'loose',
    // blockBefore: the usage read-out sits between the API key field and this
    // toggle, joined into the same tomorrow.io group.
    blockBefore: 'tomorrowioBudget',
    hint: TOMORROWIO_BUDGET_HINT
}];
// Rainbow's terms (developer.rainbow.ai, checked 2026-12-04): the free plan needs no credit card and
// covers 10,000 calls a month, which its APIs share; at the limit it pauses until the calls renew.
var RAINBOW_KEY_HINT = '<b>How to get a key:</b><br>1. <a target=\'_blank\' href=\'https://developer.rainbow.ai/signup/\'>Sign up at developer.rainbow.ai</a>. The free plan covers 10,000 calls a month and needs no credit card.<br>2. Open your <a target=\'_blank\' href=\'https://developer.rainbow.ai/profile\'>profile page</a>' + copyBtn('https://developer.rainbow.ai/profile', 'Copy the profile page link') + ', copy the API key, and paste it here.<br>3. Tap Test.<br>Keep "Fit update interval to rate limit" on and the watch stays within the free 10,000 calls.';
var RAINBOW_BUDGET_HINT = 'Offers only the update intervals that fit the free 10,000 calls a month. Turn it off to pick any interval. At the limit, Rainbow pauses your key, and the rain radar stops updating until your calls renew.';

/**
 * A keyed source's key sheet (sheetOnly; the sheet its key-sources.js entry names for
 * it), opened by the key row under its picker ("<Name> API key", keyRow) while that source
 * is picked. It holds everything about the key — the field with its Test button and verdict
 * line, the hint with its links, any budget read-out and guard — so the picker's card
 * carries just that one key row for it. The sheet's title is the source's name, so the key
 * field's label is just "API key". The section and every item share the source's gate:
 * findShownItem picks a key's shown copy by the item's own gate, which keeps the Rain radar
 * pane's radar-only Tomorrow.io sheet apart from the weather provider's.
 * @param {{sheetId: string, name: string}} source The source's key-table entry (its name
 *   titles the sheet).
 * @param {Object} when The source's gate, set on the section and on every item.
 * @param {Object[]} items The sheet's rows, the key field first (they get `when`).
 * @returns {Object} Schema section (sheetOnly).
 */
function keySheetSection(source, when, items) {
    return {
        sheetOnly: true,
        sheetId: source.sheetId,
        showWhen: when,
        title: source.name,
        items: items.map(function (item) { return Object.assign({}, item, {showWhen: when}); })
    };
}
// The Theme & night card's backlight gates. "Dim backlight" is emery-only: env.colorBacklight
// (config-ui/lib/platform.js) is a fact about the BACKLIGHT, not the screen — only
// emery's board carries the RGB LED driver light_set_color_rgb888() needs, so
// basalt (colour screen, plain white backlight) is deliberately out. NOT
// capabilities: ['COLOR'], which says "colour screen" and would light the rows up
// there.
var BACKLIGHT_WHEN = {env: 'colorBacklight'};
var BACKLIGHT_ON_WHEN = {all: [BACKLIGHT_WHEN, {key: 'backlightDim', eq: true}]};
// The dim colour's sheet, and the ONE copy of its default. The card row (a `sheet`
// row, which stores nothing) hands the default to its badge resolver so an unset or
// bruised value previews the same colour the sliders open on; the rgb item in the
// sheet is what actually stores it.
var BACKLIGHT_COLOR_SHEET = 'backlightColor';
var BACKLIGHT_COLOR_DEFAULT = '40,10,0';
// ── The restructured page's building blocks ────────────────────────────────────
// Six tabs: Weather · Watchface · Status bars · Alerts · Graphs · Setup. Every item and
// its messageKey, default and gates are the ones the earlier tabs carried; what moved is
// where they render. Hints are the rows' info text (under each row, engine.js), intros
// the cards' and dialogs' (under the header); with Setup › Misc › Hide info text on, both
// sit behind a '?' instead. Rarely-changed rows sit behind each card's "More options"
// (`more: true`).

// The Night hours row and its per-feature twins. In shared mode (the default) ONE
// From–To row stands for the three hour pairs (Dim backlight, Night theme's custom hours,
// Battery saver) and a change to it writes all three (blocks.js nightHoursSync); "Separate
// hours" (a page-only toggle, read off the pairs as the page opens: blocks.js
// nightHoursSeparate) brings back one From–To per feature. Both page-only keys are
// uiOnly: never stored, never sent — the three stored pairs stay the only truth.
var NIGHT_SEPARATE_WHEN = {key: 'nightHoursSeparate', eq: true};
var NIGHT_SHARED_WHEN = {not: NIGHT_SEPARATE_WHEN};
// At least one night feature reads its hours (night-hours.js PAIRS[].inUse): Dim backlight
// on, the Night theme on custom hours, or the Battery saver on. The shared Night hours row
// shows only then — with nothing using it, a pick would land nowhere, and the old page hid
// each feature's hours while it was off.
var NIGHT_IN_USE_WHEN = {any: [BACKLIGHT_ON_WHEN,
    {all: [{env: 'themePolarity'}, {key: 'themeAuto', eq: true}, {key: 'themeAutoMode', eq: 'manual'}]},
    {key: 'sleepNightEnabled', eq: true}]};
var NIGHT_SHARED_ROW_WHEN = {all: [NIGHT_SHARED_WHEN, NIGHT_IN_USE_WHEN]};
// Separate hours means something only where two features have hours to differ in: the
// Night theme (themePolarity) or Dim backlight (colorBacklight) beside the Battery saver.
var NIGHT_SPLITTABLE_WHEN = {any: [{env: 'themePolarity'}, {env: 'colorBacklight'}]};
/**
 * A From–To row's two pickers (an inline group carrying a groupLabel, engine.js
 * renderHoursGroup): the stored start and end hour of one feature.
 * @param {string} startKey The start hour's key.
 * @param {string} endKey The end hour's key.
 * @param {string} startDefault Its default.
 * @param {string} endDefault Its default.
 * @param {Object} when The row's gate.
 * @returns {Object[]} The two items.
 */
function hoursPair(startKey, endKey, startDefault, endDefault, when) {
    var group = startKey + 'Hours';
    return [{
        type: 'select',
        messageKey: startKey,
        label: 'From',
        groupLabel: 'From – To',
        indent: true,
        defaultValue: startDefault,
        options: HOURS,
        inline: group,
        joinPrevious: true,
        showWhen: when
    }, {
        type: 'select',
        messageKey: endKey,
        label: 'To',
        defaultValue: endDefault,
        options: HOURS,
        inline: group,
        showWhen: when
    }];
}

// The tabs' and cards' intros.
// The screens and their switching: aplite has no flick cycle at all (WW_VIEW_CYCLE is
// compiled out), so it keeps one screen and a plain Layout choice.
var VIEW_FLICK_WHEN = {env: 'platform', ne: 'aplite'};
// The owner's text (2026-11-06), the tap rewritten (2026-11-14): a tap anywhere on a bar opens
// all its settings, its slots among them (screens-page.js barsCard).
var STATUS_INTRO = 'Each status bar has a left, middle, and right slot. Tap a bar to change its slots and the rest of '
    + 'its settings.';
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
 * The row under a source picker that opens its API key's dialog (the key-status table's
 * sheet for the picked source, page/weather/keys/key-sources.js; hidden for a source without a
 * key): "<Name> API key", the key's status as its summary ("Key ••••1234 · ✓ works", or
 * "No key"). The row has no messageKey, so its args name the picker.
 * @param {string} picker The picker's messageKey ('provider' / 'radarProvider').
 * @param {?Object} when The row's gate, or null.
 * @returns {Object} Schema item.
 */
function keyRow(picker, when) {
    var keyArgs = {picker: picker};
    var row = {
        type: 'sheet',
        label: 'API key',
        indent: true,
        editSheetFrom: {resolver: 'keySheet', args: keyArgs},
        labelFrom: {resolver: 'keyRowLabel', args: keyArgs},
        hintFrom: {resolver: 'keyRowSummary', args: keyArgs}
    };
    if (when) { row.showWhen = when; }
    return row;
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

module.exports = {
    appName: 'WarnWeather',
    themeKey: 'configTheme',
    // The Misc card's "Hide info text" (page-only): the engine draws the hints and intros
    // in view while it is off, and behind '?' buttons once it is on.
    infoIconsKey: 'hideInfoText',
    versionLabel: versionLabel + ' <a href="https://github.com/Toasbi/WarnWeather">GitHub source</a>',
    tabs: [{
        // The Weather tab is content, not configuration: live graphs + a
        // 5-day outlook for the active location, fetched by the page itself
        // (weather-tab*.js). DISPLAY-ONLY: its keys are blob-only and never
        // touch the watch's provider/location or any AppMessage.
        // FIRST in the bar, but not what the page opens on: that stays
        // Watchface unless the user asks for this tab in Setup › Misc.
        id: 'weather', label: 'Weather', icon: 'tab-weather', openWhen: {key: 'startOnWeatherTab', eq: true}, sections: [{
            // Collapsed by default (collapsible sections start closed); the
            // header paints the current pick via titleFrom so the closed card
            // reads "PROVIDER · DWD" without opening it.
            id: 'graphsProviderCard',
            title: 'Provider',
            collapsible: true,
            titleFrom: {resolver: 'graphsProviderHeader'},
            items: [{
                type: 'select',
                messageKey: 'graphsProvider',
                label: 'Data source',
                defaultValue: 'auto',
                optionsFrom: {resolver: 'graphsProviderOptions'},
                // A keyed pick whose API key is momentarily empty (rotating a
                // key) is DORMANT, not invalid: render the Auto fallback but
                // keep the stored pick, so re-entering the key restores it
                // instead of a render+Save silently erasing it to 'auto'.
                dormantValues: ['openweathermap', 'tomorrowio'],
                hint: 'Used only for this tab’s graphs. The watchface keeps its own provider and location. Providers that need an API key appear once their key is set.'
            }]
        }, {
            // Chips + graphs render as ONE card: two untitled sections sharing
            // a groupCard, each contributing its block (hidden items draw
            // nothing but still hydrate/serialize the tab's blob-only keys).
            id: 'weatherLocations',
            groupCard: 'weatherMain',
            block: 'weatherLocations',
            items: [{
                type: 'hidden', messageKey: 'graphsLocation', defaultValue: 'current'
            }, {
                type: 'hidden', messageKey: 'savedLocation1', defaultValue: ''
            }, {
                type: 'hidden', messageKey: 'savedLocation2', defaultValue: ''
            }, {
                type: 'hidden', messageKey: 'savedLocation3', defaultValue: ''
            }]
        }, {
            id: 'weatherGraphs',
            groupCard: 'weatherMain',
            block: 'weatherGraphs',
            items: [{
                // Blob-only: stamped by the graphs block whenever it renders and
                // carried back by the next Save, so the phone knows the tab is in
                // use and keeps its data for the day (weather-tab-cache.js).
                // A stamp (item.stamp): it never lights Save, and Revert leaves it be.
                type: 'hidden', messageKey: 'weatherTabSeenAt', defaultValue: 0, stamp: true
            }]
        }]
    }, {
        // Watchface — what decides how the face looks: the screens and how the watch switches
        // them, the presets, the theme and what changes at night, the time and the calendar. The
        // page opens here. The watch stays pinned at the top while the Screens, Presets and Screen
        // switching cards scroll under it; past them it scrolls away with the page (owner,
        // 2026-10-04). Over the watch, the presets' switcher (section presetSwitcher) scrolls away
        // with the page, so the pinned watch shows what its arrows did (the owner, 13 Dec: "moving it
        // above the screens").
        id: 'watchface', label: 'Watchface', icon: 'tab-watchface', openDefault: true, pinBlock: 'watchPreview', pinBare: true,
        pinThrough: 'screenSwitching', sections: [{
            // The warnings' OK, Don't show again and Show (page/notices/warnings-panel.js: the
            // list under the header's warnings icon, which replaced the notices panel here), as
            // warning-texts.js formatAck writes them. They ride the Save return, and the phone
            // records them (notices/adapter/warnings-store.js acknowledge). A dialog no row opens,
            // for its hidden item: the tab draws nothing of it.
            sheetOnly: true,
            sheetId: 'warningsAck',
            items: [{
                type: 'hidden',
                messageKey: 'warningsAck',
                defaultValue: ''
            }]
        }, {
            // What is new to try on this watch (feature-tips-panel.js), the tab's first card,
            // above the pinned preview: the card draws only while the phone hands over
            // tips this install has not seen, and until its Got it. Its card is an info note.
            id: 'featureTips',
            title: 'New in this update',
            block: 'featureTips',
            style: 'info',
            beforePin: true,
            items: [{
                type: 'hidden',
                messageKey: 'featureTipsAck',
                defaultValue: false
            }]
        }, {
            // The presets' switcher (saved-presets-page.js, block presetSwitcher): the preset's name
            // between ‹ and ›, as it comes, with no card around it (bare), under the tips and over
            // the pinned watch, scrolling away with the page (beforePin).
            id: 'presetSwitcher',
            block: 'presetSwitcher',
            bare: true,
            beforePin: true,
            items: []
        }, {
            // My presets (saved-presets-window.js, block myPresets), from the Presets card: the
            // user's own presets in a column, the one on first, each with the screens it makes,
            // Apply, Copy, a pencil and a ×; New preset and Import preset at the top. Its × keeps
            // what it changed (closeKeeps): the window has no Done, and Apply closes it.
            sheetOnly: true,
            sheetId: 'myPresets',
            id: 'myPresets',
            title: 'My presets',
            closeKeeps: true,
            intro: PRESET_INTRO,
            block: 'myPresets',
            items: []
        }, {
            // Discover presets (saved-presets-window.js, block discoverPresets), from the Presets
            // card: presets to try, in sections of their own (From WarnWeather: the app's presets,
            // settings/domain/app-presets.js), each with the screens it makes, Apply (which tries it
            // on the page, nothing saved, and closes the window) and Add to My presets. Its × keeps
            // what it changed, as My presets' does.
            sheetOnly: true,
            sheetId: 'discoverPresets',
            id: 'discoverPresets',
            title: 'Discover presets',
            closeKeeps: true,
            intro: PRESET_INTRO,
            block: 'discoverPresets',
            items: []
        }, {
            // The screens (screens-page.js): one row per screen, what it shows, a ✕ on each
            // flick screen and "+ Add screen". The pinned watch above draws them and opens
            // each one's editor on a tap (preview-watch.js). aplite has no screens. The list is
            // a block in the rows' place, so a row can follow it: Bold values, the card's
            // last row (the owner, 5 Dec: "there as last option it should enable all bold or
            // off").
            id: 'screens',
            title: 'Screens',
            showWhen: VIEW_FLICK_WHEN,
            items: [{type: 'block', block: 'screensCard'}, {
                // Bold is one setting: every value the status bars and the alerts print shows in
                // bold, or none but at its warn or danger level while its Alert highlighting is
                // on, as before (status-thresholds.js boldAll, which the phone packs into every
                // kind's bold cell), and the forecast graph's high and low print in bold
                // (forecast-axis.js numbersBold; the owner's, 2026-12-06). Only where the watch
                // bolds values (aplite compiles that out). On for a new install (the owner, 11 Dec:
                // "yes its easier to read, enable it"); an existing install keeps what it had
                // (clay-settings.js upgradeBackfill).
                type: 'toggle',
                messageKey: 'statusBoldAll',
                label: 'Bold values',
                defaultValue: true,
                hint: 'All status bars, alerts, and the forecast graph\'s high and low show their values in bold.',
                showWhen: THRESHOLD_WHEN
            }, {
                // One setting for every screen and every graph (graph-styles.js SHARED): the watch's
                // type for the forecast graphs', the rain radar's and the health graph's labels. ON
                // out of the box: on emery's 200 px screen the taller tier is simply the more
                // readable one at a glance, and it costs no band height (chart.c solves both tiers
                // against the same ink floor). Only a FRESH install -- or an upgrade from before the
                // setting existed, whose missing key seedDefaults backfills -- lands here; a v1.14.0
                // install already stores its own value. It sat in the graph's dialog (Axis values)
                // until the graph's display went to the screens (docs/adr/0017); here, beside Bold
                // values, it shows whatever the screens show, a forecast graph or not. Emery only
                // (fails closed): on a 144 px watch the graph's left axis is already drawn at the
                // calendar size, so there is nothing to step. Its hint says every graph shares it
                // while there are several (the SHARED pass at the end).
                type: 'toggle',
                messageKey: 'largeGraphFont',
                label: 'Larger graph fonts',
                defaultValue: true,
                hint: 'Draw the graph axis labels in bigger type.',
                more: true,
                showWhen: {env: 'platform', eq: 'emery'}
            }]
        }, {
            // aplite keeps a plain Layout choice: its watch draws one screen, a preset (a
            // stored custom layout or another preset runs as Compact calendar there,
            // view-cycle.js presetKeyFor / resolveViewCycle, and displays as it).
            id: 'layout',
            title: 'Layout',
            showWhen: {env: 'platform', eq: 'aplite'},
            items: [{
                type: 'radio',
                messageKey: 'layoutPreset',
                label: 'Layout',
                defaultValue: 'compactCal',
                hintByValue: {
                    fullCal: 'Shows a calendar with 3 rows.',
                    compactCal: 'Shows a calendar with 2 rows.',
                    noCal: 'No calendar, so the forecast graph is bigger.'
                },
                // The three calendars (screens-page.js apliteLayouts). Derived only so the
                // engine's dormant fallback applies: a stored compactDense, Weather only or
                // custom layout, which aplite runs as Compact calendar (view-cycle.js
                // presetKeyFor), shows as Compact calendar and stays stored.
                optionsFrom: {resolver: 'apliteLayouts'},
                dormantValues: ['compactDense', 'weatherOnly', 'custom']
            }, {
                type: 'toggle',
                messageKey: 'swapClockStatus',
                label: 'Swap clock and status row',
                // ON out of the box: beside the forecast the status row reads as part of the
                // graph, and the clock keeps the top of the screen to itself. Compact
                // calendar only: the radio shows it for a dormant value too.
                defaultValue: true,
                hint: 'Move the status row below the clock, next to the forecast.',
                more: true,
                showWhen: {key: 'layoutPreset', nin: ['fullCal', 'noCal']}
            }]
        }, {
            // The presets (page/settings/saved-presets-page.js), right after the Screens card (on
            // aplite, after Layout): My presets, with how many there are, and Discover presets, which
            // open their windows above; New preset, which keeps how the watch looks under a name (its
            // name field in the row's place). A link to the presets (the 3.7.0 tip's Show me) lands
            // here. The list rides the hidden presets item on Save (copy on write: '' while
            // untouched); the phone takes it out of the settings and stores it
            // (settings/adapter/saved-presets-store.js). On every build and every watch (the owner,
            // 12 Dec: "lets enable the presets for all").
            id: 'presets',
            title: 'Presets',
            items: [{
                type: 'sheet',
                sheetId: 'myPresets',
                label: 'My presets',
                navNoteFrom: {resolver: 'presetsCount'}
            }, {
                // Where the phone handed over app's presets for this watch: none on aplite
                // (settings/domain/app-presets.js forWatch).
                type: 'sheet',
                sheetId: 'discoverPresets',
                label: 'Discover presets',
                showWhen: {when: 'discoverHas'}
            }, {
                type: 'block',
                block: 'presetsNew'
            }, {
                type: 'hidden',
                messageKey: PRESETS_KEY,
                defaultValue: '',
                // Absent from the Save until the list is edited, so an untouched list costs the
                // Save nothing and never overwrites the stored one.
                sticky: false
            }]
        }, {
            // How the watch switches screens, once there is a screen to flick to.
            id: 'screenSwitching',
            title: 'Screen switching',
            showWhen: {all: [VIEW_FLICK_WHEN, {when: 'manyScreens'}]},
            items: [{
                type: 'toggle',
                messageKey: 'doubleFlick',
                label: 'Double flick to switch',
                // OFF: one flick switches, as it always has. A fresh install lands here, and
                // an upgrade too (seedDefaults backfills the missing key); off leaves
                // CLAY_VIEW_RESET_MIN's word unchanged, so an upgrade resends nothing.
                defaultValue: false,
                hint: 'Switch only on a second flick within a few seconds of the first.'
            }, {
                type: 'segmented',
                messageKey: 'viewResetMin',
                label: 'Back to Default after',
                defaultValue: '2',
                options: [['Never', '0'], ['1m', '1'], ['2m', '2'], ['5m', '5'], ['10m', '10']]
            }]
        },
        // Custom-layout storage (sheetOnly per-view keys) — custom-layout-schema.js.
        customLayout.storageSection,
        // Daily summary's editor (Pebble Time 2), over the screen editor — custom-layout-schema.js.
        Object.assign({showWhen: DAILY_SUMMARY_WHEN}, customLayout.dailySection),
        // The forecast graph's sheet (Pebble Time 2: a screen's High and low, grid lines and night
        // shading, docs/adr/0017), over the screen editor — custom-layout-schema.js.
        Object.assign({showWhen: GRAPH_STYLES_WHEN}, customLayout.graphSection),
        {
            // The theme and everything that changes after dark, in one card. ONE Night hours
            // row drives all three night features (their hours are written together); under
            // More options, Separate hours gives each its own From–To again.
            id: 'themeNight',
            title: 'Theme & night',
            items: [{
                // Doubles as the day theme while Theme switching is on, and the page never
                // calls it that: a row renamed behind the user's back is worse than no name.
                type: 'select',
                messageKey: 'theme',
                label: 'Theme',
                defaultValue: 'dark',
                hintByValue: {
                    dark: 'White text and lines on a black background (the default).',
                    light: 'Black text and lines on a white background. The graph and rain-bar colors are tuned for it.',
                    bw: 'Looks exactly like a Black & White watch: the same colors, drawn the same way.',
                    'bw-light': 'Looks exactly like a Black & White watch in its Light theme: black on white.'
                },
                options: [['Dark', 'dark'], ['Light', 'light'], ['B&W', 'bw'], ['B&W Inverted', 'bw-light']],
                // Always visible and never renamed. `theme` has always doubled as the
                // day theme: with the Night theme on, that row adds the night one and this
                // row keeps its meaning.
                showWhen: {env: 'color'},
                onChange: 'themeConvert',
                // The colours it converts count as defaults, not picks, for More options.
                convertsDefaults: true
            }, {
                type: 'select',
                messageKey: 'theme',
                label: 'Theme',
                defaultValue: 'dark',
                hintByValue: {
                    dark: 'White text and lines on a black background (the default).',
                    light: 'Black text and lines on a white background.'
                },
                options: [['Dark', 'dark'], ['Light', 'light']],
                // aplite compiles the light polarity out (no WW_THEME_POLARITY — the
                // theme sweep pushed the image past the 24 KB launch ceiling), so the
                // picker is hidden there entirely; a choice would be a silent no-op.
                // diorite/flint (also B&W) keep this 2-option slot.
                showWhen: {all: [{not: {env: 'color'}}, {env: 'themePolarity'}]},
                onChange: 'themeConvert',
                convertsDefaults: true
            }, {
                // The shared Night hours: page-only pickers (uiOnly — never stored) that
                // open on the hours the night features already use (night-hours.js
                // nightHoursValue) and write the pairs of the features in use on a pick
                // (nightHoursSync). Shown while one of them is in use.
                type: 'select',
                uiOnly: true,
                messageKey: 'nightHoursFrom',
                label: 'From',
                groupLabel: 'Night hours',
                defaultValue: '0',
                options: HOURS,
                inline: 'nightHours',
                initFrom: {resolver: 'nightHoursValue', args: {end: false}},
                onChange: 'nightHoursSync',
                hint: 'Used by Dim backlight, Night theme, and Battery saver.',
                hintFrom: {resolver: 'nightHoursHint'},
                showWhen: NIGHT_SHARED_ROW_WHEN
            }, {
                type: 'select',
                uiOnly: true,
                messageKey: 'nightHoursTo',
                label: 'To',
                defaultValue: '7',
                options: HOURS,
                inline: 'nightHours',
                initFrom: {resolver: 'nightHoursValue', args: {end: true}},
                onChange: 'nightHoursSync',
                showWhen: NIGHT_SHARED_ROW_WHEN
            }, {
                type: 'toggle',
                messageKey: 'backlightDim',
                label: 'Dim backlight',
                defaultValue: true,
                hint: 'Dim the backlight when it comes on between the hours below, so it is easier on your eyes.',
                hintFrom: {resolver: 'nightFeatureHint', args: {
                    shared: 'Dim the backlight when it comes on during Night hours, so it is easier on your eyes.'}},
                onChange: 'nightFeatureOn',
                // "Dim backlight" is emery-only: env.colorBacklight is a fact about the
                // BACKLIGHT (only emery's board carries the RGB LED driver).
                showWhen: BACKLIGHT_WHEN
            }].concat(hoursPair('backlightDimStartHour', 'backlightDimEndHour', '0', '7',
                {all: [BACKLIGHT_ON_WHEN, NIGHT_SEPARATE_WHEN]}), [{
                // The Theme row above doubles as the day theme and is left exactly as the
                // user set it; enabling this only seeds a night theme (theme-flip.js).
                type: 'toggle',
                messageKey: 'themeAuto',
                label: 'Night theme',
                defaultValue: false,
                hint: 'Switch between two themes automatically, at sunrise and sunset or at fixed hours. The phone makes the switch, so it can happen a little late while the watch is disconnected.',
                // themePolarity: aplite has nothing to switch between.
                showWhen: {env: 'themePolarity'},
                // Seeds a night theme on first enable (theme-convert.js), and joins the shared
                // Night hours (night-hours.js).
                onChange: ['themeAutoPreset', 'nightFeatureOn']
            }, {
                // No themeConvert here: the stored colour defaults track the DAY
                // theme's polarity; the night flip converts a scratch copy at send
                // time instead (theme-schedule.js).
                type: 'select',
                messageKey: 'themeNight',
                label: 'Theme at night',
                defaultValue: 'dark',
                options: [['Dark', 'dark'], ['Light', 'light'], ['B&W', 'bw'], ['B&W Inverted', 'bw-light']],
                indent: true,
                joinPrevious: true,
                showWhen: {all: [{env: 'color'}, {key: 'themeAuto', eq: true}]}
            }, {
                type: 'select',
                messageKey: 'themeNight',
                label: 'Theme at night',
                defaultValue: 'dark',
                options: [['Dark', 'dark'], ['Light', 'light']],
                indent: true,
                joinPrevious: true,
                showWhen: {all: [{not: {env: 'color'}}, {env: 'themePolarity'}, {key: 'themeAuto', eq: true}]}
            }, {
                // When the night theme holds. 'manual' is the STORED value for custom
                // hours — relabelled, never renamed: with the shared Night hours it reads
                // "Night hours", with Separate hours "Custom" (its own From–To below).
                type: 'segmented',
                messageKey: 'themeAutoMode',
                label: 'Hours',
                defaultValue: 'sun',
                options: [['Night hours', 'manual'], ['Sunrise/sunset', 'sun']],
                indent: true,
                joinPrevious: true,
                onChange: 'nightFeatureOn',
                showWhen: {all: [{env: 'themePolarity'}, {key: 'themeAuto', eq: true}, NIGHT_SHARED_WHEN]}
            }, {
                type: 'segmented',
                messageKey: 'themeAutoMode',
                label: 'Hours',
                defaultValue: 'sun',
                options: [['Sunrise/sunset', 'sun'], ['Custom', 'manual']],
                indent: true,
                joinPrevious: true,
                onChange: 'nightFeatureOn',
                showWhen: {all: [{env: 'themePolarity'}, {key: 'themeAuto', eq: true}, NIGHT_SEPARATE_WHEN]}
            }].concat(hoursPair('themeAutoStartHour', 'themeAutoEndHour', '20', '7',
                {all: [{env: 'themePolarity'}, {key: 'themeAuto', eq: true}, {key: 'themeAutoMode', eq: 'manual'},
                    NIGHT_SEPARATE_WHEN]}), [{
                // "Sending", not "fetching": with the phone-battery slot the saver
                // also suppresses the status micro-send, so the copy has to describe
                // what it stops, not where the data comes from.
                type: 'toggle',
                messageKey: 'sleepNightEnabled',
                label: 'Battery saver',
                defaultValue: true,
                hint: 'Stop sending updates to your watch between the hours below to save battery.',
                hintFrom: {resolver: 'nightFeatureHint', args: {
                    shared: 'Stop sending updates to your watch during Night hours to save battery.'}},
                onChange: 'nightFeatureOn'
            }].concat(hoursPair('sleepStartHour', 'sleepEndHour', '0', '7',
                {all: [{key: 'sleepNightEnabled', eq: true}, NIGHT_SEPARATE_WHEN]}), [{
                // Page-only (uiOnly): on as the page opens when the night features in use
                // keep different hours (night-hours.js nightHoursSeparate). Off copies the
                // Night hours into the pairs in use; back on before another Night hours
                // pick, they get their own hours back (nightHoursMode).
                type: 'toggle',
                uiOnly: true,
                messageKey: 'nightHoursSeparate',
                label: 'Separate hours',
                defaultValue: false,
                hint: 'Give each feature its own hours.',
                initFrom: {resolver: 'nightHoursSeparate'},
                onChange: 'nightHoursMode',
                more: true,
                showWhen: {all: [NIGHT_SPLITTABLE_WHEN, NIGHT_IN_USE_WHEN]}
            }, {
                // The dim colour opens in its own dialog (three channel sliders); the row
                // shows the colour itself (the badge's chip). A `sheet` row has no
                // messageKey, so `key` is the resolver's only way to know which value it
                // is previewing.
                type: 'sheet',
                sheetId: BACKLIGHT_COLOR_SHEET,
                label: 'Dim backlight color',
                editBadgeFrom: {
                    resolver: 'rgbSwatch',
                    args: {key: 'backlightDimColor', defaultValue: BACKLIGHT_COLOR_DEFAULT}
                },
                more: true,
                showWhen: BACKLIGHT_ON_WHEN
            }])))
        }, {
            // The Dim backlight colour, alone in its dialog — opened by the row above and
            // rendered nowhere else (sheetOnly sections are skipped by the tab renderer
            // while hydrate/serialize still walk them).
            //
            // Gated like the row that opens it: a dialog forced open on a watch whose
            // backlight cannot be tinted — or with Dim backlight switched off — must
            // render empty rather than offer a colour that does nothing.
            sheetOnly: true,
            sheetId: BACKLIGHT_COLOR_SHEET,
            title: 'Dim backlight color',
            showWhen: BACKLIGHT_ON_WHEN,
            intro: 'Pick the color the backlight glows during the hours you set for Dim backlight. Lower values dim it further. Your watch’s own brightness setting still applies on top.',
            items: [{
                // One "r,g,b" string, each channel 0-255 — the LED takes 8 bits per
                // channel. A dim red by default: the driver scales every channel by
                // the watch's own brightness setting, so the value carries the hue
                // AND how deep the dim goes.
                //
                // No label: the dialog's title already names this control.
                type: 'rgb',
                messageKey: 'backlightDimColor',
                defaultValue: BACKLIGHT_COLOR_DEFAULT
            }]
        }, {
            id: 'time',
            title: 'Time', items: [{
                type: 'toggle', messageKey: 'timeLeadingZero', label: 'Leading zero', defaultValue: false
            }, {
                // Each face as the watch draws the time in it (preview-watch.js fontPicture):
                // the pinned preview has scrolled away by this card.
                type: 'radio',
                messageKey: 'timeFont',
                label: 'Clock font',
                defaultValue: 'roboto',
                options: [['Roboto', 'roboto'], ['Leco', 'leco'], ['Bitham', 'bitham']],
                pictureFrom: { resolver: 'timeFontPicture' }
            }, {
                type: 'toggle', messageKey: 'timeShowAmPm', label: 'Show AM / PM', defaultValue: false, more: true
            }, {
                type: 'segmented',
                messageKey: 'axisTimeFormat',
                label: 'Axis time format',
                defaultValue: '24h',
                hint: 'The big clock follows the watch\'s own setting: Settings &gt; Date &amp; Time &gt; Time Format on the watch.',
                options: [['12h', '12h'], ['24h', '24h']],
                more: true
            }, {
                type: 'color',
                messageKey: 'colorTime',
                label: 'Clock color',
                defaultValue: 0xFFFFFF,
                capabilities: ['COLOR'],
                more: true,
                showWhen: COLOR_THEME_WHEN
            }]
        }, {
            id: 'calendar',
            title: 'Calendar', items: [{
                type: 'segmented',
                messageKey: 'weekStartDay',
                label: 'Start week on',
                defaultValue: 'mon',
                options: [['Sun', 'sun'], ['Mon', 'mon']]
            }, {type: 'toggle', messageKey: 'holidaysEnabled', label: 'Holiday highlight', defaultValue: true}, {
                type: 'searchSelect',
                messageKey: 'holidayCountry',
                label: 'Country',
                defaultValue: 'DE',
                indent: true,
                joinPrevious: true,
                options: holidayData.COUNTRY_OPTIONS,
                showWhen: {key: 'holidaysEnabled', eq: true}
            }, {
                type: 'searchSelect',
                messageKey: 'holidayRegion',
                label: 'Region',
                defaultValue: 'all',
                indent: true,
                joinPrevious: true,
                optionsFrom: {byKey: 'holidayCountry', map: holidayData.REGION_OPTIONS},
                showWhen: {
                    all: [{
                        key: 'holidayCountry',
                        in: Object.keys(holidayData.REGION_OPTIONS)
                    }, {key: 'holidaysEnabled', eq: true}]
                }
            }, {
                type: 'segmented',
                messageKey: 'firstWeek',
                label: 'First week to display',
                defaultValue: 'prev',
                options: [['Last week', 'prev'], ['This week', 'curr']],
                more: true
            }, {
                type: 'color',
                messageKey: 'colorToday',
                label: 'Today highlight',
                defaultValue: 0,
                capabilities: ['COLOR'],
                hint: 'Black (the default) uses the date color. Any other color replaces it.',
                more: true,
                showWhen: COLOR_THEME_WHEN
            }, {
                type: 'color',
                messageKey: 'colorSunday',
                label: 'Sunday color',
                defaultValue: 0xFF0055,
                capabilities: ['COLOR'],
                more: true,
                showWhen: COLOR_THEME_WHEN
            }, {
                type: 'color',
                messageKey: 'colorSaturday',
                label: 'Saturday color',
                defaultValue: 0xFF0055,
                capabilities: ['COLOR'],
                more: true,
                showWhen: COLOR_THEME_WHEN
            }, {
                type: 'color',
                messageKey: 'colorUSFederal',
                label: 'Holiday color',
                defaultValue: 0x0055FF,
                capabilities: ['COLOR'],
                // White is the "no highlight" appearance in dark; the holidaysEnabled
                // toggle owns on/off instead of a special color.
                excludeColors: ['#FFFFFF'],
                more: true,
                showWhen: {all: [{key: 'holidaysEnabled', eq: true}, {key: 'theme', eq: 'dark'}]}
            }, {
                type: 'color',
                messageKey: 'colorUSFederal',
                label: 'Holiday color',
                defaultValue: 0x0055FF,
                capabilities: ['COLOR'],
                // Black is the "no highlight" appearance in the light theme instead.
                excludeColors: ['#000000'],
                more: true,
                showWhen: {all: [{key: 'holidaysEnabled', eq: true}, {key: 'theme', eq: 'light'}]}
            }]
        }]
    }, {
        // Status bars — only the bars and their slots (the id stays 'watch': links and
        // tests key on it). Where alerts sit at a bar's edges is the Alerts tab's; each
        // bar's Alerts row shows them and opens it. All active bars stay pinned at the top.
        id: 'watch', label: 'Status bars', short: 'Status', icon: 'tab-status', sections: [{
            // Your status bars (screens-page.js barsCard, the owner's pick, 2026-11-09): every bar the
            // watch has, a bar no screen shows too, so any bar can go onto any screen. Each is
            // its name, the screens that show it and its picture, a tap anywhere on it opening the
            // bar's dialog (barDialog below); then New status bar. The reset beside the title puts
            // every slot back (blocks.js resetStatusSlots, which asks first): in view, on every
            // watch, aplite too, which has slots.
            id: 'yourBars',
            title: 'Your status bars',
            intro: STATUS_INTRO,
            labelAction: {action: 'resetStatusSlots', label: 'Reset status bars to defaults'},
            block: 'barsList',
            items: []
        },
        // The bars' dialogs in the page's order (on-demand.js PAGE_BARS): Watch, Forecast,
        // Health, Radar, then bars 4 to 6 (Pebble Time 2) once New status bar made them; on-demand.js
        // BARS, the wire and the keys keep theirs.
        // aplite has no On demand (ON_DEMAND_WHEN): the Watch bar's dialog keeps its fixed
        // battery, quiet-time and Bluetooth rows there, and only there. Everywhere else the
        // Battery, Quiet time and Bluetooth items live on the Alerts tab, and vibe/btIcons in the
        // Bluetooth dialog (the same keys, gated apart).
        barDialog(ON_DEMAND.PAGE_BARS[0], null, gateAll([{type: 'subheader', text: 'Icons and vibration'}, 
                {
                    type: 'toggle', messageKey: 'batteryLowOnly', label: 'Show battery below 10%',
                    defaultValue: true,
                    hint: 'Replaces the top-right slot when your battery drops below 10%.'
                },
                {type: 'toggle', messageKey: 'showQt', label: 'Show quiet time icon', defaultValue: true},
                {
                    // ON out of the box (2.2.0): a lost phone link is the moment the
                    // watch stops updating, and the buzz is the only way to notice it
                    // without looking. Mirrors the Alerts › Bluetooth sheet's copy.
                    type: 'toggle', messageKey: 'vibe', label: 'Vibrate on bluetooth disconnect',
                    defaultValue: true
                },
                {
                    // joinPrevious groups the bluetooth icon select with the vibrate-on-disconnect
                    // toggle above it (no divider between the two bluetooth settings).
                    type: 'select',
                    messageKey: 'btIcons',
                    label: 'Show icon for bluetooth',
                    defaultValue: 'disconnected',
                    joinPrevious: 'loose',
                    options: BT_ICON_OPTIONS
                }
            ], {not: ON_DEMAND_WHEN})),
        barDialog(ON_DEMAND.PAGE_BARS[1], null),
        barDialog(ON_DEMAND.PAGE_BARS[2], HEALTH_BAR_WHEN),
        barDialog(ON_DEMAND.PAGE_BARS[3], RADAR_BAR_WHEN),
        extraBarDialog(ON_DEMAND.PAGE_BARS[4]),
        extraBarDialog(ON_DEMAND.PAGE_BARS[5]),
        extraBarDialog(ON_DEMAND.PAGE_BARS[6]),
        barKeysSection(),
        // Slot dialogs (sheetOnly): reachable only through the Edit button next to a
        // status slot whose selected value has a dialog — never rendered as cards here.
        // Each keeps the bars pinned above it.
        // The AQI day max needs an hourly forecast, which only the Open-Meteo source
        // has: on WAQI's current reading every mode prints that reading alone. The
        // note closes the Day max and Both hints for the source that cannot give a
        // peak — WAQI (the default, so an absent key reads as it), and Auto, which
        // reads WAQI whenever a station answers; Open-Meteo gets none.
        alertSlotSheet('Aqi', dayMaxRows('aqi', {
            noun: 'air quality index',
            notes: {
                key: 'aqiSource',
                fallback: 'waqi',
                byValue: {
                    waqi: ' Your AQI provider (WAQI) has no forecast, so the current reading shows.',
                    auto: ' Auto mostly reads WAQI, which has no forecast, so the current reading shows.'
                }
            }
        }, '42', '58')),
        // The pollen slot's dialog says what the slot shows, from the pollen source the Provider
        // reads, and names only that one (schema-gates.js pollenSourceWhen): its intro, then
        // the source's note in the same card (engine.js dialogIntroHtml).
        Object.assign(alertSlotSheet('Pollen'), {
            intro: 'Today’s highest pollen level, from 0 (none) to 3 (high).',
            introNotes: [{
                showWhen: pollenSourceWhen('dwd'),
                text: 'It comes from the DWD’s pollen index, with half levels like 1-2. It covers Germany; '
                    + 'elsewhere the slot shows --.'
            }, {
                showWhen: pollenSourceWhen('cams'),
                text: 'It comes from the CAMS forecast (Open-Meteo). It covers Europe; elsewhere the slot shows --.'
            }]
        }),
        // Wind and gust each carry their own direction arrow: the two slots often sit
        // side by side, and one arrow drawn twice is noise — so the choice is per kind,
        // not global. The phone bakes the arrow into the slot text (status-lines.js
        // appends a trailing sentinel byte), and both keys ride renderSignature(), so
        // flipping one re-bakes without waiting for the next fetch.
        // Wind, gusts and AQI carry UV's display modes (dayMaxRows), each kind its own.
        // The arrow and the unit follow the Value selection group as rows of their
        // own (with dividers): they answer to every mode, not to Both's pair rows.
        // Wind and gusts ship on Both (now / the day's peak) with no unit: the pair
        // answers the question at a glance and the unit would not leave it room.
        alertSlotSheet('Wind', dayMaxRows('wind', {noun: 'wind', display: 'both'}, '12', '30').concat([{
            type: 'toggle',
            messageKey: 'windSlotDirection',
            label: 'Show wind direction',
            // ON by default, unlike its gust twin below: a wind speed on its own
            // answers half the question, and the arrow costs no wire bytes. Gusts
            // stay off because the two slots sit side by side in the Radar row's
            // defaults and share one bearing — the same arrow twice on one line.
            // Fresh installs only; an existing watch stores an explicit value and
            // is not rearranged under its owner.
            defaultValue: true,
            hint: WIND_DIRECTION_HINT
        }, unitRow('windSlotUnit', null, null)])),
        alertSlotSheet('Gust', dayMaxRows('gust', {noun: 'gusts', display: 'both'}, '20', '45').concat([{
            type: 'toggle',
            messageKey: 'gustSlotDirection',
            label: 'Show wind direction',
            defaultValue: false,
            hint: WIND_DIRECTION_HINT
        }, unitRow('gustSlotUnit', null, null)])),
        // The UV slot's display mode — the temp slot's tempSlotDisplay pattern: global
        // per-kind, baked phone-side (status-lines.js formatValue), and on
        // renderSignature() so a change re-bakes without waiting for the next fetch.
        // What each mode prints is wire-units' dayMaxShown.
        alertSlotSheet('Uv', dayMaxRows('uv', {noun: 'UV index'}, '3', '7')),
        goalSlotSheet('Steps', 'Steps', 'Steps per day.', HEALTH_SLOT_WHEN),
        goalSlotSheet('Sleep', 'Sleep', 'Hours of sleep, e.g. 7.5.', HEALTH_SLOT_WHEN),
        goalSlotSheet('Walked distance', 'Distance', 'Distance walked per day.', HEALTH_SLOT_WHEN),
        // The level-less slot kinds' dialogs: their display rows (Temp's mode and pair, the
        // units, the date formats; the batteries lead with their Look). Order and labels mirror
        // the contract's KINDS appendix (wire ids 8..20), and the phone battery has one dialog
        // per slot (phoneBatterySheets). Calendar week has nothing to set, so no dialog (blocks.js
        // statusSlotEditSheet offers none). Each item with one fixed drawing has an Icon row
        // (slotIconRow).
        // "Temperature slot", not the catalog's "Temperature (actual/feels like)": the
        // parenthetical exists to advertise the choice from the dropdown, and repeating
        // it on the dialog that MAKES the choice is noise.
        sheetOf('Temp', 'Temperature', [{
            // Global per-kind: one choice covers every slot
            // showing temp. The phone bakes the slot text from it (status-lines.js
            // formatValue) and it rides renderSignature(), so a change re-bakes
            // without waiting for the next fetch. 'both' prints the pair the rows
            // below shape — 12|10, actual first, until someone picks otherwise; a
            // missing feels-like value falls back to the actual temp alone.
            type: 'segmented',
            messageKey: 'tempSlotDisplay',
            label: 'Value selection',
            // The selected mode only; the measured temperature (the default) needs
            // none. The sample pair is printed with the default separator.
            hintByValue: {
                feels: 'Shows the feels-like temperature, using the formula set under Setup › Units.',
                both: 'Shows the temperature and the feels-like temperature, like 12' +
                    STATUS_PAIR.SEPARATORS[STATUS_PAIR.defaultSeparator('temp')].mid +
                    '10. Order and Separator set how the pair looks.'
            },
            defaultValue: 'actual',
            options: [['Temp', 'actual'], ['Feels like', 'feels'], ['Both', 'both']]
        }, orderRow('temp', [['Temp first', 'actual'], ['Feels like first', 'feels']])]
            .concat(separatorRows('temp', '12', '10'), [
            // The degree sign alone, never °C/°F: the unit is already Setup › Units'
            // temperatureUnits choice, and restating it in a three-character slot
            // spends the width on something the user picked once. Off by default —
            // temp slots have never printed a degree sign. Independent of Value
            // selection (the owner, 2026-10-03): Both puts it on both readings while
            // the pair fits the slot (slot-text.js tempText), so its hint says when.
            Object.assign(unitRow('tempSlotUnit', '12°', '12'), {
                hint: 'Prints the unit after the value: 12° instead of 12. With Both, '
                    + 'each value gets one, like 12°' + STATUS_PAIR.SEPARATORS[
                        STATUS_PAIR.defaultSeparator('temp')].mid + '10°, if the pair '
                    + 'fits the slot. It always fits in the middle slot. In a left or right '
                    + 'slot, only short pairs like 8°' + STATUS_PAIR.SEPARATORS[
                        STATUS_PAIR.defaultSeparator('temp')].mid + '6° fit.'
            }), slotIconRow('temp', 'Temperature', false)])),
        // Air pressure draws no icon of its own: its Icon row's Default is none.
        sheetOf('Pressure', 'Air pressure (hPa)',
            [unitRow('pressureSlotUnit', '1013hPa', '1013'), slotIconRow('pressure', 'Air pressure (hPa)', false)]),
        // The sun and moon slots' dialogs: the Sun's for Sunrise/sunset and Day length, each
        // slot's own, the Moon phase's its own (sunSlotSheet, moonSlotSheet).
        sunSlotSheet(),
        moonSlotSheet(),
        // The date slot renders TWO different strings, and which one is on screen
        // is the calendar's call, not the slot's (status_row.c format_status_date:
        // calendar views show the day in the grid, so the slot compresses to
        // month + year; no-calendar views carry the full date). One picker per
        // string, each labelled with when it applies. Watch-rendered
        // (SLOT_LIVE_DATE), so the choices ride the Clay message
        // (CLAY_DATE_FORMAT_UINT8) instead of a phone re-bake — no
        // renderSignature entry. Option labels are fixed samples (7 Sep 2026),
        // not today's date: they are format examples, and static strings keep the
        // lists deterministic under test.
        sheetOf('Date', 'Date', [{
            type: 'radio',
            messageKey: 'dateSlotMonthFormat',
            label: 'Date format with calendar',
            hint: 'Used when a calendar is on screen.',
            defaultValue: 'auto',
            options: [
                ['Sep 2026', 'auto'],
                ['Sep', 'noyear'],
                ['September 2026', 'name'],
                ['09.2026', 'dots'],
                ['09.26', 'dotsyy'],
                ['09/2026', 'slash'],
                ['2026-09', 'iso']
            ]
        }, {
            type: 'radio',
            messageKey: 'dateSlotFullFormat',
            label: 'Date format without calendar',
            hint: 'Used when no calendar is on screen.',
            defaultValue: 'auto',
            // Sample labels are rendered in the user's effective order, so the
            // list shows exactly what the watch will print (blocks.js).
            optionsFrom: {resolver: 'dateFullFormatOptions'}
        }]),
        // The city's own row: the current weather's icon before its name (slot-text.js
        // cityIcon), on by default.
        sheetOf('City', 'City', [{
            type: 'toggle',
            messageKey: 'citySlotIcon',
            label: 'Weather icon',
            defaultValue: true,
            hintByValue: {'true': 'Shows the current weather\'s icon before the city name.'}
        }]),
        // 'd' is a unit like any other here — the countdown reads '5d' today, and
        // dropping it buys a character back on a crowded bar.
        sheetOf('Countdown', 'Date countdown',
            [unitRow('countdownSlotUnit', '5d', '5')]),
        // Heart rate's dialog holds its Icon row alone, in view: only on a watch that draws a pick
        // (blocks.js statusSlotEditSheet gives the slot no Edit button elsewhere).
        sheetOf('Hr', 'Heart rate', [slotIconRow('hr', 'Heart rate', true, HR_SLOT_WHEN)]),
        // The watch battery's dialog: its Look, then what its text shows and how
        // (batterySlotSheet).
        batterySlotSheet(),
        // Dew point shares temperature's degree sign and its reasoning.
        sheetOf('Dew', 'Dew point', [unitRow('dewSlotUnit', '12°', '12'), slotIconRow('dew', 'Dew point', false)])
        // The phone battery's dialogs, one per slot, in the place of the one dialog per item
        // the other kinds have: its Look is each slot's own (phoneBatterySlotSheet).
        ].concat(phoneBatterySheets(), [
        // The weather condition slot's dialog: its Look (slot-text.js conditionLook) and the
        // length of its Name (conditionName, hidden while the Look shows no name), which every
        // condition slot shares, then the Every condition card. Opened by the slot's Edit button
        // (blocks.js statusSlotEditSheet), not on aplite, which has no slot dialogs.
        sheetOf('Condition', 'Weather condition', [{
            type: 'segmented',
            messageKey: 'conditionSlotLook',
            label: 'Look',
            hintByValue: {
                both: 'Shows the weather symbol and its name.',
                text: 'Shows the name alone.',
                icon: 'Shows the weather symbol alone.'
            },
            defaultValue: 'both',
            options: [['Icon + text', 'both'], ['Text', 'text'], ['Icon', 'icon']]
        }, {
            type: 'segmented',
            messageKey: 'conditionSlotName',
            label: 'Name',
            showWhen: {key: 'conditionSlotLook', ne: 'icon'},
            hintByValue: {
                auto: 'Shows the full name, like Partly cloudy, and switches to P.cldy where the bar is short of room, so the other slots stay whole.',
                full: 'Shows the full name, like Partly cloudy, even where it crowds the other slots. A side slot beside a long item shows P.cldy.',
                'short': 'Always shows the short name, like P.cldy.'
            },
            defaultValue: 'auto',
            options: [['Auto', 'auto'], ['Full', 'full'], ['Short', 'short']]
        }, {type: 'subheader', text: 'Every condition'}, {
            // Every condition the slot shows, with its icon, full name and short form, as a
            // reference card under the settings (blocks.js conditionList draws it).
            type: 'staticText',
            textFrom: {resolver: 'conditionList'}
        }])
        // The three weather slots that draw the Temperature's, the Dew point's or the Weather
        // condition's glyph, each with a dialog of its own (sharingSlotSheets).
        ], sharingSlotSheets(),
        // The Plugin value's dialog, which each slot opens for itself (sheetArgs): the plugin,
        // its value, its Look, its icon and how often it is read (plugin-value-schema.js).
        // Last, as its kind is (status-thresholds.js KINDS). Then the app slots' dialogs, each a
        // Plugin value slot with its app fixed, which each slot opens for itself too
        // (app-slots-schema.js).
        pluginValueSchema.dialogSections(sheetOf), appSlotsSchema.dialogSections(sheetOf)).map(function (sec) {
            // Every slot dialog keeps the bars pinned above its rows: the bar it was opened
            // from, a bar's dialog (preview-status-bars.js statusBarsPreview). The bars' own
            // dialogs pin their bar (barDialog).
            if (sec.sheetOnly && !sec.pinBlock) { sec.pinBlock = 'statusBarsPreview'; }
            return sec;
        })
    }, {
        // Alerts — one tab owns every alert: when it fires, how it looks, and which bar
        // edge shows it. Every row opens its alert's dialog, which leads with its Shows on
        // card (per bar, Left or Right). aplite has no Alerts (ON_DEMAND_WHEN), so the
        // whole tab is env-hidden there.
        // The tab's cards and the dialogs behind them (alerts-schema.js): About alerts
        // with its reset, System info and Weather alerts, then every bar's side lists' hidden
        // items and the alert dialogs, in the tab's order — Battery, Bluetooth, Quiet time,
        // Sleep, rain, then one per metric alert kind holding its Shows on grid, levels,
        // Look and Days (the levels' one home). Two of their keys have an earlier copy
        // on the Status bars tab: vibe and btIcons in aplite's Watch Status Bar.
        // For a key with two items the engine's findItem answers the LAST one in schema order:
        // its onChange (setValue, a text field's commit), its default for a reset
        // (defaultAsStored) and a searchSelect's options. So this tab's copies own those
        // keys. The copies agree on both today, so the order binds nothing yet; check findItem's
        // readers before moving this tab ahead of the Status bars tab.
        id: 'alerts', label: 'Alerts', icon: 'tab-alerts', showWhen: ON_DEMAND_WHEN,
        sections: alertsSchema.cardSections().concat(alertsSchema.sheetSections())
    }, {
        // Graphs — the forecast graph, the rain radar and the health graph behind one
        // switch, the matching live preview pinned under it. Every graph dialog repeats
        // the preview at its top so colour and style edits show as they are made.
        id: 'graphs', label: 'Graphs', icon: 'tab-graphs', panes: [
            // The Forecast pane is the list of your graphs, each drawn on its row; a graph's dialog
            // pins its preview (graphDialog).
            {id: 'forecast', label: 'Forecast'},
            // aplite compiles the rain-radar view out (WW_RAIN_RADAR undefined).
            {id: 'radar', label: 'Rain radar', pinBlock: 'radarPreview', showWhen: {env: 'radar'}},
            // The health graph's one setting is the heart-rate line's scale: only the
            // heart-rate watches have one (platform.js HR_PLATFORMS).
            {id: 'health', label: 'Health', pinBlock: 'healthPreview', showWhen: {all: [{env: 'health'}, {env: 'hr'}]}}
        ], sections: [{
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
            items: GRAPH_COLOR_ROWS.map(function (row) {
                return graphColorRow(row, false);
            }).concat([linkRow('resetAllGraphColors', 'Reset graph colors to defaults')])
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
            lineShowCopy('fifthLine', 'uv')])),
            {
            // ── Rain radar pane ──
            pane: 'radar',
            id: 'radar',
            showWhen: {env: 'radar'},
            items: [{
                // With the radar off there is nothing to set up here: say where it goes back
                // on (its source lives in Setup › Data sources).
                type: 'staticText',
                style: 'info',
                text: 'The rain radar is off. Turn it on in ' + DATA_SOURCES_LINK + '.',
                showWhen: {key: 'radarEnabled', eq: false}
            }, {
                // On, but no screen shows the rain radar: its look has nothing to show yet. The
                // link brings the Screens card into view, where a screen is picked to add it to.
                type: 'staticText',
                style: 'info',
                text: 'No screen shows the rain radar. Add it to a screen on the '
                    + sectionLink('screens', 'Watchface tab') + '.',
                showWhen: {all: [{key: 'radarEnabled', ne: false}, {key: 'radarMode', ne: 'graph'}]}
            }, {
                // The rain radar's Off, kept apart from its source (2.6): off, the phone fetches
                // no radar and radarProvider stays the source a turn back on restores. radarMode
                // follows the screens and this (screens.js deriveModes); the 2.6 migration sets it
                // from the radarMode an install had (settings/domain/migrations/screens.js).
                type: 'hidden',
                messageKey: 'radarEnabled',
                defaultValue: true
            }, {
                // The rain radar's source, stored on its own: Setup's Rain radar picker
                // (radarSource, page-only) writes it, and Off leaves it as it is.
                type: 'hidden',
                messageKey: 'radarProvider',
                defaultValue: 'rainbow'
            }, {
                type: 'segmented',
                messageKey: 'radarColor',
                label: 'Radar color',
                // Dark-polarity default; light starts on Solid (resolve-ink.js's
                // barColorDefault). See rainBarColor above.
                defaultValue: 'multicolor',
                hintByValue: {multicolor: MULTICOLOR_HINT, white: WHITE_HINT},
                // The bar-scale note follows the colour's own words (the engine hands the
                // resolver the hintByValue entry as args.staticHint).
                hintFrom: {resolver: 'radarColorHint', args: {note: SCALE_NOTE}},
                capabilities: ['COLOR'],
                // VALUE stays 'white' for wire compatibility (the watch resolves it to the
                // right polarity color itself — see rain-tier.js); only the label changes.
                options: [['Multicolor', 'multicolor'], ['Solid', 'white']],
                showWhen: {all: [{key: 'radarMode', eq: 'graph'}, COLOR_THEME_WHEN]}
            }, {
                // B&W watches and themes have no Radar color row: the legend stands alone.
                type: 'staticText',
                text: BW_LEGEND,
                hinted: true,
                showWhen: {all: [
                    {not: {all: [{env: 'color'}, COLOR_THEME_WHEN]}},
                    {key: 'radarMode', eq: 'graph'}
                ]}
            }, {
                // The radar's sky rows (radar-sky.js): an extra Open-Meteo request per
                // fetch, on by default (a missing key reads as on everywhere: radar-sky.js
                // skySourceIdFor, index.js, telemetry-settings.js). Only the radar GRAPH draws them,
                // like the no-rain text below; fetch-cycle.js (radarSky.skySourceIdFor) clears
                // them whenever the graph is not shown.
                type: 'toggle',
                messageKey: 'radarSky',
                label: 'Clouds, sun & lightning',
                defaultValue: true,
                hint: 'Two thin stripes under the radar\'s time axis show the next two hours, one cell per quarter hour.<br>The top stripe shows clouds: a full stripe means overcast. Thin high cloud, which the sun shines through, counts half.<br>The bottom stripe shows sun: a full stripe means sunshine as strong as on a clear day at that time of day, so a low morning sun can be full too.<br>Thin cloud can let the sun through, so both stripes can show at once. A bolt marks expected thunderstorms. This data comes from Open-Meteo, whatever the radar source.',
                showWhen: {key: 'radarMode', eq: 'graph'}
            }, {
                // Custom quiet-state text: drawn in the radar GRAPH when the nowcast
                // finds no rain in the whole window. Ships visibly with the watch's
                // built-in default so users override the actual message. The UI
                // maxlength is a soft character cap; the phone re-truncates to 24
                // UTF-8 BYTES at pack time. Empty/whitespace-only text shows no line.
                // A 1.23.0 migration moved older empty values (which meant "default")
                // and the untouched old default "No rain ahead" to "You're good :)". Only rain_radar_layer.c
                // draws it, so the field follows the graph ('graph'), not the radar
                // as a whole — in 'status'/'countdown' there is no plot to write on.
                type: 'text',
                messageKey: 'radarNoRainText',
                label: 'No-rain message',
                defaultValue: "You're good :)",
                attributes: {maxlength: 24},
                hint: 'Shown in the radar graph when no rain is coming. The default is “You\'re good :)”. Up to 24 characters. Leave it empty to show nothing.',
                showWhen: {key: 'radarMode', eq: 'graph'}
            }, {
                // Bars from [Bottom | Top] (draw-from.js radarBarFrom): the radar graph's
                // rain bars, the exact spot's and DWD's nearby-area ones together, hang
                // under the time axis (and under the sky rows). Only the graph draws bars;
                // LINE_STYLES_WHEN states the watch side's WW_LINE_STYLE dependency. Top for a
                // new install (the owner, 11 Dec: "The rain radar bars should be drawn top to
                // bottom"); an existing install keeps what it had (clay-settings.js
                // upgradeBackfill), and a Rain radar card sets Top (screen-presets.js KINDS sets).
                type: 'segmented',
                messageKey: 'radarBarFrom',
                label: 'Bars from',
                defaultValue: DRAW_FROM.TOP,
                hintByValue: {top: BARS_TOP_HINT},
                options: [['Bottom', DRAW_FROM.BOTTOM], ['Top', DRAW_FROM.TOP]],
                more: true,
                showWhen: {all: [{key: 'radarMode', eq: 'graph'}, LINE_STYLES_WHEN]}
            }]
            // The rain alert's time window (rainCountdownHorizon) used to close this
            // section; it is set in the Rain alert dialog (Alerts › Rain) alone.
        },
        {
            // ── Health pane ── the heart-rate line's scale (the health graph's one setting).
            pane: 'health',
            id: 'healthGraph',
            showWhen: {env: 'health'},
            items: [{
                type: 'range',
                messageKey: 'hrScale',
                label: 'Heart-rate scale',
                // Kept in lockstep with the watch's own HEALTH_HR_LO/HEALTH_HR_HI
                // (src/c/layers/health_graph_layer.c) and the clay-payload fallback:
                // all three are the same number, so a watch that never received the
                // key draws the same scale as one that did. 180 was the old top; 150
                // keeps a resting-to-brisk-walk day filling the plot instead of
                // hugging the floor, and anything above it still shows as edge dots.
                defaultValue: '40-150',
                min: 30, max: 220, step: 5, minSpan: 50, unit: 'BPM',
                hint: 'Sets the top and bottom of the heart-rate line in the health graph. '
                    + 'A narrower range makes small changes visible. Hours outside the range '
                    + 'are drawn as dots on the edge.',
                // The HR line lives only in the graph ('all'), and only emery/diorite
                // have a sensor (platform.js HR_PLATFORMS) — on anything else the line
                // is permanently absent, so a scale for it would be inert.
                showWhen: {all: [{env: 'hr'}, {key: 'healthMode', eq: 'all'}]}
            }, {
                // Its link brings the Screens card into view, as the radar pane's note's does.
                type: 'staticText',
                style: 'info',
                text: 'The heart-rate line is part of the health graph. Add the Health graph to a screen on the '
                    + sectionLink('screens', 'Watchface tab') + '.',
                showWhen: {all: [{env: 'hr'}, {key: 'healthMode', ne: 'all'}]}
            }]
        }])
    }, {
        // Setup — what is set once: location, the data sources, units, and the Misc and
        // Advanced items.
        id: 'setup', label: 'Setup', icon: 'tab-setup', sections: [{
            id: 'location',
            title: 'Location',
            items: [{
                type: 'segmented', messageKey: 'locationMode', label: 'Location', defaultValue: 'gps', hintByValue: {
                    gps: 'Finds your location automatically with the phone\'s GPS.', manual: 'Enter a city or address below.'
                }, options: [['GPS', 'gps'], ['Manual', 'manual']]
            }, {
                type: 'text',
                messageKey: 'location',
                label: 'Manual location',
                defaultValue: '',
                attributes: {placeholder: 'e.g. Manhattan'},
                hint: 'Example: "Manhattan" or "123 Oak St Plainsville KY". Search by <a target=\'_blank\' href=\'https://locationiq.com\'>LocationIQ.com</a>.',
                showWhen: {key: 'locationMode', eq: 'manual'}
            }, {
                type: 'select',
                messageKey: 'gpsCacheMin',
                label: 'GPS cache',
                defaultValue: '30',
                optionsFrom: {interval: 'fetchIntervalMin', ladder: [30, 60, 120, 360, 720, 1440]},
                more: true,
                showWhen: {key: 'locationMode', eq: 'gps'},
                hint: 'Sets how long a GPS position is reused before the phone gets a new one. Longer saves battery; shorter keeps your location up to date when you move. The shortest option matches your update interval.'
            }]
        },
        {
            // Where the data comes from: the weather (its row opens the Weather dialog below), the
            // rain radar, the air quality, and how often the phone asks.
            id: 'dataSources',
            title: 'Data sources',
            items: [weatherSources.WEATHER_ROW, {
                // The rain radar's source, or Off (screens-page.js): a page-only picker over
                // radarEnabled and radarProvider, so Off keeps the source and turning the radar
                // on again restores it. Flags the country-matched source "(Recommended)"
                // (blocks.js recommend resolvers). A keyed source with a key missing or known
                // to be rejected puts a dot on this tab and a dialog in front of Save (its key
                // row, below the note, opens its dialog); with the radar off no call is made,
                // so it asks nothing then. A changed source forces a fetch (index.js).
                type: 'select',
                uiOnly: true,
                messageKey: 'radarSource',
                label: 'Rain radar',
                defaultValue: 'rainbow',
                initFrom: {resolver: 'radarSourceValue'},
                onChange: 'radarSourcePicked',
                recommendFrom: 'recommendedRadarProvider',
                hintByValue: RADAR_SOURCE_HINTS,
                attentionFrom: {resolver: 'radarKeyAttention'},
                options: [['Off', 'off', {desc: 'No rain radar and no rain alert'}]].concat(RADAR_PROVIDER_OPTIONS),
                showWhen: {env: 'radar'}
            }, {
                // The own key's empty field, said where it cannot be missed: an amber note
                // hugging the row while "Rainbow (own key)" or Tomorrow.io is picked with no
                // key. For DWD and Met.no the same note says when the last update's location
                // lies outside the picked source's area, or (DWD) inside it with no radar
                // data from DWD, naming one that covers it (radar-coverage.js; the phone's
                // record userData.radarCoverage). textFrom answers '' otherwise.
                type: 'staticText',
                style: 'info',
                joinPrevious: true,
                textFrom: {resolver: 'radarProviderNote', args: {picker: 'radarProvider'}},
                showWhen: RADAR_ON_WHEN
            }, keyRow('radarProvider', RADAR_ON_WHEN), {
                type: 'select',
                messageKey: 'aqiSource',
                label: 'Air quality',
                defaultValue: 'waqi',
                hintByValue: {
                    auto: 'Uses WAQI, or Open-Meteo when no WAQI station is nearby. ' + WAQI_CREDIT + ' ' + OPENMETEO_AQI_CREDIT,
                    waqi: 'WAQI (aqicn.org) reads real monitoring stations, which is the most accurate. Rural areas and areas with few stations may have no station nearby and show "--". ' + WAQI_CREDIT,
                    openmeteo: 'Open-Meteo uses a global model, so it covers every location. ' + OPENMETEO_AQI_CREDIT
                },
                options: [['Auto', 'auto'], ['WAQI', 'waqi'], ['Open-Meteo', 'openmeteo']]
            }, {
                type: 'select',
                messageKey: 'fetchIntervalMin',
                label: 'Update interval',
                defaultValue: '15',
                hint: 'Each update sends only what changed, so short intervals like 5 min use little battery.',
                // While the Battery saver is on (Watchface › Theme & night), its hours pause
                // the updates: said here, from its hours (screens-page.js).
                hintFrom: {resolver: 'batterySaverPauseHint'},
                optionsFrom: {resolver: 'fetchIntervalBudget'}
            }, weatherSources.CALLS_LINE]
        }].concat(weatherSources.dialogSections(keyRow), [
        // The keyed weather providers' key dialogs, opened by the key row under the Provider
        // (the Weather dialog) and rendered nowhere else (sheetOnly). The keys, their trimming and
        // refetch on Save (onbuild.js) and the Test actions are the ones the card's rows
        // carried.
        keySheetSection(PROVIDER_KEYS.openweathermap, {key: 'provider', eq: 'openweathermap'}, [{
            type: 'text',
            messageKey: 'owmApiKey',
            label: 'API key',
            defaultValue: '',
            suffixAction: 'testOwmKey',
            suffixLabel: 'Test',
            hint: '<a href=\'https://openweathermap.org/\'>Register an OpenWeatherMap account</a>, paste your API key here, and then tap Test. The key must be subscribed to <a href=\'https://openweathermap.org/api/one-call-3\'>One Call API 3.0</a> (it has a free allowance), or weather updates fail with error 401.'
        }]),
        // Shown only while tomorrow.io is the WEATHER provider; when it is radar-only the same key
        // + budget guard live in the Rain radar pane's Tomorrow.io dialog instead (see
        // TOMORROWIO_RADAR_ONLY_WHEN). While it is both, this is the one dialog that holds the
        // key, and the Radar provider's key row opens it too (RADAR_KEYS sharedSheet).
        keySheetSection(PROVIDER_KEYS.tomorrowio, TOMORROWIO_WEATHER_WHEN, TOMORROWIO_KEY_ROWS),
        keySheetSection(PROVIDER_KEYS.yandex, {key: 'provider', eq: 'yandex'}, [{
            type: 'text',
            messageKey: 'yandexApiKey',
            label: 'API key',
            defaultValue: '',
            hint: 'Register a Yandex Weather API key at <a href=\'https://yandex.com/dev/weather/\'>yandex.com/dev/weather</a> and paste it here.'
        }]),
        // "Rainbow (own key)"'s key dialog, opened by its key row under the Rain radar picker
        // (Data sources, above) and rendered nowhere else. The key, its trimming and refetch on Save
        // (onbuild.js), its keeping through Reset (clay-settings.js PRESERVED_SETTING_KEYS)
        // and the Test action are as before; the key never rides the watch wire.
        keySheetSection(RADAR_KEYS.rainbowkey, RAINBOW_OWN_KEY_WHEN, [{
            type: 'text',
            messageKey: 'rainbowApiKey',
            label: 'API key',
            defaultValue: '',
            suffixAction: 'testRainbowKey',
            suffixLabel: 'Test',
            hint: RAINBOW_KEY_HINT
        }, {
            type: 'toggle',
            messageKey: 'rainbowFitBudget',
            label: 'Fit update interval to rate limit',
            defaultValue: true,
            joinPrevious: 'loose',
            // The monthly-usage read-out sits between the key field and this toggle.
            blockBefore: 'rainbowBudget',
            hint: RAINBOW_BUDGET_HINT
        }]),
        // Radar-only Tomorrow.io's key dialog: Setup's Tomorrow.io dialog's rows, same
        // messageKeys, gated apart (TOMORROWIO_RADAR_ONLY_WHEN), so findShownItem keeps
        // the two copies apart. While Tomorrow.io is also the weather provider this dialog
        // is closed and Setup's holds the key.
        keySheetSection(RADAR_KEYS.tomorrowio, TOMORROWIO_RADAR_ONLY_WHEN, TOMORROWIO_KEY_ROWS),
        {
            id: 'units',
            title: 'Units', items: [{
                type: 'segmented',
                messageKey: 'temperatureUnits',
                label: 'Temperature',
                defaultValue: 'c',
                options: [['°F', 'f'], ['°C', 'c']]
            }, {
                type: 'segmented',
                messageKey: 'windUnits',
                label: 'Wind speed',
                defaultValue: 'kph',
                options: [['kph', 'kph'], ['mph', 'mph'], ['Knots', 'knots']],
                hint: 'The wind and gust slots in the status bars use this unit.'
            }, {
                type: 'segmented',
                messageKey: 'distanceUnits',
                label: 'Distance',
                defaultValue: 'metric',
                options: [['Kilometers', 'metric'], ['Miles', 'imperial']],
                hint: 'The "Walked distance" slot in the status bars uses this unit.'
            }, {
                type: 'segmented',
                messageKey: 'aqiScale',
                label: 'Air quality scale',
                defaultValue: 'european',
                options: [['European', 'european'], ['US', 'us']],
                more: true,
                showWhen: {key: 'aqiSource', eq: 'openmeteo'},
                hint: 'Sets which air quality index the Open-Meteo source reports. WAQI always uses the US EPA scale.'
            }, {
                // Phone-side only (feels-like.js resolvers; fetch-cycle.js hands it to
                // the provider per fetch) and in renderSignature, so a flip refetches.
                type: 'segmented',
                messageKey: 'feelsFormula',
                label: 'Feels-like formula',
                defaultValue: 'provider',
                options: [['Provider', 'provider'], ['Steadman', 'steadman']],
                more: true,
                hintByValue: {
                    provider: 'Uses the feels-like value your weather service reports. For some services it '
                        + 'equals the air temperature in mild weather. Services without one use Steadman.',
                    steadman: 'Calculates feels-like from air temperature, humidity, and wind, the same '
                        + 'way on every provider, so it differs from the temperature all year round.'
                }
            }]
        }, {
            id: 'about',
            title: 'Misc',
            items: [{
                // Page-only, like onboardingDone below: it picks the tab the
                // settings page opens on and never goes near the watch.
                type: 'toggle',
                messageKey: 'startOnWeatherTab',
                label: 'Start on the Weather tab',
                defaultValue: false,
                hint: 'Open this settings page on the Weather tab instead of Watchface.'
            }, {
                // Page-only too (the schema's infoIconsKey): how this page shows its
                // explanations. Never read by the watch-side JS.
                type: 'toggle',
                messageKey: 'hideInfoText',
                label: 'Hide info text',
                defaultValue: false,
                hint: 'Show a ? beside each setting instead of its explanation. Tap the ? to read it.'
            }, {
                type: 'button',
                label: 'Run setup again',
                action: 'startWizard',
                hint: 'Re-open the first-run setup wizard.'
            }, {
                // Config-UI-only flag: set true when onboarding is finished/skipped so the
                // wizard never auto-opens again. Rides the saved-settings blob (localStorage);
                // NOT a messageKey — never sent to the watch.
                type: 'hidden',
                messageKey: 'onboardingDone',
                defaultValue: false
            }, {
                type: 'staticText',
                text: '<div style="display:flex;justify-content:space-between;align-items:center;gap:18px;">' + '<span style="font-size:14.5px;font-weight:600;color:var(--lbl);">Help</span>' + '<a href="https://github.com/Toasbi/WarnWeather/issues">GitHub</a></div>'
            }, {
                type: 'staticText',
                text: '<div style="display:flex;justify-content:space-between;align-items:center;gap:18px;">' + '<span style="font-size:14.5px;font-weight:600;color:var(--lbl);">Support me <3</span>' + '<a href="https://buymeacoffee.com/toaster2"><img alt="Buy me a coffee" style="height:40px;width:auto;display:block;" src="' + BMC_BADGE + '"></a></div>'
            }]
        }, {
            // What the app sends and whose data it shows: the telemetry switch and its summary, every data
            // source with the credit and licence its terms ask for (CC BY 4.0: Open-Meteo, MET
            // Norway, Copernicus; OpenWeather: a visible credit; Esri: "Powered by Esri"), and the
            // icon libraries. The store listing points here instead of listing them.
            id: 'privacy',
            title: 'Privacy & data sources', collapsible: true, items: [{
                type: 'toggle',
                messageKey: 'telemetryEnabled',
                label: 'Share anonymous telemetry',
                defaultValue: true,
                hint: 'Sends anonymous data about weather updates and how the watchface is used, to improve reliability.'
            }, {
                // Read-only rows, a label over grey text, as the switch above reads.
                type: 'readout',
                label: 'Privacy',
                hint: PRIVACY_TEXT
            }, {
                type: 'readout',
                label: 'Data sources',
                hint: DATA_SOURCES_TEXT
            }, {
                type: 'readout',
                label: 'Icons',
                hint: ICONS_TEXT
            }]
        }, {
            id: 'advanced',
            title: 'Advanced', collapsible: true, items: [{
                type: 'select',
                messageKey: 'configTheme',
                label: 'Settings Theme',
                defaultValue: 'auto',
                options: [['Auto', 'auto'], ['Light', 'light'], ['Dark', 'dark'], ['Black', 'black']],
                hint: 'Auto follows the Pebble app\'s light or dark theme. Black matches its Black theme and has to be chosen here. The watchface is not affected.'
            }, {
                type: 'toggle',
                messageKey: 'fetch',
                label: 'Force weather fetch',
                defaultValue: false,
                hint: 'Re-fetch the weather the moment you save.',
                block: 'lastFetch'
            }, {
                type: 'toggle',
                messageKey: 'devStatsEnabled',
                label: 'Enable connection stats',
                defaultValue: false,
                hint: 'Records connection events sent to the watch, on this phone only. Events older than 7 days are deleted.'
            }, {
                type: 'toggle',
                messageKey: 'reset',
                label: 'Reset watchface',
                defaultValue: false,
                hint: 'When you save, this erases all settings and cached data and re-runs first-time setup. It keeps your API keys and saved presets. This can\'t be undone.'
            }]
        }, {
            id: 'connectionStats',
            title: 'Connection stats', collapsible: true, block: 'devStats', items: [{
                type: 'toggle',
                messageKey: 'devStatsClear',
                label: 'Clear connection stats',
                defaultValue: false,
                showWhen: {key: 'devStatsEnabled', eq: true}
            }]
        }])
    }]
};

// Every row of a key the graph styles share (graph-styles.js SHARED: what the phone bakes into
// the weather data, and Larger graph fonts, a watch-wide tier) says so while more than one style
// exists (graph-styles-page.js 'graphStyleShared'), wherever the row sits, unless it says so in
// words of its own (a screen's forecast graph sheet's: "Every screen shares this."). One pass, so
// a row added later cannot miss it.
require('../../config-ui/lib/schema-walk.js').eachItem(module.exports, function (item) {
    if (require('../../forecast-graphs/domain/graph-styles.js').SHARED.indexOf(item.messageKey) !== -1
        && !item.hintTailFrom) {
        item.hintTailFrom = {resolver: 'graphStyleShared'};
    }
});
