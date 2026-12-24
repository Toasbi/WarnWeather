// src/pkjs/page/layout/screens-schema.js — ES5, PKJS-parsed. The screens' cards: the screens
// themselves (aplite: its one layout) and how the watch switches between them. What the screens
// store and the screen editor's own dialogs are custom-layout-schema.js's.
var THRESHOLD_WHEN = require('../settings/schema-gates.js').THRESHOLD_WHEN;

// The tabs' and cards' intros.
// The screens and their switching: aplite has no flick cycle at all (WW_VIEW_CYCLE is
// compiled out), so it keeps one screen and a plain Layout choice.
var VIEW_FLICK_WHEN = {env: 'platform', ne: 'aplite'};

var SCREENS = {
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
};

var LAYOUT = {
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
};

var SCREEN_SWITCHING = {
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
};

module.exports = {SCREENS: SCREENS, LAYOUT: LAYOUT, SCREEN_SWITCHING: SCREEN_SWITCHING};
