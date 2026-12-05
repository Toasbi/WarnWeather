// src/pkjs/settings/domain/migrations/status-slots.js
//
// The status-slot migrations (1.8.0, 3.0.0, 3.3.0, and four in 3.5.0). Registry bodies (settings/domain/migrations/registry.js):
// run(blob, ctx) -> {changed, send}, mutating the blob in place; the runner in
// clay-migrations.js owns the marker, the save and the send.

var platformLib = require('../../../config-ui/lib/platform.js');   // isHrPlatform (emery + diorite)
var catalog = require('../../../status-bars/domain/status-line-catalog.js');   // every bar's slot keys
var pluginValues = require('../../../status-bars/domain/plugin-values.js');   // a Plugin value pick's source
var pluginSlots = require('../../../status-bars/domain/plugin-value-slots.js');   // its values and slot text
var appSlots = require('../../../status-bars/domain/app-slots.js');   // the apps with slots of their own
var nextEvent = require('../../../status-bars/domain/next-event.js');   // the Next event's Time window

/**
 * Upgrade the seeded health-line defaults to the HR-capable triple (emery +
 * diorite) (steps/sleep/hr). Only rewrites slots still holding the static
 * defaults, so a user's explicit choice is never clobbered.
 *
 * @param {Object} blob Stored settings, mutated in place.
 * @param {{platform: string}} ctx Runner context: the watch platform ('emery', 'basalt', ...).
 * @returns {{changed: boolean, send: boolean}}
 */
function migrateStatusLineHealthDefaults(blob, ctx) {
    if (!platformLib.isHrPlatform(ctx.platform)
            || blob.statusHealthLeft !== 'steps'
            || blob.statusHealthMid !== 'empty'
            || blob.statusHealthRight !== 'sleep') {
        return { changed: false, send: false };
    }
    blob.statusHealthMid = 'sleep';
    blob.statusHealthRight = 'hr';
    console.log('Migrated health status line to HR-capable defaults');
    return { changed: true, send: false };
}

/**
 * Existing installs stored statusTopRight = 'empty' while old builds always drew
 * the fixed battery corner. The corner is now the top-right slot (default
 * 'battery'), so a stored 'empty' would hide the battery on upgrade — map it to
 * 'battery'. A user's explicit non-empty choice is left alone.
 *
 * @param {Object} blob Stored settings, mutated in place.
 * @returns {{changed: boolean, send: boolean}}
 */
function migrateStatusTopRightBattery(blob) {
    if (blob.statusTopRight !== 'empty') {
        return { changed: false, send: false };
    }
    blob.statusTopRight = 'battery';
    console.log('Migrated top-right slot empty -> battery');
    return { changed: true, send: false };
}

// The slots whose default 3.0.0 changed, each with the default it had before, per display
// (status-line-catalog.js: the Forecast bar's right-hand slot everywhere; the top row's
// right-hand corner on emery and its left slot on the narrow watches).
var SLOT_DEFAULTS_BEFORE_2_7 = {
    emery: { statusForecastRight: 'aqi', statusTopRight: 'sun' },
    narrow: { statusForecastRight: 'aqi', statusTopLeft: 'empty' }
};

/**
 * 3.0.0 swapped air quality and sunrise/sunset between the Forecast bar and the top row
 * (the owner's, 2026-11-09). A slot nobody picked is stored nowhere (the settings page
 * saves the slots, an install that never saved it holds none), so the bake reads such a
 * slot's default, and the new defaults would move an upgrader's readings. This writes the
 * old default into each changed slot an existing install leaves unset: a changed default
 * is for a fresh install and a reset (clay-settings.js upgradeBackfill). A stored pick
 * stays. On a watch that did not say its platform only the Forecast bar's slot is
 * written: its old default was the same on every watch, the top row's was not.
 *
 * @param {Object} blob Stored settings, mutated in place.
 * @param {{knownPlatform: string, hadExistingInstall: boolean}} ctx Runner context.
 * @returns {{changed: boolean, send: boolean}}
 */
