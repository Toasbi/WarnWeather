// src/pkjs/page/status-bars/plugin-value-schema.js — ES5, PKJS-parsed. The Plugin value slots'
// dialogs (status-line-catalog.js 'pluginValue'), split out of schema.js like
// weather-sources-schema.js: the plugin, which of its values the slot shows and of which thing
// where it offers it for more than one, its Look (the text, an icon before it or the icon alone),
// the icon, the label for a value that is on or off and how often it is read, then the line with
// the value read last. The rows' lists, their hints, the icons' pictures and that line are
// plugin-value-page.js'. Plain CommonJS: the schema is built in PKJS and reaches the page as data.
//
// One dialog that each slot opens for itself (the engine's sheetArgs, config-ui/lib/schema-walk.js):
// a slot's plugin, value, instance, Look, icon, label and Updates are its own (status-line-catalog.js
// pluginValueKeys), so each slot that holds the item shows a value of its own. The dialog is written
// once with '@' for the slot: '@PluginValueLook' is the slot's Look, and '@' alone names the slot to
// the rows' resolvers and their change's hooks (args.slotKey, onChangeArgs). The slot's Edit button
// opens it for that slot (status-line-catalog.js editSheet). No row stores its default (sticky: false): a slot
// without a pick keeps no setting of it, which plugin-values.js reads as none (PICK_DEFAULTS).
// Bold closes the dialog as in every slot's: the item's, one setting for every slot that holds it
// (status-thresholds.js KINDS 'pluginValue', kind 21), as the phone battery's is, so its hint says
// so. The dialogs' words are the page's, written there once for all of them, the Look's and Bold's
// too: they ride the page's URL (test/settings/adapter/settings-url-budget.test.js).
//
// A slot that keeps its values in the form plugin-value-slots.js reads (its Values setting is
// text: plugin-value-page.js onNewKeys) shows the text card in place of the Plugin, Value, Which,
// Label, Updates and Last value rows: its Look and Icon, the card, Bold, then a card of Updates, a
// row for each plugin the slot reads on a schedule (page-only rows, '@PluginValueUpdates1' to 4,
// which plugin-value-page.js fills at every render and whose change sets that plugin's choice for
// every slot) or a note where the Pebble app's own plugins tell WarnWeather themselves. Where all
// of its values are Quick setup ones, Look, Icon and Bold wait under More options. The slot's
// text and values, and the plugins' Updates, are stored through hidden items: the page writes
// them, and only a schema item reaches the saved settings. The card's Add a value opens two lists
// that have no rows, each slot's own too (addSection): the plugins, then the values of the one
// picked. A tap on a value opens its screen, one for each of a slot's values (valueSection).

var catalog = require('../../status-bars/domain/status-line-catalog.js');
var pluginValues = require('../../status-bars/domain/plugin-values.js');
var pluginSlots = require('../../status-bars/domain/plugin-value-slots.js');
var DEFAULTS = pluginValues.PICK_DEFAULTS;
var gates = require('../settings/schema-gates.js');
var boldOnlyRow = require('../alerts/level-rows-schema.js').boldOnlyRow;

/**
 * The Plugin value dialog, which each slot opens for itself: the note while Muninn is picked, then
 * the Plugin, the Value of it, Which, its Look, Icon, Label and Updates, the value read last, and
 * Bold. Each list opens over the dialog (engine renderPickSheet): a phone can list a dozen plugins
 * and each up to 24 values (plugin-value-list.js).
 * @param {function(string, string, Object[], string): Object} sheetOf schema.js sheetOf: a slot
 *   dialog's envelope (gated where the watch has slot dialogs).
 * @returns {Object} Schema section (sheetOnly) with every slot as its arguments (catalog
 *   everySlotKey; its sheet id catalog editSheet's before the slot).
 */
