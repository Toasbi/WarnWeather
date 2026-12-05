// src/pkjs/page/status-bars/plugin-value-schema.js — ES5, PKJS-parsed. The Plugin value slots'
// dialogs (status-line-catalog.js 'pluginValue'), split out of schema.js like
// weather-sources-schema.js: the slot's Look (the text, an icon before it or the icon alone) and
// icon, its text card (its values, each with what it shows, and its slot text: the values as chips
// among the user's own words), Bold, and how often each of its plugins is read. The rows' lists,
// their hints, the icons' pictures and the card are plugin-value-page.js'. Plain CommonJS: the
// schema is built in PKJS and reaches the page as data.
//
// One dialog that each slot opens for itself (the engine's sheetArgs, config-ui/lib/schema-walk.js):
// a slot's values, slot text, Look and icon are its own (status-line-catalog.js pluginValueKeys),
// so each slot that holds the item shows values of its own. The dialog is written once with '@'
// for the slot: '@PluginValueLook' is the slot's Look, and '@' alone names the slot to the rows'
// resolvers and their change's hooks (args.slotKey, onChangeArgs). The slot's Edit button opens it
// for that slot (status-line-catalog.js editSheet). No row stores its default (sticky: false).
// Bold closes the card as in every slot's dialog: the item's, one setting for every slot that
// holds it (status-thresholds.js KINDS 'pluginValue', kind 21), as the phone battery's is, so its
// hint says so. Then a card of Updates, a row for each plugin the slot reads on a schedule
// (page-only rows, '@PluginValueUpdates1' to 4, which plugin-value-page.js fills at every render
// and whose change sets that plugin's choice for every slot) or a note where the Pebble app's own
// plugins tell WarnWeather themselves. Where all of the slot's values are supported ones, Bold
// waits under More options; Look and Icon stay in view. The slot's text and values, and the
// plugins' Updates, are stored through hidden items: the page writes them, and only a schema item
// reaches the saved settings. The card's Add value opens the list of the plugins, and the one picked opens Add
// values over the dialog, each slot's own too (addSection): its presets and its values to tick; an
// app with a slot of its own, listed last, turns the slot into that slot instead. A
// tap on a value opens its screen, one for each of a slot's values (valueSection). The dialogs' words are the page's, written there
// once for all of them, the Look's and Bold's too: they ride the page's URL
// (test/settings/adapter/settings-url-budget.test.js).
//
// A setting other than a slot's can hold a text card too (a countdown alert's): its dialog takes
// the card's rows (cardItems), and its tab the Add values and value screens bound to it
// (ownerSections).

var catalog = require('../../status-bars/domain/status-line-catalog.js');
var pluginValues = require('../../status-bars/domain/plugin-values.js');
var pluginSlots = require('../../status-bars/domain/plugin-value-slots.js');
var gates = require('../settings/schema-gates.js');
var boldOnlyRow = require('../alerts/level-rows-schema.js').boldOnlyRow;

/**
 * The Plugin value dialog, which each slot opens for itself: the note while one of the slot's
 * values is Muninn's, then its Look and Icon, the text card, Bold, and its Updates.
 * @param {function(string, string, Object[], string): Object} sheetOf schema.js sheetOf: a slot
 *   dialog's envelope (gated where the watch has slot dialogs).
 * @returns {Object} Schema section (sheetOnly) with every slot as its arguments (catalog
 *   everySlotKey; its sheet id catalog editSheet's before the slot).
 */
function slotDialog(sheetOf) {
    var keys = catalog.pluginValueKeys('@');
    var slot = {slotKey: '@'};
    // Bold, in a Look with text.
    var withText = {key: keys.look, ne: 'icon'};
    // Bold waits under More options while all of the slot's values are supported ones
    // (plugin-value-page.js quickSetup), and its card opens with it out while Bold is on, as any
    // card does whose folded rows differ from their defaults. Look and Icon stay in view above
    // the values (the owner, 2026-11-29).
    var quick = {when: 'pluginValueQuickSetup', args: slot};
    // While one of the slot's values is Muninn's: a note that the Watch battery slot shows its
    // estimate by itself (plugin-value-page.js muninnNote). A card of its own in the info look,
    // above the dialog's rows (the owner's, 2026-11-23).
    var note = gates.noteCards('Days left from Muninn', {resolver: 'pluginValueMuninnNote'},
        {when: 'pluginValueFromMuninn', args: slot});
    // Bold, in a Look with text: its hints say that it sets every slot's (plugin-value-page.js
    // boldHint).
    var bold = gates.alsoWhen([boldOnlyRow('PluginValue', {hintFrom: {resolver: 'pluginValueBoldHint'}})], withText);
    var dialog;
    bold[0].more = quick;
    dialog = sheetOf('PluginValue', 'Plugin value', note.concat(cardItems(), bold, updatesCard(slot), [
        {type: 'hidden', messageKey: keys.text, sticky: false},
        {type: 'hidden', messageKey: keys.values, sticky: false}
    ]), catalog.editSheet('pluginValue'));
    dialog.sheetArgs = catalog.everySlotKey();
    return dialog;
}