function keepSlotDefaults27(blob, ctx) {
    if (!ctx || !ctx.hadExistingInstall) { return { changed: false, send: false }; }
    var platform = ctx.knownPlatform || '';
    var before = SLOT_DEFAULTS_BEFORE_2_7[platform === 'emery' ? 'emery' : 'narrow'];
    var changed = false;
    Object.keys(before).forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(blob, key)) { return; }
        if (!platform && key !== 'statusForecastRight') { return; }
        blob[key] = before[key];
        changed = true;
    });
    // No send: the slots now hold what the watch already shows.
    return { changed: changed, send: false };
}

/**
 * 3.3.0 made the city slot's weather icon (citySlotIcon) on by default. A default alone
 * does not reach an existing install: it stores the explicit false the old default seeded,
 * so this switches it on once, for every install. The ledger's marker keeps it once: a
 * user who switches the icon off afterwards stays off. Asks for no send: the icon rides
 * the weather bake, which the next fetch runs.
 *
 * @param {Object} blob Stored settings, mutated in place.
 * @returns {{changed: boolean, send: boolean}}
 */
function migrateCitySlotIconOn(blob) {
    if (blob.citySlotIcon === true) { return { changed: false, send: false }; }
    blob.citySlotIcon = true;
    console.log('Migrated city slot weather icon on');
    return { changed: true, send: false };
}

/**
 * 3.3.0 made one slot item of each battery's two: the watch battery's percentage
 * ('batteryPct') is the Watch battery's Text look, and the phone battery without its icon
 * ('phoneBatteryPlain') the Phone battery's. A slot holding an old item takes the merged
 * one in its Text look, so every slot shows what it showed: the watch battery's Look is
 * the item's (every slot shows it alike), the phone battery's each slot's own (catalog
 * phoneBatteryLookKey), so one slot can keep the phone's icon while another shows none.
 *
 * No send: the lines bake to the bytes they had (the kind and the icon come from the Look
 * now).
 *
 * @param {Object} blob Stored settings, mutated in place.
 * @returns {{changed: boolean, send: boolean}}
 */
function mergeBatterySlots(blob) {
    var changed = false;
    catalog.everySlotKey().forEach(function (key) {
        if (blob[key] === 'batteryPct') {
            blob[key] = 'battery';
            blob.batterySlotLook = 'text';
            changed = true;
        } else if (blob[key] === 'phoneBatteryPlain') {
            blob[key] = 'phoneBattery';
            blob[catalog.phoneBatteryLookKey(key)] = 'text';
            changed = true;
        }
    });
    if (changed) { console.log('Migrated the battery slots onto their merged items'); }
    return { changed: changed, send: false };
}

/**
 * The Plugin value's settings before 3.5.0, one set for every slot that held the item, by the
 * names they have in a slot's (catalog pluginValueKeys).
 */
var SHARED_PLUGIN_VALUE_KEYS = { plugin: 'pluginValuePlugin', id: 'pluginValueId',
    icon: 'pluginValueIcon', every: 'pluginValueEvery' };

/**
 * The first of 3.5.0's two Plugin value steps: each slot gets a value of its own, its plugin,
 * value, Look, icon and Updates the slot's (catalog pluginValueKeys), where the item had one set
 * that every slot holding it showed. Each slot holding the item takes that set, so it shows what
 * it showed, and the set goes. The set's icon None was the value alone, which the Look's Text is,
 * where a slot starts; any other icon showed before the value, so the slot taking it takes the
 * Look Icon + text. A slot with a pick of its own, which only a blob a test build of 3.5.0 saved
 * can hold, keeps it whole: what it does not hold, the page left on its default. Where no slot holds the item the set goes too:
 * a slot that takes the item later starts on None, as a new one does.
 *
 * No send: the lines bake to the bytes they had, and the Clay message carries none of them.
 *
 * @param {Object} blob Stored settings, mutated in place.
 * @returns {{changed: boolean, send: boolean}}
 */
function movePluginValueIntoSlots(blob) {
    var names = Object.keys(SHARED_PLUGIN_VALUE_KEYS).filter(function (name) {
        return blob[SHARED_PLUGIN_VALUE_KEYS[name]] !== undefined;
    });
    if (!names.length) { return { changed: false, send: false }; }
    catalog.everySlotKey().forEach(function (key) {
        var keys = catalog.pluginValueKeys(key);
        var ownPick = Object.keys(keys).some(function (name) { return blob[keys[name]] !== undefined; });
        if (blob[key] !== 'pluginValue' || ownPick) { return; }
        names.forEach(function (name) {
            var shared = blob[SHARED_PLUGIN_VALUE_KEYS[name]];
            if (name === 'icon' && shared === 'none') { return; }
            blob[keys[name]] = shared;
            if (name === 'icon') { blob[keys.look] = 'both'; }
        });
    });
    names.forEach(function (name) { delete blob[SHARED_PLUGIN_VALUE_KEYS[name]]; });
    console.log('Migrated the Plugin value into its slots');
    return { changed: true, send: false };
}