function slotDialog(sheetOf) {
    var keys = catalog.pluginValueKeys('@');
    var slot = {slotKey: '@'};
    // The slot's form: the rows it kept before, or the text card (plugin-value-page.js onNewKeys).
    var onOld = {when: 'pluginValueOnOldKeys', args: slot};
    var onNew = {when: 'pluginValueOnNewKeys', args: slot};
    // The rows after Plugin, while one is picked.
    var picked = {key: keys.plugin, ne: ''};
    // Look, on the new keys or while a plugin is picked; the Icon row, in a Look with an icon;
    // Bold, in one with text.
    var looks = {any: [onNew, picked]};
    var withIcon = {all: [looks, {key: keys.look, ne: 'text'}]};
    var withText = {all: [looks, {key: keys.look, ne: 'icon'}]};
    // Look, Icon and Bold wait under More options while all of the slot's values are Quick setup
    // ones, whose Look and icon WarnWeather picks (plugin-value-page.js quickSetup).
    var quick = {when: 'pluginValueQuickSetup', args: slot};
    // While the plugin picked is Muninn: a note that the Watch battery slot shows its estimate by
    // itself (plugin-value-page.js muninnNote). A card of its own in the info look, above the
    // Plugin row (the owner's, 2026-11-23). The card after it holds the dialog's rows, its More
    // options open by themselves where the slot holds picks of the user's own (ownPicks).
    var note = gates.noteCards('Days left from Muninn', {resolver: 'pluginValueMuninnNote'},
        {when: 'pluginValueFromMuninn', args: slot});
    // Bold, in a Look with text: its hints say that it sets every slot's (plugin-value-page.js
    // boldHint).
    var bold = gates.alsoWhen([boldOnlyRow('PluginValue', {hintFrom: {resolver: 'pluginValueBoldHint'}})], withText);
    var dialog;
    note[note.length - 1].moreOpenWhen = {when: 'pluginValueOwnPicks', args: slot};
    bold[0].more = quick;
    dialog = sheetOf('PluginValue', 'Plugin value', note.concat([{
        type: 'select',
        messageKey: keys.plugin,
        label: 'Plugin',
        defaultValue: DEFAULTS.plugin,
        sticky: false,
        // The plugins the phone listed as the page opened, after None.
        optionsFrom: {resolver: 'pluginValuePlugins', args: slot},
        hintFrom: {resolver: 'pluginValuePluginHint', args: slot},
        // A new plugin starts on its first value.
        onChange: 'pluginValuePluginPicked',
        onChangeArgs: slot,
        showWhen: onOld
    }, {
        type: 'select',
        messageKey: keys.id,
        label: 'Value',
        defaultValue: DEFAULTS.id,
        sticky: false,
        optionsFrom: {resolver: 'pluginValueIds', args: slot},
        hintFrom: {resolver: 'pluginValueIdHint', args: slot},
        // Another value takes no label typed for the one before, and a value that is neither on
        // nor off takes no Look or icon that would stay off.
        onChange: 'pluginValueIdPicked',
        onChangeArgs: slot,
        showWhen: {all: [onOld, picked]}
    }, {
        // Which of the source's instances the slot shows, for a value the plugin offers for more
        // than one thing (a room's lights, a stock): the first that has the value, or one by its
        // name, as the slot's last read named them (plugin-value-page.js whichShown).
        type: 'select',
        messageKey: keys.instance,
        label: 'Which',
        defaultValue: DEFAULTS.instance,
        sticky: false,
        optionsFrom: {resolver: 'pluginValueInstances', args: slot},
        hintFrom: {resolver: 'pluginValueInstanceHint', args: slot},
        showWhen: {all: [onOld, {when: 'pluginValueWhichShown', args: slot}]}
    }, {
        // As the other slots' Look rows offer it (plugin-values.js LOOKS). The icon alone is for
        // a value that is on or off, which an icon that turns shows by itself.
        type: 'segmented',
        messageKey: keys.look,
        label: 'Look',
        defaultValue: DEFAULTS.look,
        sticky: false,
        optionsFrom: {resolver: 'pluginValueLooks'},
        optionDisabledWhen: {icon: {when: 'pluginValueNeither', args: slot}},
        hintFrom: {resolver: 'pluginValueLookHint', args: slot},
        onChange: 'pluginValueFit',
        onChangeArgs: slot,
        showWhen: looks,
        more: quick
    }, {
        // The icon (plugin-values.js ICON_FORMS), each choice drawn as its outlines
        // (plugin-value-page.js iconPicture); one that turns is for a value that is on or off,
        // and the only kind the Icon look offers.
        type: 'select',
        messageKey: keys.icon,
        label: 'Icon',
        defaultValue: DEFAULTS.icon,
        sticky: false,
        optionsFrom: {resolver: 'pluginValueIcons', args: slot},
        hintFrom: {resolver: 'pluginValueIconHint', args: slot},
        pictureFrom: {resolver: 'pluginValueIconPicture', glyph: true},
        showWhen: withIcon,
        more: quick
    }, {
        // The user's word for a value that is on or off, which the slot prints beside an icon
        // that turns in place of the value's text (plugin-values.js labelText): the row shows
        // only there (plugin-value-page.js labelShown), and takes no more than a middle slot
        // prints; a side slot prints what fits (slotTextOf).
        type: 'text',
        messageKey: keys.label,
        label: 'Label',
        defaultValue: DEFAULTS.label,
        sticky: false,
        attributes: {maxlength: catalog.textCapAt(1)},
        hintFrom: {resolver: 'pluginValueLabelHint'},
        showWhen: {all: [onOld, {when: 'pluginValueLabelShown', args: slot}]}
    }, {
        // The text card (plugin-value-page.js textCard): the slot's values with what each shows,
        // and its text, its values as chips among the user's own words, with what the watch
        // shows of it. The row above draws no line of its own: the card's head does.
        type: 'block',
        block: 'pluginValueTextCard',
        blockArgs: slot,
        joinPrevious: 'loose',
        showWhen: onNew
    }, {
        type: 'select',
        messageKey: keys.every,
        label: 'Updates',
        defaultValue: DEFAULTS.every,
        sticky: false,
        optionsFrom: {resolver: 'pluginValueEveries'},
        hintFrom: {resolver: 'pluginValueEveryHint'},
        showWhen: {all: [onOld, picked]}
    }, {
        // The value read last and when, or that none is yet: a row like the others, its
        // line in the hint's grey.
        type: 'readout',
        label: 'Last value',
        hintFrom: {resolver: 'pluginValueLast', args: slot},
        showWhen: {all: [onOld, picked]}
    }].concat(bold, updatesCard(slot), [
        {type: 'hidden', messageKey: keys.text, sticky: false},
        {type: 'hidden', messageKey: keys.values, sticky: false}
    ])), catalog.editSheet('pluginValue'));
    dialog.sheetArgs = catalog.everySlotKey();
    return dialog;
}