/**
 * A text card's rows, written with '@' for its key: its Look, its Icon, and the card itself, a
 * slot's (slotDialog) or another setting's that holds one (countdown-schema.js, a countdown
 * alert's: plugin-value-page.js addOwner). No row stores its default (sticky: false).
 * @returns {Object[]} Schema items: Look, Icon and the card's block.
 */
function cardItems() {
    var keys = catalog.pluginValueKeys('@');
    var slot = {slotKey: '@'};
    return [{
        // As the other slots' Look rows offer it (plugin-values.js LOOKS). The icon alone is for
        // a value that is on or off, which an icon that turns shows by itself; a countdown's card
        // offers it whatever its values are, its icon following the countdown
        // (plugin-value-page.js staysOff).
        type: 'segmented',
        messageKey: keys.look,
        label: 'Look',
        defaultValue: pluginValues.LOOK_DEFAULT,
        sticky: false,
        optionsFrom: {resolver: 'pluginValueLooks'},
        optionDisabledWhen: {icon: {when: 'pluginValueNeither', args: slot}},
        hintFrom: {resolver: 'pluginValueLookHint', args: slot},
        onChange: 'pluginValueFit',
        onChangeArgs: slot
    }, {
        // The icon (plugin-values.js ICON_FORMS): its list a grid of pictures in groups, each
        // drawn as its outline (plugin-value-page.js iconPicture), and the one picked on the
        // row's button; one that turns is for a value that is on or off, and the only kind the
        // Icon look offers. None turns the Look to Text (iconPicked).
        type: 'select',
        messageKey: keys.icon,
        label: 'Icon',
        defaultValue: pluginValues.ICON_DEFAULT,
        sticky: false,
        optionsFrom: {resolver: 'pluginValueIcons', args: slot},
        hintFrom: {resolver: 'pluginValueIconHint', args: slot},
        pictureFrom: {resolver: 'pluginValueIconPicture', glyph: true},
        pickGrid: true,
        onChange: 'pluginValueIconPicked',
        onChangeArgs: slot,
        showWhen: {key: keys.look, ne: 'text'}
    }, {
        // The text card (plugin-value-page.js textCard): the values with what each shows, and the
        // text, its values as chips among the user's own words, with what the watch shows of it.
        // The row above draws no line of its own: the card's head does.
        type: 'block',
        block: 'pluginValueTextCard',
        blockArgs: slot,
        joinPrevious: 'loose'
    }];
}

/**
 * A slot's Updates, a card of their own: a row for each plugin the slot reads on a
 * schedule, up to one for each of its values (page-only, plugin-value-page.js syncUpdates fills
 * them and updatesPicked stores the plugin's choice), or the note that the Pebble app's own
 * plugins tell WarnWeather themselves.
 * @param {{slotKey: string}} slot The dialog's slot, as written ('@').
 * @returns {Object[]} Schema items: the card's subheader first.
 */
function updatesCard(slot) {
    var rows = [];
    for (var n = 1; n <= pluginSlots.MAX_VALUES; n++) {
        var row = {slotKey: slot.slotKey, n: n};
        rows.push({
            type: 'select',
            uiOnly: true,
            messageKey: '@PluginValueUpdates' + n,
            label: 'Updates',
            labelFrom: {resolver: 'pluginValueUpdatesLabel', args: row},
            defaultValue: pluginValues.EVERY_DEFAULT,
            optionsFrom: {resolver: 'pluginValueEveries'},
            hintFrom: {resolver: 'pluginValueUpdatesHint', args: row},
            onChange: 'pluginValueUpdatesPicked',
            onChangeArgs: row,
            showWhen: {when: 'pluginValueUpdatesShown', args: row}
        });
    }
    return [{type: 'subheader', text: ''}].concat(rows, [{
        type: 'readout',
        label: 'Updates',
        hintFrom: {resolver: 'pluginValueUpdatesNote', args: slot},
        showWhen: {when: 'pluginValueUpdatesNoted', args: slot}
    }]);
}

/**
 * Add values (the canvas's AltAddValues), a dialog over the slot's that each slot opens for
 * itself: the text card's Add value opens its Plugin row's list (plugin-value-page.js
 * addPlugins), whose search finds a plugin by its name, and a plugin picked opens the dialog for
 * it (the engine's meta.sheet). Then its Values card: the plugin's presets (presetsCard) and,
 * under More options while it has some, each of its values (valuesCard), each a box to tick, the
 * ones the slot holds ticked. Done, ‹, Escape and the phone's Back put the ticks into the slot
 * (onDone, addDone); × on the slot's dialog puts everything back. The Plugin row is page-only and
 * each slot's own: nothing is ticked as its list opens from the text card ('' is dormant). The
 * text card of another setting (ownerSections) opens it at once for its own item, with no Plugin
 * row.
 * @param {string[]} keys The cards it opens for: every slot's settings key, or the other settings'.
 * @returns {Object} Schema section (sheetOnly) with the cards as its arguments.
 */
