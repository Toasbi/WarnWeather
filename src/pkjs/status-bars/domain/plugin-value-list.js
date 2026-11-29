// src/pkjs/status-bars/domain/plugin-value-list.js
//
// The plugins the Plugin value slot's dialog lists (page/status-bars/plugin-value-page.js): what
// each plugin on the phone serves that the slot can show, made from what
// Pebble.enumeratePlugins() hands over (plugin-reader.js plugins). Listing runs no plugin.
//
// A value is a property of an item of a source the plugin declares: a property declared in a
// shape the slot prints (a text, a timestamp, a number or a boolean), of an item this app may
// read from the plugin as the slot reads it (plugin-reads.js refusal: never one that does
// something when it is read, and never one that would ask the user for a permission this app
// never declared), of any plugin but this app's own. Never what is no value to show
// (plugin-values.js notAValue: an identifier, a link, an account, a position, a machine's code,
// the Index's plumbing).
// The Pebble app's Preferences plugin offers the user's
// complications instead (complications.js), which its entry carries (complicationsFor): the
// rest of what it serves is the Pebble app's own plumbing (the user's units, and the weather
// locations' coordinates, which are the user's own position), never a value to show, nor read
// (plugin-reads.js neverRead).
// The list rides the settings page's URL (userData.plugins), which
// Android's WebView refuses past 2 MiB (test/settings/adapter/settings-url-budget.test.js), so
// it is written short and capped: each plugin's items with their properties' names, from which
// the page makes each value's id and label, and which of them are on or off (onOff: the Icon
// row offers the icons that turn only for one), at most MAX_PLUGINS plugins of MAX_VALUES values
// each, every value a slot holds and every value WarnWeather supports among them (keptValues),
// and LIST_COST characters of the URL in all.
//
// Pure. ES5 only (aplite PKJS).

var catalog = require('./status-line-catalog.js');
var complications = require('./complications.js');
var knownValues = require('./known-values.js');
var pluginReads = require('./plugin-reads.js');
var utf8 = require('../../lib/utf8.js');
var pluginValueReads = require('./plugin-value-reads.js');
var pluginValues = require('./plugin-values.js');
var pluginSlots = require('./plugin-value-slots.js');

/**
 * The dialog's caps: the plugins it lists, the values of each, a name's length, and the
 * longest uuid or value id it takes (longer than any real one; the settings keep both).
 */
var MAX_PLUGINS = 12;
var MAX_VALUES = 24;
var MAX_NAME = 32;
var MAX_ID = 64;

/**
 * The most characters of the settings page's URL the list may cost (urlCost): twice what a
 * phone with the Phone plugin, Muninn and both of WarnWeather's weather plugins lists (1,800),
 * and still well over it with the Pebble app's own four complications under Preferences (2,400).
 */
var LIST_COST = 4000;

/**
 * The instances kept of a source that serves more than one, whose ids and names a value's
 * screen lists (instancesKept): the first sixteen, each name as long as a plugin's
 * at most, while they cost the settings page's URL no more than MAX_INSTANCES_COST characters
 * (urlCost), each slot's item at most once. More than sixteen rooms with uuids for ids and names
 * of a dozen letters cost (1,600), and the whole page's share stays bounded, whatever another
 * app's plugin sends (test/settings/adapter/settings-url-budget.test.js).
 */
var MAX_INSTANCES = 16;
var MAX_INSTANCES_COST = 2000;

/**
 * @param {string} text A name.
 * @returns {string} It, cut to MAX_NAME characters with an ellipsis the last of them, a
 *   character outside the BMP (two UTF-16 units) whole.
 */
function capped(text) {
    var chars = utf8.codePoints(text);
    return chars.length > MAX_NAME ? chars.slice(0, MAX_NAME - 1).join('') + '\u2026' : text;
}

/**
 * @param {*} shapes A property's declared shapes.
 * @returns {boolean} Whether the slot can print it: one of them is a shape the slot prints
 *   (plugin-value-reads.js SHAPES).
 */
function printable(shapes) {
    return Array.isArray(shapes) && pluginValueReads.SHAPES.some(function (shape) {
        return shapes.indexOf(shape) !== -1;
    });
}

