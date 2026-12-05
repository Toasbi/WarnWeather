// src/pkjs/page/status-bars/plugin-value-page.js — ES5. The Plugin value slots' dialogs on the
// settings page (plugin-value-schema.js), one that each slot opens for itself, naming the slot to
// these resolvers and hooks (args.slotKey): the Look and Icon rows' lists and hints, Bold's hints,
// the Icon row's pictures, the Muninn note, the text card, the Updates rows, Add value's lists
// and each value's screen. A change of the Look fits it and the icon to the slot's values
// (fitSlot). The lists are the plugins the phone lists when the page asks as it opens
// (loadPlugins; the answer joins userData as userData.plugins, plugin-value-list.js listOf), and
// the slots' Edit buttons wait for it. The phone sends each plugin's items with their properties'
// names, and the page makes each value's id (plugin-values.js valueId) and label (valueName: the
// name WarnWeather knows it by, known-values.js, else its property's, labelOf) of them. The values
// read last (userData.pluginValues, in the same answer, by their source's key, checked on the
// phone, which hands each only while a slot shows its source: plugin-value-source.js forPage) are
// judged against each value's source as a bake judges them (plugin-values.js shownFrom); the bars'
// pictures print them through barText. The instances the last read of an item brought
// (userData.pluginInstances, in the answer too, plugin-value-source.js instancesForPage) name its
// entries until the page reads it itself (readItem).
//
// The Pebble app's Preferences plugin offers the user's complications in the Pebble app in
// place of values of its own (its entry's complications, plugin-value-list.js complicationsFor).
// Add value lists it as Complications, first, and its values by their places and what each
// shows ('1 · Temperature (weather)'). One that WarnWeather may not read, or cannot show (a series
// or a picture), stays in the list, greyed out with the reason (whyText), so the places keep the
// numbers the Pebble app gives them.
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
// The icons that turn on and off with a value, and the Icon look that shows one alone, are
// offered only where one of the slot's values is one the phone lists as on or off
// (plugin-value-list.js onOff). A Look picked where none is takes the Text look for the Icon look,
// and an icon that stays the same for one that turns, which would stay off (fitSlot). A card whose
// icon follows its owner (CardOwner iconFollowsOwner: a countdown alert's, whose icon that turns
// is on while the countdown runs and off while it is paused) offers them whatever its values are.
//
// A slot's dialog draws the text card (value-cards.js, cardOf): a row for each of its values
// (plugin-value-slots.js) with what it shows now, and the Slot text field, each value a chip
// among the user's words, with what the watch shows of it.
// Its Updates are a row for each plugin read on a schedule (scheduled; one setting per plugin,
// plugin-value-slots.js EVERY_KEY, shown in page-only rows that every render fills: syncUpdates),
// or a note where all of them tell WarnWeather themselves. Where all of its values are ones
// WarnWeather supports (known-values.js SUPPORTED), its Bold waits under More options (quickSetup).
// The card's Add value opens a list of the plugins (addPlugins: the complications, then the other
// plugins, then the apps with slots of their own; the canvas's AltAdd). A plugin's pick opens Add
// values over the slot's dialog for that plugin (presetsCard, valuesCard; the canvas's
// AltAddValues): its presets where it has some (known-values.js presetsOf), then under More options
// each of its values at each place in its list, each a box to tick, the ones the slot holds ticked.
// Done puts the values ticked into the slot text where the caret was, and takes out the ones
// unticked (addDone). The plugin picked is a page-only setting, each slot's own; the ticks are the
// page's while Add values is open (held). An app's pick turns the slot into the app's own slot and
// opens that slot's dialog in place of this one (ownSlotIn, useOwnSlot).
//
// A tap on a value's row, or on its chip's name, opens the value's screen (screenModel, drawn by
// value-cards.js screenHtml; the canvas's AltValue), a dialog over the slot's for 'slotKey/n':
// for an item of several entries, Select by (List position or Exact item) and a row for each place,
// with the entry there now and what the value shows of it; its Format and Decimals as chips,
// each the reading written that way; and Remove value. As it opens for such an item, the page
// reads the item on the phone over its line (readItem; page/settings/phone-messages.js, where
// the Pebble app gives the page one), and every value of the item shows its reading from that
// read on: in the screen, in the card's rows and in the bars' pictures (readingsOf).
//
// Another setting can hold a text card too (addOwner: a countdown alert's, countdown-page.js),
// kept in its own Plugin value parts and drawn, added to and changed by the same parts, with its
// owner's words, room on the watch, value names and readings, and the card the watch shows in its
// place where it shows another (CardOwner). Its values are all of one item and read from the entry
// its owner picks: its Add value opens Add values for that item at once, with no Plugin row and no
// presets of its own (the owner has its own), each value flat, and its values' screens have no
// places.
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
    var appSlots = node ? require('../../status-bars/domain/app-slots.js') : window.AppSlots;
    var countdownPlugins = node ? require('../../alerts/domain/countdown-plugins.js') : window.CountdownPlugins;
    var valueCards = node ? require('./value-cards.js') : window.ValueCards;
    var valueFormat = node ? require('../../status-bars/domain/value-format.js') : window.ValueFormat;
    var phoneMessages = node ? require('../settings/phone-messages.js') : window.PhoneMessages;
    // What the slot shows while it has no value to show (status-lines.js formatValue).
    var NONE_SHOWN = pluginValues.textFor(null, catalog.CAPS.MID_TEXT_MAX);
    // A complication's screen's foot (footOf): where the complications are set; footOf adds that
    // the slot shows the one at its place, whatever it is set to there.
    var COMPLICATIONS_HINT = 'You set up complications in the Pebble app, in Settings \u203a Plugins \u203a '
        + 'Complications.';
    // A value's screen's foot while its plugin no longer offers it.
    var NOT_OFFERED = 'The plugin no longer offers this value. Until it does again, the slot shows <b>'
        + NONE_SHOWN + '</b>.';
    // The Updates rows' choices (plugin-values.js EVERY_CHOICES, in minutes).
    var EVERY_LABELS = {'15': 'Every 15 minutes', '30': 'Every 30 minutes', '60': 'Every hour', '180': 'Every 3 hours',
        '360': 'Every 6 hours'};
    // The note while one of the slot's values is Muninn's (fromMuninn): the Watch battery slot
    // shows its estimate by itself, ending on the steps every how-to for it ends on
    // (battery-days.js DAYS_STEPS).
    var MUNINN_NOTE = 'The Watch battery slot can show Muninn\'s estimate of the days your watch has left, on its '
        + 'own or next to the percentage. To show it, set any slot to Watch battery, tap Edit, '
        + batteryDays.DAYS_STEPS;
    // The Icon row's choices (plugin-values.js ICON_FORMS), by name.
    var ICON_LABELS = {'switch': 'Switch', wifi: 'Wi-Fi', bluetooth: 'Bluetooth', timer: 'Stopwatch', plug: 'Plug',
        phone: 'Phone', calendar: 'Calendar', tide: 'Tide', pomodoro: 'Pomodoro', flag: 'Flag', plane: 'Plane',
        train: 'Train', ball: 'Football', parcel: 'Parcel', temperature: 'Temperature', dewPoint: 'Dew point', uv: 'UV',
        wind: 'Wind', gust: 'Gust', airQuality: 'Air quality', pollen: 'Pollen', sun: 'Sun', clearNight: 'Moon',
        sunCloud: 'Sun + cloud', moonCloud: 'Moon + cloud', cloud: 'Cloud', fog: 'Fog', haze: 'Haze',
        drizzle: 'Drizzle', rain: 'Rain', sleet: 'Sleet', snow: 'Snow', hail: 'Hail', thunder: 'Thunder', dawn: 'Dawn',
        dusk: 'Dusk', newMoon: 'New moon', waxingCrescent: 'Waxing crescent', firstQuarter: 'First quarter',
        waxingGibbous: 'Waxing gibbous', fullMoon: 'Full moon', waningGibbous: 'Waning gibbous',
        lastQuarter: 'Last quarter', waningCrescent: 'Waning crescent', steps: 'Steps', distance: 'Distance',
        sleep: 'Sleep', heartRate: 'Heart rate'};
    // The Icon row's groups, with their headers' values, each from its first icon up to the next
    // group's (plugin-values.js ICON_FORMS, in its order): first the icons that turn with a value
    // that is on or off (iconsThat), the only ones the Icon look offers, with a note on how they
    // turn on the card (its words: CardWords iconsTurn).
    var ICON_GROUPS = [{label: 'On or off', value: '__hdr_turns', first: 'switch', turns: true},
        {label: 'Phone and home', value: '__hdr_home', first: 'plug'},
        {label: 'Countdowns', value: '__hdr_countdowns', first: 'pomodoro'},
        {label: 'Weather', value: '__hdr_weather', first: 'temperature'},
        {label: 'Sun and moon', value: '__hdr_sky', first: 'dawn'},
        {label: 'Health', value: '__hdr_health', first: 'steps'}];
    // The Icon row's first choice, no icon at all: it turns the Look to Text (iconPicked), so the
    // Icon row never holds it.
    var NO_ICON = '__none';
    // The name of the entry a value holds where neither the plugin nor the value names it: as a
    // row of its own, and inside a sentence or a chip (entryName).
    var HELD_LABEL = 'Your selection';
    var HELD_WORDS = 'your selection';
    // The Look row's choices (plugin-values.js LOOKS, in its order), by name, as the other slots
    // name theirs.
    var LOOK_LABELS = {both: 'Icon + text', text: 'Text', icon: 'Icon'};
    // The Look row's hint while none of the slot's values is on or off, which greys out its Icon.
    var LOOK_NEITHER_HINT = 'The Icon look is available only for values that can be on or off.';
    // The Bold row's hints, by its mode: the row sits in each slot's dialog and sets every slot's
    // (status-thresholds.js KINDS 'pluginValue'), the app slots' too, which take its Bold
    // (status-line-catalog.js boldSharers), so they name them all.
    var BOLD_NAMES = html.andList(['Plugin value'].concat(catalog.boldSharers('pluginValue').map(function (code) {
        return catalog.byCode(code).label;
    })), 'or');
    var BOLD_HINTS = {off: 'Applies to every slot that shows ' + BOLD_NAMES + '.',
        always: 'Every slot that shows ' + BOLD_NAMES + ' shows its text in bold.'};
    // The Icon row's hints for an icon that turns: how it follows a slot's values, and where none
    // of them is on or off; and the note under the icons that turn, how they follow its values.
    var TURNS_HINT = 'The icon turns on and off with the value.';
    var ICONS_TURN = 'These icons turn on and off with the value.';
    var NONE_TURNS_HINT = 'None of the values can be on or off, so the icon always shows as off.';
    // The text card (cardOf): its field's label and the help under it, the name of a value the
    // settings hold that WarnWeather cannot read, and the watch line's words where the slot cuts
    // the text, or where the Icon look prints none.
    var TEXT_LABEL = 'Slot text';
    var TEXT_HELP = 'To insert values from your plugins at the cursor, tap Add value. You can enter your own text '
        + 'around them.';
    var UNKNOWN_VALUE = 'Unknown value';
    var CUT = 'Shortened to fit the slot.';
    var CUT_COUNTDOWN = 'Shortened to fit the slot. Countdowns always stay whole.';
    var ICON_ALONE = 'On the watch: icon only.';
    var ICON_WAITS = 'On the watch: <b>' + NONE_SHOWN + '</b> next to the icon until WarnWeather reads a value.';
    // A place in an item's list as a chip names it (ordinal): 1st, 2nd, 3rd, then 4th to 16th.
    var ORDINAL_ENDS = ['st', 'nd', 'rd'];
    // The page-only rows of a slot's Updates, one for each plugin the slot reads on a schedule
    // ('statusTopMidPluginValueUpdates1'; plugin-value-schema.js writes the same part).
    var UPDATES_PART = 'PluginValueUpdates';
    // Add value's page-only list of plugins, each slot's own ('statusTopMidPluginValueAddPlugin';
    // plugin-value-schema.js writes the same part), which Add values' Plugin row shows.
    var ADD_PLUGIN_PART = 'PluginValueAddPlugin';
    // Add values (plugin-value-schema.js addSection), a dialog over the slot's for
    // 'pluginValueAdd:<slot>': its sheet id, the actions its taps run (value-cards.js TicksModel
    // act), and the lines under its presets and its values.
    var ADD = 'pluginValueAdd';
    var ADD_ACTS = { tick: 'pluginValueAddTick', fold: 'pluginValueAddFold', pickBy: 'pluginValueAddPickBy',
        read: 'pluginValueAddRead', format: 'pluginValueAddFormat', decimals: 'pluginValueAddDecimals' };
    var PRESETS_FOOT = 'To insert a preset at the cursor, select it and tap Done. Presets that are already in the '
        + 'slot text are selected. To remove one, deselect it and tap Done.';
    var VALUES_FOOT = 'Select the values to show. For some values, you can also select a format. When you tap Done, '
        + 'WarnWeather inserts the new values at the cursor and removes the ones you deselected.';
    // The plugin list's groups after the complications, with their headers' values, and the lines
    // under a name (the canvas's AltAdd): what Complications are, a plugin or a value the slot
    // shows, what each of the Pebble app's own plugins the list may hold offers (by its uuid,
    // plugin-values.js isBuiltIn), and an app's slot of its own (ownSlotIn: OWN_SLOT, and AND_COUNTDOWN
    // where the app's plugin is also a countdown's).
    var PLUGINS_GROUP = {label: 'Plugins', value: '__hdr_plugins'};
    var OWN_GROUP = {label: 'With slots of their own', value: '__hdr_own'};
    var COMPLICATIONS_DESC = 'The ones you set in the Pebble app';
    var SHOWN_DESC = 'Already in this slot';
    var BUILT_IN_DESCS = {'00000000-0000-0000-0001-000000000003': 'What\'s playing on your phone',
        '00000000-0000-0000-0001-000000000005': 'The notifications on your phone, newest first',
        '00000000-0000-0000-0001-000000000006': 'Your watch\'s own settings'};
    var OWN_SLOT = ' slot';
    var AND_COUNTDOWN = ', and a countdown';
    // An app's value in the list, before its plugin's uuid: its pick leads to the app's slot, never
    // to Add values (addPluginPicked).
    var OWN_PICK = 'slot:';
    // Why Add value is greyed out, the first of the help's lines (emptyWhy): while the page asks
    // the phone for the plugins, where its ask got no answer (loadPlugins), where the Pebble app
    // gives the page no line to ask over (before 2.0.0), and where the phone lists none.
    var LOADING_PLUGINS = 'Loading your plugins\u2026';
    var NO_LIST = 'WarnWeather couldn\'t load your plugins. To try again, close the settings and open them again.';
    var NO_LINE = 'This version of the Pebble app can\'t list your plugins here. To add values, update the Pebble app '
        + 'to version 2.0.0 or later.';
    var NO_PLUGINS = 'No app on your phone offers a value that this slot can show.';
    // The name of a Plugin value slot's Edit button while it waits for them (pluginsLoading).
    var EDIT_WAITS = 'Edit, loading your plugins';
    var FULL_VALUES = 'A slot can show up to 4 values. To add another, remove one.';
    var FULL_TEXT = 'The slot text has no room for another value. To add one, shorten the text.';
    // Where the slot's values would cost the settings more than they may (plugin-value-slots.js
    // fitValues): a box to tick, and on a value's screen an exact item greyed out.
    var FULL_ROOM = 'There isn\'t enough space left in this slot. To make space, remove a value.';
    var ROOM_FOOT = 'Some options are unavailable because there isn\'t enough space left in this slot. To make '
        + 'space, remove another value.';
    // A value's screen (screenModel; plugin-value-schema.js valueSection), the canvas's AltValue:
    // its sheet id, the actions its taps run (value-cards.js ScreenModel act), the kicker over its
    // title and Add values', and the Preferences plugin's name there, as the plugin list calls it.
    var SCREEN = 'pluginValueValue';
    var SCREEN_ACTS = { pickBy: 'pluginValuePickBy', read: 'pluginValueReadAgain', place: 'pluginValuePlace',
        format: 'pluginValueFormat', decimals: 'pluginValueDecimals' };
    var SLOT_KICKER = 'Plugin value slot';
    var SCREEN_KICKER = SLOT_KICKER + ' \u00b7 ';
    var COMPLICATIONS_NAME = 'Complications';
    // Its Format hints, by the reading's shape (value-format.js shapeOf; 'unit' for a number with
    // one), each ending on the short number where the shape has one, and its Decimals hint in the
    // short form, which As sent has no digits for.
    var SHORT_HINT = 'Values of 1,000 or more can show as short numbers, for example 1.2k.';
    var FORMAT_HINTS = { percent: 'Show the value with or without the % sign.',
        currency: 'Show the value with or without the currency. ' + SHORT_HINT,
        unit: 'Show the value with or without the unit. ' + SHORT_HINT,
        number: SHORT_HINT };
    var SHORT_DECIMALS_HINT = 'The number of decimal places in the short number.';
    // The lines under it: the calendar's events, a time's Time until (the watch counts it,
    // time_until.h), and a value the settings hold that WarnWeather cannot read.
    var EVENTS_FOOT = 'Events are in time order, so Next event is always the soonest one.';
    var TIME_FOOT = 'Time until shows how long until a time or date. Your watch counts down every minute: '
        + '<b>2d</b>, <b>1h20\'</b>, <b>25\'</b>, <b>now</b>, and then <b>done</b> until the plugin sends the next '
        + 'time. For a date, it shows <b>today</b>, <b>tomorrow</b>, or <b>3d</b>.';
    var UNKNOWN_FOOT = 'WarnWeather can\'t read this value. To remove it, tap Remove value, or delete it from the '
        + 'slot text.';
    // What its read line says after a read of the plugin that failed, with the plugin's name for
    // PLUGIN (readLine), by the phone side's code (plugin-value-page-read.js); READ_SILENT for any
    // other.
    var PLUGIN = '{plugin}';
    var READ_FAILED = { PERMISSION_DENIED: 'WarnWeather doesn\'t have permission to read ' + PLUGIN + '. If your '
        + 'phone asks for permission, allow it, and then tap Refresh.',
        PLUGIN_UNAVAILABLE: PLUGIN + ' isn\'t available on your phone right now. Check that its app is '
            + 'installed, and then tap Refresh.',
        NOT_LISTED: PLUGIN + ' doesn\'t offer this value right now.' };
    var READ_SILENT = PLUGIN + ' didn\'t respond. Wait a moment, and then tap Refresh.';
    // Why an owner's Add value is greyed out where the phone lists no plugin with the item its
    // values are of (cardOf).
    var MISSING = 'WarnWeather can\'t find ' + PLUGIN + ' on your phone. To add values, install or update it, '
        + 'and then open the settings again.';

    /**
     * The words of a text card: its label and help, why Add value or a box to tick is greyed out
     * (the card holds 4 values, its text has no room for another, its values cost the settings
     * more than they may), the line under a box whose value the card holds, and how an icon that
     * turns follows what the card shows: the Icon row's hint (turns) and the note under the icons
     * that turn in its list (iconsTurn).
     * @typedef {Object} CardWords
     * @property {string} label @property {string} help HTML. @property {string} fullValues
     * @property {string} fullText @property {string} fullRoom @property {string} shown
     * @property {string} turns @property {string} iconsTurn
     */

    /** A slot's (CardWords). */
    var SLOT_WORDS = { label: TEXT_LABEL, help: TEXT_HELP, fullValues: FULL_VALUES, fullText: FULL_TEXT,
        fullRoom: FULL_ROOM, shown: SHOWN_DESC, turns: TURNS_HINT, iconsTurn: ICONS_TURN };

    /**
     * A text card that hangs off another setting than a slot's (addOwner): its values, its text,
     * its Look and its icon are kept in that setting's Plugin value parts (status-line-catalog.js
     * pluginValueKeys), and the page draws it, adds to it and changes its values as it does a
     * slot's, with the owner's words and limits. Its values are all of one item, each read from
     * the entry the owner picks, so they have no place in the item's list.
     * @typedef {Object} CardOwner
     * @property {CardWords} words Its words.
     * @property {function(Object, string): number} capOf The bytes the watch fits its text to
     *   (the settings, the card's key).
     * @property {function(Object, string): {plugin: string, category: string, item: string, name: string}}
     *   itemOf The item its values are of: its plugin's uuid in lower case, its category and item,
     *   and the plugin's name where the phone lists none.
     * @property {function(Object, string, Object, string): string} nameOf A value's name on the
     *   card (the settings, the card's key, the value, its name as a slot's card gives it).
     * @property {function(Object, string, Object): string} footOf A value's screen's foot, HTML
     *   (the settings, the card's key, the value).
     * @property {function(Object, string, Object, number): CardShown} shownOf What the card shows
     *   now (the settings, the card's key, the card or one like it, now in epoch ms).
     * @property {boolean} [iconFollowsOwner] Whether an icon that turns follows the owner, not the
     *   card's values (a countdown's: on while it runs, off while it is paused), so the card offers
     *   every Look and icon whatever its values are (staysOff).
     */

    /**
     * What a text card shows now: the reading each of its values shows (null for none), and what
     * the watch shows in its place, which the card's watch line bakes: the card with them, or for
     * an owner's card another card the watch shows in its place, with its readings.
     * @typedef {Object} CardShown
     * @property {Array<?Object>} readings
     * @property {{slot: Object, readings: Array<?Object>}} drawn
     */

    // The owners of the text cards that are not a slot's, by their settings keys (addOwner).
    var owners = {};

    /**
     * Hang a text card off a setting that is not a slot's (CardOwner).
     * @param {string} key The setting. @param {CardOwner} owner What the card says and holds.
     * @returns {void}
     */
    function addOwner(key, owner) {
        owners[key] = owner;
    }

    /**
     * @param {*} key A text card's key.
     * @returns {?CardOwner} Its owner; null for a slot's card, or none.
     */
    function ownerOf(key) {
        return typeof key === 'string' && Object.prototype.hasOwnProperty.call(owners, key) ? owners[key] : null;
    }

    /**
     * @param {*} key A settings key.
     * @returns {boolean} Whether a text card hangs off it: a slot's, or an owner's (addOwner).
     */
    function holdsCard(key) {
        return catalog.everySlotKey().indexOf(key) !== -1 || ownerOf(key) !== null;
    }

    /**
     * @param {string} key A text card's key.
     * @returns {CardWords} Its words: its owner's, else a slot's.
     */
    function wordsFor(key) {
        var owner = ownerOf(key);
        return owner ? owner.words : SLOT_WORDS;
    }

    /**
     * @returns {Object} The page's userData (INJECTED_USERDATA), read at call time.
     */
    function userData() {
        return (typeof INJECTED_USERDATA !== 'undefined' && INJECTED_USERDATA) || {};
    }

    /**
     * @returns {Array<Object>} The plugins the phone listed when the page asked (loadPlugins;
     *   plugin-value-list.js listOf); [] for none, or until they are in.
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
        var text = wordsIn(name);
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    /**
     * @param {string} name A name ('room_lights', 'uv_index').
     * @returns {string} Its words in lower case, as a sentence has them ('room lights'): a word in
     *   capitals stays as it is, and so does an acronym ('UV index').
     */
    function wordsIn(name) {
        return pluginValues.wordsOf(name).map(function (w) {
            return (w.length > 1 && w === w.toUpperCase()) || ACRONYMS.indexOf(w.toLowerCase()) !== -1
                ? w.toUpperCase() : w.toLowerCase();
        }).join(' ');
    }

    /**
     * @param {string} noun A noun in the singular, as wordsIn writes it ('stock', 'battery').
     * @returns {string} Its plural ('stocks', 'batteries', 'switches'); one that ends in s is
     *   taken as plural already ('room lights').
     */
    function pluralOf(noun) {
        if (/s$/.test(noun)) { return noun; }
        if (/[^aeiou]y$/i.test(noun)) { return noun.slice(0, -1) + 'ies'; }
        return noun + (/(x|z|ch|sh)$/i.test(noun) ? 'es' : 's');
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
     * @returns {string} The reason Add value greys it out with.
     */
    function whyText(why) {
        if (why === pluginValues.ANOTHER_APPS) { return 'Requires a permission from another app'; }
        if (why === 'Internet') { return 'Requires internet access that WarnWeather doesn\'t have'; }
        if (why === pluginValues.UNPRINTABLE) { return 'WarnWeather can\'t show this type of value'; }
        return why ? 'Requires the ' + labelOf(why) + ' permission, which WarnWeather doesn\'t request'
            : 'WarnWeather can\'t read this complication';
    }

    /**
     * The user's complications as Add value lists them, as the phone listed them under the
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
     * The values a listed plugin offers: each property of each of its items, in the plugin's order,
     * named (valueName), whether it is on or off (the item's onOff bit for it), and, for one
     * WarnWeather supports, the Look and the icon a slot starts on for it (known-values.js startOf;
     * null for any other). The Preferences plugin's are the user's complications
     * (complicationValues), in their places' order.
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
        return out;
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
     * A group of a row's list: its header, greyed out, with the group's note where it has one (a
     * grid of pictures draws it under the group's tiles), then its options, each marked as under
     * it and the last as its end.
     * @param {{label: string, value: string, desc: ?string}} group The group: its header's label
     *   and value, and its note.
     * @param {Array<Array>} options Its options, [label, value, meta?].
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function underHeader(group, options) {
        var header = {disabled: true, groupHeader: true};
        if (group.desc) { header.desc = group.desc; }
        return [[group.label, group.value, header]].concat(options.map(function (o, i) {
            return [o[0], o[1], Object.assign({groupChild: true, groupEnd: i === options.length - 1}, o[2])];
        }));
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
     * @param {Array<{name: string}>} instances Instances (instancesOf).
     * @returns {string[]} The name a value's screen lists each by: its own, numbered in the plugin's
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
     * How long ago an instant was, as the Weather tab says it ('just now', '5 min ago',
     * '20 Sep 14:32'; weather-tab-readouts.js agoText), here and in a countdown's read line
     * (countdown-page.js). Bound at call time: in the page that file loads after this one.
     * @param {number} atMs The instant. @param {number} nowMs Now.
     * @returns {string}
     */
    function agoText(atMs, nowMs) {
        var readouts = node ? require('../weather/weather-tab/weather-tab-readouts.js') : window.WeatherTabReadouts;
        return readouts.agoText(atMs, nowMs);
    }

    /**
     * Whether one of a slot's values is Muninn's (battery-days.js isMuninn), whose estimate the
     * Watch battery slot shows by itself. The dialog then says so in a note (MUNINN_NOTE).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function fromMuninn(S, env, args) {
        return pluginSlots.slotOf(S, args.slotKey).values.some(function (value) {
            return Boolean(value) && batteryDays.isMuninn(pluginOf(pluginSlots.pluginOf(value)));
        });
    }

    /**
     * @param {Object} S Settings.
     * @param {string} slotKey A slot's settings key.
     * @returns {boolean} Whether an icon that turns would stay off in the slot: the phone lists each
     *   of its values as neither on nor off (valuesOf), one at least.
     */
    function slotNeither(S, slotKey) {
        var listedValues = pluginSlots.slotOf(S, slotKey).values.map(listedValueOf).filter(Boolean);
        return listedValues.length > 0 && !listedValues.some(function (value) { return value.onOff; });
    }

    /**
     * @param {string} slotKey A text card's key.
     * @returns {boolean} Whether an icon that turns on the card follows its owner, not its values
     *   (CardOwner iconFollowsOwner: a countdown's card).
     */
    function followsOwner(slotKey) {
        var owner = ownerOf(slotKey);
        return Boolean(owner && owner.iconFollowsOwner);
    }

    /**
     * @param {Object} S Settings.
     * @param {string} slotKey A text card's key.
     * @returns {boolean} Whether an icon that turns would stay off on the card: its values are
     *   neither on nor off (slotNeither), and its icon doesn't follow its owner (followsOwner: a
     *   countdown's turns with the countdown, on while it runs, off while it is paused:
     *   countdown-entries.js).
     */
    function staysOff(S, slotKey) {
        return !followsOwner(slotKey) && slotNeither(S, slotKey);
    }

    /**
     * Fit a card's Look and icon where an icon that turns would stay off (staysOff: a value the
     * phone lists as neither on nor off): the Icon look goes back to Text, and Icon + text takes the
     * first icon that stays the same for one that turns. On a slot, the Icon look's other rule, an
     * icon that turns, needs no move here: its Icon row offers no other (iconOptions), so the engine
     * moves the row onto its default, the Switch (engine.js snapShownOptions).
     * @param {Object} S Settings (mutated).
     * @param {string} slotKey The card's settings key.
     * @returns {void}
     */
    function fitSlot(S, slotKey) {
        var slot = pluginSlots.slotOf(S, slotKey);
        var keys = catalog.pluginValueKeys(slotKey);
        if (!pluginValues.drawsIcon(slot) || !staysOff(S, slotKey)) { return; }
        if (!pluginValues.printsText(slot)) {
            S[keys.look] = pluginValues.LOOK_DEFAULT;
        } else if (pluginValues.turns(pluginValues.iconName(slot))) {
            S[keys.icon] = pluginValues.iconsThat(false)[0];
        }
    }

    /**
     * @param {?Object} value A value as Add value lists it (valuesOf), or null for none.
     * @returns {{look: string, icon: string}} The Look and the icon a slot starts on for it: the
     *   ones WarnWeather picks for a value it supports (known-values.js startOf), else where any
     *   slot starts (plugin-values.js LOOK_DEFAULT, ICON_DEFAULT).
     */
    function startOf(value) {
        var start = value && value.start;
        return { look: pluginValues.lookOf(start), icon: pluginValues.iconName(start) };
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
     * Whether an icon that turns would stay off on the card a dialog holds (staysOff: a value the
     * phone lists as neither on nor off, on a card whose icon doesn't follow its owner). When
     * resolver 'pluginValueNeither': the Look row greys out its Icon for it.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function neitherPicked(S, env, args) {
        return staysOff(S, args.slotKey);
    }

    /**
     * The Look row's list (plugin-values.js LOOKS).
     * @returns {Array<Array>} [label, value] options.
     */
    function lookOptions() {
        return pluginValues.LOOKS.map(function (look) { return [LOOK_LABELS[look], look]; });
    }

    /**
     * The Look row's hint: why its Icon is greyed out, for a value that is neither on nor off
     * (neitherPicked). Else none.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {?string} HTML (plain text), or null for none.
     */
    function lookHint(S, env, args) {
        return neitherPicked(S, env, args) ? LOOK_NEITHER_HINT : null;
    }

    /**
     * The Icon row's list, a grid of pictures: None, then the icons in their groups (ICON_GROUPS).
     * The icons that turn come first, with the card's note on how they turn (CardWords iconsTurn),
     * offered only where they wouldn't stay off (greyed out where they would, staysOff, but the
     * one the slot holds). A slot's Icon look leaves out the rest, which alone would show nothing
     * of the value; a card whose icon follows its owner offers them all there (followsOwner: a
     * countdown's icon alone shows while the countdown does).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function iconOptions(S, env, args) {
        var slot = pluginSlots.slotOf(S, args.slotKey);
        var neither = staysOff(S, args.slotKey);
        var held = pluginValues.iconName(slot);
        var names = Object.keys(pluginValues.ICON_FORMS);
        var turns = wordsFor(args.slotKey).iconsTurn;
        var out = [['None', NO_ICON]];
        var groups = pluginValues.printsText(slot) || followsOwner(args.slotKey) ? ICON_GROUPS
            : ICON_GROUPS.slice(0, 1);
        groups.forEach(function (group, i) {
            var next = ICON_GROUPS[i + 1];
            var members = names.slice(names.indexOf(group.first), next ? names.indexOf(next.first) : names.length);
            var header = group.turns ? {label: group.label, value: group.value, desc: turns} : group;
            out = out.concat(underHeader(header, members.map(function (name) {
                return [ICON_LABELS[name], name, neither && name !== held && pluginValues.turns(name) ? {disabled: true} : null];
            })));
        });
        return out;
    }

    /**
     * onChange of the Icon row: None turns the slot's Look to Text, which draws no icon, and keeps
     * the icon it held for a Look that draws one again.
     * @param {Object} S Settings (mutated).
     * @param {*} oldV The icon before. @param {string} newV The choice now.
     * @param {Object} env Platform env.
     * @param {string} key The row's key.
     * @param {{slotKey: string}} args The row's slot (its onChangeArgs).
     * @returns {void}
     */
    function iconPicked(S, oldV, newV, env, key, args) {
        if (newV !== NO_ICON) { return; }
        S[key] = oldV;
        S[catalog.pluginValueKeys(args.slotKey).look] = 'text';
    }

    /**
     * The Icon row's hint, for an icon that turns: how it follows what the card shows (its words),
     * or that it stays off for a value that is neither on nor off (staysOff). Else none.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {?string} HTML (plain text), or null for none.
     */
    function iconHint(S, env, args) {
        var slot = pluginSlots.slotOf(S, args.slotKey);
        if (!pluginValues.turns(pluginValues.iconName(slot))) { return null; }
        if (!staysOff(S, args.slotKey)) { return wordsFor(args.slotKey).turns; }
        return slot.values.length > 1 ? NONE_TURNS_HINT
            : 'This value can\'t be on or off, so the icon always shows as off.';
    }

    /**
     * An Icon option's picture (picture resolver 'pluginValueIconPicture'): the outline of the
     * icon, as it is while the value is on; a dash for None, none for a group's header.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{value: string}} args The option.
     * @returns {string} HTML.
     */
    function iconPicture(S, env, args) {
        if (args.value === NO_ICON) { return '—'; }
        var forms = pluginValues.formsOf(args.value);
        return forms.length ? slotIcons.outlineOfIcon(forms[0]) : '';
    }

    /**
     * What a slot that holds values (a Plugin value slot, an app slot) sends the watch now, as the
     * bake writes it (plugin-value-text.js bakeSlot): what it draws (app-slots.js slotOf, drawnOf)
     * of the reading of the value read last that each of its values shows now (plugin-values.js
     * shownFrom).
     * @param {Object} S Settings.
     * @param {number} cap The slot's byte cap.
     * @param {string} slotKey The slot's settings key.
     * @param {number} now Now, in epoch milliseconds.
     * @returns {{text: string, icon: number}} Its text, with its time marks, and its icon id.
     */
    function bakedNow(S, cap, slotKey, now) {
        var drawn = drawnNow(S, appSlots.slotOf(S, slotKey), now);
        return pluginText.bakeSlot(drawn.slot, drawn.readings, cap, S, now);
    }

    /**
     * What a slot that holds values draws now (app-slots.js drawnOf), of the reading each of its
     * values shows now (readingsOf); for an app slot that reads its item's whole list, of that list
     * (listReading).
     * @param {Object} S Settings.
     * @param {Object} slot The slot (app-slots.js slotOf).
     * @param {number} now Now, in epoch milliseconds.
     * @returns {{slot: Object, readings: Array<?Object>}}
     */
    function drawnNow(S, slot, now) {
        var reads = appSlots.readsOf(S, '', slot);
        var list = reads.length === 1 && reads[0].source && reads[0].source.list ? reads[0].source : null;
        return appSlots.drawnOf(slot, list ? [listReading(list, now)] : readingsOf(S, slot, now), S, now);
    }

    /**
     * The reading of a source that reads its item's whole list (plugin-values.js sourceOf list: the
     * Next event's): its entries as the phone keeps them (plugin-value-reads.js keptList), from the
     * page's read of its item where there is one (pageRead), else the value read last of the source
     * (userData.pluginValues) while it shows (plugin-values.js shownFrom).
     * @param {Object} source The source.
     * @param {number} now Now, in epoch milliseconds.
     * @returns {?Object} The reading, with its list; null for none.
     */
    function listReading(source, now) {
        var read = pageRead(source);
        if (read && read.instances) {
            return { list: read.instances.slice(0, pluginValues.LIST_MOST).map(function (one) {
                return { id: one.id, values: one.values };
            }) };
        }
        return pluginValues.shownFrom(ownValue(userData().pluginValues, source.key), source, undefined, now);
    }

    // The page's own reads of a plugin's item (readItem), by the item's key (plugin-values.js
    // itemKeyOf), for the userData they came beside: a value's screen reads its item over the
    // phone line as it opens, so its places show what each entry holds now, and every value of the
    // item shows its reading from that read on (readingsOf). Each is {reading: true} while it is
    // asked, then {at, instances} (plugin-value-page-read.js) or {error: code}.
    var reads = { ud: null, items: {} };
    // Draws the page again (the ready context's render), for an answer that comes later
    // (drawAgain).
    var redraw = null;
    // Whether an answer that came while the user typed in a field owes the page a render
    // (drawAgain): the next render pays it, else the field's leaving (wireOwed).
    var owed = false;
    // How long the page waits, once a field is left, for the tap that left it, before it draws the
    // render it owes (wireOwed).
    var LEFT_WAIT_MS = 500;
    // The page's ask for the plugins as it opens (loadPlugins), for the userData it came beside:
    // 'idle' until it asks, 'asking' while the answer is on its way, 'done' once the answer is in
    // userData, 'failed' where none came.
    var listLoad = { ud: null, state: 'idle' };
    // Add values' ticks while it is open (heldFor; addPluginPicked starts them anew as a plugin is
    // picked): the slot and the plugin they are for, the numbers of the slot's values unticked, the
    // values ticked to add (plugin-value-slots.js SlotValue, in the order they were ticked), Select by
    // (exact: by the exact item), the places folded open or shut (by their folds' keys), and the
    // caret Add value was pressed with (value-cards.js takeCaret; null for none).
    var held = heldAnew(null, null, null, null);

    /**
     * @param {?Object} el The element with the focus (document.activeElement).
     * @returns {boolean} Whether the user types in it: a text field, a search box or a text card's
     *   field, whose caret and keyboard a render would take away.
     */
    function typesIn(el) {
        var type = el && el.tagName === 'INPUT' ? String(el.type || 'text').toLowerCase() : '';
        return Boolean(el) && (el.isContentEditable === true || el.tagName === 'TEXTAREA'
            || /^(text|search|number|email|url|tel|password)$/.test(type));
    }

    /**
     * Draw the page again for an answer that came later (loadPlugins, readItem), unless the user
     * types in a field (typesIn): a render would take it, its caret and the phone's keyboard away.
     * Then the page owes the render (owed): the next render pays it, else the field's leaving
     * (wireOwed).
     * @returns {void}
     */
    function drawAgain() {
        if (!redraw) { return; }
        if (typeof document !== 'undefined' && typesIn(document.activeElement)) {
            owed = true;
            return;
        }
        redraw();
    }

    /**
     * Draw the render the page owes (drawAgain) once the user leaves the field: after the tap that
     * left it has landed (its click, else LEFT_WAIT_MS on), as a render under the tap would swallow
     * it, and only where the focus went to no other field.
     * @param {Object} doc The document.
     * @returns {void}
     */
    function wireOwed(doc) {
        var timer = null;
        /** @returns {void} The render owed, where no field holds the focus now. */
        function pay() {
            if (timer !== null) { clearTimeout(timer); }
            timer = null;
            if (owed && redraw && !typesIn(doc.activeElement)) {
                owed = false;
                redraw();
            }
        }
        doc.addEventListener('focusout', function () {
            if (owed && timer === null) { timer = setTimeout(pay, LEFT_WAIT_MS); }
        }, true);
        doc.addEventListener('click', function () {
            if (timer !== null) { setTimeout(pay, 0); }
        }, true);
    }

    /** @returns {Object<string, Object>} The page's reads (reads), for the userData now. */
    function pageReads() {
        if (reads.ud !== userData()) { reads = { ud: userData(), items: {} }; }
        return reads.items;
    }

    /** @returns {string} Where the page's ask for the plugins is (listLoad), for the userData now. */
    function listState() {
        if (listLoad.ud !== userData()) { listLoad = { ud: userData(), state: 'idle' }; }
        return listLoad.state;
    }

    /**
     * @param {*} map Part of an answer. @returns {Object} It where it is an object, else {} (none).
     */
    function mapIn(map) {
        return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
    }

    /**
     * Ask the phone for the plugins as the page opens, over its line (page-messages.js pluginList,
     * plugin-value-page-list.js), where the status lists offer the Plugin value slot and the URL
     * brought none: the phone puts none there (a preview's or a test's userData may). The answer
     * is the plugins the dialogs list (userData.plugins), the values read last (pluginValues), the
     * entries the reads brought (pluginInstances), the countdowns' last readings by kind
     * (countdownValues, which a countdown's owner reads: CardOwner shownOf) and which of them wait
     * for the Pebble app's OK (countdownWaits, countdown-page.js askRead): it joins the page's
     * userData, beside what the URL brought, and the page draws again. Meanwhile the Plugin value
     * slots' Edit buttons wait (pluginsLoading). At every render (PConf.hooks.onRender), so a line
     * the Pebble app hands over after the page's scripts ran is asked as soon as it is there; once
     * a page life.
     * @param {{S: Object, env: Object}} ctx The render.
     * @returns {void}
     */
    function loadPlugins(ctx) {
        var ud = typeof INJECTED_USERDATA !== 'undefined' ? INJECTED_USERDATA : null;
        var line = phoneMessages.shared();
        var load;
        if (!ud || listState() !== 'idle' || Array.isArray(ud.plugins) || !line.available()
            || !catalog.itemAvailable(catalog.byCode('pluginValue'), ctx.S, ctx.env)) { return; }
        load = listLoad;
        load.state = 'asking';
        line.ask({ type: 'pluginList' }, function (answer) {
            if (listLoad !== load) { return; }
            load.state = Array.isArray(answer.plugins) ? 'done' : 'failed';
            if (load.state === 'done') {
                ud.plugins = answer.plugins;
                ud.pluginValues = mapIn(answer.values);
                ud.pluginInstances = mapIn(answer.instances);
                ud.countdownValues = mapIn(answer.countdowns);
                ud.countdownWaits = mapIn(answer.countdownWaits);
            }
            drawAgain();
        });
    }

    /**
     * @returns {boolean} Whether the page is asking the phone for the plugins (loadPlugins): the
     *   Plugin value slots' Edit buttons wait meanwhile (blocks.js thresholdPenState).
     */
    function pluginsLoading() {
        return listState() === 'asking';
    }

    /**
     * @returns {string} Why the dialog lists no plugin (cardOf: Add value greyed out): the phone
     *   lists none, the page's ask got no answer, the page is asking (or about to), or it has no
     *   line to ask over.
     */
    function emptyWhy() {
        if (Array.isArray(userData().plugins)) { return NO_PLUGINS; }
        if (listState() === 'failed') { return NO_LIST; }
        return phoneMessages.shared().available() ? LOADING_PLUGINS : NO_LINE;
    }

    /**
     * @param {*} map An object, or anything else. @param {string} key A key.
     * @returns {*} Its own value under the key, null for none.
     */
    function ownValue(map, key) {
        return map && typeof map === 'object' && Object.prototype.hasOwnProperty.call(map, key) && map[key] != null
            ? map[key] : null;
    }

    /**
     * @param {?Object} source A source (plugin-values.js sourceOf), or null.
     * @returns {?Object} The page's read of its item (reads), or null: none yet, or a
     *   complication's, which the page never reads.
     */
    function pageRead(source) {
        return source && source.complication === null ? ownValue(pageReads(), pluginValues.itemKeyOf(source)) : null;
    }

    /**
     * @param {*} one An instance as the phone side's answer brings it.
     * @returns {{id: ?string, name: string, values: Object}} It, each part of the form the page reads.
     */
    function instanceIn(one) {
        var it = one && typeof one === 'object' ? one : {};
        return { id: typeof it.id === 'string' ? it.id : null, name: typeof it.name === 'string' ? it.name : '',
            values: it.values && typeof it.values === 'object' ? it.values : {} };
    }

    /**
     * Read a plugin's item now, over the phone line (page/settings/phone-messages.js; the phone
     * side's pluginRead, plugin-value-page-read.js): its first instances (MAX_POSITION; of an item
     * an app slot reads whole, the Calendar's events, its first LIST_MOST: app-slots.js
     * readsWhole), each with every value the dialog lists of it. Only where the page has a line, and
     * not while the item is asked already. The answer draws the page again (drawAgain), unless it
     * comes while it is asked.
     * @param {Object} source A source of the item (plugin-values.js sourceOf), not a complication's.
     * @returns {void}
     */
    function readItem(source) {
        var line = phoneMessages.shared();
        var items = pageReads();
        var key = pluginValues.itemKeyOf(source);
        var asking = true;
        var read = ownValue(items, key);
        var most = appSlots.readsWhole(source.plugin, source.category, source.item) ? pluginValues.LIST_MOST
            : pluginValues.MAX_POSITION;
        if (!line.available() || (read && read.reading)) { return; }
        items[key] = { reading: true };
        line.ask({ type: 'pluginRead', plugin: source.plugin, category: source.category, item: source.item },
            function (answer) {
                items[key] = Array.isArray(answer.instances)
                    ? { at: typeof answer.at === 'number' ? answer.at : Date.now(),
                        instances: answer.instances.slice(0, most).map(instanceIn) }
                    : { error: typeof answer.error === 'string' ? answer.error : 'NO_ANSWER' };
                if (!asking) { drawAgain(); }
            });
        asking = false;
    }

    /**
     * @param {Object} source A source that picks one of its item's entries (plugin-values.js sourceOf).
     * @returns {?Array<{id: ?string, name: string, reading: ?Object}>} The item's first entries
     *   (MAX_POSITION) in the plugin's order, each with the source's value: from the page's read of
     *   the item (pageRead), else by their names alone, as the item's last read brought them
     *   (instancesOf); null where neither has any.
     */
    function entriesOf(source) {
        var read = pageRead(source);
        var named = read && read.instances ? read.instances : instancesOf(source);
        return named ? named.slice(0, pluginValues.MAX_POSITION).map(function (one) {
            return { id: one.id, name: one.name, reading: ownValue(one.values, source.property) };
        }) : null;
    }

    /**
     * @param {?Array<{reading: ?Object}>} entries An item's entries (entriesOf), or null.
     * @param {number} position A place in its list, 1 up.
     * @returns {?Object} The entry a value at that place reads, as the phone reads it
     *   (plugin-reader.js instanceFor): the one at the place, but at the first, the first entry that
     *   brings the value, else the first (a weather station lists its outdoor module first, and only
     *   its indoor one measures CO₂); null for none.
     */
    function entryAt(entries, position) {
        if (!entries) { return null; }
        if (position === 1) {
            return entries.filter(function (one) { return Boolean(one && one.reading); })[0] || entries[0] || null;
        }
        return entries[position - 1] || null;
    }

    /**
     * @param {Object} source A source (plugin-values.js sourceOf).
     * @param {?Array<{id: ?string}>} entries Its item's entries (entriesOf).
     * @returns {?Object} The one it takes now: its instance's, else the one at its list position
     *   (entryAt); null for none.
     */
    function takenEntry(source, entries) {
        if (!entries) { return null; }
        if (source.instance) { return entries.filter(function (one) { return one.id === source.instance; })[0] || null; }
        return entryAt(entries, source.position);
    }

    /**
     * @param {Object} S Settings. @param {string} key A text card's key.
     * @returns {Object} The card (plugin-value-slots.js slotOf), with its key, by which its
     *   values' readings know an owner's card (readingOf).
     */
    function cardSlot(S, key) {
        return Object.assign(pluginSlots.slotOf(S, key), { key: key });
    }

    /**
     * @param {Object} S Settings.
     * @param {Object} slot A slot (plugin-value-slots.js slotOf), or an owner's card (cardSlot).
     * @param {?Object} value A value of it, or one to add to it (plugin-value-slots.js SlotValue).
     * @param {number} now Now, in epoch milliseconds.
     * @returns {?Object} The reading it shows now: of the entry it takes in the page's read of its
     *   item where there is one (pageRead, takenEntry), else of the value read last of its source
     *   (userData.pluginValues) while it shows (plugin-values.js shownFrom); null for none. An
     *   owner's value reads the entry its owner picks, not one at a place in the list: its owner
     *   says its reading, as the card's with that value alone shows it (CardOwner shownOf).
     */
    function readingOf(S, slot, value, now) {
        var owner = ownerOf(slot.key);
        var source;
        var read;
        var entry;
        if (owner) { return owner.shownOf(S, slot.key, Object.assign({}, slot, { values: [value] }), now).readings[0]; }
        source = pluginSlots.sourceOfValue(value);
        read = pageRead(source);
        if (read && read.instances) {
            entry = takenEntry(source, entriesOf(source));
            return entry ? entry.reading : null;
        }
        return source ? pluginValues.shownFrom(ownValue(userData().pluginValues, source.key), source,
            appSlots.everyFor(S, slot, value), now) : null;
    }

    /**
     * @param {Object} S Settings.
     * @param {Object} slot A slot (plugin-value-slots.js slotOf), or an owner's card (cardSlot).
     * @param {number} now Now, in epoch milliseconds.
     * @returns {CardShown} What it shows now: the reading each of its values shows (readingOf), and
     *   it with them in its place; an owner's card, what its owner says (CardOwner shownOf).
     */
    function shownNow(S, slot, now) {
        var owner = ownerOf(slot.key);
        var readings;
        if (owner) { return owner.shownOf(S, slot.key, slot, now); }
        readings = slot.values.map(function (value) { return readingOf(S, slot, value, now); });
        return { readings: readings, drawn: { slot: slot, readings: readings } };
    }

    /**
     * @param {Object} S Settings.
     * @param {Object} slot A slot (plugin-value-slots.js slotOf), or an owner's card (cardSlot).
     * @param {number} now Now, in epoch milliseconds.
     * @returns {Array<?Object>} The reading each of its values shows now (shownNow).
     */
    function readingsOf(S, slot, now) {
        return shownNow(S, slot, now).readings;
    }

    /**
     * A Plugin value slot's text in the bars' pictures (preview-status-bars.js), an app slot's too:
     * as the watch shows it now (bakedNow), its countdowns written as the watch writes them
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
     * @param {?Object} value A slot's value (plugin-value-slots.js SlotValue), or null.
     * @returns {?Object} It as Add value lists it (valuesOf), from the plugin the phone listed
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
     * @returns {string} The entry's name: as the page's read of the item or its last read brought
     *   it (entriesOf), else as the value keeps it.
     */
    function entryName(source, value) {
        var named = takenEntry(source, entriesOf(source));
        return (named && named.name) || value.name || HELD_WORDS;
    }

    /**
     * @param {?Object} source A source (plugin-values.js sourceOf), or null.
     * @returns {boolean} Whether it is of the calendar's events, whose list is in time order.
     */
    function isEvents(source) {
        return Boolean(source) && source.category === 'calendar' && source.item === 'event';
    }

    /**
     * @param {?Object} value A slot's value (plugin-value-slots.js SlotValue), or null.
     * @returns {{plugin: string, name: string, full: string}} Its plugin's name ('Stocks',
     *   Complications for a complication, '' for a value WarnWeather cannot read), its own name as
     *   its screen's title shows it ('Share price', 'Complication 2: Temperature'), and both as its
     *   chip names it ('Stocks: Share price').
     */
    function valueNames(value) {
        var source = pluginSlots.sourceOfValue(value);
        var listedValue = listedValueOf(value);
        var plugin;
        var name;
        if (!source) { return { plugin: '', name: UNKNOWN_VALUE, full: UNKNOWN_VALUE }; }
        if (source.complication !== null) {
            name = 'Complication ' + (source.complication + 1) + (listedValue ? ': ' + listedValue.name : '');
            return { plugin: COMPLICATIONS_NAME, name: name, full: name };
        }
        plugin = pluginOf(source.plugin);
        plugin = (plugin && plugin.name) || value.pluginName || 'A plugin';
        name = listedValue ? listedValue.label : value.valueName || labelOf(source.property);
        return { plugin: plugin, name: name, full: plugin + ': ' + name };
    }

    /**
     * @param {Object} source A source (plugin-values.js sourceOf).
     * @param {?Object} listedValue Its value as the phone lists it (listedValueOf), or null.
     * @returns {boolean} Whether its item lists more than one entry: as the phone lists it, or as
     *   the value picks one of them beyond the first.
     */
    function picksAnEntry(source, listedValue) {
        return Boolean(listedValue && listedValue.multiple) || source.position > 1 || Boolean(source.instance);
    }

    /**
     * A slot's value as its chip and its row name it.
     * @param {?Object} value A slot's value (plugin-value-slots.js SlotValue), or null for one the
     *   settings hold that WarnWeather cannot read.
     * @returns {{name: string, place: string, row: string}} Its plugin's name and its own
     *   ('Stocks: Share price', 'Complication 2: Temperature'), its place where its item lists more
     *   than one entry ('1st', an entry's name; '' for none), and always for the calendar's events,
     *   since their list moves on with the time and the place says which event the value is of
     *   whether or not the phone listed its plugins (placePill: 'next', 'after next'), and its
     *   row's name with the place as a sentence says it ('Stocks: Share price, 1st', 'Calendar:
     *   Name, next event', 'Calendar: Starts, event after next').
     */
    function chipOf(value) {
        var source = pluginSlots.sourceOfValue(value);
        var name = valueNames(value).full;
        var place = '';
        var where = '';
        if (!source || source.complication !== null) { return { name: name, place: '', row: name }; }
        if (source.instance) {
            place = where = entryName(source, value);
        } else if (isEvents(source) || picksAnEntry(source, listedValueOf(value))) {
            place = placePill(source, source.position);
            where = placeName(source, source.position).toLowerCase();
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
        return shownOf([value], [reading], S, now);
    }

    /**
     * What values show now side by side, as a middle slot prints them with a blank between
     * (shownText); NONE_SHOWN while none has a reading.
     * @param {Array<?Object>} values The values. @param {Array<?Object>} readings Their readings now.
     * @param {Object} S Settings. @param {number} now Now, in epoch ms.
     * @returns {string}
     */
    function shownOf(values, readings, S, now) {
        var text = values.map(function (v, i) { return '{' + (i + 1) + '}'; }).join(' ');
        var alone = { text: text, values: values, look: pluginValues.LOOK_DEFAULT };
        return values.every(Boolean) && readings.some(Boolean)
            ? pluginText.expandMarks(pluginText.bakeSlot(alone, readings, catalog.CAPS.MID_TEXT_MAX, S, now).text, now)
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
     * @param {Object} S Settings.
     * @param {{slot: Object, readings: Array<?Object>}} drawn What the watch shows in the slot's
     *   place (CardShown drawn): the slot (plugin-value-slots.js slotOf) and its values' readings,
     *   or for an owner's card the card the watch shows in its place where it shows another.
     * @param {string} slotKey Its settings key. @param {number} now Now, in epoch ms.
     * @returns {string} HTML. An owner's card's at the bytes its owner gives (CardOwner capOf).
     */
    function watchOf(S, drawn, slotKey, now) {
        var owner = ownerOf(slotKey);
        var cap = owner ? owner.capOf(S, slotKey) : catalog.textCapOf(slotKey);
        var baked = pluginText.bakeSlot(drawn.slot, drawn.readings, cap, S, now);
        var cut;
        if (!pluginValues.printsText(drawn.slot)) { return baked.text ? ICON_WAITS : ICON_ALONE; }
        cut = baked.text !== pluginText.bakeSlot(drawn.slot, drawn.readings, catalog.CAPS.LINE_MAX, S, now).text;
        return valueCards.watchLine(pluginText.expandMarks(baked.text, now), pluginText.roomOf(baked.text), cap,
            !cut ? '' : holdsMark(baked.text) ? CUT_COUNTDOWN : CUT);
    }

    /**
     * The item an owner's card's values are of (CardOwner itemOf), as the phone lists it.
     * @param {Object} S Settings. @param {string} key An owner's card's key.
     * @returns {{plugin: ?Object, at: number, name: string}} The plugin the phone lists for it
     *   (null for none), the item's place among the plugin's items (-1 where it lists none), and
     *   the plugin's name.
     */
    function ownedItem(S, key) {
        var item = ownerOf(key).itemOf(S, key);
        var plugin = pluginOf(item.plugin);
        var at = -1;
        (plugin ? plugin.items : []).forEach(function (it, i) {
            if (at === -1 && it.category === item.category && it.item === item.item) { at = i; }
        });
        return { plugin: plugin, at: at, name: (plugin && plugin.name) || item.name };
    }

    /**
     * Why a text card's Add value is greyed out: the phone lists no plugin (emptyWhy), or, once
     * it has listed them, none with the item an owner's values are of (MISSING); the card holds 4
     * values, or its text has no room for another.
     * @param {Object} S Settings. @param {string} key The card's key.
     * @param {Object} slot The card (cardSlot).
     * @returns {string} HTML; '' where it isn't greyed out.
     */
    function addWhy(S, key, slot) {
        var words = wordsFor(key);
        var owned = ownerOf(key) && Array.isArray(userData().plugins) ? ownedItem(S, key) : null;
        if (owned && owned.at === -1) { return MISSING.split(PLUGIN).join(html.esc(owned.name)); }
        if (!listed().length) { return emptyWhy(); }
        if (valueCards.addValue(slot.text, slot.values, null, null)) { return ''; }
        return slot.values.length >= pluginSlots.MAX_VALUES ? words.fullValues : words.fullText;
    }

    /**
     * @param {Object} S Settings. @param {string} key A text card's key.
     * @param {?Object} value One of its values, or null for one WarnWeather cannot read.
     * @returns {{name: string, place: string, row: string}} The value as its chip and its row name
     *   it (chipOf); on an owner's card by the owner's name for it (CardOwner nameOf), with no place.
     */
    function chipIn(S, key, value) {
        var owner = ownerOf(key);
        var name = owner ? owner.nameOf(S, key, value, valueNames(value).name) : '';
        return owner ? { name: name, place: '', row: name } : chipOf(value);
    }

    /**
     * A text card as value-cards.js draws it, a slot's or an owner's: a row for each value with
     * what it shows now, the text field with a chip for each value (none in the Icon look, which
     * prints no text), the line with what the watch shows of it, and the help, which says first
     * why Add value is greyed out (addWhy). A slot's Add value opens the list of the plugins, an
     * owner's Add values for its item at once.
     * @param {Object} S Settings.
     * @param {string} slotKey The card's key: a slot's settings key, or an owner's (addOwner).
     * @returns {Object} The card (value-cards.js CardModel).
     */
    function cardOf(S, slotKey) {
        var words = wordsFor(slotKey);
        var slot = cardSlot(S, slotKey);
        var now = Date.now();
        var shown = shownNow(S, slot, now);
        var readings = shown.readings;
        var chips = slot.values.map(function (value) { return chipIn(S, slotKey, value); });
        var prints = pluginValues.printsText(slot);
        var full = addWhy(S, slotKey, slot);
        return {
            id: slotKey,
            label: words.label,
            rows: slot.values.map(function (value, i) {
                return { name: chips[i].row, shown: shownText(value, readings[i], S, now) };
            }),
            pieces: prints ? valueCards.fieldPieces(slot.text, slot.values.length, function (n) { return chips[n - 1]; })
                : null,
            watch: watchOf(S, shown.drawn, slotKey, now),
            help: full || (prints ? words.help : ''),
            takeOut: 'pluginValueTakeOut',
            screen: SCREEN,
            add: ownerOf(slotKey) ? { sheet: ADD + ':' + slotKey, off: Boolean(full) }
                : { key: slotKey + ADD_PLUGIN_PART, off: Boolean(full) }
        };
    }

    /**
     * The text card's block (PConf.blocks 'pluginValueTextCard').
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} ud userData.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {string} HTML.
     */
    function textCard(S, env, ud, args) {
        return valueCards.cardHtml(cardOf(S, args.slotKey));
    }

    /**
     * The field of a slot's text card was typed in: the slot's text and values as the edit leaves
     * them (value-cards.js afterEdit; a value goes where its chips went), within the text's
     * characters (fitTyped: what is typed past them goes), a Look and an icon that fit the values
     * left (fitSlot), and the card's rows, its watch line, its chips' numbers and the dialog's bars
     * drawn again in place, the field left as it is (a render would take it, its caret and the
     * phone's keyboard away). Only a field that took more than the text keeps is drawn anew, once
     * the keyboard has written its word (composing).
     * @param {Object} ctx The page's ready context (engine.js runReady): S, repaintPin.
     * @param {Object} host The element the card is in.
     * @param {string} slotKey The slot's settings key (the field's id).
     * @param {string} typed The field's text (value-cards.js textOfNodes).
     * @param {?number} [caret] Where its caret is, a count of the text's characters before it
     *   (null or none: not known).
     * @param {boolean} [composing] Whether the phone's keyboard is still writing a word.
     * @returns {void}
     */
    function textTyped(ctx, host, slotKey, typed, caret, composing) {
        var S = ctx.S;
        var keys = catalog.pluginValueKeys(slotKey);
        var slot;
        var fit;
        var next;
        var card;
        if (!holdsCard(slotKey)) { return; }
        slot = pluginSlots.slotOf(S, slotKey);
        fit = valueCards.fitTyped(typed, typeof caret === 'number' ? caret : null);
        next = valueCards.afterEdit(slot.text, fit.text, slot.values);
        S[keys.text] = next.text;
        if (next.values.length !== slot.values.length) {
            S[keys.values] = pluginSlots.formatValues(next.values);
            valueCards.renumberChips(host, slotKey, next.renumbered);
            fitSlot(S, slotKey);
        }
        card = cardOf(S, slotKey);
        if (fit.text !== typed && !composing) { valueCards.writeField(host, card, fit.at); }
        valueCards.refresh(host, card);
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
        var at = valueAt(S, arg);
        if (at) { takeOut(S, at); }
        return Boolean(at);
    }

    /**
     * A value of a slot, as a value's argument names it: its slot's settings key, '/' and its
     * number, 1 for the first (value-cards.js screenOf), and what a tap on its screen picks after
     * a second '/' ('statusTopMid/2/p3').
     * @typedef {Object} ValueAt
     * @property {string} slotKey The card's key: a slot's settings key, or an owner's (addOwner).
     * @property {number} n The value's number.
     * @property {Object} slot The card (cardSlot).
     * @property {?Object} value The value (plugin-value-slots.js SlotValue), null for one the
     *   settings hold that WarnWeather cannot read.
     * @property {string} pick What the tap picks, '' for none.
     */

    /**
     * @param {Object} S Settings.
     * @param {*} arg A value's argument.
     * @returns {?ValueAt} The value it names, null where its slot has no such value.
     */
    function valueAt(S, arg) {
        var parts = String(arg).split('/');
        var n = Number(parts[1]);
        var slot;
        if (!holdsCard(parts[0])) { return null; }
        slot = cardSlot(S, parts[0]);
        return n >= 1 && n <= slot.values.length && n % 1 === 0
            ? { slotKey: parts[0], n: n, slot: slot, value: slot.values[n - 1], pick: parts.slice(2).join('/') } : null;
    }

    /**
     * Take a value out of its slot with its tokens (value-cards.js takeOut), and fit the Look and
     * the icon to the values left (fitSlot).
     * @param {Object} S Settings (mutated). @param {ValueAt} at The value.
     * @returns {void}
     */
    function takeOut(S, at) {
        var keys = catalog.pluginValueKeys(at.slotKey);
        var next = valueCards.takeOut(at.slot.text, at.slot.values, at.n);
        S[keys.text] = next.text;
        S[keys.values] = pluginSlots.formatValues(next.values);
        fitSlot(S, at.slotKey);
    }

    /**
     * @param {ValueAt} at A value. @param {Object} change Fields it takes (plugin-value-slots.js SlotValue).
     * @returns {?Array<?Object>} The slot's values with them, as the slot may keep them
     *   (plugin-value-slots.js fitValues: the names kept for the page go first); null where they
     *   cost the settings more than they may.
     */
    function changedValues(at, change) {
        var values = at.slot.values.slice();
        values[at.n - 1] = Object.assign({}, at.value, change);
        return pluginSlots.fitValues(values);
    }

    /**
     * @param {ValueAt} at A value. @param {Object} change Fields it would take.
     * @returns {boolean} Whether the slot has room for them (changedValues).
     */
    function fitsWith(at, change) {
        return changedValues(at, change) !== null;
    }

    /**
     * @param {{id: string, name: string}} entry An entry of a value's item (entriesOf).
     * @returns {Object} The fields of a value that picks it as its exact item.
     */
    function exactOf(entry) {
        return { position: 0, id: entry.id, name: pluginSlots.cutText(entry.name, pluginSlots.NAME_MAX) };
    }

    /**
     * @param {Object} source A value's source, by its list position. @param {Array<Object>} entries
     *   Its item's entries (entriesOf).
     * @returns {?Object} The entry Select by's Exact item takes: the one at its list position where
     *   it may pick it (plugin-values.js keptInstance), else the first that it may; null for none.
     */
    function exactEntry(source, entries) {
        var there = entries[source.position - 1];
        return there && pluginValues.keptInstance(there) ? there : entries.filter(pluginValues.keptInstance)[0] || null;
    }

    /**
     * @param {Object} S Settings (mutated). @param {ValueAt} at A value.
     * @param {Object} change The fields it takes (plugin-value-slots.js SlotValue).
     * @returns {boolean} Whether the value is stored with them, the page drawn again: not where
     *   the slot has no room for them (changedValues; the screen greys such a pick out).
     */
    function changeValue(S, at, change) {
        var kept = changedValues(at, change);
        if (!kept) { return false; }
        S[catalog.pluginValueKeys(at.slotKey).values] = pluginSlots.formatValues(kept);
        return true;
    }

    /**
     * @param {Object} value A value. @param {Object} change Fields it takes for a sample.
     * @param {?Object} reading A reading. @param {Object} S Settings. @param {number} now Now.
     * @returns {string} What the value would show of the reading with those fields (shownText).
     */
    function sampleOf(value, change, reading, S, now) {
        return shownText(Object.assign({}, value, change), reading, S, now);
    }

    /**
     * @param {?Object} read The page's read of the item (pageRead), or null.
     * @param {Array<?Object>} readings A row's readings, null for none.
     * @param {Array<Object>} values Its values. @param {Object} S Settings. @param {number} now Now.
     * @returns {string} What a row of a value's screen or of Add values shows of them: the values
     *   written as the slot does (shownOf), '…' while the item is read, NONE_SHOWN where the read
     *   brought none, '' where nothing is known.
     */
    function rowShown(read, readings, values, S, now) {
        if (readings.some(Boolean)) { return shownOf(values, readings, S, now); }
        if (read && read.reading) { return '\u2026'; }
        return read && read.instances ? NONE_SHOWN : '';
    }

    /**
     * @param {Object} source A value's source. @param {number} p A list position.
     * @returns {string} The place's name on the value's screen: '1st', or the calendar's 'Next
     *   event', 'Event after next', '3rd event'.
     */
    function placeName(source, p) {
        if (!isEvents(source)) { return ordinal(p); }
        return p === 1 ? 'Next event' : p === 2 ? 'Event after next' : ordinal(p) + ' event';
    }

    /**
     * @param {Object} source A value's source. @param {number} p A list position.
     * @returns {string} The place as the value's chip names it after the value's own name: '1st',
     *   or the calendar's 'next', 'after next', '3rd event', since '3rd' alone beside Starts would
     *   read as a date.
     */
    function placePill(source, p) {
        if (!isEvents(source)) { return ordinal(p); }
        return p === 1 ? 'next' : p === 2 ? 'after next' : ordinal(p) + ' event';
    }

    /**
     * The places a value's screen lists: by list position, each place up to the item's last entry
     * or the value's own (MAX_POSITION at most), with the entry it reads there now (entryAt: at the
     * first, the first that brings the value); or by the exact item, each entry it may pick
     * (plugin-values.js keptInstance) by its name (namesOf), and the one the value picks where the
     * item's list has it no more.
     * An entry the slot has no room for is greyed out (fitsWith).
     * @param {ValueAt} at The value. @param {Object} source Its source.
     * @param {?Array<Object>} entries Its item's entries (entriesOf).
     * @param {?Object} reading The value's reading now (readingsOf).
     * @param {Object} S Settings. @param {number} now Now.
     * @returns {Array<Object>} value-cards.js ScreenModel places.
     */
    function placesOf(at, source, entries, reading, S, now) {
        var value = at.value;
        var read = pageRead(source);
        var count = Math.min(pluginValues.MAX_POSITION, Math.max(entries ? entries.length : 0, source.position));
        var kept = (entries || []).filter(pluginValues.keptInstance);
        var names = namesOf(kept);
        var out = [];
        var entry;
        var p;
        /**
         * @param {?Object} entry An entry, or null. @param {boolean} taken Whether the value takes it.
         * @returns {string} What its row shows (rowShown): of the page's read where there is one,
         *   else the value's reading on the row it takes.
         */
        function shown(entry, taken) {
            var fresh = Boolean(read && read.instances);
            return rowShown(read, [fresh ? entry && entry.reading : taken ? reading : null], [value], S, now);
        }
        if (!source.instance) {
            for (p = 1; p <= count; p++) {
                entry = entryAt(entries, p);
                out.push({ name: placeName(source, p), now: entry && entry.name ? 'now ' + entry.name : '',
                    shown: shown(entry, p === source.position), on: p === source.position, pick: 'p' + p });
            }
            return out;
        }
        out = kept.map(function (one, i) {
            var on = one.id === source.instance;
            return { name: names[i], now: '', shown: shown(one, on), on: on, pick: 'i' + one.id,
                off: !on && !fitsWith(at, exactOf(one)) };
        });
        if (!kept.some(function (one) { return one.id === source.instance; })) {
            out.push({ name: value.name || HELD_LABEL, now: '', shown: shown(null, true), on: true,
                pick: 'i' + source.instance });
        }
        return out;
    }

    /**
     * @param {Object} source A value's source. @param {string} plugin Its plugin's name.
     * @param {number} now Now.
     * @returns {?{text: string, again: boolean, wait: boolean}} Its screen's read line
     *   (value-cards.js ScreenModel read): the item is read on the phone (with a spinner), how
     *   many entries the read brought and when, or why it brought none, each but the first with
     *   Refresh; null where the page has no read of the item, nor a line to ask for one.
     */
    function readLine(source, plugin, now) {
        var read = pageRead(source);
        var count;
        var noun;
        if (!read) { return null; }
        if (read.reading) { return { text: 'Reading values from ' + plugin + '\u2026', again: false, wait: true }; }
        if (!read.instances) {
            return { text: (ownValue(READ_FAILED, read.error) || READ_SILENT).split(PLUGIN).join(plugin), again: true,
                wait: false };
        }
        count = read.instances.length;
        noun = wordsIn(source.item);
        return { text: count + ' ' + (count === 1 ? noun : pluralOf(noun)) + ', updated '
            + agoText(read.at, now), again: true, wait: false };
    }

    /**
     * @param {?Object} reading A reading, or null.
     * @returns {string} The Format hint for its shape (FORMAT_HINTS), '' for a time's or a date's.
     */
    function formatHint(reading) {
        var shape = valueFormat.shapeOf(reading);
        if (shape === 'number' && valueFormat.numberIn(reading).trail) { return FORMAT_HINTS.unit; }
        return ownValue(FORMAT_HINTS, shape) || '';
    }

    /** The Format chips a time's and a date's formats show by name (formatPart), by code. */
    var FORMAT_NAMES = { '': 'Auto', until: 'Time until' };

    /**
     * A value's Format chips, where its reading's shape offers more than Auto: each the reading
     * written so (sampleOf), a time's and a date's Auto and Time until by their names (FORMAT_NAMES).
     * @param {Object} value The value. @param {?Object} reading Its reading now.
     * @param {Object} S Settings. @param {number} now Now.
     * @returns {?Object} value-cards.js ScreenModel format, or null for none.
     */
    function formatPart(value, reading, S, now) {
        var formats = valueFormat.formatsOf(reading);
        var on = valueFormat.formatFor(reading, value.format);
        var shape = valueFormat.shapeOf(reading);
        var moment = shape === 'time' || shape === 'day';
        if (formats.length < 2) { return null; }
        return { hint: formatHint(reading), chips: formats.map(function (format) {
            var name = moment ? ownValue(FORMAT_NAMES, format) : null;
            return { label: name !== null ? name : sampleOf(value, { format: format }, reading, S, now),
                on: format === on, pick: format };
        }) };
    }

    /**
     * @param {Object} number A number with its marks (value-format.js numberIn).
     * @returns {number} How many digits it has after its point as sent.
     */
    function sentDecimals(number) {
        var at = number.digits.lastIndexOf(number.point);
        return at === -1 ? 0 : number.digits.length - at - 1;
    }

    /**
     * A number's Decimals chips: As sent, then 0 up to the digits it is sent with (2 at least, 3 at
     * most), each the reading written so; in the short form 0 to 2 alone, As sent's digits on the
     * chip that writes the same. None where the value writes the plugin's words in place of the
     * number (value-format.js numberParts).
     * @param {Object} value The value. @param {?Object} reading Its reading now.
     * @param {Object} S Settings. @param {number} now Now.
     * @returns {?Object} value-cards.js ScreenModel decimals, or null for none.
     */
    function decimalsPart(value, reading, S, now) {
        var format = valueFormat.formatFor(reading, value.format);
        var short = format === 'short';
        var sent = '';
        var chips = [];
        var most;
        var d;
        if (!valueFormat.takesDecimals(reading) || !valueFormat.numberParts(reading, format, '')) { return null; }
        sent = sampleOf(value, { decimals: '' }, reading, S, now);
        most = short ? 2 : Math.min(3, Math.max(2, sentDecimals(valueFormat.numberIn(reading))));
        if (!short) { chips.push({ label: 'As sent', on: value.decimals === '', pick: '' }); }
        for (d = 0; d <= most; d++) {
            chips.push({ label: sampleOf(value, { decimals: String(d) }, reading, S, now), on: value.decimals === String(d),
                pick: String(d) });
        }
        if (short && value.decimals === '') {
            (chips.filter(function (c) { return c.label === sent; })[0] || {}).on = true;
        }
        return { hint: short ? SHORT_DECIMALS_HINT : 'The number of decimal places. As sent shows the value as the '
            + 'plugin sends it, currently ' + sent + '.', chips: chips };
    }

    /**
     * The line under a value's screen, HTML: where it is the user's complication, or one the plugin
     * offers no more (COMPLICATIONS_HINT, NOT_OFFERED; while the page has no list of the plugins,
     * why: emptyWhy); else for an item of several entries which
     * of them the slot shows (the calendar's next, EVENTS_FOOT), then for a time or a date what
     * Time until counts (TIME_FOOT).
     * @param {Object} value The value. @param {Object} source Its source.
     * @param {?Object} listedValue It as the phone lists it, or null. @param {?Object} reading Its
     *   reading now. @param {string} plugin Its plugin's name.
     * @returns {string}
     */
    function footOf(value, source, listedValue, reading, plugin) {
        var shape = valueFormat.shapeOf(reading);
        var out = [];
        if (source.complication !== null) {
            return COMPLICATIONS_HINT + ' The slot shows whatever Complication ' + (source.complication + 1)
                + ' is set to there.';
        }
        if (!listedValue) { return Array.isArray(userData().plugins) ? NOT_OFFERED : emptyWhy(); }
        if (isEvents(source)) {
            out.push(EVENTS_FOOT);
        } else if (source.instance) {
            out.push('The slot shows this value for ' + html.esc(entryName(source, value)) + ', wherever it is in '
                + 'your ' + html.esc(plugin) + ' list.');
        } else if (picksAnEntry(source, listedValue)) {
            out.push('The slot shows this value for whichever ' + html.esc(wordsIn(source.item)) + ' is '
                + ordinal(source.position) + ' in your ' + html.esc(plugin) + ' list.');
        }
        if (shape === 'time' || shape === 'day') { out.push(TIME_FOOT); }
        return out.join(' ');
    }

    /**
     * A value's screen as value-cards.js draws it (the canvas's AltValue): for an item of several
     * entries, its Select by (list position or exact item; none where the plugin's item takes its
     * first alone, plugin-values.js whichMayOffer), the line about the page's read of the item,
     * and its places; then its Format and Decimals, and the line under
     * them (footOf). For a value WarnWeather cannot read, that line alone. An owner's value has
     * no places, nor Format and Decimals, which would come and go with the reading its owner
     * has now; its foot is its owner's (CardOwner footOf).
     * @param {Object} S Settings. @param {ValueAt} at The value.
     * @param {number} now Now, in epoch ms.
     * @returns {Object} The screen (value-cards.js ScreenModel).
     */
    function screenModel(S, at, now) {
        var value = at.value;
        var source = pluginSlots.sourceOfValue(value);
        var listedValue = listedValueOf(value);
        var plugin = valueNames(value).plugin;
        var owner = ownerOf(at.slotKey);
        var model = { arg: at.slotKey + '/' + at.n, act: SCREEN_ACTS, pickBy: null, read: null, places: [], format: null,
            decimals: null, foot: UNKNOWN_FOOT };
        var reading;
        var entries;
        var exact;
        var roomless = false;
        if (!source) { return model; }
        reading = readingsOf(S, at.slot, now)[at.n - 1];
        if (!owner && source.complication === null && picksAnEntry(source, listedValue)) {
            entries = entriesOf(source);
            exact = source.instance ? null : exactEntry(source, entries || []);
            roomless = Boolean(exact) && !fitsWith(at, exactOf(exact));
            model.pickBy = pluginValues.whichMayOffer(source)
                ? { exact: Boolean(source.instance), off: !source.instance && (!exact || roomless) } : null;
            model.read = readLine(source, plugin, now);
            model.places = placesOf(at, source, entries, reading, S, now);
            roomless = (roomless && Boolean(model.pickBy)) || model.places.some(function (place) { return place.off; });
        }
        if (!owner) {
            model.format = formatPart(value, reading, S, now);
            model.decimals = decimalsPart(value, reading, S, now);
        }
        model.foot = [owner ? owner.footOf(S, at.slotKey, value) : footOf(value, source, listedValue, reading, plugin),
            roomless ? ROOM_FOOT : ''].filter(Boolean).join(' ');
        return model;
    }

    /**
     * A value's screen's card (PConf.blocks 'pluginValueValueCard'). Its first draw for an item of
     * several entries reads the item on the phone (readItem), where the page has a line; never an
     * owner's, whose value has no places.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} ud userData.
     * @param {{value: string}} args The value (valueAt).
     * @returns {string} HTML ('' for no such value).
     */
    function screenCard(S, env, ud, args) {
        var at = valueAt(S, args.value);
        var source = at ? pluginSlots.sourceOfValue(at.value) : null;
        if (!at) { return ''; }
        if (source && source.complication === null && !pageRead(source) && !ownerOf(at.slotKey)
                && picksAnEntry(source, listedValueOf(at.value))) {
            readItem(source);
        }
        return valueCards.screenHtml(screenModel(S, at, Date.now()));
    }

    /**
     * A value's screen's title (display resolver 'pluginValueValueTitle'): the value's name, as
     * its card names it (chipIn).
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{value: string}} args The value.
     * @returns {string} '' for no such value.
     */
    function screenTitle(S, env, args) {
        var at = valueAt(S, args.value);
        var owner = at ? ownerOf(at.slotKey) : null;
        if (!at) { return ''; }
        return owner ? chipIn(S, at.slotKey, at.value).name : valueNames(at.value).name;
    }

    /**
     * A value's screen's kicker (display resolver 'pluginValueValueKicker'): its slot's dialog and
     * its plugin ('Plugin value slot · Stocks').
     * @param {Object} S Settings. @param {Object} env Platform env. @param {{value: string}} args The value.
     * @returns {string} '' for no such value, one WarnWeather cannot read, and an owner's, which
     *   the dialog under it names (the engine's kicker).
     */
    function screenKicker(S, env, args) {
        var at = valueAt(S, args.value);
        var plugin = at && !ownerOf(at.slotKey) ? valueNames(at.value).plugin : '';
        return plugin ? SCREEN_KICKER + plugin : '';
    }

    /**
     * Select by (action 'pluginValuePickBy'): 'list' takes the list position of the entry the value
     * picks now (its place in the item's list, else the first); 'item' the entry at its list
     * position, where it may pick it (plugin-values.js keptInstance), else the first that it may.
     * @param {string} arg The value's argument, '/' and 'list' or 'item'. @param {Object} S Settings.
     * @returns {boolean} Whether the value changed.
     */
    function pickByPicked(arg, S) {
        var at = valueAt(S, arg);
        var source = at ? pluginSlots.sourceOfValue(at.value) : null;
        var entries = source ? entriesOf(source) || [] : [];
        var entry;
        var p;
        if (!source || source.complication !== null) { return false; }
        if (at.pick === 'list' && source.instance) {
            p = entries.map(function (one) { return one.id; }).indexOf(source.instance) + 1;
            return changeValue(S, at, { position: Math.min(Math.max(p, 1), pluginValues.MAX_POSITION), id: '', name: '' });
        }
        if (at.pick !== 'item' || source.instance || !pluginValues.whichMayOffer(source)) { return false; }
        entry = exactEntry(source, entries);
        return entry ? changeValue(S, at, exactOf(entry)) : false;
    }

    /**
     * A place picked (action 'pluginValuePlace'): 'p<n>' the list position n; 'i<id>' the entry
     * with that id, by the name the item's list gives it, or the value keeps for it.
     * @param {string} arg The value's argument, '/' and the place's pick. @param {Object} S Settings.
     * @returns {boolean} Whether the value changed.
     */
    function placePicked(arg, S) {
        var at = valueAt(S, arg);
        var source = at ? pluginSlots.sourceOfValue(at.value) : null;
        var p = at ? Number(at.pick.slice(1)) : 0;
        var id = at ? at.pick.slice(1) : '';
        var entry;
        if (!source || source.complication !== null) { return false; }
        if (at.pick.charAt(0) === 'p' && p >= 1 && p <= pluginValues.MAX_POSITION && p % 1 === 0) {
            return changeValue(S, at, { position: p, id: '', name: '' });
        }
        if (at.pick.charAt(0) !== 'i' || !pluginValues.whichMayOffer(source)) { return false; }
        entry = (entriesOf(source) || []).filter(function (one) {
            return one.id === id && pluginValues.keptInstance(one);
        })[0];
        if (entry) { return changeValue(S, at, exactOf(entry)); }
        return id === source.instance;
    }

    /**
     * A Format chip (action 'pluginValueFormat'): the format, where the value's reading offers it
     * (value-format.js formatFor); Auto ('') too.
     * @param {string} arg The value's argument, '/' and the format's code. @param {Object} S Settings.
     * @returns {boolean} Whether the value changed.
     */
    function formatPicked(arg, S) {
        var at = valueAt(S, arg);
        var reading = at && at.value ? readingsOf(S, at.slot, Date.now())[at.n - 1] : null;
        return Boolean(at && at.value) && valueFormat.formatFor(reading, at.pick) === at.pick
            && changeValue(S, at, { format: at.pick });
    }

    /**
     * A Decimals chip (action 'pluginValueDecimals'): As sent ('') or 0 to 3 (value-format.js DECIMALS).
     * @param {string} arg The value's argument, '/' and the choice. @param {Object} S Settings.
     * @returns {boolean} Whether the value changed.
     */
    function decimalsPicked(arg, S) {
        var at = valueAt(S, arg);
        return Boolean(at && at.value) && valueFormat.DECIMALS.indexOf(at.pick) !== -1
            && changeValue(S, at, { decimals: at.pick });
    }

    /**
     * Refresh (action 'pluginValueReadAgain'): the value's item read on the phone (readItem).
     * @param {string} arg The value's argument. @param {Object} S Settings.
     * @returns {boolean} true: the screen says it reads.
     */
    function readAgain(arg, S) {
        var at = valueAt(S, arg);
        var source = at ? pluginSlots.sourceOfValue(at.value) : null;
        if (!source || source.complication !== null) { return false; }
        readItem(source);
        return true;
    }

    /**
     * Remove value (action 'pluginValueRemove'): the value goes from its slot with its tokens
     * (takeOut), and its screen closes.
     * @param {string} arg The value's argument. @param {Object} S Settings (mutated).
     * @returns {(boolean|{back: boolean})} {back: true} once it went, else false.
     */
    function removePicked(arg, S) {
        var at = valueAt(S, arg);
        if (!at) { return false; }
        takeOut(S, at);
        return { back: true };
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
     * @param {?Object} plugin A listed plugin, or null.
     * @returns {Array<{at: number, it: Object, presets: Array<Object>}>} Its items that Add values
     *   offers presets of (known-values.js presetsOf), each with its place among the plugin's
     *   items; none for the Preferences plugin, whose complications have none.
     */
    function presetItems(plugin) {
        if (!plugin || offersComplications(plugin)) { return []; }
        return plugin.items.map(function (it, at) {
            return { at: at, it: it, presets: knownValues.presetsOf(it.category, it.item, it.properties) };
        }).filter(function (one) { return one.presets.length > 0; });
    }

    /**
     * @param {string} uuid A plugin's uuid, in either case.
     * @returns {boolean} Whether a countdown counts down from it (countdown-plugins.js KINDS).
     */
    function countsDown(uuid) {
        var low = uuid.toLowerCase();
        return countdownPlugins.KINDS.some(function (kind) { return kind.plugin === low; });
    }

    /**
     * An app's slot of its own that a slot can turn into (app-slots.js ownSlotOf), which Add value
     * lists its app under: one this slot may show (status-line-catalog.js itemAvailable: the Phone
     * battery only where the phone reports its charge), whose dialog the slot's Edit button opens
     * (blocks.js statusSlotEditSheet). Its line names it as the slot list does, and says where the
     * app's plugin is also a countdown's, on a watch that shows countdowns.
     * @param {Object} S Settings. @param {Object} env Platform env. @param {string} slotKey The slot.
     * @param {?Object} plugin A listed plugin (listed), or null.
     * @returns {?{code: string, line: string, sheet: string}} The slot's item code, its line and its
     *   dialog's sheet id; null where the plugin's app has none this slot can turn into.
     */
    function ownSlotIn(S, env, slotKey, plugin) {
        var code = appSlots.ownSlotOf(plugin);
        var item = code ? catalog.byCode(code) : null;
        var line = catalog.lineOf(slotKey);
        var sheetOf = PConf && PConf.sheetResolvers ? PConf.sheetResolvers.get('statusSlotEditSheet') : null;
        var probe = {};
        var sheet;
        if (!item || !line || !catalog.itemAvailable(item, S, env,
                { slotKey: slotKey, position: catalog.SLOT_POSITIONS[line.slots.indexOf(slotKey)] })) {
            return null;
        }
        probe[slotKey] = code;
        sheet = sheetOf ? sheetOf(probe, env, { messageKey: slotKey }) : catalog.editSheet(code, slotKey);
        return sheet ? { code: code, sheet: sheet,
            line: item.label + OWN_SLOT + (env && env.countdowns && countsDown(plugin.uuid) ? AND_COUNTDOWN : '') } : null;
    }

    /**
     * Add value's plugin list (options resolver 'pluginValueAddPlugins'; the canvas's AltAdd): the
     * user's complications first (the Preferences plugin, as the plugin list names it), then under
     * their headers the other plugins and the apps with slots of their own (ownSlotIn), each group
     * by name. A plugin's pick keeps it and opens Add values over the slot's dialog (the engine's
     * meta.sheet), or only closes the list where Add values is open; an app's turns the slot into
     * its own (addPluginPicked) and opens that slot's dialog in place of the slot's (meta.replace),
     * and of Add values where it is open over it. A plugin a value of the slot is read from says
     * so, and one of the Pebble app's own says what it offers (BUILT_IN_DESCS); an app names its slot.
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function addPlugins(S, env, args) {
        var read = pluginsOf(pluginSlots.slotOf(S, args.slotKey));
        var shown = read.scheduled.concat(read.live, read.fixed);
        var first = [];
        var plugins = [];
        var own = [];
        listed().forEach(function (p) {
            var uuid = p.uuid.toLowerCase();
            var meta = { sheet: ADD + ':' + args.slotKey };
            var slot = ownSlotIn(S, env, args.slotKey, p);
            if (offersComplications(p)) {
                first.push([COMPLICATIONS_NAME, uuid, Object.assign(meta, { desc: COMPLICATIONS_DESC })]);
                return;
            }
            if (slot) {
                own.push([p.name, OWN_PICK + uuid, { desc: slot.line, sheet: slot.sheet,
                    replace: catalog.editSheet('pluginValue', args.slotKey) }]);
                return;
            }
            if (shown.indexOf(uuid) !== -1) {
                meta.desc = SHOWN_DESC;
            } else if (Object.prototype.hasOwnProperty.call(BUILT_IN_DESCS, uuid)) {
                meta.desc = BUILT_IN_DESCS[uuid];
            }
            plugins.push([p.name, uuid, meta]);
        });
        return first.concat(plugins.length ? underHeader(PLUGINS_GROUP, plugins.sort(byName)) : [],
            own.length ? underHeader(OWN_GROUP, own.sort(byName)) : []);
    }

    /**
     * An app picked in Add value's list (addPluginPicked): the slot turns into its slot of its own,
     * as a pick in the slot's own list would turn it (reset-status-defaults.js dedupeStatusSlot: an
     * item a bar shows once leaves the slot that showed it), and an app slot whose values aren't the
     * app's takes the app's start at the next render (app-slots-page.js settle).
     * @param {Object} S Settings (mutated). @param {string} slotKey The slot.
     * @param {string} code The slot's item code. @param {Object} env Platform env.
     * @returns {void}
     */
    function useOwnSlot(S, slotKey, code, env) {
        var before = S[slotKey];
        var moved = PConf && PConf.onChange ? PConf.onChange.get('dedupeStatusSlot') : null;
        S[slotKey] = code;
        if (moved) { moved(S, before, code, env, slotKey); }
    }

    /**
     * Add values' ticks for its card and the plugin its Plugin row holds, or an owner's plugin:
     * the ones the user left there (held), else ticks as they start (heldAnew), which a tap keeps
     * (addTap). An owner's Add value opens Add values at once, so its ticks start anew from the
     * caret it was pressed with (value-cards.js caretTaken), as the Plugin row's pick starts a
     * slot's (addPluginPicked).
     * @param {Object} S Settings. @param {string} slotKey The card's key.
     * @returns {Object} The ticks.
     */
    function heldFor(S, slotKey) {
        var owner = ownerOf(slotKey);
        var plugin = owner ? owner.itemOf(S, slotKey).plugin : S[slotKey + ADD_PLUGIN_PART] || '';
        if (owner && valueCards.caretTaken(slotKey)) {
            held = heldAnew(S, slotKey, plugin, valueCards.takeCaret(slotKey));
        }
        return held.slotKey === slotKey && held.plugin === plugin ? held : heldAnew(S, slotKey, plugin, null);
    }

    /**
     * Add values' ticks as they start: none unticked, none to add, the places folded as they
     * open by themselves (placeOpen), and Select by on Exact item where the slot holds an exact
     * item of the plugin's.
     * @param {Object} S Settings. @param {?string} slotKey The slot's settings key, null for none.
     * @param {?string} plugin The plugin's uuid in lower case, null for none.
     * @param {?number} at The caret Add value was pressed with (value-cards.js takeCaret).
     * @returns {Object} The ticks (held).
     */
    function heldAnew(S, slotKey, plugin, at) {
        var values = slotKey ? pluginSlots.slotOf(S, slotKey).values : [];
        return { slotKey: slotKey, plugin: plugin, unticked: [], added: [], open: {}, at: at,
            exact: values.some(function (v) { return Boolean(v) && v.source === plugin && Boolean(v.id); }) };
    }

    /**
     * onChange of Add values' Plugin row: a plugin picked from the slot's Add value starts its
     * ticks anew with the caret the button was pressed with (value-cards.js takeCaret); another
     * plugin picked in Add values starts them anew at the same caret; the same one keeps them. An
     * app with a slot of its own (OWN_PICK, ownSlotIn) turns the slot into it (useOwnSlot), and the
     * row holds no plugin.
     * @param {Object} S Settings.
     * @param {string} oldV The plugin before ('' from the slot's Add value). @param {string} newV The one picked.
     * @param {Object} env Platform env. @param {string} key The row's key.
     * @param {{slotKey: string}} args The row's slot (its onChangeArgs).
     * @returns {void}
     */
    function addPluginPicked(S, oldV, newV, env, key, args) {
        var slotKey = args.slotKey;
        var mine = held.slotKey === slotKey;
        var own = typeof newV === 'string' && newV.indexOf(OWN_PICK) === 0
            ? ownSlotIn(S, env, slotKey, pluginOf(newV.slice(OWN_PICK.length))) : null;
        if (own || (typeof newV === 'string' && newV.indexOf(OWN_PICK) === 0)) {
            if (own) { useOwnSlot(S, slotKey, own.code, env); }
            S[key] = '';
            return;
        }
        if (mine && oldV === newV && held.plugin === newV) { return; }
        held = heldAnew(S, slotKey, newV, oldV ? (mine ? held.at : null) : valueCards.takeCaret(slotKey));
    }

    /**
     * What Add values draws from: the settings, the card, its ticks, and the plugin they are for.
     * @typedef {Object} AddContext
     * @property {Object} S Settings. @property {string} slotKey The card's key.
     * @property {number} now Now, in epoch ms. @property {Object} h The ticks (heldFor).
     * @property {Object} slot The card (cardSlot).
     * @property {?Object} plugin The listed plugin, or null.
     * @property {string} pluginName Its name, Complications for the Preferences plugin's.
     * @property {Array<?Object>} values The card's values and the ones ticked to add.
     * @property {number} only For an owner's card, the place among the plugin's items of the one
     *   its values are of (ownedItem; -1 where the phone lists none); -2 for a slot's, whose
     *   values may be of any of them.
     */

    /** AddContext only for a slot's card. */
    var EVERY_ITEM = -2;

    /**
     * @param {Object} S Settings. @param {string} slotKey The card's key. @param {number} now Now.
     * @returns {AddContext}
     */
    function addContext(S, slotKey, now) {
        var h = heldFor(S, slotKey);
        var slot = cardSlot(S, slotKey);
        var plugin = pluginOf(h.plugin);
        return { S: S, slotKey: slotKey, now: now, h: h, slot: slot, plugin: plugin,
            pluginName: !plugin ? '' : offersComplications(plugin) ? COMPLICATIONS_NAME : plugin.name,
            values: slot.values.concat(h.added), only: ownerOf(slotKey) ? ownedItem(S, slotKey).at : EVERY_ITEM };
    }

    /**
     * @param {AddContext} cx The draw. @param {number} i A place among its plugin's items.
     * @returns {?Object} The item there as Add values offers it: on a slot's card as the phone lists
     *   it; on an owner's only the one its values are of, as an item of one entry, since each of
     *   its values reads the entry the owner picks (CardOwner); null for none.
     */
    function addItem(cx, i) {
        var it = cx.plugin && !offersComplications(cx.plugin) ? cx.plugin.items[i] || null : null;
        if (!it || cx.only === EVERY_ITEM) { return it; }
        return i === cx.only ? Object.assign({}, it, { multiple: false }) : null;
    }

    /**
     * @param {AddContext} cx The draw.
     * @returns {Array<{at: number, it: Object, presets: Array<Object>}>} The plugin's presets that
     *   Add values offers (presetItems): none on an owner's card, whose own presets are its owner's.
     */
    function presetsIn(cx) {
        return cx.only === EVERY_ITEM ? presetItems(cx.plugin) : [];
    }

    /**
     * @param {Object} plugin A listed plugin. @param {Object} it One of its items.
     * @param {string} property One of the item's properties.
     * @param {AddPlace} [place] A place in the item's list (the first where none).
     * @returns {?Object} The source of that value there (plugin-values.js sourceOf), or null.
     */
    function itemSource(plugin, it, property, place) {
        return pluginValues.sourceOf({ plugin: plugin.uuid, id: pluginValues.valueId(it.category, it.item, property),
            position: place ? place.position : 1, instance: place ? place.instance : '' });
    }

    /**
     * @param {Object} it A listed item.
     * @returns {boolean} Whether Add values may list its values by the exact item: it has several
     *   entries, not in the order of time (plugin-values.js firstOnly), and a value beside their
     *   names (whichMayOffer).
     */
    function byExact(it) {
        return it.multiple && !pluginValues.firstOnly(it.category, it.item) && it.properties.some(function (property) {
            return property !== pluginValues.INSTANCE_NAME;
        });
    }

    /**
     * A place in an item's list, as Add values lists its values at it.
     * @typedef {Object} AddPlace
     * @property {string} code What a pick names it by: 'p' and its list position, or 'i' and its
     *   entry's id as a URI component.
     * @property {string} name Its name: '1st', 'Next event', or the entry's ('' for an item of one).
     * @property {string} now The entry there now ('' for none known).
     * @property {number} position Its list position, 0 for an exact item.
     * @property {string} instance The exact item's id ('' for a list position).
     * @property {string} entry The exact item's name, as a value keeps it.
     * @property {boolean} [other] Whether it is listed for the other Select by (placesShown).
     */

    // The place of an item of one entry.
    var FIRST_PLACE = { code: 'p1', name: '', now: '', position: 1, instance: '', entry: '' };

    /**
     * The places Add values lists an item's values at: the first alone for an item of one entry;
     * else by list position, each up to the item's last entry known or the furthest a value of it
     * is at (MAX_POSITION at most), with the entry there now; or by the exact item (exact, where
     * the item offers it: byExact), each entry it may pick by its name (namesOf), then those values
     * of it pick that the item's list has no more.
     * @param {Object} plugin A listed plugin. @param {Object} it One of its items.
     * @param {Array<?Object>} values The values the slot holds and ticks (AddContext values).
     * @param {boolean} exact Whether Select by is Exact item.
     * @returns {AddPlace[]}
     */
    function placesFor(plugin, it, values, exact) {
        var source = itemSource(plugin, it, it.properties[0]);
        var entries = source ? entriesOf(source) || [] : [];
        var mine = itemValues(plugin, it, values);
        var out = [];
        var kept;
        var names;
        var count;
        var p;
        if (!it.multiple || !source) { return [FIRST_PLACE]; }
        if (exact && byExact(it)) {
            kept = entries.filter(pluginValues.keptInstance);
            names = namesOf(kept);
            out = kept.map(function (one, i) {
                return { code: 'i' + encodeURIComponent(one.id), name: names[i], now: '', position: 0, instance: one.id,
                    entry: one.name };
            });
            mine.forEach(function (v) {
                if (v.id && !out.some(function (place) { return place.instance === v.id; })) {
                    out.push({ code: 'i' + encodeURIComponent(v.id), name: v.name || HELD_LABEL, now: '', position: 0,
                        instance: v.id, entry: v.name });
                }
            });
            return out;
        }
        count = Math.min(pluginValues.MAX_POSITION, Math.max.apply(null, [1, entries.length].concat(mine.map(function (v) {
            return v.position;
        }))));
        for (p = 1; p <= count; p++) {
            out.push({ code: 'p' + p, name: placeName(source, p), now: entries[p - 1] ? entries[p - 1].name : '', position: p,
                instance: '', entry: '' });
        }
        return out;
    }

    /**
     * @param {Object} plugin A listed plugin. @param {Object} it One of its items.
     * @param {Array<?Object>} values Values (AddContext values).
     * @returns {Object[]} Those of the item's.
     */
    function itemValues(plugin, it, values) {
        var uuid = plugin.uuid.toLowerCase();
        return values.filter(function (v) {
            var own = v && v.source === uuid ? pluginSlots.sourceOfValue(v) : null;
            return Boolean(own) && own.category === it.category && own.item === it.item;
        });
    }

    /**
     * The places Add values' values block lists an item's values at: those of its Select by
     * (placesFor), then each place of the other Select by that one of the item's values is held or
     * ticked at, marked other. Done so takes out or puts in nothing the dialog does not show.
     * @param {Object} plugin A listed plugin. @param {Object} it One of its items.
     * @param {Array<?Object>} values The values the slot holds and ticks (AddContext values).
     * @param {boolean} exact Whether Select by is Exact item.
     * @returns {AddPlace[]}
     */
    function placesShown(plugin, it, values, exact) {
        var out = placesFor(plugin, it, values, exact);
        var mine = itemValues(plugin, it, values);
        if (!it.multiple || !byExact(it)) { return out; }
        placesFor(plugin, it, values, !exact).forEach(function (place) {
            var held = mine.some(function (v) {
                return place.instance ? v.id === place.instance : !v.id && v.position === place.position;
            });
            if (held && !out.some(function (one) { return one.code === place.code; })) {
                out.push(Object.assign({}, place, { other: true }));
            }
        });
        return out;
    }

    /**
     * A value of a plugin's item at a place, as a slot keeps it (plugin-value-slots.js SlotValue),
     * with its plugin's name and its own, which the page shows while the phone lists neither.
     * @param {Object} plugin A listed plugin. @param {Object} it One of its items.
     * @param {string} property One of the item's properties. @param {AddPlace} place The place.
     * @param {string} [decimals] The digits after the point it shows ('' for As sent).
     * @returns {Object}
     */
    function ownValueOf(plugin, it, property, place, decimals) {
        var id = pluginValues.valueId(it.category, it.item, property);
        var listedValue = valueIn(plugin, id);
        return { source: plugin.uuid.toLowerCase(), path: id, position: place.position, id: place.instance,
            name: pluginSlots.cutText(place.entry, pluginSlots.NAME_MAX), format: '', decimals: decimals || '',
            pluginName: pluginSlots.cutText(plugin.name, pluginSlots.NAME_MAX),
            valueName: pluginSlots.cutText(listedValue ? listedValue.label : labelOf(property), pluginSlots.NAME_MAX) };
    }

    /**
     * @param {Object} listedValue A complication as Add value lists it (complicationValues).
     * @returns {Object} It as a slot keeps it (plugin-value-slots.js SlotValue): by its place alone,
     *   which the Pebble app may fill with another.
     */
    function complicationValueOf(listedValue) {
        var source = pluginValues.sourceOf({ plugin: pluginValues.PREFERENCES, id: listedValue.id });
        return { source: 'c' + (source ? source.complication : 0), path: '', position: 1, id: '', name: '', format: '',
            decimals: '', pluginName: '', valueName: '' };
    }

    /**
     * @param {?Object} a A slot's value, or null. @param {Object} b Another.
     * @returns {boolean} Whether both are the same value at the same place: the same source and
     *   path, and the same exact item, else the same list position.
     */
    function samePlace(a, b) {
        return Boolean(a) && a.source === b.source && a.path === b.path
            && (a.id || b.id ? a.id === b.id : a.position === b.position);
    }

    /**
     * How a value stands among Add values' ticks.
     * @param {Object} slot The slot. @param {{unticked: number[], added: Object[]}} ticks The ticks.
     * @param {Object} value A value at a place (ownValueOf, complicationValueOf).
     * @returns {{n: number, k: number, on: boolean}} Its number among the slot's values (0 for
     *   none), its place among the values ticked to add (-1 for none), and whether it is ticked:
     *   the slot holds it and it is not unticked, or it is ticked to add.
     */
    function tickOf(slot, ticks, value) {
        var n = 0;
        var k = -1;
        slot.values.forEach(function (v, i) { if (!n && samePlace(v, value)) { n = i + 1; } });
        ticks.added.forEach(function (v, i) { if (k === -1 && samePlace(v, value)) { k = i; } });
        return { n: n, k: k, on: (n > 0 && ticks.unticked.indexOf(n) === -1) || k !== -1 };
    }

    /**
     * The slot as Done leaves it: its values unticked taken out with their tokens (value-cards.js
     * takeOut, from the last, the caret kept in its place among what is left), then the ones
     * ticked to add put in at the caret, each after the one before (addValue).
     * @param {Object} slot The slot.
     * @param {{unticked: number[], added: Object[], at: ?number}} ticks The ticks.
     * @returns {?{text: string, values: Array<?Object>, at: ?number}} null where one does not fit.
     */
    function placedTicks(slot, ticks) {
        var out = { text: slot.text, values: slot.values, at: ticks.at };
        var i;
        ticks.unticked.slice().sort(function (a, b) { return b - a; }).forEach(function (n) {
            out = valueCards.takeOut(out.text, out.values, n, out.at);
        });
        for (i = 0; i < ticks.added.length && out; i++) { out = valueCards.addValue(out.text, out.values, ticks.added[i], out.at); }
        return out;
    }

    /**
     * The slot as Done leaves it (placedTicks), its values as the slot may keep them
     * (plugin-value-slots.js fitValues: the names kept for the page go first).
     * @param {Object} slot The slot.
     * @param {{unticked: number[], added: Object[], at: ?number}} ticks The ticks.
     * @returns {?{text: string, values: Array<?Object>, at: ?number}} null where one does not fit,
     *   or the values cost the settings more than they may.
     */
    function afterTicks(slot, ticks) {
        var out = placedTicks(slot, ticks);
        var kept = out ? pluginSlots.fitValues(out.values) : null;
        return kept ? { text: out.text, values: kept, at: out.at } : null;
    }

    /**
     * @param {Object} slot The slot. @param {Object} ticks The ticks.
     * @param {Object[]} values Values to tick (ownValueOf, complicationValueOf).
     * @returns {{unticked: number[], added: Object[], at: ?number}} The ticks with them ticked: the
     *   slot's ones ticked again, the others to add, each after the last.
     */
    function withTicked(slot, ticks, values) {
        var next = { unticked: ticks.unticked.slice(), added: ticks.added.slice(), at: ticks.at };
        values.forEach(function (value) {
            var state = tickOf(slot, next, value);
            if (state.on) { return; }
            if (state.n) { next.unticked.splice(next.unticked.indexOf(state.n), 1); } else { next.added.push(value); }
        });
        return next;
    }

    /**
     * @param {Object} slot The slot. @param {Object} ticks The ticks.
     * @param {Object[]} values Values to untick.
     * @returns {{unticked: number[], added: Object[], at: ?number}} The ticks with them unticked: the
     *   slot's ones to take out, the others no more to add.
     */
    function withUnticked(slot, ticks, values) {
        var next = { unticked: ticks.unticked.slice(), added: ticks.added.slice(), at: ticks.at };
        values.forEach(function (value) {
            var state = tickOf(slot, next, value);
            if (state.n && next.unticked.indexOf(state.n) === -1) { next.unticked.push(state.n); }
            if (state.k !== -1) { next.added.splice(state.k, 1); }
        });
        return next;
    }

    /**
     * @param {AddContext} cx The draw. @param {Object[]} values Values.
     * @returns {string} Why they cannot be ticked, in the card's words (wordsFor), '' where they
     *   can: the card would hold more than four values, its text has no room for them
     *   (placedTicks), or its values would cost the settings more than they may (afterTicks).
     */
    function whyNot(cx, values) {
        var words = wordsFor(cx.slotKey);
        var next = withTicked(cx.slot, cx.h, values);
        if (afterTicks(cx.slot, next)) { return ''; }
        if (placedTicks(cx.slot, next)) { return words.fullRoom; }
        return cx.slot.values.length - next.unticked.length + next.added.length > pluginSlots.MAX_VALUES
            ? words.fullValues : words.fullText;
    }

    /**
     * A value's box to tick (value-cards.js TicksModel rows, kind 'tick'): what it shows now, as
     * the slot holds it, as it is ticked to add, or as it would show; that the slot shows it
     * already, or why it cannot be ticked; and, ticked to add, its Format and Decimals (not on an
     * owner's card).
     * @param {AddContext} cx The draw. @param {Object} value The value at its place.
     * @param {string} name Its name. @param {string} pick What a tap on it picks (tickedBy).
     * @param {boolean} under Whether it is of the place above it.
     * @param {string} unreadable Why WarnWeather may not read it ('' where it may).
     * @returns {Object}
     */
    function valueRow(cx, value, name, pick, under, unreadable) {
        var state = tickOf(cx.slot, cx.h, value);
        var shown = state.n ? cx.slot.values[state.n - 1] : state.k !== -1 ? cx.h.added[state.k] : value;
        var reading = readingOf(cx.S, cx.slot, shown, cx.now);
        var why = state.on ? '' : unreadable || whyNot(cx, [value]);
        // Ticked to add, its Format and Decimals; an owner's value has none, as on its screen (screenModel).
        var chips = state.k !== -1 && ownerOf(cx.slotKey) === null;
        return { kind: 'tick', name: name, on: state.on, note: why || (state.n ? wordsFor(cx.slotKey).shown : ''),
            off: Boolean(why),
            shown: rowShown(pageRead(pluginSlots.sourceOfValue(value)), [reading], [shown], cx.S, cx.now), under: under,
            pick: pick, format: chips ? formatPart(shown, reading, cx.S, cx.now) : null,
            decimals: chips ? decimalsPart(shown, reading, cx.S, cx.now) : null };
    }

    /**
     * A preset's box to tick: ticked where each of its values is, what they show now together, as
     * the preset writes them, and that the slot shows them already, or why they cannot be ticked.
     * @param {AddContext} cx The draw. @param {Object[]} values Its values at the place (ownValueOf).
     * @param {string} name Its name. @param {string} pick What a tap on it picks (tickedBy).
     * @param {boolean} under Whether it is of the place above it.
     * @returns {Object}
     */
    function presetRow(cx, values, name, pick, under) {
        var states = values.map(function (v) { return tickOf(cx.slot, cx.h, v); });
        var on = states.every(function (state) { return state.on; });
        var why = on ? '' : whyNot(cx, values);
        var readings = values.map(function (v) { return readingOf(cx.S, cx.slot, v, cx.now); });
        return { kind: 'tick', name: name, on: on, off: Boolean(why), under: under, pick: pick, format: null, decimals: null,
            note: why || (states.every(function (state) { return state.n > 0; }) ? wordsFor(cx.slotKey).shown : ''),
            shown: rowShown(pageRead(pluginSlots.sourceOfValue(values[0])), readings, values, cx.S, cx.now) };
    }

    /**
     * Add values' presets (the canvas's ValuesCard): of each item with presets (presetItems),
     * under its name where several have; for an item of several entries not in the order of time,
     * under a head for each place by list position (placesFor) with the entry there now. Each a
     * box to tick. While the phone reads an item (readsFor), its read line (readLine, with its
     * spinner) leads it, and the foot says how long a read takes and where it may ask to allow
     * the plugin (the canvas's StocksReading).
     * @param {Object} S Settings. @param {string} slotKey The slot's settings key. @param {number} now Now.
     * @returns {Object} value-cards.js TicksModel: no rows for a plugin with no presets.
     */
    function presetsModel(S, slotKey, now) {
        var cx = addContext(S, slotKey, now);
        var items = presetsIn(cx);
        var name = html.esc(cx.pluginName);
        var rows = [];
        var byPlace = null;
        var reading = false;
        items.forEach(function (one) {
            var it = one.it;
            var heads = it.multiple && !pluginValues.firstOnly(it.category, it.item);
            var source = itemSource(cx.plugin, it, it.properties[0]);
            var read = source ? readLine(source, cx.pluginName, now) : null;
            if (items.length > 1) { rows.push({ kind: 'title', text: labelOf(it.item) }); }
            if (read && read.wait) {
                rows.push({ kind: 'read', text: read.text, again: false, wait: true, pick: 'r' + one.at });
                reading = true;
            }
            if (heads && !byPlace) { byPlace = it; }
            (heads ? placesFor(cx.plugin, it, cx.values, false) : [FIRST_PLACE]).forEach(function (place) {
                if (heads) { rows.push({ kind: 'head', name: place.name, now: place.now }); }
                one.presets.forEach(function (preset, k) {
                    rows.push(presetRow(cx, preset.values.map(function (v) {
                        return ownValueOf(cx.plugin, it, v.property, place, v.decimals);
                    }), preset.name, 'P' + one.at + '.' + k + '.' + place.code, heads));
                });
            });
        });
        return { arg: slotKey, act: ADD_ACTS, rows: rows, foot: !rows.length ? ''
            : reading ? 'Reading values from ' + name + ' usually takes a few seconds. If your phone asks for '
                + 'permission to read ' + name + ', answer the prompt.'
            : (byPlace ? 'Presets follow the order of your ' + name + ' list, so the presets under 1st always show '
                + 'whichever ' + html.esc(wordsIn(byPlace.item)) + ' is first. ' : '') + PRESETS_FOOT };
    }

    /**
     * @param {AddContext} cx The draw. @param {Object} it An item. @param {AddPlace} place A place of it.
     * @returns {boolean} Whether one of the item's values is ticked there.
     */
    function tickedAt(cx, it, place) {
        return it.properties.some(function (property) { return tickOf(cx.slot, cx.h, ownValueOf(cx.plugin, it, property, place)).on; });
    }

    /**
     * @param {AddContext} cx The draw. @param {Object} it An item. @param {AddPlace[]} places Its places.
     * @param {number} p One of them. @param {string} key Its fold's key (the item's place, '.', its code).
     * @returns {boolean} Whether it is folded open: as the user left it, else where one of the
     *   item's values is ticked there, or the first where none is ticked at a place of the Select by
     *   (placesShown: not one of the other's).
     */
    function placeOpen(cx, it, places, p, key) {
        var ticked;
        if (Object.prototype.hasOwnProperty.call(cx.h.open, key)) { return cx.h.open[key]; }
        ticked = places.map(function (place) { return tickedAt(cx, it, place); });
        return ticked[p] || (p === 0 && !places.some(function (place, i) { return !place.other && ticked[i]; }));
    }

    /**
     * @param {Object} plugin A listed plugin. @param {Object} it One of its items.
     * @returns {boolean} Whether its list has an entry an exact item may name (keptInstance).
     */
    function keptIn(plugin, it) {
        var source = itemSource(plugin, it, it.properties[0]);
        return Boolean(source) && (entriesOf(source) || []).some(pluginValues.keptInstance);
    }

    /**
     * Add values' values (the canvas's ValuesCard, under More options while the plugin has
     * presets): Select by where an item offers the exact item (byExact); then each item's, under its
     * name where the plugin has several: for one of several entries the line about the page's read
     * of it and its places (placesFor), each a fold over the item's values there (placeOpen); else
     * its values flat. The Preferences plugin's are the user's complications, flat, one WarnWeather
     * may not read greyed out with why. An owner's card offers its item's values alone, flat
     * (addItem).
     * @param {Object} S Settings. @param {string} slotKey The card's key. @param {number} now Now.
     * @returns {{model: Object, count: number}} value-cards.js TicksModel, and the rows its card's
     *   More options counts: Select by, the places and the flat values.
     */
    function valuesModel(S, slotKey, now) {
        var cx = addContext(S, slotKey, now);
        var plugin = cx.plugin;
        var rows = [];
        var count = 0;
        var offered;
        var exacts;
        if (plugin && offersComplications(plugin)) {
            valuesOf(plugin).forEach(function (listedValue, k) {
                rows.push(valueRow(cx, complicationValueOf(listedValue), listedValue.label, 'c' + k, false,
                    listedValue.unreadable || ''));
            });
            count = rows.length;
        } else if (plugin) {
            offered = plugin.items.map(function (it, i) { return addItem(cx, i); });
            exacts = offered.filter(function (it) { return Boolean(it) && byExact(it); });
            if (exacts.length) {
                rows.push({ kind: 'pickBy', exact: cx.h.exact, off: !exacts.some(function (it) { return keptIn(plugin, it); }) });
                count++;
            }
            offered.forEach(function (it, i) {
                var source;
                var read;
                var places;
                if (!it) { return; }
                source = itemSource(plugin, it, it.properties[0]);
                read = it.multiple && source ? readLine(source, plugin.name, now) : null;
                places = placesShown(plugin, it, cx.values, cx.h.exact);
                if (offered.filter(Boolean).length > 1) { rows.push({ kind: 'title', text: labelOf(it.item) }); }
                if (read) { rows.push({ kind: 'read', text: read.text, again: read.again, wait: read.wait, pick: 'r' + i }); }
                places.forEach(function (place, p) {
                    var key = i + '.' + place.code;
                    var open = !it.multiple || placeOpen(cx, it, places, p, key);
                    if (it.multiple) { rows.push({ kind: 'place', name: place.name, now: place.now, open: open, pick: 'f' + key }); }
                    if (it.multiple) { count++; }
                    if (!open) { return; }
                    it.properties.forEach(function (property, j) {
                        if (place.instance && property === pluginValues.INSTANCE_NAME) { return; }
                        rows.push(valueRow(cx, ownValueOf(plugin, it, property, place), valueName(it.category, it.item, property),
                            'v' + i + '.' + j + '.' + place.code, it.multiple, ''));
                        if (!it.multiple) { count++; }
                    });
                });
            });
        }
        return { model: { arg: slotKey, act: ADD_ACTS, rows: rows,
            foot: rows.length ? VALUES_FOOT : '' }, count: count };
    }

    /**
     * Read the items of the plugin Add values is for whose rows show their entries or presets, each
     * once (readItem): their places then name the entry there now, and each box shows what it
     * shows. Never the Preferences plugin's, nor an owner's, whose values read the entry the
     * owner picks (readingOf).
     * @param {Object} S Settings. @param {string} slotKey The card's key.
     * @returns {void}
     */
    function readsFor(S, slotKey) {
        var plugin = pluginOf(heldFor(S, slotKey).plugin);
        if (!plugin || offersComplications(plugin) || ownerOf(slotKey)) { return; }
        plugin.items.forEach(function (it) {
            var source = itemSource(plugin, it, it.properties[0]);
            if (source && !pageRead(source) && (it.multiple || knownValues.presetsOf(it.category, it.item, it.properties).length)) {
                readItem(source);
            }
        });
    }

    /**
     * Add values' presets card's block (PConf.blocks 'pluginValueAddPresets'). Its first draw reads
     * the plugin's items (readsFor).
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} ud userData.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {string} HTML ('' for a plugin with no presets).
     */
    function presetsCard(S, env, ud, args) {
        var model;
        readsFor(S, args.slotKey);
        model = presetsModel(S, args.slotKey, Date.now());
        return model.rows.length ? valueCards.ticksHtml(model) : '';
    }

    /**
     * Add values' values block (PConf.blocks 'pluginValueAddValues'), with the rows its card's More
     * options counts. Its first draw reads the plugin's items (readsFor).
     * @param {Object} S Settings. @param {Object} env Platform env. @param {Object} ud userData.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {(string|{html: string, rows: number})} '' for none.
     */
    function valuesCard(S, env, ud, args) {
        var drawn;
        readsFor(S, args.slotKey);
        drawn = valuesModel(S, args.slotKey, Date.now());
        return drawn.model.rows.length ? { html: valueCards.ticksHtml(drawn.model), rows: drawn.count } : '';
    }

    /**
     * Whether Add values offers presets of the plugin it is for (when resolver
     * 'pluginValueAddQuick', presetsIn): its values then wait under More options.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's card.
     * @returns {boolean}
     */
    function addQuick(S, env, args) {
        return presetsIn(addContext(S, args.slotKey, Date.now())).length > 0;
    }

    /**
     * Whether Add values' More options open by themselves (when resolver 'pluginValueAddOwn'): the
     * slot holds a value of the plugin that its presets don't show, an exact item's, a value no
     * preset has, or a place in the order of time past the first.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function addOwn(S, env, args) {
        var cx = addContext(S, args.slotKey, Date.now());
        return presetsIn(cx).some(function (one) {
            return cx.values.some(function (v) {
                var own = v && v.source === cx.h.plugin ? pluginSlots.sourceOfValue(v) : null;
                if (!own || own.category !== one.it.category || own.item !== one.it.item) { return false; }
                return Boolean(v.id) || (v.position > 1 && pluginValues.firstOnly(own.category, own.item))
                    || !one.presets.some(function (preset) {
                        return preset.values.some(function (pv) { return pv.property === own.property; });
                    });
            });
        });
    }

    /**
     * Add values' kicker (display resolver 'pluginValueAddKicker'): the slot's dialog; '' for an
     * owner's card, whose dialog under it names it (the engine's kicker).
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's card.
     * @returns {string}
     */
    function addKicker(S, env, args) {
        return ownerOf(args.slotKey) ? '' : SLOT_KICKER;
    }

    /**
     * @param {Object} S Settings. @param {*} arg An Add values tap's argument: the slot's settings
     *   key, '/', what it picks, and a chip's code after a second '/'.
     * @returns {?Object} The draw (AddContext) with the pick and the chip, or null for no such slot
     *   or no plugin. Its ticks are the ones the tap changes (held).
     */
    function addTap(S, arg) {
        var parts = String(arg).split('/');
        var cx;
        if (!holdsCard(parts[0])) { return null; }
        cx = addContext(S, parts[0], Date.now());
        if (!cx.plugin) { return null; }
        held = cx.h;
        cx.pick = parts[1] || '';
        cx.chip = parts.slice(2).join('/');
        return cx;
    }

    /**
     * @param {AddContext} cx A tap. @param {Object} it An item. @param {string} code A place's code.
     * @returns {?AddPlace} The item's place the code names: the first of an item of one entry,
     *   else one placesFor lists, by list position or by exact item as the code says.
     */
    function placeFor(cx, it, code) {
        if (!it.multiple) { return code === FIRST_PLACE.code ? FIRST_PLACE : null; }
        return placesFor(cx.plugin, it, cx.values, code.charAt(0) === 'i').filter(function (place) {
            return place.code === code;
        })[0] || null;
    }

    // A tick's pick (valueRow, presetRow): 'v', the item's place among the plugin's items, '.', the
    // property's among its properties, '.', the place's code; 'P' and the preset's in place of the
    // property's.
    var TICK_PICK = /^([vP])(\d+)\.(\d+)\.([pi].*)$/;

    /**
     * The values a tick's pick names: a value of an item at a place, a preset's values there, or
     * the k-th complication ('c' and k).
     * @param {Object} cx A tap (addTap).
     * @returns {?{values: Object[], unreadable: string}} The values, and why WarnWeather may not read
     *   them ('' where it may); null for none.
     */
    function tickedBy(cx) {
        var m = TICK_PICK.exec(cx.pick);
        var own = !offersComplications(cx.plugin);
        var it = m && own ? addItem(cx, Number(m[2])) : null;
        var place = it ? placeFor(cx, it, m[4]) : null;
        var listedValue;
        var preset;
        var presets;
        if (!own && /^c\d+$/.test(cx.pick)) {
            listedValue = valuesOf(cx.plugin)[Number(cx.pick.slice(1))];
            return listedValue ? { values: [complicationValueOf(listedValue)], unreadable: listedValue.unreadable || '' } : null;
        }
        if (!place) { return null; }
        if (m[1] === 'v') {
            return Number(m[3]) < it.properties.length
                ? { values: [ownValueOf(cx.plugin, it, it.properties[Number(m[3])], place)], unreadable: '' } : null;
        }
        presets = presetsIn(cx).filter(function (one) { return one.at === Number(m[2]); })[0];
        preset = presets ? presets.presets[Number(m[3])] : null;
        return preset ? { unreadable: '', values: preset.values.map(function (v) {
            return ownValueOf(cx.plugin, it, v.property, place, v.decimals);
        }) } : null;
    }

    /**
     * A box tapped (action 'pluginValueAddTick'): a value, or a preset's values, ticked where one
     * of them is not yet, else all unticked. A tick past four values, one the slot text has no
     * room for, or one WarnWeather may not read is refused (its row says why).
     * @param {string} arg The tap's argument (addTap). @param {Object} S Settings.
     * @returns {boolean} Whether the ticks changed: the dialog is drawn again.
     */
    function addTick(arg, S) {
        var cx = addTap(S, arg);
        var picked = cx ? tickedBy(cx) : null;
        var next;
        if (!picked) { return false; }
        if (picked.values.every(function (v) { return tickOf(cx.slot, cx.h, v).on; })) {
            next = withUnticked(cx.slot, cx.h, picked.values);
        } else {
            next = withTicked(cx.slot, cx.h, picked.values);
            if (picked.unreadable || !afterTicks(cx.slot, next)) { return false; }
        }
        cx.h.unticked = next.unticked;
        cx.h.added = next.added;
        return true;
    }

    /**
     * @param {Object} cx A tap whose pick names one value (tickedBy).
     * @returns {number} Its place among the values ticked to add, -1 for none.
     */
    function addedAt(cx) {
        var picked = tickedBy(cx);
        return picked && picked.values.length === 1 ? tickOf(cx.slot, cx.h, picked.values[0]).k : -1;
    }

    /**
     * A Format chip of a value ticked to add (action 'pluginValueAddFormat'): the format, where its
     * reading offers it (value-format.js formatFor); Auto ('') too.
     * @param {string} arg The tap's argument, '/' and the format's code. @param {Object} S Settings.
     * @returns {boolean} Whether the value changed.
     */
    function addFormat(arg, S) {
        var cx = addTap(S, arg);
        var k = cx ? addedAt(cx) : -1;
        var value = k !== -1 ? cx.h.added[k] : null;
        if (!value || valueFormat.formatFor(readingOf(S, cx.slot, value, cx.now), cx.chip) !== cx.chip) { return false; }
        cx.h.added[k] = Object.assign({}, value, { format: cx.chip });
        return true;
    }

    /**
     * A Decimals chip of a value ticked to add (action 'pluginValueAddDecimals'): As sent ('') or 0
     * to 3 (value-format.js DECIMALS).
     * @param {string} arg The tap's argument, '/' and the choice. @param {Object} S Settings.
     * @returns {boolean} Whether the value changed.
     */
    function addDecimals(arg, S) {
        var cx = addTap(S, arg);
        var k = cx ? addedAt(cx) : -1;
        if (k === -1 || valueFormat.DECIMALS.indexOf(cx.chip) === -1) { return false; }
        cx.h.added[k] = Object.assign({}, cx.h.added[k], { decimals: cx.chip });
        return true;
    }

    /**
     * A place's fold (action 'pluginValueAddFold'): 'f', the item's place among the plugin's items,
     * '.', the place's code; it opens or shuts.
     * @param {string} arg The tap's argument. @param {Object} S Settings.
     * @returns {boolean} Whether it moved.
     */
    function addFold(arg, S) {
        var cx = addTap(S, arg);
        var m = cx ? /^f(\d+)\.([pi].*)$/.exec(cx.pick) : null;
        var it = m ? addItem(cx, Number(m[1])) : null;
        var places = it && it.multiple ? placesShown(cx.plugin, it, cx.values, cx.h.exact) : [];
        var p = places.map(function (place) { return place.code; }).indexOf(m ? m[2] : '');
        if (p === -1) { return false; }
        cx.h.open[m[1] + '.' + m[2]] = !placeOpen(cx, it, places, p, m[1] + '.' + m[2]);
        return true;
    }

    /**
     * Select by (action 'pluginValueAddPickBy'): 'list' lists the places by list position, 'item' by
     * exact item, where an item's list has an entry one may name (keptIn).
     * @param {string} arg The tap's argument. @param {Object} S Settings.
     * @returns {boolean} Whether it changed.
     */
    function addPickBy(arg, S) {
        var cx = addTap(S, arg);
        var exact = Boolean(cx) && cx.pick === 'item';
        if (!cx || (cx.pick !== 'list' && !exact) || cx.h.exact === exact) { return false; }
        if (exact && offersComplications(cx.plugin)) { return false; }
        if (exact && !cx.plugin.items.some(function (listedItem, i) {
            var it = addItem(cx, i);
            return Boolean(it) && byExact(it) && keptIn(cx.plugin, it);
        })) { return false; }
        cx.h.exact = exact;
        return true;
    }

    /**
     * Refresh (action 'pluginValueAddRead'): 'r' and the item's place among the plugin's items;
     * the item read on the phone (readItem).
     * @param {string} arg The tap's argument. @param {Object} S Settings.
     * @returns {boolean} true: the line says it reads.
     */
    function addRead(arg, S) {
        var cx = addTap(S, arg);
        var m = cx ? /^r(\d+)$/.exec(cx.pick) : null;
        var it = m ? addItem(cx, Number(m[1])) : null;
        var source = it ? itemSource(cx.plugin, it, it.properties[0]) : null;
        if (!source) { return false; }
        readItem(source);
        return true;
    }

    /**
     * Done on Add values (its section's onDone 'pluginValueAddDone': Done, ‹, Escape or the
     * phone's Back, never ×): its ticks go into the card (afterTicks), and the caret goes after the
     * last value added, for the next. The first value of an empty slot starts it on its own Look and
     * icon where it holds those a slot starts on (startOf), and they fit its values (fitSlot); an
     * owner's card keeps its own. Add values lets go of its plugin and its ticks.
     * @param {string} slotKey The card's key (the dialog's argument).
     * @param {Object} S Settings (mutated).
     * @returns {void}
     */
    function addDone(slotKey, S) {
        var empty = startOf(null);
        var keys;
        var cx;
        var done;
        if (!holdsCard(slotKey)) { return; }
        cx = addContext(S, slotKey, Date.now());
        done = afterTicks(cx.slot, cx.h);
        S[slotKey + ADD_PLUGIN_PART] = '';
        held = heldAnew(S, null, null, null);
        if (!done || (!cx.h.unticked.length && !cx.h.added.length)) { return; }
        keys = catalog.pluginValueKeys(slotKey);
        if (!ownerOf(slotKey) && !cx.slot.values.length && pluginValues.lookOf(cx.slot) === empty.look
                && pluginValues.iconName(cx.slot) === empty.icon) {
            S[keys.look] = startOf(listedValueOf(done.values[0])).look;
            S[keys.icon] = startOf(listedValueOf(done.values[0])).icon;
        }
        S[keys.text] = done.text;
        S[keys.values] = pluginSlots.formatValues(done.values);
        if (cx.h.added.length) { valueCards.placeCaret(slotKey, done.at); }
        fitSlot(S, slotKey);
    }

    /**
     * Whether a slot's Bold waits under More options (when resolver 'pluginValueQuickSetup'): it
     * has values, and each of them is one WarnWeather supports (known-values.js supports).
     * @param {Object} S Settings.
     * @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's slot.
     * @returns {boolean}
     */
    function quickSetup(S, env, args) {
        var values = pluginSlots.slotOf(S, args.slotKey).values;
        return values.length > 0 && values.every(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            return Boolean(source) && source.complication === null
                && knownValues.supports(source.category, source.item, source.property);
        });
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
     * complication's under the Preferences plugin), each with an Updates row; the Pebble app's own,
     * which tell WarnWeather themselves (plugin-values.js readsLive); and those an app reads at its
     * own rhythm, which no row sets (app-slots.js fixedEvery: the Tide).
     * @param {Object} slot A slot (plugin-value-slots.js slotOf).
     * @returns {{scheduled: string[], live: string[], fixed: string[]}}
     */
    function pluginsOf(slot) {
        var out = { scheduled: [], live: [], fixed: [] };
        slot.values.forEach(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            var uuid = source ? pluginSlots.pluginOf(value).toLowerCase() : null;
            var list = pluginValues.readsLive(source) ? out.live
                : uuid && appSlots.fixedEvery(uuid) !== null ? out.fixed : out.scheduled;
            if (uuid && list.indexOf(uuid) === -1) { list.push(uuid); }
        });
        return out;
    }

    /**
     * @param {Object} slot A slot (plugin-value-slots.js slotOf).
     * @param {string} uuid One of the plugins its values are read from (pluginsOf).
     * @returns {string} Its name: Complications for the Preferences plugin, the one the phone
     *   listed, else one a value of it keeps (plugin-value-slots.js names), else 'this plugin'
     *   (capitalize it where it starts a label or a sentence).
     */
    function namedPlugin(slot, uuid) {
        var plugin = pluginOf(uuid);
        var kept = slot.values.filter(function (value) {
            return Boolean(value) && value.source.toLowerCase() === uuid && Boolean(value.pluginName);
        })[0];
        if (uuid === pluginValues.PREFERENCES) { return 'Complications'; }
        return (plugin && plugin.name) || (kept && kept.pluginName) || 'this plugin';
    }

    /**
     * Fill each slot's page-only Updates rows (updatesKey) with the choice of the plugin each one
     * sets (pluginsOf scheduled, EVERY_KEY; where none is set, its default: app-slots.js
     * everyDefault), at every render (PConf.hooks.onRender): its plugin changes as values come and
     * go, and another slot's dialog may set it.
     * @param {{S: Object}} ctx The render's context.
     * @returns {void}
     */
    function syncUpdates(ctx) {
        var S = ctx.S;
        var everies = pluginSlots.everiesOf(S[pluginSlots.EVERY_KEY]);
        catalog.everySlotKey().forEach(function (slotKey) {
            var scheduled;
            scheduled = pluginsOf(pluginSlots.slotOf(S, slotKey)).scheduled;
            for (var n = 1; n <= pluginSlots.MAX_VALUES; n++) {
                S[updatesKey(slotKey, n)] = everies[scheduled[n - 1]] || appSlots.everyDefault(scheduled[n - 1]);
            }
        });
    }

    /**
     * @param {Object} S Settings.
     * @param {{slotKey: string, n: number}} args A slot's Updates row.
     * @returns {?string} The plugin it sets (pluginsOf scheduled), or null for none.
     */
    function updatesPlugin(S, args) {
        return pluginsOf(pluginSlots.slotOf(S, args.slotKey)).scheduled[args.n - 1] || null;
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
        return uuid && pluginsOf(slot).scheduled.length > 1 ? 'Updates: ' + html.capitalize(namedPlugin(slot, uuid))
            : 'Updates';
    }

    /**
     * @param {Object} slot A slot. @param {string[]} live The Pebble app's own plugins it reads
     *   (pluginsOf live).
     * @returns {string} That they tell WarnWeather themselves, by name.
     */
    function liveWords(slot, live) {
        var names = html.capitalize(html.andList(live.map(function (uuid) { return namedPlugin(slot, uuid); })));
        return live.length > 1 ? names + ' send changes to WarnWeather as they happen.'
            : names + ' sends changes to WarnWeather as they happen.';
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
        text = uuid === pluginValues.PREFERENCES ? 'How often WarnWeather reads your complications.'
            : 'How often WarnWeather reads ' + namedPlugin(slot, uuid) + '.';
        if (args.n === plugins.scheduled.length && plugins.live.length) { text += ' ' + liveWords(slot, plugins.live); }
        return html.esc(text);
    }

    /**
     * onChange of an Updates row: its plugin's choice for every slot (EVERY_KEY), the default
     * kept as none (an app's plugin's is the app's: app-slots.js everyDefault), and the choices of
     * plugins no slot reads at their Updates dropped, so the setting holds one for each plugin the
     * slots read at most.
     * @param {Object} S Settings (mutated).
     * @param {string} oldV The choice before. @param {string} newV The choice now.
     * @param {Object} env Platform env. @param {string} key The row's key.
     * @param {{slotKey: string, n: number}} args The row (its onChangeArgs).
     * @returns {void}
     */
    function updatesPicked(S, oldV, newV, env, key, args) {
        var uuid = updatesPlugin(S, args);
        var everies = pluginSlots.everiesOf(S[pluginSlots.EVERY_KEY]);
        var read = {};
        if (!uuid) { return; }
        catalog.everySlotKey().forEach(function (slotKey) {
            pluginsOf(pluginSlots.slotOf(S, slotKey)).scheduled.forEach(function (one) { read[one] = true; });
        });
        Object.keys(everies).forEach(function (one) {
            if (!read[one]) { delete everies[one]; }
        });
        if (newV === appSlots.everyDefault(uuid) || pluginValues.EVERY_CHOICES.indexOf(newV) === -1) {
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
        var plugins = pluginsOf(pluginSlots.slotOf(S, args.slotKey));
        return plugins.live.length > 0 && !plugins.scheduled.length;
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
        var names = html.capitalize(html.andList(live.map(function (uuid) { return namedPlugin(slot, uuid); })));
        var calendar = slot.values.every(function (value) {
            var source = pluginSlots.sourceOfValue(value);
            return !source || source.category === 'calendar';
        });
        return html.esc((calendar ? 'As soon as an event starts, ends, or moves. ' : 'As soon as a value changes. ')
            + (live.length > 1 ? names + ' are part of the Pebble app and send changes directly'
                : names + ' is part of the Pebble app and sends changes directly') + ', which uses almost no battery.');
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
     * Whether a dialog's card is an owner's (when resolver 'pluginValueOwned'): Add values then has
     * no Plugin row, since all of the card's values are of its owner's item.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{slotKey: string}} args The dialog's card.
     * @returns {boolean}
     */
    function owned(S, env, args) {
        return ownerOf(args.slotKey) !== null;
    }

    /**
     * The Updates row's list (plugin-values.js EVERY_CHOICES).
     * @returns {Array<Array>} [label, value] options.
     */
    function everyOptions() {
        return pluginValues.EVERY_CHOICES.map(function (every) { return [EVERY_LABELS[every], every]; });
    }

    if (PConf && PConf.optionsResolvers) {
        PConf.hintResolvers.register('pluginValueIconHint', iconHint);
        PConf.optionsResolvers.register('pluginValueIcons', iconOptions);
        PConf.pictureResolvers.register('pluginValueIconPicture', iconPicture);
        PConf.onChange.register('pluginValueIconPicked', iconPicked);
        PConf.optionsResolvers.register('pluginValueEveries', everyOptions);
        PConf.hintResolvers.register('pluginValueMuninnNote', function () { return MUNINN_NOTE; });
        PConf.onChange.register('pluginValueFit', fitPicked);
        PConf.whenResolvers.register('pluginValueFromMuninn', fromMuninn);
        PConf.whenResolvers.register('pluginValueNeither', neitherPicked);
        PConf.optionsResolvers.register('pluginValueLooks', lookOptions);
        PConf.hintResolvers.register('pluginValueLookHint', lookHint);
        PConf.hintResolvers.register('pluginValueBoldHint', boldHint);
        PConf.whenResolvers.register('pluginValueQuickSetup', quickSetup);
        PConf.whenResolvers.register('pluginValueUpdatesShown', updatesShown);
        PConf.whenResolvers.register('pluginValueUpdatesNoted', updatesNoted);
        PConf.hintResolvers.register('pluginValueUpdatesLabel', updatesLabel);
        PConf.hintResolvers.register('pluginValueUpdatesHint', updatesHint);
        PConf.hintResolvers.register('pluginValueUpdatesNote', updatesNote);
        PConf.onChange.register('pluginValueUpdatesPicked', updatesPicked);
        PConf.optionsResolvers.register('pluginValueAddPlugins', addPlugins);
        PConf.onChange.register('pluginValueAddPlugin', addPluginPicked);
        PConf.whenResolvers.register('pluginValueAddQuick', addQuick);
        PConf.whenResolvers.register('pluginValueAddOwn', addOwn);
        PConf.whenResolvers.register('pluginValueOwned', owned);
        PConf.displayResolvers.register('pluginValueAddKicker', addKicker);
        PConf.displayResolvers.register('pluginValueValueTitle', screenTitle);
        PConf.displayResolvers.register('pluginValueValueKicker', screenKicker);
    }
    if (PConf && PConf.blocks) {
        PConf.blocks.register('pluginValueTextCard', textCard);
        PConf.blocks.register('pluginValueValueCard', screenCard);
        PConf.blocks.register('pluginValueAddPresets', presetsCard);
        PConf.blocks.register('pluginValueAddValues', valuesCard);
    }
    if (PConf && PConf.actions) {
        PConf.actions.pluginValueTakeOut = takeOutPicked;
        PConf.actions[SCREEN_ACTS.pickBy] = pickByPicked;
        PConf.actions[SCREEN_ACTS.read] = readAgain;
        PConf.actions[SCREEN_ACTS.place] = placePicked;
        PConf.actions[SCREEN_ACTS.format] = formatPicked;
        PConf.actions[SCREEN_ACTS.decimals] = decimalsPicked;
        PConf.actions.pluginValueRemove = removePicked;
        PConf.actions[ADD_ACTS.tick] = addTick;
        PConf.actions[ADD_ACTS.fold] = addFold;
        PConf.actions[ADD_ACTS.pickBy] = addPickBy;
        PConf.actions[ADD_ACTS.read] = addRead;
        PConf.actions[ADD_ACTS.format] = addFormat;
        PConf.actions[ADD_ACTS.decimals] = addDecimals;
        PConf.actions.pluginValueAddDone = addDone;
    }
    if (PConf && PConf.hooks) {
        PConf.hooks.onRender(syncUpdates);
        PConf.hooks.onRender(loadPlugins);
        PConf.hooks.onRender(function () { owed = false; });
        // The text cards' fields, wherever a dialog draws one: their typing writes the slot's text.
        // An answer that comes later draws the page again (drawAgain), once no field is typed in.
        PConf.hooks.onReady(function (ctx) {
            redraw = ctx.render;
            owed = false;
            if (typeof document === 'undefined' || !document.addEventListener) { return; }
            valueCards.wireFields(document, function (slotKey, typed, caret, composing) {
                textTyped(ctx, document, slotKey, typed, caret, composing);
            });
            wireOwed(document);
        });
    }

    var api = { addOwner: addOwner, holdsCard: holdsCard, owned: owned, MISSING: MISSING, agoText: agoText,
        drawAgain: drawAgain, userData: userData, listed: listed, pluginOf: pluginOf, emptyWhy: emptyWhy,
        pageRead: pageRead, readItem: readItem, entriesOf: entriesOf, exactEntry: exactEntry, exactOf: exactOf,
        namesOf: namesOf, readLine: readLine, readingOf: readingOf, drawnNow: drawnNow, listReading: listReading,
        ordinal: ordinal, listedValueOf: listedValueOf,
        everyOptions: everyOptions, EVERY_LABELS: EVERY_LABELS, NONE_SHOWN: NONE_SHOWN, BOLD_HINTS: BOLD_HINTS,
        fitSlot: fitSlot, MUNINN_NOTE: MUNINN_NOTE, labelOf: labelOf, fromMuninn: fromMuninn, iconOptions: iconOptions,
        loadPlugins: loadPlugins, pluginsLoading: pluginsLoading, EDIT_WAITS: EDIT_WAITS,
        iconHint: iconHint, iconPicture: iconPicture, iconPicked: iconPicked, NO_ICON: NO_ICON, boldHint: boldHint,
        chipOf: chipOf, cardOf: cardOf, textCard: textCard,
        textTyped: textTyped, takeOutPicked: takeOutPicked, quickSetup: quickSetup, pluralOf: pluralOf,
        syncUpdates: syncUpdates, updatesShown: updatesShown, updatesLabel: updatesLabel, updatesHint: updatesHint,
        updatesPicked: updatesPicked, updatesNoted: updatesNoted, updatesNote: updatesNote, UPDATES_PART: UPDATES_PART,
        addPlugins: addPlugins, addPluginPicked: addPluginPicked, ownSlotIn: ownSlotIn, presetsModel: presetsModel,
        valuesModel: valuesModel,
        presetsCard: presetsCard, valuesCard: valuesCard, addQuick: addQuick, addOwn: addOwn, addTick: addTick,
        addFold: addFold, addPickBy: addPickBy, addRead: addRead, addFormat: addFormat, addDecimals: addDecimals,
        addDone: addDone, ADD: ADD, ADD_ACTS: ADD_ACTS, ADD_PLUGIN_PART: ADD_PLUGIN_PART, barText: barText, barIcon: barIcon,
        SCREEN: SCREEN, screenModel: screenModel, valueAt: valueAt, screenCard: screenCard, screenTitle: screenTitle,
        screenKicker: screenKicker, pickByPicked: pickByPicked, placePicked: placePicked, formatPicked: formatPicked,
        decimalsPicked: decimalsPicked, readAgain: readAgain, removePicked: removePicked };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.PluginValuePage = api; }
})();
