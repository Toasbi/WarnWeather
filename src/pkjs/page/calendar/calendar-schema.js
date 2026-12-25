// src/pkjs/page/calendar/calendar-schema.js — ES5, PKJS-parsed. The calendar's settings, for every
// screen that shows it.
var holidayData = require('./holiday-data.js');
var gates = require('../settings/schema-gates.js');
var COLOR_THEME_WHEN = gates.COLOR_THEME_WHEN;
var HOLIDAYS_ON = {key: 'holidaysEnabled', eq: true};

/**
 * The holidays' color row for one theme: the theme's own text color reads as no highlight, so the
 * palette leaves it out.
 * @param {string} theme 'dark' | 'light'.
 * @param {string} textColor That theme's text color.
 * @returns {Object} Schema item.
 */
function holidayColor(theme, textColor) {
    return {
        type: 'color',
        messageKey: 'colorUSFederal',
        label: 'Holidays',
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
        label: 'Week starts on',
        defaultValue: 'mon',
        options: [['Sun', 'sun'], ['Mon', 'mon']]
    }, {
        type: 'segmented',
        messageKey: 'firstWeek',
        label: 'First row',
        defaultValue: 'prev',
        hint: 'For a calendar with 3 rows. With 2 rows, it always starts with this week.',
        options: [['Last week', 'prev'], ['This week', 'curr']]
    }, {
        type: 'subheader', text: 'Holidays', toggleKey: 'holidaysEnabled', intro: 'Highlights public holidays in the calendar.'
    }, {
        type: 'toggle', messageKey: 'holidaysEnabled', label: 'Holidays', defaultValue: true
    }, {
        type: 'searchSelect',
        messageKey: 'holidayCountry',
        label: 'Country',
        defaultValue: 'DE',
        options: holidayData.COUNTRY_OPTIONS,
        showWhen: HOLIDAYS_ON
    }, {
        type: 'searchSelect',
        messageKey: 'holidayRegion',
        label: 'Region',
        defaultValue: 'all',
        optionsFrom: {byKey: 'holidayCountry', map: holidayData.REGION_OPTIONS},
        showWhen: {all: [{key: 'holidayCountry', in: Object.keys(holidayData.REGION_OPTIONS)}, HOLIDAYS_ON]}
    }, {type: 'subheader', text: 'Colors', showWhen: {all: [{env: 'color'}, COLOR_THEME_WHEN]}}, {
        type: 'color',
        messageKey: 'colorToday',
        label: 'Today',
        defaultValue: 0,
        capabilities: ['COLOR'],
        hint: 'Black (the default) uses the day\'s own color.',
        showWhen: COLOR_THEME_WHEN
    }, {
        type: 'color',
        messageKey: 'colorSunday',
        label: 'Sunday',
        defaultValue: 0xFF0055,
        capabilities: ['COLOR'],
        showWhen: COLOR_THEME_WHEN
    }, {
        type: 'color',
        messageKey: 'colorSaturday',
        label: 'Saturday',
        defaultValue: 0xFF0055,
        capabilities: ['COLOR'],
        showWhen: COLOR_THEME_WHEN
    }, holidayColor('dark', '#FFFFFF'), holidayColor('light', '#000000')]
};

module.exports = {CALENDAR: CALENDAR};
