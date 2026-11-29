// src/pkjs/page/alerts/countdown-schema.js — ES5, PKJS-parsed. The Alerts tab's Countdowns
// (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md), split out of alerts-schema.js:
// the Countdowns card, with a row for each countdown the user keeps (countdown-settings.js listOf)
// and Add a plugin countdown, and the dialog behind each row. Only where the watch shows
// countdowns and the Pebble app reads plugins (COUNTDOWNS_WHEN).
//
// One dialog that each countdown opens for itself (the engine's sheetArgs, config-ui/lib/
// schema-walk.js), written once with '@' for the countdown's setting (countdown-settings.js keyOf:
// 'countdownTimer'). The countdown keeps its fields packed in that one setting (a hidden item
// here, so it reaches the saved settings); the dialog's rows are page-only (uiOnly) mirrors of
// them, which countdown-page.js fills from the packed fields at every render and whose change it
// packs back. Its rows, in the canvas's order: Off for now; Show in, the bars and their slots in
// the order ticked, with Replace slot text under More options; Show when; then Updates: Check
// when, the interval, and the days and time ranges of On a schedule (and of a countdown that
// shows only in its hours), or the note for a plugin of the Pebble app's own; Remove countdown.
// The dialog's words are countdown-page.js's (its intro, hints and lists), written there once.
//
// Add a plugin countdown is a list with no row of its own (a page-only searchSelect in a section
// never opened, as the Weather dialog's pickers are), opened by the card's add row; each kind's
// option names the kind's dialog (meta.sheet), which the pick opens over the tab once it has
// added the kind. The time ranges' pickers have no rows either: the range's times open them.
//
// It reads the shared gates (schema-gates.js) and the catalog (countdown-plugins.js), never
// schema.js. Plain CommonJS: the schema is built in PKJS and reaches the page as data.
var countdownPlugins = require('../../alerts/domain/countdown-plugins.js');
var countdownSettings = require('../../alerts/domain/countdown-settings.js');
var gates = require('../settings/schema-gates.js');

var COUNTDOWNS_WHEN = gates.COUNTDOWNS_WHEN;

/** Every kind's setting, in the catalog's order: the dialog's arguments. */
var KEYS = countdownPlugins.KINDS.map(function (kind) { return countdownSettings.keyOf(kind.id); });

/** The countdown dialog's sheet id, and Add a plugin countdown's list. */
var DIALOG = 'countdown';
var ADD_KEY = 'countdownAddKind';

/** The page-only mirrors of a countdown's fields (countdown-page.js MIRRORS), by the dialog's '@'. */
var KEY = {key: '@'};

/**
 * @param {string} what What the countdown has (countdown-page.js has): 'lead', 'active', 'end',
 *   'checks', 'live', 'hours'.
 * @returns {Object} The showWhen leaf "the dialog's countdown has it".
 */
function has(what) {
    return {when: 'countdownHas', args: {key: '@', what: what}};
}

/**
 * A row of the Countdowns card: the kind's name and icon, what it shows when and where (its
 * summary, dimmed while it shows nowhere), opening its dialog; there only while the user keeps it.
 * @param {Object} kind A kind (countdown-plugins.js).
 * @returns {Object} Schema item.
 */
function cardRow(kind) {
    var args = {id: kind.id};
    return {
        type: 'sheet',
        sheetId: DIALOG + ':' + countdownSettings.keyOf(kind.id),
        label: kind.name,
        icon: kind.icon,
        hintFrom: {resolver: 'countdownSummary', args: args},
        summaryFaintFrom: {not: {when: 'countdownWanted', args: args}},
        showWhen: {when: 'countdownListed', args: args}
    };
}

/**
 * The Countdowns card, after About alerts: a row for each countdown kept, in the list's order
 * (the catalog's: countdown-page.js keeps the list in it), Add a plugin countdown, the line that
 * countdowns come from plugins, and the list itself (hidden; not set: the kinds a new install
 * starts with).
 * @returns {Object} Schema section.
 */
function cardSection() {
    return {
        id: 'countdowns',
        title: 'Countdowns',
        showWhen: COUNTDOWNS_WHEN,
        items: countdownPlugins.KINDS.map(cardRow).concat([
            {type: 'block', block: 'countdownAddRow'},
            {type: 'staticText', hinted: true, textFrom: {resolver: 'countdownFoot'}},
            {type: 'hidden', messageKey: countdownSettings.LIST_KEY, sticky: false}
        ])
    };
}

/**
 * A countdown's dialog (sheetId 'countdown:<its setting>'), every kind's from one section.
 * @returns {Object} Schema section (sheetOnly) with every kind's setting as its arguments.
 */