/**
 * The parts of a slot's Plugin value settings (catalog pluginValueKeys) that its values and slot
 * text took over in 3.5.0: the plugin, the value of it, which of the plugin's entries, the label it
 * printed beside an icon that turns, and how often it was read.
 */
var RETIRED_PLUGIN_VALUE_PARTS = ['plugin', 'id', 'instance', 'label', 'every'];
var MINUTE_MS = 60 * 1000;

/**
 * @param {Object} blob Stored settings. @param {Object} keys A slot's Plugin value keys.
 * @returns {?Object} The slot's one value (plugin-value-slots.js SlotValue) from the settings it
 *   kept before 3.5.0: the value it picked at the first place in its item's list, or the entry
 *   it picked (Which), or the complication it picked; null where it picked none.
 */
function oldValueOf(blob, keys) {
    var source = pluginValues.sourceOf({ plugin: blob[keys.plugin], id: blob[keys.id],
        instance: blob[keys.instance] });
    if (!source) { return null; }
    return { source: source.complication !== null ? 'c' + source.complication : source.plugin.toLowerCase(),
        path: source.complication !== null ? '' : source.id, position: source.instance ? 0 : 1,
        id: source.instance, name: '', format: '', decimals: '', pluginName: '', valueName: '' };
}

/**
 * @param {Object} blob Stored settings. @param {Object} keys A slot's (catalog.pluginValueKeys).
 * @param {?Object<string, Object>} kept The values the phone keeps, by their source's key
 *   (migration ctx pluginValues), or none.
 * @returns {string} The label the slot printed before 3.5.0 in place of a value that is on or off
 *   (Icon + text with an icon that turns), the icon showing which: where the value it read last
 *   is on or off, or none was read (its Label row was offered for a value not known to be
 *   neither); '' where it printed none, or printed a value that is neither beside its icon.
 */
function printedLabel(blob, keys, kept) {
    var pick = { look: blob[keys.look], icon: blob[keys.icon] };
    var source = pluginValues.sourceOf({ plugin: blob[keys.plugin], id: blob[keys.id], instance: blob[keys.instance] });
    var value = source && kept && Object.prototype.hasOwnProperty.call(kept, source.key) ? kept[source.key] : null;
    var reading = value && typeof value === 'object' ? value.reading : null;
    if (pluginValues.lookOf(pick) !== 'both' || !pluginValues.turns(pluginValues.iconName(pick))) { return ''; }
    return reading && typeof reading.state !== 'boolean' ? '' : pluginValues.oneLine(blob[keys.label]);
}

/**
 * The second of 3.5.0's two Plugin value steps: each slot gets values and a slot text
 * (plugin-value-slots.js): up to four values, each at a place in its plugin's list or one entry
 * of it, among the user's own words. A
 * slot that kept the settings before them takes what it picked as its one value (oldValueOf), and
 * as its slot text that value alone, or the label alone where it printed the label in place of a
 * value that is on or off (printedLabel). Its Look and icon stay. How often a plugin is read is
 * the plugin's now, one setting for every slot (plugin-value-slots.js EVERY_KEY): the shortest
 * Updates of the slots that hold the item and read it on a schedule, so none of them is read less
 * often than it was, nor more: it is stored unless it is the plugin's default now
 * (app-slots.js everyDefault), so a slot that read Stocks hourly, as every slot did where none was
 * set, still does, though an app's plugin is read every 15 minutes by default. The old parts go.
 *
 * No send: the lines bake to the bytes they had, and the Clay message carries none of them.
 *
 * @param {Object} blob Stored settings, mutated in place.
 * @param {{pluginValues: Object<string, Object>}} [ctx] The migrations' ctx: the values the phone
 *   keeps (clay-migrations.js runMigrations).
 * @returns {{changed: boolean, send: boolean}}
 */
