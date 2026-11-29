// src/pkjs/page/status-bars/plugin-value-page.js — ES5. The Plugin value slots' dialogs on the
// settings page (plugin-value-schema.js), one that each slot opens for itself, naming the slot to
// these resolvers and hooks (args.slotKey): the Plugin, Value, Which, Look, Icon, Label and Updates rows' lists
// and hints, Bold's hints, the Icon row's pictures, the line with the value read last, the Muninn
// note, and the rows' changes: the Plugin row's starts a new plugin on its first value, each fits
// the Look and the icon to the value (fitSlot), and another value takes no label typed for the one
// before (dropLabel), nor an instance of another item (keepInstance). The lists are the plugins
// the phone listed as the page opened (userData.plugins, plugin-value-list.js listOf): the page
// reads no plugin itself, since a read costs the user (plugin-reader.js). The phone sends each
// plugin's items with their properties' names, and the page makes each value's id
// (plugin-values.js valueId) and label (valueName: the name WarnWeather knows it by,
// known-values.js, else its property's, labelOf) of them. The values read last
// (userData.pluginValues, by their source's key, checked on the phone, which hands each only while
// a slot shows its source: plugin-value-source.js forPage) are judged against the source a slot's
// rows pick right then, as a bake judges them (plugin-values.js shownReading); the bars' pictures
// print them through barText.
//
// A value the plugin offers for more than one thing (its source serves several instances: a
// room's lights, a stock) gets the Which row: the first that has the value, or one of the instances
// the item's last read brought, by its name (userData.pluginInstances, plugin-value-source.js
// instancesForPage). The page reads no plugin for them, so a value picked now has its names after
// the save's read, the next time the page opens (instanceHint).
//
// A plugin or a value a slot holds that the phone no longer lists stays in its row's list,
// said as such: the engine would otherwise move the row onto another option as soon as it is
// drawn (engine.js resolveRowItem), and the slot would change without the user picking it.
//
// The Pebble app's Preferences plugin offers the user's complications in the Pebble app in
// place of values of its own (its entry's complications, plugin-value-list.js complicationsFor).
// The Plugin row lists it as Complications, right after None, and the Value row lists each by
// its place and what it shows ('1 · Temperature (weather)'). One that WarnWeather may not read,
// or cannot show (a series or a picture), stays in the list, greyed out with the reason
// (whyText), so the places keep the numbers the Pebble app gives them, and is never picked for
// the user (pluginPicked, valueOptions).
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings
// page (scripts/build-config-page.js APP_FILES, after plugin-values.js and status-slot-icons.js,
// which it binds while its body runs; window.PluginValuePage). userData is the page global
// INJECTED_USERDATA, read at call time (Node tests set global.INJECTED_USERDATA). The time since
// the read is the Weather tab's (weather-tab-readouts.js agoText), read at call time too: that
// file loads later. The Icon row's pictures draw the icons' outlines (status-slot-icons.js
// outlineOfIcon), as the Status bars tab's rows do; the bars' pictures of the watch draw the
// watch's own drawings of them (preview-status-bars.js, from barIcon).
//
// The icons that turn on and off with the value, and the Icon look that shows one alone, are
// offered only for a value the phone lists as on or off (plugin-value-list.js onOff). A change
// to a value that is neither takes the Text look for the Icon look, and an icon that stays the
// same for one that turns, which would stay off (fitSlot).
//
// A slot that keeps its values in the form plugin-value-slots.js reads (onNewKeys: its Values
// setting is text) gets the text card in place of the Plugin, Value, Which, Label, Updates and
// Last value rows (value-cards.js, cardOf): a row for each value with what it shows now, and the
// Slot text field, each value a chip among the user's words, with what the watch shows of it.
// Its Updates are a row for each plugin read on a schedule (scheduled; one setting per plugin,
// plugin-value-slots.js EVERY_KEY, shown in page-only rows that every render fills: syncUpdates),
// or a note where all of them tell WarnWeather themselves. Where all of its values are Quick setup
// ones (known-values.js SUPPORTED), its Look, Icon and Bold wait under More options, which opens
// by itself where they hold picks of the user's own or the text holds words of the user's own.
// The card's Add a value opens a list of the plugins (addPlugins: the complications, then the
// Quick setup plugins, those with a value WarnWeather supports, then the others), whose pick opens
// that plugin's values (addValues); the value picked goes into the slot where the caret was in its
// text (addPicked). The two lists are page-only settings, each slot's own.
/* global INJECTED_USERDATA */
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var pluginValues = node ? require('../../status-bars/domain/plugin-values.js') : window.PluginValues;
    var catalog = node ? require('../../status-bars/domain/status-line-catalog.js') : window.StatusLineCatalog;
    var batteryDays = node ? require('../../status-bars/domain/battery-days.js') : window.BatteryDays;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var slotIcons = node ? require('./status-slot-icons.js') : window.StatusSlotIcons;
    var knownValues = node ? require('../../status-bars/domain/known-values.js') : window.KnownValues;
    var pluginSlots = node ? require('../../status-bars/domain/plugin-value-slots.js') : window.PluginValueSlots;
    var pluginText = node ? require('../../status-bars/domain/plugin-value-text.js') : window.PluginValueText;
    var valueCards = node ? require('./value-cards.js') : window.ValueCards;
    // What the slot shows while it has no value to show (status-lines.js formatValue).
    var NONE_SHOWN = pluginValues.textFor(null, catalog.CAPS.MID_TEXT_MAX);
    // The Value row's hint while the Preferences plugin is picked: where the complications are
    // set, and that the slot shows the one at its place, whatever it is set to there. An empty
    // place, or one WarnWeather may not read, shows NONE_SHOWN.
    var COMPLICATIONS_HINT = 'Your complications in the Pebble app (Settings \u203a Plugins \u203a Complications). '
        + 'The slot follows the one you pick when you change it there.';
    // The Value row's hint while the slot holds a value the picked plugin no longer offers.
    var NOT_OFFERED = 'The plugin no longer offers this value. Until it does, the slot shows ' + NONE_SHOWN + '.';
    // And while it holds one that is no value to show, which the phone never reads
    // (plugin-values.js notAValue): an id, a link, a code.
    var NO_VALUE = 'WarnWeather can\'t show this kind of value, so the slot shows ' + NONE_SHOWN + '.';
    // The Updates row's choices (plugin-values.js EVERY_CHOICES, in minutes).
    var EVERY_LABELS = {'15': 'Every 15 minutes', '30': 'Every 30 minutes', '60': 'Every hour', '180': 'Every 3 hours',
        '360': 'Every 6 hours'};
    // The Updates row's hint: what a read costs (plugin-reader.js). The Pebble app runs the other
    // app's plugin, and asks again for each permission that app is still waiting for.
    var EVERY_HINT = 'Each read runs the other app\'s plugin on your phone. If that app asked for a permission '
        + 'you haven\'t answered yet, your phone asks you again.';
    // The note while the plugin picked is Muninn (fromMuninn): the Watch battery slot shows its
    // estimate by itself, ending on the steps every how-to for it ends on (battery-days.js
    // DAYS_STEPS).
    var MUNINN_NOTE = 'The Watch battery slot can show Muninn\'s estimate by itself: the days your watch has left, '
        + 'alone or beside its charge. Put the Watch battery in any slot, tap its Edit button, ' + batteryDays.DAYS_STEPS;
    // The Icon row's choices (plugin-values.js ICON_FORMS, in its order), by name.
    var ICON_LABELS = {'switch': 'Switch', wifi: 'Wi-Fi', bluetooth: 'Bluetooth', plug: 'Plug', phone: 'Phone',
        calendar: 'Calendar', tide: 'Tide'};
    // The Icon row's groups, by whether their icons turn (plugin-values.js iconsThat), with their
    // headers' values; the Icon look offers only the first.
    var ICON_GROUPS = [{label: 'Turns with a value that is on or off', value: '__hdr_turns', turns: true},
        {label: 'Always the same', value: '__hdr_same', turns: false}];
    // The Value row's groups (readValues' supported), with their headers' values: the values
    // WarnWeather supports (known-values.js), then the plugin's others, as it sends them.
    var VALUE_GROUPS = [{label: 'Supported', value: '__hdr_supported', supported: true},
        {label: 'Raw values', value: '__hdr_raw', supported: false}];
    // The Value row's hint for a value the plugin offers for more than one thing where the slot
    // shows the first all the same (whichOffered).
    var FIRST_HINT = 'The plugin offers this for more than one thing. The slot shows the first.';
    // The Which row's choice while the slot picks none of its source's instances: the first the
    // plugin sends that has the value (plugin-values.js PICK_DEFAULTS), then that one while the
    // plugin lists it (plugin-reader.js firstOf), and the one it picks where the item's last read
    // did not bring it.
    var FIRST_LABEL = 'The first';
    var FIRST_DESC = 'The first the plugin lists with this value. If that one stops sending it, the slot shows '
        + NONE_SHOWN + '.';
    var HELD_LABEL = 'Your pick';
    // The Which row's hints: the names come with the slot's next read (at once after a save
    // that picks a new value, else after its Updates), the plugin sends none, or it no longer
    // sends the one the slot picks.
    var NAMES_LATER = 'The names come with the slot\'s next read. Open the settings again after it to pick one.';
    var NO_NAMES = 'The plugin sends no names to pick from, so the slot shows the first it lists with this value.';
    var INSTANCE_GONE = 'The plugin no longer sends this one. Until it does, the slot shows ' + NONE_SHOWN + '.';
    // The Look row's choices (plugin-values.js LOOKS, in its order), by name, as the other slots
    // name theirs.
    var LOOK_LABELS = {both: 'Icon + text', text: 'Text', icon: 'Icon'};
    // The Look row's hint while the value picked is neither on nor off, which greys out its Icon.
    var LOOK_NEITHER_HINT = 'The Icon look is for a value that is on or off.';
    // The Label row's hint (labelShown): the slot prints the label beside an icon that turns.
    var LABEL_HINT = 'Shown beside the icon instead of the value. The icon still shows whether it is on. '
        + 'Leave it empty to show the value.';
    // The Bold row's hints, by its mode: the row sits in each slot's dialog and sets every slot's
    // (status-thresholds.js KINDS 'pluginValue').
    var BOLD_HINTS = {off: 'For every Plugin value slot.', always: 'Every Plugin value slot prints its value in bold.'};
    // The Icon row's hint for an icon that turns, where none of a slot's values is on or off.
    var NONE_TURNS_HINT = 'None of the values is on or off, so the icon stays off.';
    // The text card (cardOf): its field's label and the help under it, the name of a value the
    // settings hold that WarnWeather cannot read, and the watch line's words where the slot cuts
    // the text, or where the Icon look prints none.
    var TEXT_LABEL = 'Slot text';
    var TEXT_HELP = 'Add a value picks a plugin, then one of its values, and puts it where the cursor is. '
        + 'Type your own words around the values.';
    var UNKNOWN_VALUE = 'Unknown value';
    var CUT = 'Cut to fit the slot.';
    var CUT_COUNTDOWN = 'Cut to fit the slot. A countdown always stays whole.';
    var ICON_ALONE = 'On the watch: the icon alone.';
    var ICON_WAITS = 'On the watch: <b>' + NONE_SHOWN + '</b> beside the icon until a value is read.';
    // A place in an item's list as a chip names it (ordinal): 1st, 2nd, 3rd, then 4th to 16th.
    var ORDINAL_ENDS = ['st', 'nd', 'rd'];
    // The page-only rows of a slot's Updates, one for each plugin the slot reads on a schedule
    // ('statusTopMidPluginValueUpdates1'; plugin-value-schema.js writes the same part).
    var UPDATES_PART = 'PluginValueUpdates';
    // Add a value's two page-only lists, each slot's own ('statusTopMidPluginValueAddPlugin';
    // plugin-value-schema.js writes the same parts): the plugins, then the picked one's values.
    var ADD_PLUGIN_PART = 'PluginValueAddPlugin';
    var ADD_VALUE_PART = 'PluginValueAddValue';
    // The plugin list's groups after the complications, with their headers' values, and the lines
    // under a plugin's name: what Complications are, and a plugin or a value the slot shows.
    var QUICK_GROUP = {label: 'Quick setup', value: '__hdr_quick'};
    var OTHER_GROUP = {label: 'Other plugins', value: '__hdr_other'};
    var COMPLICATIONS_DESC = 'The ones you set in the Pebble app';
    var SHOWN_DESC = 'Already shown in this slot';
    // Why Add a value is greyed out, the first of the help's lines.
    var NO_PLUGINS = 'No app on this phone offers a value this slot can show.';
    var FULL_VALUES = 'A slot shows four values at most.';
    var FULL_TEXT = 'The slot text has no room for another value.';

    /**
     * @returns {Object} The page's userData (INJECTED_USERDATA), read at call time.
     */
    function userData() {
        return (typeof INJECTED_USERDATA !== 'undefined' && INJECTED_USERDATA) || {};
    }

    /**
     * @returns {Array<Object>} The plugins the phone listed as the page opened
     *   (plugin-value-list.js listOf); [] for none.
     */
    function listed() {
        var list = userData().plugins;
        return Array.isArray(list) ? list : [];
    }

    /**
     * @param {*} uuid A plugin's uuid, in either case: a slot's values keep it in lower case.
     * @returns {?Object} The plugin the phone listed under it, or null.
     */
    function pluginOf(uuid) {
        var low = typeof uuid === 'string' && uuid ? uuid.toLowerCase() : null;
        return low ? listed().filter(function (p) { return p.uuid.toLowerCase() === low; })[0] || null : null;
    }

    // The words labelOf writes in capitals, as their own names have them ('uv_index' reads
    // 'UV index').
    var ACRONYMS = ['uv', 'aqi', 'co2'];

    /**
     * A property's name as the dialog lists it: 'battery_level' reads 'Battery level',
     * 'daysRemaining' 'Days remaining'; a word in capitals stays as it is, and so does an acronym
     * (ACRONYMS: 'UV index'). The dialog names a value of a plugin that serves more than one item
     * after both ('location: humidity' reads 'Location: humidity').
     * @param {string} name The name.
     * @returns {string}
     */
    function labelOf(name) {
        var text = pluginValues.wordsOf(name).map(function (w) {
            return (w.length > 1 && w === w.toUpperCase()) || ACRONYMS.indexOf(w.toLowerCase()) !== -1
                ? w.toUpperCase() : w.toLowerCase();
        }).join(' ');
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    /**
     * A value's name as the dialog lists it: the one WarnWeather knows it by (known-values.js),
     * else its property's (labelOf), after its item where the plugin serves more than one.
     * @param {string} category The value's source's category.
     * @param {string} item Its item.
     * @param {string} property Its property.
     * @param {boolean} [byItem] Whether a name of the property's own goes after the item.
     * @returns {string}
     */
    function valueName(category, item, property, byItem) {
        return knownValues.nameOf(category, item, property) || labelOf(byItem ? item + ': ' + property : property);
    }

    /**
     * @param {?Object} plugin A listed plugin, or null.
     * @returns {boolean} Whether it is the Preferences plugin, which offers the user's
     *   complications (plugin-value-list.js complicationsFor).
     */
    function offersComplications(plugin) {
        return Boolean(plugin) && Array.isArray(plugin.complications);
    }

    /**
     * @param {string} why Why WarnWeather may not read a complication, as the phone lists it
     *   (plugin-value-list.js complicationsFor): the permission it needs, which WarnWeather
     *   never asks for (Internet: for a site, or for all, it has no access to);
     *   pluginValues.ANOTHER_APPS for one another app's plugin defines; pluginValues.UNPRINTABLE
     *   for one the slot cannot print, such as a series or a picture; '' where nothing on the
     *   phone lets it read it.
     * @returns {string} The reason the Value row greys it out with.
     */
    function whyText(why) {
        if (why === pluginValues.ANOTHER_APPS) { return 'Needs a permission of another app'; }
        if (why === 'Internet') { return 'Needs internet access WarnWeather doesn\'t have'; }
        if (why === pluginValues.UNPRINTABLE) { return 'WarnWeather can\'t show this kind of value'; }
        return why ? 'Needs the ' + labelOf(why) + ' permission, which WarnWeather never asks for'
            : 'WarnWeather cannot read it here';
    }

    /**
     * The user's complications as the Value row lists them, as the phone listed them under the
     * Preferences plugin: each by its place, as the Pebble app numbers it, with what it shows and
     * its source's category ('1 · Temperature (weather)'), and why for one WarnWeather may not
     * read (whyText), whether it is on or off, and the Look and the icon a slot starts on for
     * what it shows (known-values.js startOf).
     * @param {Array<Object>} list The complications (plugin-value-list.js complicationsFor).
     * @returns {Array<{id: string, label: string, name: string, unreadable: ?string, onOff: boolean,
     *   start: ?Object}>} Each with what it shows as its name, too (a text card's chip).
     */
    function complicationValues(list) {
        return list.map(function (c) {
            var why = typeof c.why === 'string' ? whyText(c.why) : null;
            var name = valueName(c.category, c.item, c.property);
            return { id: pluginValues.complicationId(c.position), unreadable: why, onOff: c.onOff === true,
                start: knownValues.startOf(c.category, c.item, c.property), name: name,
                label: (c.position + 1) + ' \u00b7 ' + name + ' (' + labelOf(c.category).toLowerCase() + ')' };
        });
    }

    /**
     * @param {Object} value A value as the Value row lists it (readValues).
     * @returns {boolean} Whether WarnWeather supports it: it has a Look and an icon to start on
     *   (known-values.js startOf).
     */
    function supported(value) {
        return value.start !== null;
    }

    /**
     * The values a listed plugin offers: each property of each of its items, named (valueName),
     * whether it is on or off (the item's onOff bit for it), and, for one WarnWeather supports,
     * the Look and the icon a slot starts on for it (known-values.js startOf; null for any
     * other). The ones WarnWeather supports first (supported), each group in the plugin's order.
     * The Preferences plugin's are the user's complications (complicationValues), in their
     * places' order.
     * @param {Object} plugin A listed plugin.
     * @returns {Array<{id: string, label: string, multiple: boolean, unreadable: ?string,
     *   onOff: boolean, start: ?Object}>}
     */
    function readValues(plugin) {
        var items = plugin.items;
        var out = [];
        if (offersComplications(plugin)) { return complicationValues(plugin.complications); }
        items.forEach(function (it) {
            it.properties.forEach(function (property, i) {
                out.push({ id: pluginValues.valueId(it.category, it.item, property), multiple: it.multiple,
                    onOff: Boolean(it.onOff & (1 << i)), start: knownValues.startOf(it.category, it.item, property),
                    label: valueName(it.category, it.item, property, items.length > 1) });
            });
        });
        return out.filter(supported).concat(out.filter(function (v) { return !supported(v); }));
    }

    // The values of each plugin the phone listed (readValues), made the first time the page asks
    // for them: the list is the same while the page is open, and a render asks for the values of
    // the plugin each slot picks several times. A new list (the tests' userData) starts anew.
    var valuesMade = {list: null, plugins: [], values: []};

    /**
     * @param {?Object} plugin A listed plugin, or null.
     * @returns {Array<Object>} The values it offers (readValues); [] for none. Never changed by
     *   its readers: each a render hands it.
     */
    function valuesOf(plugin) {
        var list = listed();
        var at;
        if (!plugin) { return []; }
        if (valuesMade.list !== list) { valuesMade = {list: list, plugins: [], values: []}; }
        at = valuesMade.plugins.indexOf(plugin);
        if (at === -1) {
            at = valuesMade.plugins.push(plugin) - 1;
            valuesMade.values.push(readValues(plugin));
        }
        return valuesMade.values[at];
    }

    /**
     * @param {?Object} plugin A listed plugin, or null.
     * @param {*} id A value's id ('category/item/property').
     * @returns {?Object} The value it offers under the id (valuesOf), or null.
     */
    function valueIn(plugin, id) {
        return valuesOf(plugin).filter(function (v) { return v.id === id; })[0] || null;
    }

    /**
     * The Plugin row's list: None, then the user's complications (the Preferences plugin, named
     * after what it offers), then each other plugin the phone listed, in its order, then the one
     * the slot holds where the phone lists it no more.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function pluginOptions(S, env, args) {
        var stored = pluginValues.pickOf(S, args.slotKey).plugin;
        var out = [['None', '']];
        listed().forEach(function (p) {
            if (offersComplications(p)) {
                out.splice(1, 0, ['Complications', p.uuid, {desc: 'Your picks in the Pebble app'}]);
            } else {
                out.push([p.name, p.uuid]);
            }
        });
        if (stored && !pluginOf(stored)) { out.push(['Not on this phone', stored]); }
        return out;
    }

    /**
     * @param {Object} value A value as the Value row lists it (valuesOf).
     * @returns {Array} Its option: [label, value, meta?], greyed out with the reason for one
     *   WarnWeather may not read.
     */
    function valueOption(value) {
        return value.unreadable ? [value.label, value.id, {disabled: true, desc: value.unreadable}]
            : [value.label, value.id];
    }

    /**
     * A group of a row's list: its header, greyed out, then its options, each marked as under it
     * and the last as its end.
     * @param {{label: string, value: string}} group The group: its header's label and value.
     * @param {Array<Array>} options Its options, [label, value, meta?].
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function underHeader(group, options) {
        return [[group.label, group.value, {disabled: true, groupHeader: true}]].concat(options.map(function (o, i) {
            return [o[0], o[1], Object.assign({groupChild: true, groupEnd: i === options.length - 1}, o[2])];
        }));
    }

    /**
     * The values a plugin offers as the Value row lists them: under a header each (VALUE_GROUPS),
     * those WarnWeather supports, then the raw ones; a group with none is left out. The
     * complications are listed by their places alone.
     * @param {?Object} plugin A listed plugin, or null.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function groupedOptions(plugin) {
        var values = valuesOf(plugin);
        var out = [];
        if (offersComplications(plugin)) { return values.map(valueOption); }
        VALUE_GROUPS.forEach(function (group) {
            var members = values.filter(function (v) { return supported(v) === group.supported; });
            if (members.length) { out = out.concat(underHeader(group, members.map(valueOption))); }
        });
        return out;
    }

    /**
     * The Value row's list: the values the picked plugin offers (groupedOptions; the header says
     * how one WarnWeather may not read is listed), then the one the slot holds where it offers it
     * no more, named after its property, or for a complication after its place. None first while
     * the slot holds no value of a listed plugin, as pluginPicked leaves it where it offers none
     * WarnWeather can read: the engine would otherwise move the row onto the first option
     * (engine.js resolveRowItem), which may be one greyed out, and Save would store it.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function valueOptions(S, env, args) {
        var pick = pluginValues.pickOf(S, args.slotKey);
        var plugin = pluginOf(pick.plugin);
        var source = pluginValues.sourceOf(pick);
        var out = groupedOptions(plugin);
        if (plugin && !source) { out.unshift(['None', '']); }
        if (source && !valueIn(plugin, source.id)) {
            out.push(source.complication !== null ? [(source.complication + 1) + ' \u00b7 Empty', source.id]
                : [valueName(source.category, source.item, source.property), source.id, {desc: 'Not offered now'}]);
        }
        return out;
    }

    /**
     * The Plugin row's hint: the plugin the slot holds is not on this phone, or no plugin on it
     * offers a value the slot can show. Else none.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {?string} HTML (plain text), or null for none.
     */
    function pluginHint(S, env, args) {
        var plugin = pluginValues.pickOf(S, args.slotKey).plugin;
        if (plugin && !pluginOf(plugin)) {
            return 'This plugin is not on this phone. Until it is, the slot shows ' + NONE_SHOWN + '.';
        }
        return listed().length ? null : NO_PLUGINS;
    }

    /**
     * The Value row's hint while the Preferences plugin is picked (COMPLICATIONS_HINT), with why
     * the slot shows NONE_SHOWN where the complication it holds cannot be shown: its place is
     * empty, or WarnWeather may not read it. A value it holds that is no complication (one of the
     * plugin's own readings, which the dialog listed before the complications) is one the plugin
     * no longer offers (NOT_OFFERED).
     * @param {Object} pick What the slot picks (plugin-values.js pickOf).
     * @param {?Object} value The complication the slot holds, as the Value row lists it, or null.
     * @returns {string} HTML.
     */
    function complicationHint(pick, value) {
        var source = pluginValues.sourceOf(pick);
        var why;
        if (pick.id && (!source || source.complication === null)) { return NOT_OFFERED; }
        why = !source ? null : value ? value.unreadable : 'This place is empty there';
        return why ? COMPLICATIONS_HINT + ' ' + html.esc(why) + ', so the slot shows ' + NONE_SHOWN + '.'
            : COMPLICATIONS_HINT;
    }

    /**
     * The Value row's hint: the plugin no longer offers the value, or offers it for more than
     * one thing (its source serves several instances) where the dialog offers no Which row, and
     * the slot shows the first (FIRST_HINT). Else none. The Preferences plugin's is
     * complicationHint.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {?string} HTML (plain text), or null for none.
     */
    function valueHint(S, env, args) {
        var pick = pluginValues.pickOf(S, args.slotKey);
        var plugin = pluginOf(pick.plugin);
        var value = valueIn(plugin, pick.id);
        var source;
        if (offersComplications(plugin)) { return complicationHint(pick, value); }
        if (!plugin || !pick.id) { return null; }
        source = pluginValues.sourceOf(pick);
        if (!value) {
            return source && pluginValues.notAValue(source.category, source.item, source.property, true) ? NO_VALUE
                : NOT_OFFERED;
        }
        return value.multiple && !whichOffered(pick) ? FIRST_HINT : null;
    }

    /**
     * @param {Object} pick What a slot picks (plugin-values.js pickOf).
     * @returns {boolean} Whether its dialog offers the Which row: for a value of a plugin's own
     *   that the phone lists for more than one thing, where the row may pick one of them
     *   (plugin-values.js whichMayOffer).
     */
    function whichOffered(pick) {
        var source = pluginValues.sourceOf(pick);
        var value = source && source.complication === null ? valueIn(pluginOf(source.plugin), source.id) : null;
        return Boolean(value) && value.multiple && pluginValues.whichMayOffer(source);
    }

    /**
     * Whether a slot's dialog shows the Which row (when resolver 'pluginValueWhichShown'): where
     * it offers it (whichOffered), and wherever the slot picks an instance, so the row can put
     * it back on the first.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function whichShown(S, env, args) {
        var pick = pluginValues.pickOf(S, args.slotKey);
        var source = pluginValues.sourceOf(pick);
        return whichOffered(pick) || Boolean(source && source.instance);
    }

    /**
     * @param {?Object} source A source a slot picks (plugin-values.js sourceOf), or null.
     * @returns {?Array<{id: string, name: string}>} The instances the last read of its item
     *   brought (userData.pluginInstances, by plugin-values.js itemKeyOf), those the row can list
     *   (plugin-values.js keptInstance); null where no read has brought any yet, or for a
     *   complication or none.
     */
    function instancesOf(source) {
        var map = userData().pluginInstances;
        var key = source && source.complication === null ? pluginValues.itemKeyOf(source) : null;
        var list = key && map && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
        return Array.isArray(list) ? list.filter(pluginValues.keptInstance) : null;
    }

    /**
     * @param {Array<{id: string}>} instances Instances (instancesOf).
     * @param {string} id An instance's id.
     * @returns {boolean} Whether one of them has it.
     */
    function listsInstance(instances, id) {
        return instances.some(function (one) { return one.id === id; });
    }

    /**
     * @param {Array<{name: string}>} instances Instances (instancesOf).
     * @returns {string[]} The name the Which row lists each by: its own, numbered in the plugin's
     *   order where two or more share it ('Lamp (1)', 'Lamp (2)'), so the row tells them apart.
     */
    function namesOf(instances) {
        var counts = {};
        var seen = {};
        instances.forEach(function (one) { counts['#' + one.name] = (counts['#' + one.name] || 0) + 1; });
        return instances.map(function (one) {
            var key = '#' + one.name;
            if (counts[key] < 2) { return one.name; }
            seen[key] = (seen[key] || 0) + 1;
            return one.name + ' (' + seen[key] + ')';
        });
    }

    /**
     * The Which row's list: the first that has the value, then each instance the item's last
     * read brought, by its name (namesOf), in the plugin's order, then the one the slot picks
     * where that read did not bring it.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function instanceOptions(S, env, args) {
        var source = pluginValues.sourceOf(pluginValues.pickOf(S, args.slotKey));
        var instances = instancesOf(source) || [];
        var names = namesOf(instances);
        var out = [[FIRST_LABEL, pluginValues.PICK_DEFAULTS.instance, {desc: FIRST_DESC}]];
        instances.forEach(function (one, i) { out.push([names[i], one.id]); });
        if (source && source.instance && !listsInstance(instances, source.instance)) {
            out.push([HELD_LABEL, source.instance]);
        }
        return out;
    }

    /**
     * The Which row's hint: the names come with a read after the save (NAMES_LATER), the plugin
     * no longer sends the instance the slot picks (INSTANCE_GONE), or it sends no names
     * (NO_NAMES). Else none.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {?string} HTML (plain text), or null for none.
     */
    function instanceHint(S, env, args) {
        var source = pluginValues.sourceOf(pluginValues.pickOf(S, args.slotKey));
        var instances = instancesOf(source);
        if (!source || source.complication !== null) { return null; }
        if (!instances) { return NAMES_LATER; }
        if (source.instance && !listsInstance(instances, source.instance)) { return INSTANCE_GONE; }
        return instances.length ? null : NO_NAMES;
    }

    /**
     * The value the phone read last of the source a slot picks, when it was read from it.
     * @param {Object} pick What the slot picks (plugin-values.js pickOf).
     * @returns {?Object} The value (plugin-value-reads.js valueOf), or null.
     */
    function lastValue(pick) {
        var source = pluginValues.sourceOf(pick);
        var values = userData().pluginValues;
        var value = source && values && Object.prototype.hasOwnProperty.call(values, source.key)
            ? values[source.key] : null;
        return pluginValues.readFrom(value, source) ? value : null;
    }

    /**
     * How long ago an instant was, as the Weather tab says it ('just now', '5 min ago',
     * '20 Sep 14:32'; weather-tab-readouts.js agoText). Bound at call time: in the page that
     * file loads after this one.
     * @param {number} atMs The instant. @param {number} nowMs Now.
     * @returns {string}
     */
    function agoText(atMs, nowMs) {
        var readouts = node ? require('../weather/weather-tab/weather-tab-readouts.js') : window.WeatherTabReadouts;
        return readouts.agoText(atMs, nowMs);
    }

    /**
     * The line under the dialog's Last value: the value read last, as a middle slot prints it,
     * and how long ago, with what the watch shows once that is too old; or that none is read
     * yet.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {string} HTML ('' while no source is picked).
     */
    function lastLine(S, env, args) {
        var pick = pluginValues.pickOf(S, args.slotKey);
        var value = lastValue(pick);
        var now = Date.now();
        var text;
        if (!pluginValues.sourceOf(pick)) { return ''; }
        if (!value) {
            return 'None yet. When you pick a value and save, the watch shows it within about a minute.';
        }
        text = pluginValues.textFor(value.reading, catalog.CAPS.MID_TEXT_MAX, S, now)
            + ' (' + agoText(value.at, now) + ').';
        if (!pluginValues.shownReading(value, pick, now)) {
            text += ' It is too old to show, so the watch shows ' + NONE_SHOWN + ' until a new one comes in.';
        }
        return html.esc(text);
    }

    /**
     * Whether the plugin a slot picks is Muninn (battery-days.js isMuninn), whose estimate the
     * Watch battery slot shows by itself; for a slot on the new keys (onNewKeys), whether one of
     * its values is Muninn's. The dialog then says so in a note (MUNINN_NOTE).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function fromMuninn(S, env, args) {
        if (!onNewKeys(S, args.slotKey)) {
            return batteryDays.isMuninn(pluginOf(pluginValues.pickOf(S, args.slotKey).plugin));
        }
        return pluginSlots.slotOf(S, args.slotKey).values.some(function (value) {
            return Boolean(value) && batteryDays.isMuninn(pluginOf(pluginSlots.pluginOf(value)));
        });
    }

    /**
     * @param {Object} pick What a slot picks (plugin-values.js pickOf).
     * @returns {boolean} Whether the phone lists the value it picks as neither on nor off
     *   (valuesOf): an icon that turns would stay off for it.
     */
    function listedNeither(pick) {
        var value = valueIn(pluginOf(pick.plugin), pick.id);
        return Boolean(value) && !value.onOff;
    }

    /**
     * @param {Object} S Settings.
     * @param {string} slotKey A slot's settings key.
     * @returns {boolean} Whether an icon that turns would stay off in the slot: the phone lists the
     *   value it picks as neither on nor off (listedNeither); on the new keys (onNewKeys), each of
     *   its values the phone lists, one at least.
     */
    function slotNeither(S, slotKey) {
        var listedValues;
        if (!onNewKeys(S, slotKey)) { return listedNeither(pluginValues.pickOf(S, slotKey)); }
        listedValues = pluginSlots.slotOf(S, slotKey).values.map(listedValueOf).filter(Boolean);
        return listedValues.length > 0 && !listedValues.some(function (value) { return value.onOff; });
    }

    /**
     * Fit a slot's Look and icon to a value the phone lists as neither on nor off, which an icon
     * that turns would show as off: the Icon look goes back to Text, and Icon + text takes the
     * first icon that stays the same for one that turns. The Icon look's other rule, an icon that
     * turns, needs no move here: its Icon row offers no other (iconOptions), so the engine moves
     * the row onto its default, the Switch (engine.js snapShownOptions).
     * @param {Object} S Settings (mutated).
     * @param {string} slotKey The slot's settings key.
     * @returns {void}
     */
    function fitSlot(S, slotKey) {
        var pick = pluginValues.pickOf(S, slotKey);
        var keys = catalog.pluginValueKeys(slotKey);
        if (!pluginValues.drawsIcon(pick) || !slotNeither(S, slotKey)) { return; }
        if (!pluginValues.printsText(pick)) {
            S[keys.look] = pluginValues.LOOK_DEFAULT;
        } else if (pluginValues.turns(pluginValues.iconName(pick))) {
            S[keys.icon] = pluginValues.iconsThat(false)[0];
        }
    }

    /**
     * @param {?Object} value A value as the Value row lists it (valuesOf), or null for none.
     * @returns {{look: string, icon: string}} The Look and the icon a slot starts on for it: the
     *   ones WarnWeather picks for a value it supports (known-values.js startOf), else where any
     *   slot starts (plugin-values.js PICK_DEFAULTS).
     */
    function startOf(value) {
        var start = value && value.start;
        return { look: pluginValues.lookOf(start), icon: pluginValues.iconName(start) };
    }

    /**
     * A slot's new value starts it on its own Look and icon (startOf) where the slot still holds
     * the ones the value before started it on: the user's own picks stay.
     * @param {Object} S Settings (mutated).
     * @param {string} slotKey The slot's settings key.
     * @param {?Object} before The value before, as the Value row listed it, or null.
     * @returns {void}
     */
    function restartSlot(S, slotKey, before) {
        var keys = catalog.pluginValueKeys(slotKey);
        var pick = pluginValues.pickOf(S, slotKey);
        var was = startOf(before);
        var now = startOf(valueIn(pluginOf(pick.plugin), pick.id));
        if (pluginValues.lookOf(pick) === was.look && pluginValues.iconName(pick) === was.icon) {
            S[keys.look] = now.look;
            S[keys.icon] = now.icon;
        }
    }

    /**
     * A slot's new value takes no label typed for the one before: it named that value
     * (labelShown).
     * @param {Object} S Settings (mutated).
     * @param {string} slotKey The slot's settings key.
     * @returns {void}
     */
    function dropLabel(S, slotKey) {
        S[catalog.pluginValueKeys(slotKey).label] = pluginValues.PICK_DEFAULTS.label;
    }

    /**
     * A slot's new value keeps the instance the slot picks only where it is a value of the same
     * item that the Which row is offered for (whichOffered): the instance is one of the item's.
     * Else the slot shows the first again.
     * @param {Object} S Settings (mutated).
     * @param {string} slotKey The slot's settings key.
     * @param {*} before The value's id before.
     * @returns {void}
     */
    function keepInstance(S, slotKey, before) {
        var pick = pluginValues.pickOf(S, slotKey);
        var was = pluginValues.sourceOf({ plugin: pick.plugin, id: before });
        if (!whichOffered(pick) || !was
                || pluginValues.itemKeyOf(was) !== pluginValues.itemKeyOf(pluginValues.sourceOf(pick))) {
            S[catalog.pluginValueKeys(slotKey).instance] = pluginValues.PICK_DEFAULTS.instance;
        }
    }

    /**
     * onChange of the Look row: fitSlot for the slot whose row changed.
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The choice before. @param {string} newV The choice now.
     * @param {Object} env Platform env.
     * @param {string} key The row's key.
     * @param {{slotKey: string}} args The row's slot (its onChangeArgs).
     * @returns {void}
     */
    function fitPicked(S, oldV, newV, env, key, args) {
        fitSlot(S, args.slotKey);
    }

    /**
     * onChange of the Value row: another value with no label (dropLabel), no instance of another
     * item (keepInstance), and on its own Look and icon where the slot holds the ones the value
     * before started it on (restartSlot), and the Look and the icon fit to it (fitSlot).
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The value before. @param {string} newV The value now.
     * @param {Object} env Platform env.
     * @param {string} key The row's key.
     * @param {{slotKey: string}} args The row's slot (its onChangeArgs).
     * @returns {void}
     */
    function valuePicked(S, oldV, newV, env, key, args) {
        if (oldV !== newV) {
            dropLabel(S, args.slotKey);
            keepInstance(S, args.slotKey, oldV);
            restartSlot(S, args.slotKey, valueIn(pluginOf(pluginValues.pickOf(S, args.slotKey).plugin), oldV));
        }
        fitSlot(S, args.slotKey);
    }

    /**
     * onChange of the Plugin row: a new plugin starts on its first value WarnWeather can read
     * (one it supports first: readValues), None on none, with no label, on the first instance,
     * on the value's own Look and icon where the slot holds the ones the value before started it
     * on (restartSlot), and a Look and an icon that fit it (fitSlot). Plugin None puts the Look
     * and the icon back on where a slot starts too: it hides their rows, where they could be
     * changed.
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The plugin before.
     * @param {string} newV The plugin now.
     * @param {Object} env Platform env.
     * @param {string} key The row's key.
     * @param {{slotKey: string}} args The row's slot (its onChangeArgs).
     * @returns {void}
     */
    function pluginPicked(S, oldV, newV, env, key, args) {
        var slotKey = args.slotKey;
        var keys = catalog.pluginValueKeys(slotKey);
        var first = valuesOf(pluginOf(newV)).filter(function (v) { return !v.unreadable; })[0];
        var before;
        if (oldV !== newV) {
            before = valueIn(pluginOf(oldV), S[keys.id]);
            S[keys.id] = first ? first.id : '';
            S[keys.instance] = pluginValues.PICK_DEFAULTS.instance;
            dropLabel(S, slotKey);
            restartSlot(S, slotKey, before);
            if (!newV) {
                S[keys.look] = pluginValues.LOOK_DEFAULT;
                S[keys.icon] = pluginValues.ICON_DEFAULT;
            }
            fitSlot(S, slotKey);
        }
    }

    /**
     * Whether the value a slot's dialog picks is one the phone lists as neither on nor off
     * (when resolver 'pluginValueNeither': the Look row greys out its Icon for it).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function neitherPicked(S, env, args) {
        return slotNeither(S, args.slotKey);
    }

    /**
     * Whether a slot's dialog shows the Label row (when resolver 'pluginValueLabelShown'): where
     * the slot prints the label (plugin-values.js showsLabel), for a value the phone does not
     * list as neither on nor off.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function labelShown(S, env, args) {
        var pick = pluginValues.pickOf(S, args.slotKey);
        return pluginValues.showsLabel(pick) && Boolean(pluginValues.sourceOf(pick)) && !listedNeither(pick);
    }

    /**
     * The Look row's list (plugin-values.js LOOKS).
     * @returns {Array<Array>} [label, value] options.
     */
    function lookOptions() {
        return pluginValues.LOOKS.map(function (look) { return [LOOK_LABELS[look], look]; });
    }

    /**
     * The Look row's hint: why its Icon is greyed out, for a value that is neither on nor off.
     * Else none.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {?string} HTML (plain text), or null for none.
     */
    function lookHint(S, env, args) {
        return neitherPicked(S, env, args) ? LOOK_NEITHER_HINT : null;
    }

    /**
     * The Icon row's list: the icons that turn, offered only for a value that is on or off
     * (greyed out for one the phone lists as neither, but the one the slot holds), then the icons
     * that stay the same, which the Icon look leaves out: alone, they would show nothing of the
     * value.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function iconOptions(S, env, args) {
        var pick = pluginValues.pickOf(S, args.slotKey);
        var neither = slotNeither(S, args.slotKey);
        var held = pluginValues.iconName(pick);
        var out = [];
        (pluginValues.printsText(pick) ? ICON_GROUPS : ICON_GROUPS.slice(0, 1)).forEach(function (group) {
            out = out.concat(underHeader(group, pluginValues.iconsThat(group.turns).map(function (name) {
                return [ICON_LABELS[name], name, group.turns && neither && name !== held ? {disabled: true} : null];
            })));
        });
        return out;
    }

    /**
     * The Icon row's hint, for an icon that turns: how it follows the value, or that it stays off
     * for a value that is neither on nor off. Else none.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {?string} HTML (plain text), or null for none.
     */
    function iconHint(S, env, args) {
        var pick = pluginValues.pickOf(S, args.slotKey);
        if (!pluginValues.turns(pluginValues.iconName(pick))) { return null; }
        if (!slotNeither(S, args.slotKey)) { return 'On while the value is on, off while it is off.'; }
        return onNewKeys(S, args.slotKey) && pluginSlots.slotOf(S, args.slotKey).values.length > 1 ? NONE_TURNS_HINT
            : 'This value is neither on nor off, so the icon stays off.';
    }

    /**
     * An Icon option's picture (picture resolver 'pluginValueIconPicture'): the outline of each
     * form the icon takes, on before off; none for a group's header.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{value: string}} args The option.
     * @returns {string} HTML.
     */
    function iconPicture(S, env, args) {
        return pluginValues.formsOf(args.value).map(slotIcons.outlineOfIcon).join('');
    }

    /**
     * What a Plugin value slot sends the watch now, as the bake writes it (plugin-value-text.js
     * bakeSlot): its values (plugin-value-slots.js slotOf), each with the reading of the value
     * read last that it shows now (plugin-values.js shownFrom).
     * @param {Object} S Settings.
     * @param {number} cap The slot's byte cap.
     * @param {string} slotKey The slot's settings key.
     * @param {number} now Now, in epoch milliseconds.
     * @returns {{text: string, icon: number}} Its text, with its time marks, and its icon id.
     */
    function bakedNow(S, cap, slotKey, now) {
        var slot = pluginSlots.slotOf(S, slotKey);
        return pluginText.bakeSlot(slot, readingsOf(S, slot, now), cap, S, now);
    }

    /**
     * @param {Object} S Settings.
     * @param {Object} slot A slot (plugin-value-slots.js slotOf).
     * @param {number} now Now, in epoch milliseconds.
     * @returns {Array<?Object>} The reading each of its values shows now: of the value read last of
     *   its source (userData.pluginValues), while it shows (plugin-values.js shownFrom); null for none.
     */
    function readingsOf(S, slot, now) {
        var values = userData().pluginValues;
        return slot.values.map(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            var kept = source && values && Object.prototype.hasOwnProperty.call(values, source.key)
                ? values[source.key] : null;
            return source ? pluginValues.shownFrom(kept, source, pluginSlots.everyFor(S, slot, value), now) : null;
        });
    }

    /**
     * A Plugin value slot's text in the bars' pictures (preview-status-bars.js): as the watch
     * shows it now (bakedNow), its countdowns written as the watch writes them
     * (plugin-value-text.js expandMarks); '--' while none of its values is read.
     * @param {Object} S Settings.
     * @param {number} cap The slot's byte cap.
     * @param {string} slotKey The slot's settings key.
     * @returns {string} The text: none in the Icon look.
     */
    function barText(S, cap, slotKey) {
        var now = Date.now();
        return pluginText.expandMarks(bakedNow(S, cap, slotKey, now).text, now);
    }

    /**
     * A Plugin value slot's icon in the bars' pictures: the form its icon takes for the values
     * barText prints, as the bake picks it.
     * @param {Object} S Settings.
     * @param {string} slotKey The slot's settings key.
     * @returns {number} Its status icon id (plugin-values.js iconId): the one that loads no
     *   drawing in the Text look.
     */
    function barIcon(S, slotKey) {
        return bakedNow(S, catalog.CAPS.MID_TEXT_MAX, slotKey, Date.now()).icon;
    }

    /**
     * @param {Object} S Settings.
     * @param {string} slotKey A slot's settings key.
     * @returns {boolean} Whether the slot keeps its values in the form plugin-value-slots.js reads
     *   (slotOf): its Values setting is text, as the text card and the migration write it. Its
     *   dialog then draws the text card and an Updates row for each plugin.
     */
    function onNewKeys(S, slotKey) {
        return typeof S[catalog.pluginValueKeys(slotKey).values] === 'string';
    }

    /**
     * @param {?Object} value A slot's value (plugin-value-slots.js SlotValue), or null.
     * @returns {?Object} It as the Value row lists it (valuesOf), from the plugin the phone listed
     *   for it, a complication's from the Preferences plugin; null where the phone lists neither.
     */
    function listedValueOf(value) {
        var source = pluginSlots.sourceOfValue(value);
        return source ? valueIn(pluginOf(source.plugin), source.id) : null;
    }

    /**
     * @param {number} n A place in an item's list, 1 for the first.
     * @returns {string} It as a chip names it: '1st', '2nd', '3rd', '4th'.
     */
    function ordinal(n) {
        return n + (n <= ORDINAL_ENDS.length ? ORDINAL_ENDS[n - 1] : 'th');
    }

    /**
     * @param {Object} source A slot value's source (plugin-value-slots.js sourceOfValue) that picks
     *   one entry.
     * @param {Object} value The value.
     * @returns {string} The entry's name: as the item's last read brought it (instancesOf), else as
     *   the value keeps it.
     */
    function entryName(source, value) {
        var named = (instancesOf(source) || []).filter(function (one) { return one.id === source.instance; })[0];
        return (named && named.name) || value.name || HELD_LABEL;
    }

    /**
     * A slot's value as its chip and its row name it.
     * @param {?Object} value A slot's value (plugin-value-slots.js SlotValue), or null for one the
     *   settings hold that WarnWeather cannot read.
     * @returns {{name: string, place: string, row: string}} Its plugin's name and its own
     *   ('Stocks: Share price', 'Complication 2: Temperature'), its place where its item lists more
     *   than one entry ('1st', 'next' for the next event, an entry's name; '' for none), and its
     *   row's name with the place ('Stocks: Share price, 1st', 'Calendar: Next event, next event').
     */
    function chipOf(value) {
        var source = pluginSlots.sourceOfValue(value);
        var listedValue = listedValueOf(value);
        var plugin;
        var name;
        var place = '';
        var where = '';
        if (!source) { return { name: UNKNOWN_VALUE, place: '', row: UNKNOWN_VALUE }; }
        if (source.complication !== null) {
            name = 'Complication ' + (source.complication + 1) + (listedValue ? ': ' + listedValue.name : '');
            return { name: name, place: '', row: name };
        }
        plugin = pluginOf(source.plugin);
        name = ((plugin && plugin.name) || value.pluginName || 'A plugin') + ': '
            + (listedValue ? listedValue.label : value.valueName || labelOf(source.property));
        if (source.instance) {
            place = where = entryName(source, value);
        } else if (listedValue ? listedValue.multiple : source.position > 1) {
            place = source.category === 'calendar' && source.item === 'event' && source.position === 1 ? 'next'
                : ordinal(source.position);
            where = place === 'next' ? 'next event' : place;
        }
        return { name: name, place: place, row: name + (where ? ', ' + where : '') };
    }

    /**
     * What a slot's value shows now, as its row says it: as a middle slot prints it alone
     * (plugin-value-text.js bakeSlot), a countdown as the watch writes it; NONE_SHOWN while it has
     * no reading.
     * @param {?Object} value The value. @param {?Object} reading Its reading now (readingsOf).
     * @param {Object} S Settings: the clock's format. @param {number} now Now, in epoch ms.
     * @returns {string}
     */
    function shownText(value, reading, S, now) {
        var alone = { text: pluginSlots.TEXT_DEFAULT, values: [value], look: pluginValues.LOOK_DEFAULT };
        return value && reading
            ? pluginText.expandMarks(pluginText.bakeSlot(alone, [reading], catalog.CAPS.MID_TEXT_MAX, S, now).text, now)
            : NONE_SHOWN;
    }

    /**
     * @param {string} text A slot's text as the bake writes it.
     * @returns {boolean} Whether it holds a countdown (plugin-value-text.js MARK, SPAN_MARK, DAY_MARK).
     */
    function holdsMark(text) {
        return [pluginText.MARK, pluginText.SPAN_MARK, pluginText.DAY_MARK].some(function (mark) {
            return text.indexOf(String.fromCharCode(mark)) !== -1;
        });
    }

    /**
     * The line under a slot's text: what the watch shows of it now, at the slot's bytes
     * (status-line-catalog.js textCapOf), how many of them it takes, and whether the slot cuts it
     * (it differs from the text at a whole line's bytes); in the Icon look, that the icon shows
     * alone, or '--' beside it while its value has no reading.
     * @param {Object} S Settings. @param {Object} slot The slot (plugin-value-slots.js slotOf).
     * @param {Array<?Object>} readings Its values' readings (readingsOf).
     * @param {string} slotKey Its settings key. @param {number} now Now, in epoch ms.
     * @returns {string} HTML.
     */
    function watchOf(S, slot, readings, slotKey, now) {
        var cap = catalog.textCapOf(slotKey);
        var baked = pluginText.bakeSlot(slot, readings, cap, S, now);
        var cut;
        if (!pluginValues.printsText(slot)) { return baked.text ? ICON_WAITS : ICON_ALONE; }
        cut = baked.text !== pluginText.bakeSlot(slot, readings, catalog.CAPS.LINE_MAX, S, now).text;
        return valueCards.watchLine(pluginText.expandMarks(baked.text, now), pluginText.roomOf(baked.text), cap,
            !cut ? '' : holdsMark(baked.text) ? CUT_COUNTDOWN : CUT);
    }

    /**
     * A slot's text card as value-cards.js draws it: a row for each value with what it shows now,
     * the Slot text field with a chip for each value (none in the Icon look, which prints no
     * text), the line with what the watch shows of it, and the help, which says first why Add a
     * value is greyed out: the phone lists no plugin, or the slot or its text is full.
     * @param {Object} S Settings.
     * @param {string} slotKey The slot's settings key.
     * @returns {Object} The card (value-cards.js CardModel).
     */
    function cardOf(S, slotKey) {
        var slot = pluginSlots.slotOf(S, slotKey);
        var now = Date.now();
        var readings = readingsOf(S, slot, now);
        var chips = slot.values.map(chipOf);
        var prints = pluginValues.printsText(slot);
        var full = !listed().length ? NO_PLUGINS : valueCards.addValue(slot.text, slot.values, null, null) ? ''
            : slot.values.length >= pluginSlots.MAX_VALUES ? FULL_VALUES : FULL_TEXT;
        return {
            id: slotKey,
            label: TEXT_LABEL,
            rows: slot.values.map(function (value, i) {
                return { name: chips[i].row, shown: shownText(value, readings[i], S, now) };
            }),
            pieces: prints ? valueCards.fieldPieces(slot.text, slot.values.length, function (n) { return chips[n - 1]; })
                : null,
            watch: watchOf(S, slot, readings, slotKey, now),
            help: [full, prints ? TEXT_HELP : ''].filter(Boolean).join(' '),
            takeOut: 'pluginValueTakeOut',
            add: { key: slotKey + ADD_PLUGIN_PART, off: Boolean(full) }
        };
    }

    /**
     * The text card's block (PConf.blocks 'pluginValueTextCard'), for a slot on the new keys.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} ud userData.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {string} HTML ('' for a slot on the old keys).
     */
    function textCard(S, env, ud, args) {
        return onNewKeys(S, args.slotKey) ? valueCards.cardHtml(cardOf(S, args.slotKey)) : '';
    }

    /**
     * The field of a slot's text card was typed in: the slot's text and values as the edit leaves
     * them (value-cards.js afterEdit; a value goes where its chips went), a Look and an icon that
     * fit the values left (fitSlot), and the card's rows, its watch line, its chips' numbers and
     * the dialog's bars drawn again in place, the field left as it is (a render would take it, its
     * caret and the phone's keyboard away).
     * @param {Object} ctx The page's ready context (engine.js runReady): S, repaintPin.
     * @param {Object} host The element the card is in.
     * @param {string} slotKey The slot's settings key (the field's id).
     * @param {string} typed The field's text (value-cards.js textOfNodes).
     * @returns {void}
     */
    function textTyped(ctx, host, slotKey, typed) {
        var S = ctx.S;
        var keys = catalog.pluginValueKeys(slotKey);
        var slot;
        var next;
        if (catalog.everySlotKey().indexOf(slotKey) === -1 || !onNewKeys(S, slotKey)) { return; }
        slot = pluginSlots.slotOf(S, slotKey);
        next = valueCards.afterEdit(slot.text, typed, slot.values);
        S[keys.text] = next.text;
        if (next.values.length !== slot.values.length) {
            S[keys.values] = pluginSlots.formatValues(next.values);
            valueCards.renumberChips(host, slotKey, next.renumbered);
            fitSlot(S, slotKey);
        }
        valueCards.refresh(host, cardOf(S, slotKey));
        ctx.repaintPin();
    }

    /**
     * Take out (action 'pluginValueTakeOut', a chip's ×): the value goes from its slot with its
     * tokens (value-cards.js takeOut), and the Look and the icon fit the values left (fitSlot).
     * @param {string} arg The slot's settings key, '/' and the value's number, 1 for the first.
     * @param {Object} S Settings (mutated).
     * @returns {boolean} Whether a value went: the page is drawn again.
     */
    function takeOutPicked(arg, S) {
        var text = String(arg);
        var at = text.lastIndexOf('/');
        var slotKey = text.slice(0, at);
        var n = Number(text.slice(at + 1));
        var keys = catalog.pluginValueKeys(slotKey);
        var slot;
        var next;
        if (catalog.everySlotKey().indexOf(slotKey) === -1 || !onNewKeys(S, slotKey)) { return false; }
        slot = pluginSlots.slotOf(S, slotKey);
        if (!(n >= 1 && n <= slot.values.length && n % 1 === 0)) { return false; }
        next = valueCards.takeOut(slot.text, slot.values, n);
        S[keys.text] = next.text;
        S[keys.values] = pluginSlots.formatValues(next.values);
        fitSlot(S, slotKey);
        return true;
    }

    /**
     * @param {Array} a An option. @param {Array} b Another.
     * @returns {number} Their order by their names, in any case.
     */
    function byName(a, b) {
        var x = a[0].toLowerCase();
        var y = b[0].toLowerCase();
        return x < y ? -1 : x > y ? 1 : 0;
    }

    /**
     * Add a value's plugin list (options resolver 'pluginValueAddPlugins'): the user's
     * complications first (the Preferences plugin, as the Plugin row names it), then under their
     * headers the Quick setup plugins, those with a value WarnWeather supports (known-values.js),
     * and the others, each group by name. A plugin a value of the slot is read from says so. Each
     * option keeps its pick and opens the plugin's values (the engine's meta.keep and meta.next).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function addPlugins(S, env, args) {
        var held = onNewKeys(S, args.slotKey) ? pluginsOf(pluginSlots.slotOf(S, args.slotKey))
            : { scheduled: [], live: [] };
        var shown = held.scheduled.concat(held.live);
        var first = [];
        var quick = [];
        var other = [];
        listed().forEach(function (p) {
            var uuid = p.uuid.toLowerCase();
            var meta = { next: args.slotKey + ADD_VALUE_PART, keep: true };
            if (offersComplications(p)) {
                first.push(['Complications', uuid, Object.assign(meta, { desc: COMPLICATIONS_DESC })]);
                return;
            }
            if (shown.indexOf(uuid) !== -1) { meta.desc = SHOWN_DESC; }
            (valuesOf(p).some(supported) ? quick : other).push([p.name, uuid, meta]);
        });
        return first.concat(quick.length ? underHeader(QUICK_GROUP, quick.sort(byName)) : [],
            other.length ? underHeader(OTHER_GROUP, other.sort(byName)) : []);
    }

    /**
     * @param {Object} S Settings.
     * @param {string} slotKey A slot's settings key.
     * @param {?Object} plugin A listed plugin, or null.
     * @returns {string[]} The ids of the plugin's values the slot shows (plugin-values.js sourceOf),
     *   as its value list names them: 'category/item/property', or a complication's place's.
     */
    function shownIds(S, slotKey, plugin) {
        var uuid = plugin ? plugin.uuid.toLowerCase() : null;
        if (!uuid || !onNewKeys(S, slotKey)) { return []; }
        return pluginSlots.slotOf(S, slotKey).values.map(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            return source && pluginSlots.pluginOf(value).toLowerCase() === uuid ? source.id : null;
        }).filter(Boolean);
    }

    /**
     * Add a value's value list (options resolver 'pluginValueAddValues'): the values of the plugin
     * its plugin list keeps, as the Value row lists them (groupedOptions: those WarnWeather supports
     * first; the complications by their places, one WarnWeather may not read greyed out with why),
     * a value the slot shows already saying so.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function addValues(S, env, args) {
        var plugin = pluginOf(S[args.slotKey + ADD_PLUGIN_PART]);
        var shown = shownIds(S, args.slotKey, plugin);
        return groupedOptions(plugin).map(function (o) {
            var meta = o[2] || {};
            return shown.indexOf(o[1]) !== -1 && !meta.groupHeader && !meta.desc
                ? [o[0], o[1], Object.assign({}, meta, { desc: SHOWN_DESC })] : o;
        });
    }

    /**
     * The value list's title (display resolver 'pluginValueAddTitle'): the plugin its plugin list
     * keeps, as that list names it.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {string} The name; '' for none.
     */
    function addTitle(S, env, args) {
        var plugin = pluginOf(S[args.slotKey + ADD_PLUGIN_PART]);
        return !plugin ? '' : offersComplications(plugin) ? 'Complications' : plugin.name;
    }

    /**
     * @param {Object} plugin A listed plugin.
     * @param {Object} listedValue One of its values (valuesOf).
     * @returns {Object} The value as a slot keeps it (plugin-value-slots.js SlotValue): at the
     *   first place in its item's list, with its plugin's name and its own, which the page shows
     *   while the phone lists neither; a complication by its place alone, which the Pebble app
     *   may fill with another.
     */
    function slotValueOf(plugin, listedValue) {
        var source = pluginValues.sourceOf({ plugin: plugin.uuid, id: listedValue.id });
        var complication = source ? source.complication : null;
        var own = complication === null;
        return { source: own ? plugin.uuid.toLowerCase() : 'c' + complication, path: own ? listedValue.id : '',
            position: 1, id: '', name: '', format: '', decimals: '',
            pluginName: own ? String(plugin.name).slice(0, pluginSlots.NAME_MAX) : '',
            valueName: own ? listedValue.label.slice(0, pluginSlots.NAME_MAX) : '' };
    }

    /**
     * A value picked in Add a value's value list (onChange 'pluginValueAddPicked'): it goes into its
     * slot last, its token into the slot's text where the caret was (value-cards.js takeCaret and
     * addValue; at the end where it was in no field), and the caret after it for the next. The
     * slot's first value starts it on its own Look and icon where the slot holds those a slot
     * starts on (startOf), and they fit its values (fitSlot). Both lists start empty again.
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The pick before. @param {string} newV The value's id.
     * @param {Object} env Platform env.
     * @param {string} key The value list's key.
     * @param {{slotKey: string}} args The list's slot (its onChangeArgs).
     * @returns {void}
     */
    function addPicked(S, oldV, newV, env, key, args) {
        var slotKey = args.slotKey;
        var keys = catalog.pluginValueKeys(slotKey);
        var plugin = pluginOf(S[slotKey + ADD_PLUGIN_PART]);
        var listedValue = valueIn(plugin, newV);
        var at = valueCards.takeCaret(slotKey);
        var empty = startOf(null);
        var slot;
        var added;
        S[slotKey + ADD_PLUGIN_PART] = '';
        S[key] = '';
        if (!listedValue || listedValue.unreadable || !onNewKeys(S, slotKey)) { return; }
        slot = pluginSlots.slotOf(S, slotKey);
        added = valueCards.addValue(slot.text, slot.values, slotValueOf(plugin, listedValue), at);
        if (!added) { return; }
        if (!slot.values.length && pluginValues.lookOf(slot) === empty.look && pluginValues.iconName(slot) === empty.icon) {
            S[keys.look] = startOf(listedValue).look;
            S[keys.icon] = startOf(listedValue).icon;
        }
        S[keys.text] = added.text;
        S[keys.values] = pluginSlots.formatValues(added.values);
        valueCards.placeCaret(slotKey, added.at);
        fitSlot(S, slotKey);
    }

    /**
     * Let go of the plugin Add a value's plugin list keeps (its value list is made from it) once
     * neither list is open, as each render begins (PConf.hooks.onRender: the dialog's open list),
     * so the plugin list opens with nothing ticked.
     * @param {{S: Object, expanded: ?string}} ctx The render's context.
     * @returns {void}
     */
    function syncAdd(ctx) {
        catalog.everySlotKey().forEach(function (slotKey) {
            if (ctx.expanded !== slotKey + ADD_VALUE_PART && ctx.S[slotKey + ADD_PLUGIN_PART]) {
                ctx.S[slotKey + ADD_PLUGIN_PART] = '';
            }
        });
    }

    /**
     * Whether a slot's Look, Icon and Bold wait under More options (when resolver
     * 'pluginValueQuickSetup'): it is on the new keys, and each of its values is a Quick setup
     * one (known-values.js supports), whose Look and icon WarnWeather picks.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function quickSetup(S, env, args) {
        var values = onNewKeys(S, args.slotKey) ? pluginSlots.slotOf(S, args.slotKey).values : [];
        return values.length > 0 && values.every(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            return Boolean(source) && source.complication === null
                && knownValues.supports(source.category, source.item, source.property);
        });
    }

    /**
     * Whether a slot's More options open by themselves (when resolver 'pluginValueOwnPicks'): its
     * Look or its icon is not the one Quick setup picks for its first value (known-values.js
     * startOf), Bold is on, or its text holds words of the user's own, more than blanks between
     * the values.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function ownPicks(S, env, args) {
        var slot = pluginSlots.slotOf(S, args.slotKey);
        var first = pluginSlots.sourceOfValue(slot.values[0] || null);
        var start = first ? knownValues.startOf(first.category, first.item, first.property) : null;
        var words = pluginSlots.piecesOf(slot.text).some(function (piece) {
            return Boolean(piece.words) && /\S/.test(piece.words);
        });
        return words || S.threshPluginValueBoldMode === 'always' || pluginValues.lookOf(slot) !== pluginValues.lookOf(start)
            || pluginValues.iconName(slot) !== pluginValues.iconName(start);
    }

    /**
     * @param {string} slotKey A slot's settings key. @param {number} n A row, 1 for the first.
     * @returns {string} The page-only key of the slot's n-th Updates row (UPDATES_PART).
     */
    function updatesKey(slotKey, n) {
        return slotKey + UPDATES_PART + n;
    }

    /**
     * The plugins a slot's values are read from, each once, in the order of its first value, by
     * uuid in lower case: those read at their Updates (plugin-value-slots.js EVERY_KEY; a
     * complication's under the Preferences plugin), and the Pebble app's own, which tell
     * WarnWeather themselves (plugin-values.js readsLive).
     * @param {Object} slot A slot (plugin-value-slots.js slotOf).
     * @returns {{scheduled: string[], live: string[]}}
     */
    function pluginsOf(slot) {
        var out = { scheduled: [], live: [] };
        slot.values.forEach(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            var list = pluginValues.readsLive(source) ? out.live : out.scheduled;
            var uuid = source ? pluginSlots.pluginOf(value).toLowerCase() : null;
            if (uuid && list.indexOf(uuid) === -1) { list.push(uuid); }
        });
        return out;
    }

    /**
     * @param {Object} slot A slot (plugin-value-slots.js slotOf).
     * @param {string} uuid One of the plugins its values are read from (pluginsOf).
     * @returns {string} Its name: Complications for the Preferences plugin, the one the phone
     *   listed, else one a value of it keeps (plugin-value-slots.js names), else 'This plugin'.
     */
    function namedPlugin(slot, uuid) {
        var plugin = pluginOf(uuid);
        var kept = slot.values.filter(function (value) {
            return Boolean(value) && value.source.toLowerCase() === uuid && Boolean(value.pluginName);
        })[0];
        if (uuid === pluginValues.PREFERENCES) { return 'Complications'; }
        return (plugin && plugin.name) || (kept && kept.pluginName) || 'This plugin';
    }

    /**
     * Fill each slot's page-only Updates rows (updatesKey) with the choice of the plugin each one
     * sets (pluginsOf scheduled, EVERY_KEY), at every render (PConf.hooks.onRender): its plugin
     * changes as values come and go, and another slot's dialog may set it.
     * @param {{S: Object}} ctx The render's context.
     * @returns {void}
     */
    function syncUpdates(ctx) {
        var S = ctx.S;
        var everies = pluginSlots.everiesOf(S[pluginSlots.EVERY_KEY]);
        catalog.everySlotKey().forEach(function (slotKey) {
            var scheduled;
            if (!onNewKeys(S, slotKey)) { return; }
            scheduled = pluginsOf(pluginSlots.slotOf(S, slotKey)).scheduled;
            for (var n = 1; n <= pluginSlots.MAX_VALUES; n++) {
                S[updatesKey(slotKey, n)] = everies[scheduled[n - 1]] || pluginValues.EVERY_DEFAULT;
            }
        });
    }

    /**
     * @param {Object} S Settings.
     * @param {{slotKey: string, n: number}} args A slot's Updates row.
     * @returns {?string} The plugin it sets (pluginsOf scheduled), or null for none.
     */
    function updatesPlugin(S, args) {
        return onNewKeys(S, args.slotKey) ? pluginsOf(pluginSlots.slotOf(S, args.slotKey)).scheduled[args.n - 1] || null
            : null;
    }

    /**
     * Whether a slot's dialog shows its n-th Updates row (when resolver 'pluginValueUpdatesShown').
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string, n: number}} args The row.
     * @returns {boolean}
     */
    function updatesShown(S, env, args) {
        return updatesPlugin(S, args) !== null;
    }

    /**
     * An Updates row's label (labelFrom 'pluginValueUpdatesLabel'): Updates, and the plugin it
     * sets where the slot reads several on a schedule.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string, n: number}} args The row.
     * @returns {string} Plain text.
     */
    function updatesLabel(S, env, args) {
        var slot = pluginSlots.slotOf(S, args.slotKey);
        var uuid = updatesPlugin(S, args);
        return uuid && pluginsOf(slot).scheduled.length > 1 ? 'Updates: ' + namedPlugin(slot, uuid) : 'Updates';
    }

    /**
     * @param {Object} slot A slot. @param {string[]} live The Pebble app's own plugins it reads
     *   (pluginsOf live).
     * @returns {string} That they tell WarnWeather themselves, by name.
     */
    function liveWords(slot, live) {
        var names = html.andList(live.map(function (uuid) { return namedPlugin(slot, uuid); }));
        return live.length > 1 ? names + ' tell WarnWeather themselves as soon as they change.'
            : names + ' tells WarnWeather itself as soon as it changes.';
    }

    /**
     * An Updates row's hint (hint resolver 'pluginValueUpdatesHint'): how often its plugin is read,
     * and on the last row which of the slot's plugins tell WarnWeather themselves.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string, n: number}} args The row.
     * @returns {?string} HTML, or null for none.
     */
    function updatesHint(S, env, args) {
        var slot = pluginSlots.slotOf(S, args.slotKey);
        var plugins = pluginsOf(slot);
        var uuid = updatesPlugin(S, args);
        var text;
        if (!uuid) { return null; }
        text = uuid === pluginValues.PREFERENCES ? 'How often your complications are read.'
            : 'How often ' + namedPlugin(slot, uuid) + ' is read.';
        if (args.n === plugins.scheduled.length && plugins.live.length) { text += ' ' + liveWords(slot, plugins.live); }
        return html.esc(text);
    }

    /**
     * onChange of an Updates row: its plugin's choice for every slot (EVERY_KEY), the default
     * kept as none.
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The choice before. @param {string} newV The choice now.
     * @param {Object} env Platform env. @param {string} key The row's key.
     * @param {{slotKey: string, n: number}} args The row (its onChangeArgs).
     * @returns {void}
     */
    function updatesPicked(S, oldV, newV, env, key, args) {
        var uuid = updatesPlugin(S, args);
        var everies = pluginSlots.everiesOf(S[pluginSlots.EVERY_KEY]);
        if (!uuid) { return; }
        if (newV === pluginValues.EVERY_DEFAULT || pluginValues.EVERY_CHOICES.indexOf(newV) === -1) {
            delete everies[uuid];
        } else {
            everies[uuid] = newV;
        }
        S[pluginSlots.EVERY_KEY] = pluginSlots.formatEveries(everies);
    }

    /**
     * Whether a slot's dialog notes that its plugins tell WarnWeather themselves (when resolver
     * 'pluginValueUpdatesNoted'): it reads only the Pebble app's own (pluginsOf live).
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function updatesNoted(S, env, args) {
        var plugins = onNewKeys(S, args.slotKey) ? pluginsOf(pluginSlots.slotOf(S, args.slotKey)) : null;
        return Boolean(plugins) && plugins.live.length > 0 && !plugins.scheduled.length;
    }

    /**
     * The Updates note's line (hint resolver 'pluginValueUpdatesNote'), for a slot that reads only
     * the Pebble app's own plugins: when they tell WarnWeather, and that it costs next to nothing.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {string} HTML.
     */
    function updatesNote(S, env, args) {
        var slot = pluginSlots.slotOf(S, args.slotKey);
        var live = pluginsOf(slot).live;
        var names = html.andList(live.map(function (uuid) { return namedPlugin(slot, uuid); }));
        var calendar = slot.values.every(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            return !source || source.category === 'calendar';
        });
        return html.esc((calendar ? 'As soon as an event starts, ends or moves. ' : 'As soon as it changes. ')
            + (live.length > 1 ? names + ' are part of the Pebble app and tell WarnWeather themselves'
                : names + ' is part of the Pebble app and tells WarnWeather itself') + ', at next to no battery cost.');
    }

    /**
     * The Bold row's hint for the mode it shows (BOLD_HINTS).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{value: string}} args The mode the row shows (engine.js resolveHint).
     * @returns {?string} Plain text, or null for none.
     */
    function boldHint(S, env, args) {
        return Object.prototype.hasOwnProperty.call(BOLD_HINTS, args.value) ? BOLD_HINTS[args.value] : null;
    }

    /**
     * The Updates row's list (plugin-values.js EVERY_CHOICES).
     * @returns {Array<Array>} [label, value] options.
     */
    function everyOptions() {
        return pluginValues.EVERY_CHOICES.map(function (every) { return [EVERY_LABELS[every], every]; });
    }

    if (PConf && PConf.optionsResolvers) {
        PConf.optionsResolvers.register('pluginValuePlugins', pluginOptions);
        PConf.optionsResolvers.register('pluginValueIds', valueOptions);
        PConf.hintResolvers.register('pluginValuePluginHint', pluginHint);
        PConf.hintResolvers.register('pluginValueIdHint', valueHint);
        PConf.hintResolvers.register('pluginValueLast', lastLine);
        PConf.hintResolvers.register('pluginValueIconHint', iconHint);
        PConf.optionsResolvers.register('pluginValueIcons', iconOptions);
        PConf.pictureResolvers.register('pluginValueIconPicture', iconPicture);
        PConf.optionsResolvers.register('pluginValueEveries', everyOptions);
        PConf.hintResolvers.register('pluginValueEveryHint', function () { return EVERY_HINT; });
        PConf.hintResolvers.register('pluginValueMuninnNote', function () { return MUNINN_NOTE; });
        PConf.onChange.register('pluginValuePluginPicked', pluginPicked);
        PConf.onChange.register('pluginValueFit', fitPicked);
        PConf.onChange.register('pluginValueIdPicked', valuePicked);
        PConf.whenResolvers.register('pluginValueFromMuninn', fromMuninn);
        PConf.whenResolvers.register('pluginValueNeither', neitherPicked);
        PConf.optionsResolvers.register('pluginValueLooks', lookOptions);
        PConf.hintResolvers.register('pluginValueLookHint', lookHint);
        PConf.hintResolvers.register('pluginValueBoldHint', boldHint);
        PConf.whenResolvers.register('pluginValueLabelShown', labelShown);
        PConf.hintResolvers.register('pluginValueLabelHint', function () { return LABEL_HINT; });
        PConf.optionsResolvers.register('pluginValueInstances', instanceOptions);
        PConf.hintResolvers.register('pluginValueInstanceHint', instanceHint);
        PConf.whenResolvers.register('pluginValueWhichShown', whichShown);
        PConf.whenResolvers.register('pluginValueOnOldKeys', function (S, env, args) { return !onNewKeys(S, args.slotKey); });
        PConf.whenResolvers.register('pluginValueOnNewKeys', function (S, env, args) { return onNewKeys(S, args.slotKey); });
        PConf.whenResolvers.register('pluginValueQuickSetup', quickSetup);
        PConf.whenResolvers.register('pluginValueOwnPicks', ownPicks);
        PConf.whenResolvers.register('pluginValueUpdatesShown', updatesShown);
        PConf.whenResolvers.register('pluginValueUpdatesNoted', updatesNoted);
        PConf.hintResolvers.register('pluginValueUpdatesLabel', updatesLabel);
        PConf.hintResolvers.register('pluginValueUpdatesHint', updatesHint);
        PConf.hintResolvers.register('pluginValueUpdatesNote', updatesNote);
        PConf.onChange.register('pluginValueUpdatesPicked', updatesPicked);
        PConf.optionsResolvers.register('pluginValueAddPlugins', addPlugins);
        PConf.optionsResolvers.register('pluginValueAddValues', addValues);
        PConf.displayResolvers.register('pluginValueAddTitle', addTitle);
        PConf.onChange.register('pluginValueAddPicked', addPicked);
    }
    if (PConf && PConf.blocks) { PConf.blocks.register('pluginValueTextCard', textCard); }
    if (PConf && PConf.actions) { PConf.actions.pluginValueTakeOut = takeOutPicked; }
    if (PConf && PConf.hooks) {
        PConf.hooks.onRender(syncUpdates);
        PConf.hooks.onRender(syncAdd);
        // The text cards' fields, wherever a dialog draws one: their typing writes the slot's text.
        PConf.hooks.onReady(function (ctx) {
            if (typeof document === 'undefined' || !document.addEventListener) { return; }
            valueCards.wireFields(document, function (slotKey, typed) { textTyped(ctx, document, slotKey, typed); });
        });
    }

    var api = { MUNINN_NOTE: MUNINN_NOTE, FIRST_HINT: FIRST_HINT, labelOf: labelOf, pluginOptions: pluginOptions,
        valueOptions: valueOptions, pluginHint: pluginHint, valueHint: valueHint, lastLine: lastLine,
        fromMuninn: fromMuninn, pluginPicked: pluginPicked, labelShown: labelShown, iconOptions: iconOptions,
        lookOptions: lookOptions, iconHint: iconHint, iconPicture: iconPicture, boldHint: boldHint,
        everyOptions: everyOptions, whichShown: whichShown, instanceOptions: instanceOptions,
        instanceHint: instanceHint, onNewKeys: onNewKeys, chipOf: chipOf, cardOf: cardOf, textCard: textCard,
        textTyped: textTyped, takeOutPicked: takeOutPicked, quickSetup: quickSetup, ownPicks: ownPicks,
        syncUpdates: syncUpdates, updatesShown: updatesShown, updatesLabel: updatesLabel, updatesHint: updatesHint,
        updatesPicked: updatesPicked, updatesNoted: updatesNoted, updatesNote: updatesNote, UPDATES_PART: UPDATES_PART,
        addPlugins: addPlugins, addValues: addValues, addTitle: addTitle, addPicked: addPicked, syncAdd: syncAdd,
        ADD_PLUGIN_PART: ADD_PLUGIN_PART, ADD_VALUE_PART: ADD_VALUE_PART, barText: barText, barIcon: barIcon };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.PluginValuePage = api; }
})();