function dialogSection() {
    return {
        sheetOnly: true,
        sheetId: DIALOG,
        sheetArgs: KEYS,
        showWhen: COUNTDOWNS_WHEN,
        title: 'Countdown',
        titleBy: {resolver: 'countdownTitle', args: KEY},
        introBy: {resolver: 'countdownIntro', args: KEY},
        items: [
            // Off for now, a tick under the dialog's intro (the canvas, round 38).
            {type: 'block', block: 'countdownOff', blockArgs: KEY},
            {type: 'subheader', text: 'Show in'},
            // The bars the watch draws, each a Left, Middle and Right tick numbered in the order
            // ticked, then the note on what the order does and what no tick means.
            {type: 'block', block: 'countdownShowIn', blockArgs: KEY},
            {type: 'staticText', hinted: true, textFrom: {resolver: 'countdownShowInNote'}},
            {
                type: 'toggle',
                uiOnly: true,
                messageKey: '@Replace',
                label: 'Replace slot text',
                hint: 'On: while it shows, it covers the slot’s own text. Off: it sits beside that text.',
                defaultValue: true,
                more: true,
                onChange: 'countdownField',
                onChangeArgs: {key: '@', field: 'replace'}
            },
            {type: 'subheader', text: 'Show when'},
            {
                // From how long before its time it shows (countdown-page.js LEADS).
                type: 'select',
                uiOnly: true,
                messageKey: '@Lead',
                label: 'Show when',
                defaultValue: '',
                optionsFrom: {resolver: 'countdownLeads', args: KEY},
                hintFrom: {resolver: 'countdownShowWhenHint', args: KEY},
                onChange: 'countdownField',
                onChangeArgs: {key: '@', field: 'lead'},
                showWhen: has('lead')
            },
            {
                // A timer's: for as long as it is active.
                type: 'readout',
                label: 'Show when',
                hintFrom: {resolver: 'countdownShowWhenHint', args: KEY},
                showWhen: has('active')
            },
            {
                // An event's, while it's on: the time until it ends, its end time, or nothing.
                type: 'select',
                uiOnly: true,
                messageKey: '@WhileOn',
                label: 'While it’s on',
                defaultValue: countdownPlugins.WHILE_ON[0],
                optionsFrom: {resolver: 'countdownWhileOns'},
                hintFrom: {resolver: 'countdownWhileOnHint', args: KEY},
                onChange: 'countdownField',
                onChangeArgs: {key: '@', field: 'whileOn'},
                showWhen: has('end')
            },
            {type: 'subheader', text: 'Updates'},
            {
                type: 'select',
                uiOnly: true,
                messageKey: '@Check',
                label: 'Check when',
                defaultValue: '',
                optionsFrom: {resolver: 'countdownChecks', args: KEY},
                hintFrom: {resolver: 'countdownCheckHint', args: KEY},
                onChange: 'countdownField',
                onChangeArgs: {key: '@', field: 'check'},
                showWhen: has('checks')
            },
            {
                // Check interval, or the interval while it shows (Automatic).
                type: 'select',
                uiOnly: true,
                messageKey: '@Every',
                label: 'Check interval',
                labelFrom: {resolver: 'countdownEveryLabel', args: KEY},
                defaultValue: '',
                optionsFrom: {resolver: 'countdownEveries', args: KEY},
                hintFrom: {resolver: 'countdownEveryHint', args: KEY},
                onChange: 'countdownField',
                onChangeArgs: {key: '@', field: 'every'},
                showWhen: has('checks')
            },
            // On a schedule's days and time ranges, which a countdown that shows only in its
            // hours keeps whatever its Check when.
            {type: 'block', block: 'countdownDays', blockArgs: KEY, showWhen: has('hours')},
            {type: 'block', block: 'countdownHours', blockArgs: KEY, showWhen: has('hours')},
            {
                // A plugin of the Pebble app's own tells WarnWeather itself (Calendar).
                type: 'readout',
                label: 'Updates',
                hintFrom: {resolver: 'countdownLiveNote', args: KEY},
                showWhen: has('live')
            },
            {type: 'button', style: 'delete', label: 'Remove countdown', action: 'countdownRemove', actionArg: '@'},
            {type: 'hidden', messageKey: '@', sticky: false}
        ]
    };
}

/**
 * The pickers with no row of their own: Add a plugin countdown's list, which the card's add row
 * opens (its '' is dormant: nothing is ticked as it opens), and each countdown's time ranges'
 * starts and ends, which the range's times open (countdown-page.js hoursBlock). Never opened.
 * @returns {Object[]} Schema sections (sheetOnly).
 */
function pickerSections() {
    var times = [];
    for (var n = 1; n <= countdownSettings.HOURS_MAX; n++) {
        [false, true].forEach(function (end) {
            var args = {key: '@', n: n, end: end};
            times.push({
                type: 'select',
                uiOnly: true,
                messageKey: '@' + (end ? 'To' : 'From') + n,
                label: end ? 'To' : 'From',
                defaultValue: '',
                optionsFrom: {resolver: 'countdownTimes', args: args},
                onChange: 'countdownTimePicked',
                onChangeArgs: args
            });
        });
    }
    return [{
        sheetOnly: true,
        sheetId: 'countdownAdd',
        showWhen: COUNTDOWNS_WHEN,
        items: [{
            type: 'searchSelect',
            uiOnly: true,
            messageKey: ADD_KEY,
            label: 'Plugin',
            sheetLead: 'Countdowns come from plugins on your phone. Each line says what it shows on the watch.',
            searchNames: true,
            defaultValue: '',
            dormantValues: [''],
            optionsFrom: {resolver: 'countdownAddKinds'},
            onChange: 'countdownAdded'
        }]
    }, {
        sheetOnly: true,
        sheetId: 'countdownTimes',
        sheetArgs: KEYS,
        showWhen: COUNTDOWNS_WHEN,
        items: times
    }];
}

/**
 * @returns {Object[]} The Countdowns card's section (alerts-schema.js puts it after About alerts).
 */
function cardSections() {
    return [cardSection()];
}

/**
 * @returns {Object[]} The countdown dialog and the pickers without rows (sheetOnly sections, after
 *   the Alerts tab's cards).
 */
function sheetSections() {
    return [dialogSection()].concat(pickerSections());
}

module.exports = {
    DIALOG: DIALOG,
    ADD_KEY: ADD_KEY,
    cardSections: cardSections,
    sheetSections: sheetSections
};