function movePluginValueOntoValues(blob, ctx) {
    var everies = pluginSlots.everiesOf(blob[pluginSlots.EVERY_KEY]);
    var lowest = {};
    var changed = false;
    catalog.everySlotKey().forEach(function (key) {
        var keys = catalog.pluginValueKeys(key);
        var held = RETIRED_PLUGIN_VALUE_PARTS.filter(function (part) { return blob[keys[part]] !== undefined; });
        var value = oldValueOf(blob, keys);
        var label = printedLabel(blob, keys, ctx ? ctx.pluginValues : null);
        var plugin;
        var every;
        if (!held.length) { return; }
        changed = true;
        // A slot already on its values keeps them: it read none of the old parts.
        if (typeof blob[keys.values] !== 'string') {
            blob[keys.values] = value ? pluginSlots.formatValues([value]) : '';
            if (label) { blob[keys.text] = pluginSlots.cutText(pluginSlots.asText(label), pluginSlots.TEXT_MAX); }
            else { delete blob[keys.text]; }
            if (value && blob[key] === 'pluginValue' && !pluginValues.readsLive(pluginSlots.sourceOfValue(value))) {
                plugin = pluginSlots.pluginOf(value).toLowerCase();
                every = pluginValues.everyMs({ every: blob[keys.every] });
                lowest[plugin] = plugin in lowest ? Math.min(lowest[plugin], every) : every;
            }
        }
        held.forEach(function (part) { delete blob[keys[part]]; });
    });
    // A plugin a slot on its values set already keeps the shorter of the two.
    Object.keys(lowest).forEach(function (plugin) {
        var mine = everies[plugin];
        var minutes = String((mine === undefined ? lowest[plugin]
            : Math.min(lowest[plugin], pluginValues.everyMs({ every: mine }))) / MINUTE_MS);
        if (mine !== undefined || minutes !== appSlots.everyDefault(plugin)) { everies[plugin] = minutes; }
    });
    if (!changed) { return { changed: false, send: false }; }
    if (Object.keys(everies).length) { blob[pluginSlots.EVERY_KEY] = pluginSlots.formatEveries(everies); }
    console.log('Migrated the Plugin value slots onto their values');
    return { changed: true, send: false };
}

/**
 * @param {Array<?Object>} values A Plugin value slot's values (plugin-value-slots.js slotOf).
 * @returns {?string} The item code of the app slot that shows them (app-slots.js APPS): the one
 *   whose app reads every one of them (fits), all of one plugin, and for the Next event, which
 *   shows the next event alone and reads only some of its properties, all of it (the first place,
 *   no exact event) and each a property it reads (APPS list); null for none.
 */
function appSlotFor(values) {
    var plugins = values.map(function (value) { return value ? pluginSlots.pluginOf(value).toLowerCase() : ''; });
    if (!values.length || plugins.some(function (plugin) { return !plugin || plugin !== plugins[0]; })) { return null; }
    return appSlots.codes().filter(function (code) {
        var app = appSlots.appOf(code);
        return appSlots.fits(app, values) && (!app.list || values.every(function (value) {
            return value.position === 1 && !value.id && app.list.indexOf(value.path.split('/')[2]) !== -1;
        }));
    })[0] || null;
}

/**
 * The third of 3.5.0's Plugin value steps (the owner's Q4, 5 Dec): a Plugin value slot whose values
 * all come from one app WarnWeather now gives a slot of its own (app-slots.js APPS: Stocks, Tide,
 * Netatmo Weather, Hue, Google Home and the Calendar) moves to that app's slot, keeping what it
 * showed: its values, its text, its Look and its icon, which the app's slot reads where the Plugin
 * value's did (status-line-catalog.js pluginValueKeys). It stays where it holds no values, values of
 * two plugins (Hue's beside Google Home's too), one WarnWeather can't read, a complication's, a
 * weather plugin's, or one of an item the app's slot doesn't read (appSlotFor); and a calendar slot
 * stays where it shows an event after the next, one exact event, or a property of an event the Next
 * event doesn't read (its location), which the Next event slot doesn't show. A calendar slot that
 * moves takes the Next event's Time window Any time and All-day events Show where none is set, so it
 * still shows the first event however far off, all day or not; and it is marked as keeping its own
 * words (status-line-catalog.js PLUGIN_VALUE_PARTS own), even those that read as a Show choice
 * ("{1}", the name), so it keeps them while its event is on (next-event.js drawn), where the Next
 * event's own choices show the time left. A Tide slot reads Tide at the app's own rhythm,
 * which no row sets (app-slots.js fixedEvery), so the Updates the plugin had goes.
 *
 * No send: an app slot bakes as the Plugin value slot did, of the same kind.
 *
 * @param {Object} blob Stored settings, mutated in place.
 * @returns {{changed: boolean, send: boolean}}
 */
