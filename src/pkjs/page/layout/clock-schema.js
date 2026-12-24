// src/pkjs/page/layout/clock-schema.js — ES5, PKJS-parsed. The clock's settings, for every screen.
var gates = require('../settings/schema-gates.js');

/** The dialog behind the Clock's row in Watchface › Style and in the screen editor. */
var CLOCK = {
    sheetOnly: true,
    sheetId: 'clock',
    title: 'Clock',
    pinBlock: 'clockPiece',
    items: [gates.sharedByScreens(), {
        // Each face as the watch draws the time in it (preview-watch.js fontPicture).
        type: 'radio',
        messageKey: 'timeFont',
        label: 'Clock font',
        defaultValue: 'roboto',
        options: [['Roboto', 'roboto'], ['Leco', 'leco'], ['Bitham', 'bitham']],
        pictureFrom: { resolver: 'timeFontPicture' }
    }, {
        type: 'color',
        messageKey: 'colorTime',
        label: 'Clock color',
        defaultValue: 0xFFFFFF,
        capabilities: ['COLOR'],
        showWhen: gates.COLOR_THEME_WHEN
    }, {
        type: 'toggle', messageKey: 'timeLeadingZero', label: 'Leading zero', defaultValue: false
    }, {
        type: 'toggle', messageKey: 'timeShowAmPm', label: 'Show AM/PM', defaultValue: false
    }, {
        type: 'segmented',
        messageKey: 'axisTimeFormat',
        label: 'Time format',
        defaultValue: '24h',
        hint: 'For the graphs and the status bars. The clock follows your watch\'s own setting: Settings &gt; Date &amp; Time &gt; Time Format.',
        options: [['12h', '12h'], ['24h', '24h']]
    }]
};

module.exports = {CLOCK: CLOCK};