/** The shape of a reading's state (plugin-value-reads.js FIELDS): a boolean. */
var STATE_SHAPE = pluginValueReads.FIELDS.filter(function (f) { return f.name === 'state'; })[0].shape;

/**
 * @param {*} shapes A property's declared shapes.
 * @returns {boolean} Whether it is on or off: one of them is a state's, which the slot's icons
 *   that turn follow (plugin-values.js iconId).
 */
function onOff(shapes) {
    return Array.isArray(shapes) && shapes.indexOf(STATE_SHAPE) !== -1;
}

/**
 * @param {*} shapes A property's declared shapes.
 * @returns {boolean} Whether it is declared, in no shape the slot prints: a series or a picture.
 */
function unprintable(shapes) {
    return Array.isArray(shapes) && !printable(shapes);
}

/**
 * @param {Array<Object>} sources The sources of the plugins that serve a complication's source
 *   (plugin-reads.js servingSources).
 * @param {string} property The complication's property.
 * @param {function(*): boolean} test Of the property's declared shapes.
 * @returns {boolean} Whether some plugin serves the source, and each declares the property so.
 */
function everyDeclares(sources, property, test) {
    return sources.length > 0 && sources.every(function (src) {
        return Boolean(src.properties) && test(src.properties[property]);
    });
}

/**
 * @param {*} plugin A plugin as Pebble.enumeratePlugins() lists it, whose uuid is a value id's part.
 * @returns {string} Its name as the dialog lists it.
 */
function nameOf(plugin) {
    return capped(pluginValues.oneLine(plugin.name) || plugin.uuid);
}

/**
 * The user's complications as the dialog lists them, under the Preferences plugin: each one's
 * place, what it shows (its property, and its source's category and item, for its label),
 * whether it is on or off (onOff: as every plugin that serves its source declares its property),
 * and, where this app may not read it, why (complications.js whyNot: the permission it needs, or
 * ''), or where the slot cannot print it, pluginValues.UNPRINTABLE: it is no value to show
 * (notAValue, a source of more than one instance where some plugin that serves it says so), or
 * every plugin that serves its source declares its property, none in a shape the slot prints.
 * Not which of the source's instances: the label needs none. Each name capped as a plugin's is.
 * @param {?Array<Object>} known The user's complications (complication-list.js current), or
 *   null while they are not known.
 * @param {Array<*>} plugins What Pebble.enumeratePlugins() returned.
 * @param {string[]} permissions What this app declares (plugin-reads.js declaredKeys).
 * @returns {Array<{position: number, property: string, category: string, item: string,
 *   onOff: (boolean|undefined), why: (string|undefined)}>} [] for none, or none known.
 */
function complicationsFor(known, plugins, permissions) {
    return (known || []).map(function (c) {
        var why = complications.whyNot(c, plugins, permissions);
        var sources = pluginReads.servingSources(plugins, c.category, c.item);
        var entry = { position: c.position, property: capped(c.property), category: capped(c.category),
            item: capped(c.item) };
        if (everyDeclares(sources, c.property, onOff)) { entry.onOff = true; }
        var multiple = sources.some(function (src) { return Boolean(src.supportsMultiple); });
        if (why === null && (pluginValues.notAValue(c.category, c.item, c.property, multiple)
                || everyDeclares(sources, c.property, unprintable))) {
            why = pluginValues.UNPRINTABLE;
        }
        if (why !== null) { entry.why = capped(why); }
        return entry;
    });
}

/**
 * One plugin as the dialog lists it: its uuid, its name, and each item of a source this app
 * may read, with the names of its properties the slot can print, in the order the plugin
 * declares them, and which of them are on or off (`onOff`, bit i for the i-th name; left out
 * for none). The values it keeps (keptValues), each once. The Preferences plugin lists no item:
 * it offers the user's complications (`complications`), where it serves them.
 * @param {*} plugin A plugin as Pebble.enumeratePlugins() lists it.
 * @param {string[]} permissions What this app declares (plugin-reads.js declaredKeys).
 * @param {string} ownUuid This app's uuid.
 * @param {Array<Object>} theirs The user's complications as the dialog lists them (complicationsFor).
 * @param {Object<string, string[]>} held The value ids the settings' slots hold, by plugin (heldOf).
 * @returns {?{uuid: string, name: string, items: Array<{category: string, item: string,
 *   multiple: boolean, properties: string[], onOff: (number|undefined)}>,
 *   complications: (Array<Object>|undefined)}} The plugin, or null when it offers nothing the
 *   slot can show.
 */