function moveAppValuesIntoAppSlots(blob) {
    var everies = pluginSlots.everiesOf(blob[pluginSlots.EVERY_KEY]);
    var dropped = false;
    var changed = false;
    catalog.everySlotKey().forEach(function (key) {
        var values = blob[key] === 'pluginValue' ? pluginSlots.slotOf(blob, key).values : [];
        var code = values.length ? appSlotFor(values) : null;
        var plugin;
        if (!code) { return; }
        blob[key] = code;
        if (code === 'nextEvent' && blob[nextEvent.KEYS.window] === undefined) { blob[nextEvent.KEYS.window] = 'any'; }
        if (code === 'nextEvent' && blob[nextEvent.KEYS.allDay] === undefined) { blob[nextEvent.KEYS.allDay] = 'show'; }
        if (code === 'nextEvent') { blob[catalog.pluginValueKeys(key).own] = true; }
        plugin = pluginSlots.pluginOf(values[0]).toLowerCase();
        if (appSlots.fixedEvery(plugin) !== null && Object.prototype.hasOwnProperty.call(everies, plugin)) {
            delete everies[plugin];
            dropped = true;
        }
        changed = true;
    });
    if (!changed) { return { changed: false, send: false }; }
    if (dropped) { blob[pluginSlots.EVERY_KEY] = pluginSlots.formatEveries(everies); }
    console.log('Migrated the Plugin value slots of the supported apps into their slots');
    return { changed: true, send: false };
}

/**
 * The slot items that are no more: the Chance of precipitation and the Cloud cover, which 3.5.0's
 * test builds offered (the owner, 5 Dec: the radar tells the rain better, and the cloud cover can
 * go as well). The forecast graph keeps both readings.
 */
var RETIRED_SLOT_ITEMS = ['rainChance', 'cloud'];

/**
 * 3.5.0: a slot that holds a retired item (RETIRED_SLOT_ITEMS) is Empty, as the watch already shows
 * it: the bake packs a code the catalog doesn't know as an empty slot (status-line-catalog.js
 * resolveSelection). Without this the settings page would put the slot's default in its place and
 * store it at the next Save.
 *
 * No send: the line bakes as it did.
 *
 * @param {Object} blob Stored settings, mutated in place.
 * @returns {{changed: boolean, send: boolean}}
 */
function emptyRetiredWeatherSlots(blob) {
    var changed = false;
    catalog.everySlotKey().forEach(function (key) {
        if (RETIRED_SLOT_ITEMS.indexOf(blob[key]) === -1) { return; }
        blob[key] = 'empty';
        changed = true;
    });
    if (changed) { console.log('Migrated the retired weather slots to Empty'); }
    return { changed: changed, send: false };
}

module.exports = {
    migrateStatusLineHealthDefaults: migrateStatusLineHealthDefaults,
    migrateStatusTopRightBattery: migrateStatusTopRightBattery,
    keepSlotDefaults27: keepSlotDefaults27,
    migrateCitySlotIconOn: migrateCitySlotIconOn,
    mergeBatterySlots: mergeBatterySlots,
    movePluginValueIntoSlots: movePluginValueIntoSlots,
    movePluginValueOntoValues: movePluginValueOntoValues,
    moveAppValuesIntoAppSlots: moveAppValuesIntoAppSlots,
    emptyRetiredWeatherSlots: emptyRetiredWeatherSlots,
    RETIRED_SLOT_ITEMS: RETIRED_SLOT_ITEMS,
    SLOT_DEFAULTS_BEFORE_2_7: SLOT_DEFAULTS_BEFORE_2_7
};
