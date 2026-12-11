// src/pkjs/page/layout/custom-layout-schema.js — ES5, PKJS-parsed. The custom layout's
// block of the settings schema, split out of schema.js: the per-view storage items (the
// screens' storage, screens.js) and the sheetOnly section hosting them, with the modes
// worked out from the screens. Plain CommonJS, exactly like schema.js itself — the schema
// is evaluated at build time / in PKJS, never as a flat browser file.

// ── Custom layout: per-view keys (the screens' storage contract) ────────────
// One hidden item per key per view slot (0 = Default, 1-2 = flicks), in a sheetOnly
// section so the tab renderer skips them while hydrate/serialize keep them in the
// settings blob. The screen editor (screens-page.js, through screens.js compileKeys)
// writes them one screen at a time; nothing on the page shows them as rows. Key names
// and string values are the compiler contract: buildCustomCycle in view-cycle.js, whose
// folds follow the modes worked out from the screens (screens.js deriveModes).
/**
 * The per-view custom-layout items for view slot `i`.
 * @param {number} i View slot (0 = Default, 1-2 = flicks).
 * @returns {Object[]} Schema items.
 */
function customViewItems(i) {
    var items = [
        // The top area: 'cal' (its 2 or 3 rows in viewTopSize), 'radar', 'forecast' or
        // 'health' (a graph on top), 'none'. 'cal2' / 'cal3' remain legal stored values
        // from older builds.
        {type: 'hidden', messageKey: 'viewTop' + i, defaultValue: 'cal'},
        // The graph at the bottom: 'forecast', 'health', 'radar' or 'none'.
        {type: 'hidden', messageKey: 'viewBody' + i, defaultValue: 'forecast'},
        // The two status bars: 'weather' (the Forecast bar), 'radar', 'health' or 'off'.
        {type: 'hidden', messageKey: 'viewUpper' + i, defaultValue: i === 0 ? 'weather' : 'off'},
        {type: 'hidden', messageKey: 'viewLower' + i, defaultValue: 'off'},
        // The bands' order: a STACK_ORDERS sequence string, e.g. 'CTAB'.
        {type: 'hidden', messageKey: 'viewOrder' + i, defaultValue: 'TACB'},
        // Top-area size — read only for a radar/graph top: '2'|'3'|'4'|'fill'.
        {type: 'hidden', messageKey: 'viewTopSize' + i, defaultValue: '3'},
        // Graph-band size: '2'|'3'|'4'|'fill' (fill = the space left, today's graph).
        {type: 'hidden', messageKey: 'viewBodySize' + i, defaultValue: 'fill'},
        // Position of a stack nothing fills: 'clock'|'top'|'center'|'bottom'.
        {type: 'hidden', messageKey: 'viewAlign' + i, defaultValue: 'clock'},
        // The forecast graph's graph style: '1'|'2'|'3' (Pebble Time 2; graph-styles.js).
        {type: 'hidden', messageKey: 'viewStyle' + i, defaultValue: '1'},
        // The forecast graph's Forecast length (Pebble Time 2, docs/adr/0016; view-cycle.js
        // GRAPH_LENGTHS: '12' | '24' | '48' | '72' | '120'), set in the screen editor
        // (screens-page.js). No default: absent or '', the screen draws the length its graph
        // style stores, as a screen stored before the length was the screen's does
        // (graph-styles.js lengthOf), so no watch changes.
        {type: 'hidden', messageKey: 'viewLength' + i},
        // The forecast graph's display (Pebble Time 2, docs/adr/0017; view-cycle.js GRAPH_DISPLAY):
        // High and low ('axis' | 'graph' | 'off'), Grid lines (a boolean), Grid line values ('auto' |
        // 'left' | 'right' | 'both' | 'off') and Day / night shading (a boolean), set in the screen
        // editor's forecast graph sheet (screens-page.js). No default, as the length has none: absent
        // or '', the screen draws the value its graph stores (graph-display.js over), so no watch
        // changes.
        {type: 'hidden', messageKey: 'viewHighLow' + i},
        {type: 'hidden', messageKey: 'viewGridLines' + i},
        {type: 'hidden', messageKey: 'viewGridValues' + i},
        {type: 'hidden', messageKey: 'viewShading' + i},
        // Daily summary (Pebble Time 2; layout/domain/daily-summary.js): how many of the screen's
        // rows stand above it, the Watch bar aside ('0' to '5', 'none' without it), its days
        // ('3' | '5'), and its Weather icons, Weekdays and Bold values (booleans, set in its
        // editor: dailySection). Those three have no default: absent, Weekdays reads on, Weather
        // icons the first builds' one for every screen (dailySummaryIcons) and Bold values the
        // Bold values switch (statusBoldAll), as the phone reads them (view-cycle.js dailyLookOf);
        // the page stores each screen's Bold values at its first visit (screens-page.js
        // keepDailyBold).
        {type: 'hidden', messageKey: 'viewDaily' + i, defaultValue: 'none'},
        {type: 'hidden', messageKey: 'viewDailyDays' + i, defaultValue: '5'},
        {type: 'hidden', messageKey: 'viewDailyIcons' + i},
        {type: 'hidden', messageKey: 'viewDailyWeekdays' + i},
        {type: 'hidden', messageKey: 'viewDailyBold' + i},
        // The screen's name ('' = its place's: Default, Flick 1, Flick 2). The page's own:
        // never compiled, never sent to the watch, never in telemetry (screens.js nameOf).
        {type: 'hidden', messageKey: 'viewName' + i, defaultValue: ''}
    ];
    // The Default view always keeps its clock; any view may drop its top bar.
    if (i > 0) { items.push({type: 'hidden', messageKey: 'viewClockOff' + i, defaultValue: false}); }
    items.push({type: 'hidden', messageKey: 'viewStripOff' + i, defaultValue: false});
    return items;
}

