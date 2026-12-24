// src/pkjs/page/theme/theme-schema.js — ES5, PKJS-parsed. The theme and what changes at night (the
// backlight, the night theme and the Battery saver, with their hours), and the text of every screen.
var THRESHOLD_WHEN = require('../settings/schema-gates.js').THRESHOLD_WHEN;
var HOURS = (function () {
    var o = [], h;
    for (h = 0; h < 24; h += 1) {
        o.push([(h < 10 ? '0' + h : String(h)) + ':00', String(h)]);
    }
    return o;
})();
// The Night card's backlight gates. "Dim backlight" is emery-only: env.colorBacklight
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

/** How everything on the watchface is colored and set in type. */
var THEME = {
    id: 'theme',
    title: 'Theme & text',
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
        // One setting for every value the status bars and the alerts print (status-thresholds.js
        // boldAll) and for the forecast graph's high and low (forecast-axis.js numbersBold). Off, a
        // value is bold only at its warn or danger level, while its Alert highlighting is on. On for
        // a new install; an existing one keeps what it had (clay-settings.js upgradeBackfill).
        type: 'toggle',
        messageKey: 'statusBoldAll',
        label: 'Bold values',
        defaultValue: true,
        hint: 'Show the values in status bars, alerts, and the forecast graph\'s high and low in bold.',
        showWhen: THRESHOLD_WHEN
    }, {
        // The labels of every graph, whatever the screens show (graph-styles.js SHARED). Emery
        // only: on its 200 px screen the taller type is the more readable one at a glance, and it
        // costs the graph no height (chart.c solves both sizes against the same ink floor); a 144 px
        // watch draws the graph's left axis at the calendar's size already.
        type: 'toggle',
        messageKey: 'largeGraphFont',
        label: 'Larger graph fonts',
        defaultValue: true,
        hint: 'Show the graph labels in bigger type.',
        showWhen: {env: 'platform', eq: 'emery'}
    }]
};

/** What changes at night: one Night hours row drives all three (their hours are written together);
 *  Separate hours gives each its own From–To again. */
var NIGHT = {
    id: 'night',
    title: 'Night',
    items: [].concat([{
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
        indent: true,
        joinPrevious: true,
        showWhen: BACKLIGHT_ON_WHEN
    }], hoursPair('backlightDimStartHour', 'backlightDimEndHour', '0', '7',
        {all: [BACKLIGHT_ON_WHEN, NIGHT_SEPARATE_WHEN]}), [{
        // The Theme row (the card above) doubles as the day theme and is left exactly as the
        // user set it; enabling this only seeds a night theme (theme-flip.js).
        type: 'toggle',
        messageKey: 'themeAuto',
        label: 'Night theme',
        defaultValue: false,
        hint: 'Switch to another theme at night, at sunset or at fixed hours. Your phone makes the switch, so it can be late while the watch is disconnected.',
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
        options: [['Sunrise/sunset', 'sun'], ['Night hours', 'manual']],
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
    }], hoursPair('themeAutoStartHour', 'themeAutoEndHour', '20', '7',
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
    }], hoursPair('sleepStartHour', 'sleepEndHour', '0', '7',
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
        showWhen: {all: [NIGHT_SPLITTABLE_WHEN, NIGHT_IN_USE_WHEN]}
    }])
};

var BACKLIGHT_COLOR = {
    // The Dim backlight colour, alone in its dialog — opened by its row and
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
    intro: 'The color of your backlight while it\'s dimmed. Lower values dim it further. Your watch\'s own brightness setting still applies.',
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
};

module.exports = {THEME: THEME, NIGHT: NIGHT, BACKLIGHT_COLOR: BACKLIGHT_COLOR};