function entryOf(plugin, permissions, ownUuid, theirs, held) {
    var sources = plugin && Array.isArray(plugin.sources) ? plugin.sources : [];
    var found = [];
    var seen = {};
    if (!plugin || !complications.idPart(plugin.uuid) || plugin.uuid.length > MAX_ID
            || plugin.uuid.toLowerCase() === String(ownUuid).toLowerCase()) {
        return null;
    }
    if (plugin.uuid.toLowerCase() === pluginValues.PREFERENCES) {
        return complications.servedBy(plugin)
            ? { uuid: plugin.uuid, name: nameOf(plugin), items: [], complications: theirs } : null;
    }
    for (var s = 0; s < sources.length; s++) {
        var src = sources[s];
        if (!src || !complications.idPart(src.category) || !Array.isArray(src.items)) {
            continue;
        }
        var props = src.properties && typeof src.properties === 'object' ? src.properties : {};
        var names = Object.keys(props);
        for (var i = 0; i < src.items.length; i++) {
            var item = src.items[i];
            var values = [];
            // An item no id can hold offers nothing, and takes none of the values' room; nor the
            // Index's plumbing, nor one this app may not read from the plugin, as the Pebble app
            // judges it: by the first of the plugin's sources that serves it.
            if (!complications.idPart(item) || pluginValues.plumbing(src.category, item)
                    || pluginReads.refusal([plugin], { category: src.category, item: item,
                        plugin: plugin.uuid, permissions: permissions }) !== null) {
                continue;
            }
            for (var n = 0; n < names.length; n++) {
                var id = pluginValues.valueId(src.category, item, names[n]);
                if (complications.idPart(names[n]) && id.length <= MAX_ID && seen[id] !== true
                        && printable(props[names[n]])
                        && !pluginValues.notAValue(src.category, item, names[n], Boolean(src.supportsMultiple))) {
                    seen[id] = true;
                    values.push({ name: names[n], id: id });
                }
            }
            if (values.length) {
                found.push({ category: src.category, item: item, multiple: Boolean(src.supportsMultiple),
                    props: props, values: values });
            }
        }
    }
    var kept = keptValues(found, held[plugin.uuid.toLowerCase()] || []);
    var items = [];
    found.forEach(function (one) {
        var listed = one.values.filter(function (value) { return kept[value.id] === true; })
            .map(function (value) { return value.name; });
        var bits = 0;
        listed.forEach(function (name, at) {
            if (onOff(one.props[name])) { bits |= 1 << at; }
        });
        if (listed.length) {
            var entry = { category: one.category, item: one.item, multiple: one.multiple, properties: listed };
            if (bits) { entry.onOff = bits; }
            items.push(entry);
        }
    });
    return items.length ? { uuid: plugin.uuid, name: nameOf(plugin), items: items } : null;
}

/**
 * Which of a plugin's values the dialog lists (entryOf): MAX_VALUES at most. First those a slot
 * holds, then every one WarnWeather supports (known-values.js supports), then the others, each in
 * the plugin's order: the cap drops neither a slot's value, which its dialog would call one the
 * plugin no longer offers, nor a supported one, however late the plugin declares it.
 * @param {Array<{category: string, item: string, values: Array<{name: string, id: string}>}>} found
 *   Each item's values the slot can show, each once, in the plugin's order.
 * @param {string[]} held The value ids the settings' slots hold of the plugin (heldOf).
 * @returns {Object<string, boolean>} Those kept, by value id (plugin-values.js valueId).
 */
function keptValues(found, held) {
    var first = [];
    var supported = [];
    var others = [];
    found.forEach(function (one) {
        one.values.forEach(function (value) {
            var group = held.indexOf(value.id) !== -1 ? first
                : knownValues.supports(one.category, one.item, value.name) ? supported : others;
            group.push(value.id);
        });
    });
    var kept = {};
    first.concat(supported, others).slice(0, MAX_VALUES).forEach(function (id) { kept[id] = true; });
    return kept;
}

