// src/pkjs/status-bars/adapter/plugin-value-page-read.js
//
// The settings page's read of a plugin's item while it is open: the answer to its pluginRead
// message (settings/adapter/page-messages.js), {type, plugin, category, item}. The item is read
// now, every value the Plugin value dialog lists of it (plugin-value-list.js listOf), of its
// first MAX_INSTANCES instances (of an item an app slot reads whole, the Calendar's events, its
// first plugin-values.js LIST_MOST, as the slot reads it), so the dialog can show what each of its
// values holds now. Only an item the dialog lists: never one this app may not read from the plugin
// (plugin-reads.js refusal), one that does something when it is read, nor any of the Preferences
// plugin's, whose complications are read by their place.
//
// The read is one with the slots' reads of the item (plugin-value-source.js readForPage): the
// plugin's script runs once for all of them, and the read counts in each slot's schedule.
//
// The answer: {at, instances: [{id, name, values: {property: reading}}]}, each instance's id as
// the plugin sent it (null for none), its name (plugin-values.js INSTANCE_NAME, '' for none),
// and each value's reading as a value keeps it (plugin-value-reads.js valueOf; null for none).
// Or {error: code}: NOT_LISTED, or the plugin system's (PLUGIN_UNAVAILABLE, PERMISSION_DENIED,
// TIMEOUT, ...). Another app's data: never logged.
//
// ES5 only (aplite's JavaScriptCore): var + function.

var pluginReader = require('./plugin-reader.js');
var pluginValueSource = require('./plugin-value-source.js');
var appSlots = require('../domain/app-slots.js');
var pluginValueList = require('../domain/plugin-value-list.js');
var pluginValueReads = require('../domain/plugin-value-reads.js');
var pluginValues = require('../domain/plugin-values.js');

/** What the log calls the reads (never a value: it is another app's data). */
var NAME = 'plugin-value';

/**
 * @param {Array<Object>} list The dialog's list (plugin-value-list.js listOf).
 * @param {*} message The page's message: {plugin, category, item}.
 * @returns {?{plugin: string, item: Object}} The item it names, as the list has it, with its
 *   plugin's uuid as the list writes it; null where the list has none so.
 */
function listedItem(list, message) {
    var uuid = message && typeof message.plugin === 'string' ? message.plugin.toLowerCase() : null;
    var entry = uuid ? list.filter(function (p) { return p.uuid.toLowerCase() === uuid; })[0] : null;
    var item = entry ? entry.items.filter(function (it) {
        return it.category === message.category && it.item === message.item;
    })[0] : null;
    return item ? { plugin: entry.uuid, item: item } : null;
}

/**
 * The read of a listed item: every value the dialog lists of it, with its instances' names where
 * its source serves more than one, and a span's end beside its start (plugin-values.js SPAN), of
 * as many instances as the dialog lists (plugin-value-list.js MAX_INSTANCES), or as an app slot
 * reads where it reads the item whole (app-slots.js readsWhole: plugin-values.js LIST_MOST).
 * @param {{plugin: string, item: Object}} listed The item (listedItem).
 * @param {string[]} permissions What this app declares (plugin-reads.js declaredKeys).
 * @returns {Object} The read (plugin-reader.js PluginRequest).
 */
function requestOf(listed, permissions) {
    var item = listed.item;
    var properties = item.properties.slice();
    var whole = appSlots.readsWhole(listed.plugin, item.category, item.item);
    if (item.multiple && properties.indexOf(pluginValues.INSTANCE_NAME) === -1) {
        properties.push(pluginValues.INSTANCE_NAME);
    }
    if (properties.indexOf(pluginValues.SPAN.start) !== -1 && properties.indexOf(pluginValues.SPAN.end) === -1) {
        properties.push(pluginValues.SPAN.end);
    }
    return { plugin: listed.plugin, category: item.category, item: item.item, properties: properties,
        limit: whole ? pluginValues.LIST_MOST : item.multiple ? pluginValueList.MAX_INSTANCES : 1,
        permissions: permissions };
}

/**
 * The page's answer of a read: each instance the answer brings, the first MAX_INSTANCES (as many as
 * the read asks for, where that is more: requestOf), with each value the read asked for, as a value
 * keeps it (plugin-value-reads.js valueOf: of the source that names the value after the plugin,
 * plugin-values.js valueId); a span's start with its end where the same instance brings it, as the
 * slots read it (plugin-value-source.js heard).
 * @param {Object} envelope The answer.
 * @param {Object} request The read (requestOf).
 * @param {number} at When it was read, in epoch milliseconds.
 * @returns {{at: number, instances: Array<{id: ?string, name: string, values: Object<string, ?Object>}>}}
 */
function answerOf(envelope, request, at) {
    var instances = pluginReader.instancesOf(envelope).slice(0, Math.max(request.limit,
        pluginValueList.MAX_INSTANCES));
    return {
        at: at,
        instances: instances.map(function (one, index) {
            var values = {};
            request.properties.forEach(function (property) {
                var reading = pluginReader.readingOf(envelope, property, index);
                var end = reading && property === pluginValues.SPAN.start
                    ? pluginReader.readingBeside(envelope, property, pluginValues.SPAN.end, index) : null;
                var value;
                if (end) { reading.endTime = end.time; }
                value = pluginValueReads.valueOf({ at: at, reading: reading,
                    source: request.plugin + '/' + pluginValues.valueId(request.category, request.item, property) });
                values[property] = value ? value.reading : null;
            });
            return { id: typeof one.id === 'string' ? one.id : null, name: one.name, values: values };
        })
    };
}

/**
 * The pluginRead message's answer (page-messages.js handler), by the environment the Plugin value
 * slots read in.
 * @param {Object} options The environment.
 * @param {function(): ?Object} options.getSettings The settings: the values their slots hold
 *   stay listed (plugin-value-list.js listOf).
 * @param {function(): ?Array<Object>} options.getComplications The user's complications
 *   (complication-list.js current).
 * @param {string[]} options.permissions What this app declares (plugin-reads.js declaredKeys).
 * @param {string} options.ownUuid This app's uuid, which the list leaves out.
 * @param {function(): number} options.now Epoch milliseconds.
 * @param {?Object} [options.pebble] The Pebble object (tests); else the global one
 *   (plugin-reader.js pebbleOf).
 * @returns {function(Object, function(Object): void): void} The handler.
 */
function create(options) {
    return function (message, respond) {
        var list = pluginValueList.listOf(pluginReader.plugins(pluginReader.pebbleOf(options)), options.permissions,
            options.ownUuid, options.getComplications(), options.getSettings());
        var listed = listedItem(list, message);
        var request;
        if (!listed) {
            respond({ error: 'NOT_LISTED' });
            return;
        }
        request = requestOf(listed, options.permissions);
        pluginValueSource.readForPage(request, function (envelope, fail) {
            if (!envelope) {
                console.log(NAME + ': the settings page\'s read failed (' + (fail ? fail.code : 'NO_ANSWER') + ').');
                respond({ error: fail ? fail.code : 'NO_ANSWER' });
                return;
            }
            respond(answerOf(envelope, request, options.now()));
        });
    };
}

module.exports = {
    create: create
};
