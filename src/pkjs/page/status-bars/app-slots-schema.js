// src/pkjs/page/status-bars/app-slots-schema.js — ES5, PKJS-parsed. The app slots' dialogs
// (status-bars/domain/app-slots.js: a slot of its own for each app WarnWeather supports), split out
// of schema.js like plugin-value-schema.js. Each app slot is a Plugin value slot with its app fixed,
// so its dialog keeps the Plugin value's Look and Icon rows (plugin-value-schema.js cardItems), on
// the same settings of the slot, first (canvas round 40). Then a card of the app's own: its rows and
// a Show row whose chips are the slot as the watch writes it (app-slots-page.js appCard), and the
// rest under More options: the Bold the app slots share with the Plugin value (status-thresholds.js
// KINDS 'pluginValue'; status-line-catalog.js boldKind). Then, for an app WarnWeather reads on a
// schedule, its Updates, the app's plugin's (plugin-value-slots.js EVERY_KEY; a page-only row that
// app-slots-page.js fills at every render). While the phone lists its plugins without the app's, the
// app's card says where to get it, and the rest goes (when resolver 'appSlotMissing'). An app with
// rows of its own has them after its card (ROWS: the Next event's Time window, While it's on,
// Calendars and All-day events), each a page-only row of the slot whose change sets one setting for
// every slot of the app, which a section never opened keeps (nextEventKeys). An app whose dialog
// picks what the slot shows in two steps (app-slots.js APPS lead: the Tide's Next, the Weather
// station's Reading, the Smart home's Show) has its lead row in its card, before Show: a page-only
// row too, which writes the slot's text and values. An app read without an Updates card (APPS
// updates false: the Tide) has none.
//
// One dialog for each app that each slot opens for itself (the engine's sheetArgs,
// config-ui/lib/schema-walk.js), as the Plugin value's: '@' is the slot. Its words are the page's
// (app-slots-page.js), written there once for all of them: they ride the page's URL
// (test/settings/adapter/settings-url-budget.test.js). Plain CommonJS: the schema is built in
// PKJS and reaches the page as data.

var catalog = require('../../status-bars/domain/status-line-catalog.js');
var appSlots = require('../../status-bars/domain/app-slots.js');
var nextEvent = require('../../status-bars/domain/next-event.js');
var gates = require('../settings/schema-gates.js');
var boldOnlyRow = require('../alerts/level-rows-schema.js').boldOnlyRow;
var pluginValueSchema = require('./plugin-value-schema.js');

/**
 * An app slot's dialog: Look and Icon, the app's card, Bold under More options, and its Updates
 * where WarnWeather reads its app on a schedule (APPS every).
 * @param {function(string, string, Object[], string): Object} sheetOf schema.js sheetOf: a slot
 *   dialog's envelope (gated where the watch has slot dialogs).
 * @param {string} code The app slot's item code (status-line-catalog.js), e.g. 'stock'.
 * @returns {Object} Schema section (sheetOnly) with every slot as its arguments (catalog
 *   everySlotKey; its sheet id catalog editSheet's before the slot).
 */
function appDialog(sheetOf, code) {
    var item = catalog.byCode(code);
    var app = appSlots.appOf(code);
    var keys = catalog.pluginValueKeys('@');
    var slot = {slotKey: '@'};
    // Everything but the app's card, while the phone lists its plugins without the app's.
    var there = {not: {when: 'appSlotMissing', args: slot}};
    var bold = gates.alsoWhen([boldOnlyRow('PluginValue', {hintFrom: {resolver: 'pluginValueBoldHint'}})],
        {key: keys.look, ne: 'icon'});
    var items;
    var dialog;
    bold[0].more = true;
    items = gates.alsoWhen(pluginValueSchema.cardItems().slice(0, 2), there).concat(
        [{type: 'subheader', text: item.label}],
        gates.alsoWhen(app.lead ? [leadRow(slot, app.lead)] : [], there),
        [{type: 'block', block: 'appSlotCard', blockArgs: slot}],
        gates.alsoWhen(ROWS[code] ? ROWS[code]() : [], there), gates.alsoWhen(bold, there),
        app.every && app.updates !== false ? gates.alsoWhen(updatesCard(slot, app.every), there) : []);
    dialog = sheetOf(item.sheet, item.label, items, catalog.editSheet(code));
    dialog.sheetArgs = catalog.everySlotKey();
    return dialog;
}

