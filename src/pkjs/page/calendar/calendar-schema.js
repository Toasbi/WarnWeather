// src/pkjs/page/calendar/calendar-schema.js — ES5, PKJS-parsed. The calendar's settings.
var holidayData = require('./holiday-data.js');
var COLOR_THEME_WHEN = require('../settings/schema-gates.js').COLOR_THEME_WHEN;

var CALENDAR = {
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
};

module.exports = {CALENDAR: CALENDAR};
