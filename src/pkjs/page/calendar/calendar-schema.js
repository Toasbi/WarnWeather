// src/pkjs/page/calendar/calendar-schema.js — ES5, PKJS-parsed. The calendar's settings, for every
// screen that shows it.
var holidayData = require('./holiday-data.js');
var gates = require('../settings/schema-gates.js');
var COLOR_THEME_WHEN = gates.COLOR_THEME_WHEN;
var HOLIDAYS_ON = {key: 'holidaysEnabled', eq: true};

/**
 * The Holiday color's row for one theme: the theme's own text color reads as no highlight, so the
 * palette leaves it out.
 * @param {string} theme 'dark' | 'light'.
 * @param {string} textColor That theme's text color.
 * @returns {Object} Schema item.
 */
function holidayColor(theme, textColor) {
    return {
        type: 'color',
        messageKey: 'colorUSFederal',
        label: 'Holiday color',
        defaultValue: 0x0055FF,
        capabilities: ['COLOR'],
        excludeColors: [textColor],
        showWhen: {all: [HOLIDAYS_ON, {key: 'theme', eq: theme}]}
    };
}

/** The dialog behind the Calendar's row in Watchface › Style and in the screen editor. */
var CALENDAR = {
    sheetOnly: true,
    sheetId: 'calendar',
    title: 'Calendar',
    pinBlock: 'calendarPiece',
    items: [{
        type: 'staticText',
        style: 'info',
        text: 'No screen shows the calendar. Add it to a screen in ' + gates.SCREENS_LINK + '.',
        showWhen: {all: [gates.SCREENS_WHEN, {when: 'calendarHidden'}]}
    }, gates.sharedByScreens(), {
        type: 'segmented',
        messageKey: 'weekStartDay',
        label: 'Start week on',
        defaultValue: 'mon',
        options: [['Sun', 'sun'], ['Mon', 'mon']]
    }, {
        type: 'segmented',
        messageKey: 'firstWeek',
        label: 'First week',
        defaultValue: 'prev',
        hint: 'Where a calendar with 3 rows starts.',
        options: [['Last week', 'prev'], ['This week', 'curr']]
    }, {type: 'subheader', text: 'Holidays'}, {
        type: 'toggle', messageKey: 'holidaysEnabled', label: 'Holiday highlight', defaultValue: true
    }, {
        type: 'searchSelect',
        messageKey: 'holidayCountry',
        label: 'Country',
        defaultValue: 'DE',
        indent: true,
        joinPrevious: true,
        options: holidayData.COUNTRY_OPTIONS,
        showWhen: HOLIDAYS_ON
    }, {
        type: 'searchSelect',
        messageKey: 'holidayRegion',
        label: 'Region',
        defaultValue: 'all',
        indent: true,
        joinPrevious: true,
        optionsFrom: {byKey: 'holidayCountry', map: holidayData.REGION_OPTIONS},
        showWhen: {all: [{key: 'holidayCountry', in: Object.keys(holidayData.REGION_OPTIONS)}, HOLIDAYS_ON]}
    }, {type: 'subheader', text: 'Colors', showWhen: {all: [{env: 'color'}, COLOR_THEME_WHEN]}}, {
        type: 'color',
        messageKey: 'colorToday',
        label: 'Today highlight',
        defaultValue: 0,
        capabilities: ['COLOR'],
        hint: 'Black (the default) uses the date color. Any other color replaces it.',
        showWhen: COLOR_THEME_WHEN
    }, {
        type: 'color',
        messageKey: 'colorSunday',
        label: 'Sunday color',
        defaultValue: 0xFF0055,
        capabilities: ['COLOR'],
        showWhen: COLOR_THEME_WHEN
    }, {
        type: 'color',
        messageKey: 'colorSaturday',
        label: 'Saturday color',
        defaultValue: 0xFF0055,
        capabilities: ['COLOR'],
        showWhen: COLOR_THEME_WHEN
    }, holidayColor('dark', '#FFFFFF'), holidayColor('light', '#000000')]
};

module.exports = {CALENDAR: CALENDAR};