/**
 * The values the settings' Plugin value slots hold, by plugin: the list keeps them past its cap
 * (keptValues). Every slot's, whether or not a bar the watch is sent shows it: its dialog lists
 * the plugin's values all the same. A complication is the user's list's, which the list keeps whole.
 * @param {?Object} settings Clay settings.
 * @returns {Object<string, string[]>} Value ids (a value's path), each once, by the plugin's uuid in
 *   lower case.
 */
function heldOf(settings) {
    var held = {};
    catalog.everySlotKey().forEach(function (slotKey) {
        var values = settings && settings[slotKey] === 'pluginValue' ? pluginSlots.slotOf(settings, slotKey).values : [];
        values.forEach(function (value) {
            if (!value || !value.path) { return; }
            held[value.source] = held[value.source] || [];
            if (held[value.source].indexOf(value.path) === -1) { held[value.source].push(value.path); }
        });
    });
    return held;
}

/**
 * @param {Object} entry A plugin as the dialog lists it (entryOf).
 * @returns {number} What it costs the settings page's URL at most: its JSON text, as
 *   encodeURIComponent writes it. The page carries it as a literal, which costs less
 *   (config-ui/index.js inlineScriptLiteral).
 */
function urlCost(entry) {
    return encodeURIComponent(JSON.stringify(entry)).length;
}

/**
 * The instances an answer brings, as the phone keeps them for a value's screen
 * (plugin-value-source.js keepInstances): in the plugin's order, each one the screen can list
 * (plugin-values.js keptInstance) with its name capped, the first MAX_INSTANCES, while they
 * cost no more than MAX_INSTANCES_COST; one that would cost more is left out. Another app's
 * data, never logged.
 * @param {Array<{id: *, name: string}>} instances The instances, as the answer names them
 *   (plugin-reader.js instancesOf).
 * @returns {Array<{id: string, name: string}>} Those kept; [] for none.
 */
function instancesKept(instances) {
    var out = [];
    var cost = 0;
    instances.forEach(function (one) {
        var entry = out.length < MAX_INSTANCES && pluginValues.keptInstance(one)
            ? { id: one.id, name: capped(one.name) } : null;
        var more = entry ? urlCost(entry) : 0;
        if (entry && cost + more <= MAX_INSTANCES_COST) {
            out.push(entry);
            cost += more;
        }
    });
    return out;
}

/**
 * The dialog's list: each plugin on the phone with a value the slot can show (entryOf), once,
 * up to MAX_PLUGINS of them, while they cost the settings page's URL no more than LIST_COST
 * characters in all. A plugin that would cost more is left out.
 * @param {*} plugins What Pebble.enumeratePlugins() returned.
 * @param {string[]} permissions What this app declares, as the Pebble app keys it
 *   (plugin-reads.js declaredKeys).
 * @param {string} ownUuid This app's uuid.
 * @param {?Array<Object>} known The user's complications (complication-list.js current), or
 *   null while they are not known: the Preferences plugin's entry lists them.
 * @param {?Object} settings Clay settings: the values their slots hold stay listed (heldOf).
 * @returns {Array<Object>} The plugins (entryOf), in the phone's order.
 */
function listOf(plugins, permissions, ownUuid, known, settings) {
    var out = [];
    var cost = 0;
    var list = Array.isArray(plugins) ? plugins : [];
    var uuids = [];
    var theirs = complicationsFor(known, list, permissions);
    var held = heldOf(settings);
    for (var p = 0; p < list.length && out.length < MAX_PLUGINS; p++) {
        var entry = entryOf(list[p], permissions, ownUuid, theirs, held);
        var more = entry ? urlCost(entry) : 0;
        if (entry && uuids.indexOf(entry.uuid) === -1 && cost + more <= LIST_COST) {
            out.push(entry);
            uuids.push(entry.uuid);
            cost += more;
        }
    }
    return out;
}

module.exports = {
    MAX_PLUGINS: MAX_PLUGINS,
    MAX_ID: MAX_ID,
    LIST_COST: LIST_COST,
    MAX_INSTANCES: MAX_INSTANCES,
    MAX_INSTANCES_COST: MAX_INSTANCES_COST,
    urlCost: urlCost,
    instancesKept: instancesKept,
    listOf: listOf
};
