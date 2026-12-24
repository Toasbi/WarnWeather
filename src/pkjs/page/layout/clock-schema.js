// src/pkjs/page/layout/clock-schema.js — ES5, PKJS-parsed. The clock's settings.
var COLOR_THEME_WHEN = require('../settings/schema-gates.js').COLOR_THEME_WHEN;

var CLOCK = {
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
};

module.exports = {CLOCK: CLOCK};