/**
 * A slot's Updates on the new keys, a card of their own: a row for each plugin the slot reads on a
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
 * Add a value's two lists, page-only and each slot's own, in a section never opened: they have no
 * rows. The text card's Add a value opens the plugins (plugin-value-page.js addPlugins), whose
 * search finds a plugin by its name, and a plugin picked is kept while its values' list opens in
 * its place (addValues, titled with the plugin's name); the value picked goes into the slot
 * (addPicked). Nothing is ticked as either opens: '' is dormant.
 * @returns {Object} Schema section (sheetOnly) with every slot as its arguments (catalog everySlotKey).
 */
function addSection() {
    var slot = {slotKey: '@'};
    return {
        sheetOnly: true,
        sheetId: 'pluginValueAdd',
        sheetArgs: catalog.everySlotKey(),
        items: [{
            type: 'searchSelect',
            uiOnly: true,
            messageKey: '@PluginValueAddPlugin',
            label: 'Plugin',
            sheetLead: 'Pick a plugin, then its value. Quick setup ones come first.',
            searchNames: true,
            defaultValue: '',
            dormantValues: [''],
            optionsFrom: {resolver: 'pluginValueAddPlugins', args: slot}
        }, {
            type: 'select',
            uiOnly: true,
            messageKey: '@PluginValueAddValue',
            label: 'Value',
            sheetTitleBy: {resolver: 'pluginValueAddTitle', args: slot},
            defaultValue: '',
            dormantValues: [''],
            optionsFrom: {resolver: 'pluginValueAddValues', args: slot},
            onChange: 'pluginValueAddPicked',
            onChangeArgs: slot
        }]
    };
}

/**
 * A value's screen (the canvas's AltValue), over its slot's dialog: a tap on the value's row in
 * the text card, or on its chip's name, opens it for 'slotKey/n' (value-cards.js screenOf). Its
 * title is the value's name and its kicker the slot's dialog and the plugin; its card is
 * plugin-value-page.js screenCard (Pick by, the read, the places, Format and Decimals), each tap an
 * action of its own; Remove value takes the value out and steps back.
 * @returns {Object} Schema section (sheetOnly) with each slot's values as its arguments.
 */
function valueSection() {
    var args = [];
    catalog.everySlotKey().forEach(function (slotKey) {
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
 * bars 4 to 6's, in the catalog's line order, the lists of its Add a value (addSection) and its
 * values' screens (valueSection).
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
    }, addSection(), valueSection()];
}

module.exports = {
    dialogSections: dialogSections
};