/**
 * An app's lead row (app-slots.js APPS lead: the Tide's Next), in its card before Show: a page-only
 * row that app-slots-page.js fills at every render with the choice the slot shows (app-slots.js
 * leadOf), and whose change writes the slot's text and values (appSlotLeadPicked). Its choices are
 * the app's (appSlotLeadOptions).
 * @param {{slotKey: string}} slot The dialog's slot, as written ('@').
 * @param {{label: string, choices: Array<{id: string}>}} lead The app's lead row.
 * @returns {Object} The row.
 */
function leadRow(slot, lead) {
    return {
        type: 'select',
        uiOnly: true,
        messageKey: '@AppSlotLead',
        label: lead.label,
        defaultValue: lead.choices[0].id,
        optionsFrom: {resolver: 'appSlotLeadOptions', args: slot},
        hintFrom: {resolver: 'appSlotLeadHint', args: slot},
        onChange: 'appSlotLeadPicked',
        onChangeArgs: slot
    };
}

/**
 * An app slot's Updates, a card of its own: how often WarnWeather reads the app's plugin, every
 * slot's (plugin-value-slots.js EVERY_KEY). A page-only row (app-slots-page.js syncUpdates fills
 * it, updatesPicked stores it).
 * @param {{slotKey: string}} slot The dialog's slot, as written ('@').
 * @param {string} every The app's Updates where none is set (app-slots.js APPS every).
 * @returns {Object[]} Schema items: the card's subheader first.
 */
function updatesCard(slot, every) {
    return [{type: 'subheader', text: ''}, {
        type: 'select',
        uiOnly: true,
        messageKey: '@AppSlotUpdates',
        label: 'Updates',
        defaultValue: every,
        optionsFrom: {resolver: 'pluginValueEveries'},
        hintFrom: {resolver: 'appSlotUpdatesHint', args: slot},
        onChange: 'appSlotUpdatesPicked',
        onChangeArgs: slot
    }];
}

/**
 * The Next event's rows (next-event.js), after its card: Time window, While it's on, Calendars and
 * All-day events, each a page-only row of the slot ('@NextEventWindow': next-event.js PARTS) that
 * app-slots-page.js fills at every render and whose change sets the setting (next-event.js KEYS),
 * one for every Next event slot. Their lists and hints are the page's (nextEventOptions,
 * nextEventHint).
 * @returns {Object[]} Schema items.
 */
function nextEventRows() {
    /**
     * @param {string} type The row's control. @param {string} part Its row (next-event.js KEYS).
     * @param {string} label Its label. @param {Object} [more] Its other fields.
     * @returns {Object} The row.
     */
    function row(type, part, label, more) {
        var args = {slotKey: '@', part: part};
        return Object.assign({
            type: type,
            uiOnly: true,
            messageKey: '@' + nextEvent.PARTS[part],
            label: label,
            defaultValue: nextEvent.DEFAULTS[part],
            optionsFrom: {resolver: 'nextEventOptions', args: args},
            hintFrom: {resolver: 'nextEventHint', args: args},
            onChange: 'nextEventPicked',
            onChangeArgs: args
        }, more || {});
    }
    return [
        row('select', 'window', 'Time window',
            {sheetLead: 'Select how long before an event starts the slot shows it.'}),
        row('select', 'whileOn', 'While it\'s on'),
        row('select', 'calendars', 'Calendars'),
        // At the row's right end, as Look's are (canvas round 45).
        row('segmented', 'allDay', 'All-day events')
    ];
}

/** The rows of an app that has rows of its own, by its slot's item code. */
var ROWS = { nextEvent: nextEventRows };

/**
 * The Next event's settings, one for every Next event slot (next-event.js KEYS), which its rows set:
 * hidden keys of a section never opened, as the plugins' Updates are (plugin-value-schema.js
 * pluginValueEvery). None stores its start (sticky: false).
 * @returns {Object} Schema section (sheetOnly).
 */
function nextEventKeys() {
    return {
        sheetOnly: true,
        sheetId: 'nextEventKeys',
        items: Object.keys(nextEvent.KEYS).map(function (part) {
            return {type: 'hidden', messageKey: nextEvent.KEYS[part], defaultValue: nextEvent.DEFAULTS[part],
                sticky: false};
        })
    };
}

/**
 * The app slots' dialogs, in the catalog's order, and the section that keeps the Next event's
 * settings (nextEventKeys).
 * @param {function(string, string, Object[], string): Object} sheetOf schema.js sheetOf.
 * @returns {Object[]} Schema sections (sheetOnly).
 */
function dialogSections(sheetOf) {
    return appSlots.codes().map(function (code) { return appDialog(sheetOf, code); }).concat([nextEventKeys()]);
}

module.exports = {
    dialogSections: dialogSections
};
