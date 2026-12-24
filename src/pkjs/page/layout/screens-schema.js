// src/pkjs/page/layout/screens-schema.js — ES5, PKJS-parsed. The screens' cards: the screens
// themselves (aplite: its one layout), how the watch switches between them, and the rows of the
// clock's and the calendar's dialogs. What the screens store and the screen editor's own dialogs
// are custom-layout-schema.js's.

var SCREENS_WHEN = require('../settings/schema-gates.js').SCREENS_WHEN;

var SCREENS = {
    // The screens (screens-page.js): one row per screen, what it shows, a ✕ on each
    // flick screen and "+ Add screen". The pinned watch above draws them and opens
    // each one's editor on a tap (preview-watch.js). aplite has no screens.
    id: 'screens',
    title: 'Screens',
    showWhen: SCREENS_WHEN,
    items: [{type: 'block', block: 'screensCard'}]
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
        showWhen: {key: 'layoutPreset', nin: ['fullCal', 'noCal']}
    }]
};

var SCREEN_SWITCHING = {
    // How the watch switches screens, once there is a screen to flick to.
    id: 'screenSwitching',
    title: 'Screen switching',
    showWhen: {all: [SCREENS_WHEN, {when: 'manyScreens'}]},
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

// The pieces of a screen that are neither a status bar nor a graph: each row says how its piece is set
// (piece-summaries.js) and opens its dialog, as its Edit in the screen editor does.
var CLOCK_CALENDAR = {
    id: 'clockCalendar',
    title: 'Clock & calendar',
    items: [
        {type: 'sheet', sheetId: 'clock', label: 'Clock', hintFrom: {resolver: 'clockSummary'}},
        {type: 'sheet', sheetId: 'calendar', label: 'Calendar', hintFrom: {resolver: 'calendarSummary'}}
    ]
};

module.exports = {SCREENS: SCREENS, LAYOUT: LAYOUT, SCREEN_SWITCHING: SCREEN_SWITCHING, CLOCK_CALENDAR: CLOCK_CALENDAR};