function addSection(keys) {
    var slot = {slotKey: '@'};
    var quick = {when: 'pluginValueAddQuick', args: slot};
    return {
        sheetOnly: true,
        sheetId: 'pluginValueAdd',
        sheetArgs: keys,
        title: 'Add values',
        kickerBy: {resolver: 'pluginValueAddKicker', args: slot},
        onDone: 'pluginValueAddDone',
        onDoneArg: '@',
        items: [{
            type: 'searchSelect',
            uiOnly: true,
            messageKey: '@PluginValueAddPlugin',
            label: 'Plugin',
            hint: 'Select a plugin to see its values.',
            // The canvas's AltAdd: an app with a slot of its own is listed last, and leads to it
            // (plugin-value-page.js addPlugins).
            sheetLead: 'Select a plugin, then its values. The apps WarnWeather supports have slots of their own, '
                + 'listed last: select one to use its slot here instead.',
            searchNames: true,
            defaultValue: '',
            dormantValues: [''],
            optionsFrom: {resolver: 'pluginValueAddPlugins', args: slot},
            onChange: 'pluginValueAddPlugin',
            onChangeArgs: slot,
            showWhen: {not: {when: 'pluginValueOwned', args: slot}}
        }, {
            // The Values card: its More options open by themselves where the slot holds a value of
            // the plugin that its presets don't show (plugin-value-page.js addOwn), judged anew for
            // each plugin the Plugin row picks.
            type: 'subheader',
            text: 'Values',
            moreOpenWhen: {when: 'pluginValueAddOwn', args: slot},
            moreKey: '@PluginValueAddPlugin'
        }, {
            type: 'block',
            block: 'pluginValueAddPresets',
            blockArgs: slot
        }, {
            type: 'block',
            block: 'pluginValueAddValues',
            blockArgs: slot,
            more: quick
        }]
    };
}

/**
 * A value's screen (the canvas's AltValue), over its slot's dialog: a tap on the value's row in
 * the text card, or on its chip's name, opens it for 'slotKey/n' (value-cards.js screenOf). Its
 * title is the value's name and its kicker the slot's dialog and the plugin; its card is
 * plugin-value-page.js screenCard (Select by, the read, the places, Format and Decimals), each tap an
 * action of its own; Remove value takes the value out and steps back.
 * @param {string[]} keys The cards whose values it opens for (addSection).
 * @returns {Object} Schema section (sheetOnly) with each card's values as its arguments.
 */
function valueSection(keys) {
    var args = [];
    keys.forEach(function (slotKey) {
        for (var n = 1; n <= pluginSlots.MAX_VALUES; n++) { args.push(slotKey + '/' + n); }
    });
    return {
        sheetOnly: true,
        sheetId: 'pluginValueValue',
        sheetArgs: args,
        titleBy: {resolver: 'pluginValueValueTitle', args: {value: '@'}},
        kickerBy: {resolver: 'pluginValueValueKicker', args: {value: '@'}},
        items: [{
            type: 'block',
            block: 'pluginValueValueCard',
            blockArgs: {value: '@'}
        }, {
            type: 'button',
            style: 'delete',
            label: 'Remove value',
            action: 'pluginValueRemove',
            actionArg: '@'
        }]
    };
}

/**
 * The Plugin value's dialog (slotDialog), the one section every slot opens: the four bars' and
 * bars 4 to 6's, in the catalog's line order, its Add values (addSection) and its values' screens
 * (valueSection).
 * @param {function(string, string, Object[], string): Object} sheetOf schema.js sheetOf.
 * @returns {Object[]} Schema sections (sheetOnly).
 */
function dialogSections(sheetOf) {
    return [slotDialog(sheetOf), {
        // How often each plugin's values are read, one setting for every slot
        // (plugin-value-slots.js EVERY_KEY), which the slots' Updates rows write: a hidden key of
        // a section never opened, as the bars' names are (schema.js barKeysSection).
        sheetOnly: true,
        sheetId: 'pluginValueEvery',
        items: [{type: 'hidden', messageKey: pluginSlots.EVERY_KEY, defaultValue: '', sticky: false}]
    }, addSection(catalog.everySlotKey()), valueSection(catalog.everySlotKey())];
}

/**
 * Add values and the values' screens of the text cards that other settings hold (cardItems; a
 * countdown alert's, countdown-schema.js), for the tab their dialogs are on: the same dialogs
 * as a slot's (addSection, valueSection), bound to those settings.
 * @param {string[]} keys The settings.
 * @returns {Object[]} Schema sections (sheetOnly).
 */
function ownerSections(keys) {
    return [addSection(keys), valueSection(keys)];
}

module.exports = {
    cardItems: cardItems,
    dialogSections: dialogSections,
    ownerSections: ownerSections
};