// Custom-layout storage (see customViewItems above): sheetOnly keeps the
// items out of the tab while their sheets stay openable and their values
// hydrate/serialize with the blob. viewCount = how many views exist;
// customLayoutSeeded latched 2.5's one-time preset copy (its Custom entry seeded
// the view keys from the preset left unless the latch was set). 2.6 reads it no
// more, but still sets it wherever a preset turns custom (screens-page.js
// ensureCustom, the 2.6 migration), so an install taken back to 2.5 keeps its
// screens when it re-enters Custom.
var storageSection = {
    sheetOnly: true,
    sheetId: 'viewEditKeys',
    title: 'Custom layout',
    items: [
        {type: 'hidden', messageKey: 'viewCount', defaultValue: '1'},
        {type: 'hidden', messageKey: 'customLayoutSeeded', defaultValue: false},
        // The modes the screens need (screens.js deriveModes): written on every screen edit
        // and on Save (screens-page.js), read by the phone, the watch and the page's gates.
        // A new install starts on the Default screen alone with the rain alert on its Watch
        // bar (2.6): the rain alert's radar, no health. An existing install that lacks
        // either key keeps the three screens it had (clay-settings.js upgradeBackfill:
        // 'graph' and 'all'); the readers' absent radarMode is that same 'graph', the radar
        // as it was before the key existed.
        {type: 'hidden', messageKey: 'radarMode', defaultValue: 'countdown'},
        {type: 'hidden', messageKey: 'healthMode', defaultValue: 'off'},
        // The first builds' Weather icons of Daily summary, one for every screen (its card on the
        // Watchface tab, gone with each screen's own in its editor): kept as stored, the icons of
        // a screen that has none of its own (view-cycle.js dailyIconsOf).
        {type: 'hidden', messageKey: 'dailySummaryIcons', defaultValue: true},
        // The screen editor's row picker (screens-page.js opens it over the editor from a row's
        // dropdown): the calendar's rows, a graph's size or the forecast graph's Forecast length
        // (Pebble Time 2), titled by the row ("Calendar rows", "Forecast length"), a size with no
        // room greyed out. Page-only (uiOnly); '' is dormant, so the sheet opens on the row's own
        // value.
        {
            type: 'select',
            messageKey: 'screenRowSize',
            uiOnly: true,
            label: 'Size',
            sheetTitleBy: {resolver: 'screenRowSizeTitle'},
            defaultValue: '',
            dormantValues: [''],
            optionsFrom: {resolver: 'screenRowSizeOptions'},
            onChange: 'screenRowSizePicked'
        }
    ].concat(customViewItems(0), customViewItems(1), customViewItems(2))
};

// Daily summary's editor (Pebble Time 2, docs/adr/0015; screens-page.js openDaily, the owner's
// asks of 2026-12-07): a dialog over the screen editor, opened by the Daily summary row's Edit, the
// screen's picture pinned on top (block 'dailyPicture'), then the screen's Days, Weather icons,
// Weekdays and Bold values. Page-only rows (uiOnly), which the editor sets from the screen's Daily
// summary row as it opens: each change lands on the row (onChange 'dailyPicked'), and what the
// watch has no room for is greyed out, saying why. schema.js gates it to the watches that draw
// Daily summary.
var dailySection = {
    sheetOnly: true,
    sheetId: 'dailySummaryEdit',
    id: 'dailySummaryEdit',
    title: 'Daily summary',
    pinBlock: 'dailyPicture',
    items: [{
        type: 'select',
        messageKey: 'dailyEditDays',
        uiOnly: true,
        label: 'Days',
        defaultValue: '5',
        optionsFrom: {resolver: 'dailyDaysOptions'},
        onChange: 'dailyPicked',
        onChangeArgs: {key: 'days'}
    }, {
        type: 'toggle',
        messageKey: 'dailyEditIcons',
        uiOnly: true,
        label: 'Weather icons',
        defaultValue: true,
        disabledWhen: {when: 'dailyNoRoom', args: {key: 'icons'}},
        hintFrom: {resolver: 'dailyNoRoomHint', args: {key: 'icons'}},
        onChange: 'dailyPicked',
        onChangeArgs: {key: 'icons'}
    }, {
        type: 'toggle',
        messageKey: 'dailyEditWeekdays',
        uiOnly: true,
        label: 'Weekdays',
        defaultValue: true,
        disabledWhen: {when: 'dailyNoRoom', args: {key: 'wd'}},
        hintFrom: {resolver: 'dailyNoRoomHint', args: {key: 'wd'}},
        onChange: 'dailyPicked',
        onChangeArgs: {key: 'wd'}
    }, {
        // Its weekdays, highs and lows in Gothic 24 Bold, at 3 days and at 5 (the owner, 7 Dec).
        type: 'toggle',
        messageKey: 'dailyEditBold',
        uiOnly: true,
        label: 'Bold values',
        defaultValue: false,
        disabledWhen: {when: 'dailyNoRoom', args: {key: 'bold'}},
        hintFrom: {resolver: 'dailyNoRoomHint', args: {key: 'bold'}},
        onChange: 'dailyPicked',
        onChangeArgs: {key: 'bold'}
    }]
};

module.exports = {
    customViewItems: customViewItems,
    storageSection: storageSection,
    dailySection: dailySection
};
