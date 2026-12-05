// src/pkjs/status-bars/adapter/plugin-reader.js
//
// Reads a source of the Pebble app's plugins (Pebble.subscribeToSource): the phone's own
// state, or what another app's plugin serves. A reading is a property of an instance of an
// item: phone/phone_state has one instance, the phone, whose battery_level offers a
// numericValue ({value: 84, unit: '%'}). And lists the plugins on the phone and what they
// serve (Pebble.enumeratePlugins), which reads nothing and runs no plugin.
//
// And says what using a permission would get this app now (permissionOf: Pebble.permissions.query),
// which asks the user nothing and counts as no use, so a reader can wait for the user's OK before
// a read that would have the Pebble app ask with a notification.
//
// Every Pebble app from 2.0.0 runs plugins. One from before 1.11.0 has no subscribeToSource
// (available() is false there), and every reader here then fails as a plugin that is not
// installed does, so a caller has one failure path. From 1.11.0 to 1.18.0.3 the app has the
// function but runs plugins only with a setting that is off by default; a read there fails with
// PLUGIN_UNAVAILABLE, the same path. Failures are values ({stage: 'plugin', code}), never throws.
//
// Two ways to read, because they cost differently on the phone:
//   - watch(): a subscription that stays. Right for a source the Pebble app pushes by
//     itself when it changes (its built-in ones, like the phone's state).
//   - readOnce(): the first answer that brings what it asks for (or a moment after one that
//     does not), then the subscription ends. Right for another app's
//     plugin: the Pebble app runs such a plugin's script as soon as something subscribes,
//     and again at every refresh interval for as long as anything is subscribed, a minute
//     apart for some, which a reading that changes a few times a day is not worth. Even one
//     read costs the user something: while the script runs, the Pebble app counts that app
//     as running, and every permission it asked for that the user has not answered comes
//     back as a notification on the phone and on the watch. So read another app's plugin
//     only when it has something new (battery-estimate.js reads each of Muninn's estimates
//     once, about four times a day).
//
// ES5 only (aplite's JavaScriptCore): var + function, and never *construct* a Promise.

var pluginReads = require('../domain/plugin-reads.js');
var pluginValueReads = require('../domain/plugin-value-reads.js');
var pluginValues = require('../domain/plugin-values.js');

/**
 * How long readOnce waits for a plugin's answer before it gives up. Longer than the Pebble app
 * gives another app's plugin (20 s, counted once the plugin's script has started, which itself
 * takes a while), so a slow start is not cut short here: the app's own TIMEOUT comes first.
 */
var READ_TIMEOUT_MS = 45000;

/**
 * How long readOnce holds an answer with none of the properties it asks for, in case a fuller
 * one follows: a built-in plugin of the Pebble app answers with what the phone knows at once,
 * and again as the rest comes in (the Phone plugin's network type, which the phone can report
 * a moment after its battery level).
 */
var FULLER_ANSWER_MS = 3000;

/**
 * @typedef {Object} PluginRequest
 * @property {string} category The source's category, e.g. 'phone'.
 * @property {string} item Its item, e.g. 'phone_state'.
 * @property {string[]} [properties] The properties wanted (a hint; a plugin may send more).
 * @property {string} [plugin] The uuid of the plugin that must answer. The Pebble app takes
 *   it as a preference and lets another plugin that serves the source answer when that one
 *   is gone, so an answer from any other plugin reads as PLUGIN_UNAVAILABLE here, and a read
 *   that the phone's list of plugins says the named one cannot answer does not start at all:
 *   the other plugin's script would run for nothing (refused).
 * @property {number} [limit] The most instances wanted (a Pebble app from 2.0.0 sends no
 *   more; an older one ignores it).
 * @property {number} [instance] Which instance's properties the read is for, by its place (0
 *   for the first); with neither it nor `instanceId`, the first that brings the property
 *   (instanceFor): what makes an answer the one asked for (readOnce) and what a reading reads
 *   (readingOf). Never sent.
 * @property {string} [instanceId] The id of the instance the read is for, in place of
 *   `instance`, as the plugin names it (a value's Exact item picks it). An answer that brings the
 *   property in any instance is the one asked for: one without that instance says the plugin
 *   has it no more. Never sent.
 * @property {Array<{property: string, instance: (number|undefined), instanceId: (string|undefined)}>} [reads]
 *   For a read that stands for several (together), each reading it is for, in place of
 *   `instance` and `instanceId`: an answer is the one asked for only when it brings them all
 *   (readOnce). Never sent.
 * @property {string[]} [permissions] What this app declares, as the Pebble app keys it
 *   (plugin-reads.js declaredKeys), for a read that must never ask the user for a permission
 *   it did not: it starts only where the phone's list of plugins says no plugin that may answer
 *   it asks for another (refused). Never sent.
 */

/**
 * @param {PluginRequest} request A read.
 * @returns {string} The plugin's item it reads, which reads made as one share (together): the
 *   plugin it names counts, so a read that names none, which the Pebble app gives to the plugin it
 *   picks, is never one with a read that names one.
 */
function itemOf(request) {
    return (request.plugin ? String(request.plugin).toLowerCase() : '') + '/' + request.category + '/' + request.item;
}

/**
 * The one read that stands for several reads of a plugin's item (itemOf), each of one property
 * of one instance (plugin-value-source.js reads the values of one item at once): every property
 * they ask for, as many instances as the furthest of theirs, and the readings it is for (reads:
 * each one's first property, of its instance), so its answer is the one asked for only when it
 * brings them all (readOnce).
 * @param {Array<PluginRequest>} requests The reads, of one item, at least one.
 * @returns {PluginRequest} The read.
 */
function together(requests) {
    var first = requests[0];
    var request = { category: first.category, item: first.item, properties: [], limit: 1,
        permissions: first.permissions, reads: [] };
    if (first.plugin) { request.plugin = first.plugin; }
    requests.forEach(function (r) {
        r.properties.forEach(function (property) {
            if (request.properties.indexOf(property) === -1) { request.properties.push(property); }
        });
        request.limit = Math.max(request.limit, r.limit || 1);
        request.reads.push({ property: r.properties[0], instance: r.instance, instanceId: r.instanceId });
    });
    return request;
}

/**
 * @param {?Object} pebble The Pebble object, or null where there is none.
 * @returns {boolean} Whether this Pebble app can read plugins at all.
 */
function available(pebble) {
    return Boolean(pebble) && typeof pebble.subscribeToSource === 'function';
}

/**
 * The Pebble object a module reads plugins through: the one its init() was handed (a
 * `pebble` key in its injected environment: tests), else the global one, else null.
 * @param {?Object} deps The module's injected environment.
 * @returns {?Object} The Pebble object, or null where there is none.
 */
function pebbleOf(deps) {
    if (deps && Object.prototype.hasOwnProperty.call(deps, 'pebble')) { return deps.pebble; }
    return typeof Pebble !== 'undefined' ? Pebble : null;
}

/**
 * The shape of the plugin system's error codes (PLUGIN_UNAVAILABLE, PERMISSION_DENIED, TIMEOUT,
 * ...). A plugin's own error reaches us as the code it chose, so anything else is UNKNOWN: a log
 * line names the code, and must not carry a plugin's words.
 */
var CODE = /^[A-Z][A-Z_]*$/;

/**
 * @param {string} [code] The plugin system's error code (CODE).
 * @returns {{stage: string, code: string}} The failure value a reader reports.
 */
function failure(code) {
    return { stage: 'plugin', code: typeof code === 'string' && CODE.test(code) ? code : 'UNKNOWN' };
}

/**
 * @param {?Object} envelope A source update.
 * @param {string} [plugin] The uuid the request named, if any.
 * @returns {boolean} Whether the update may stand for the request: any update when the
 *   request named no plugin, else one from that plugin.
 */
function fromNamedPlugin(envelope, plugin) {
    if (!plugin) { return true; }
    var from = envelope && envelope.pluginUuid;
    return typeof from === 'string' && from.toLowerCase() === String(plugin).toLowerCase();
}

/**
 * @param {?Object} pebble The Pebble object.
 * @param {PluginRequest} request The source to read.
 * @returns {boolean} Whether the read may not start (plugin-reads.js refusal), as far as the
 *   phone's list of plugins says. The plugins are listed once, and only for a request that
 *   names a plugin or carries this app's permissions: one with neither lists nothing.
 */
function refused(pebble, request) {
    var list = request.plugin || Array.isArray(request.permissions) ? plugins(pebble) : [];
    return pluginReads.refusal(list, request) !== null;
}

/**
 * @typedef {Object} PluginSubscription
 * @property {function(): void} unsubscribe Ends it. Never throws, may be called again, and
 *   is valid inside a callback, even one that runs before watch() has returned. No
 *   callback runs after it.
 * @property {function(): boolean} live Whether it can still answer: false once ended, and
 *   for one that never started.
 */

/**
 * Subscribe to a source for as long as PKJS lives (or until unsubscribe()). An error does
 * not end a subscription: a later update may succeed, so onFailure can be called more than
 * once, and onData after it. A subscription that could not start (no plugins in this
 * Pebble app, one plugin-reads.js refusal refuses: a source that acts when it is read or that
 * this app never reads, a named plugin that cannot answer it, one that may ask the user for a
 * permission this app never declared; or subscribeToSource threw) reports one failure and is
 * handed back ended. An update from a plugin other than the one the request names is a
 * PLUGIN_UNAVAILABLE failure.
 *
 * @param {?Object} pebble The Pebble object.
 * @param {PluginRequest} request The source to read.
 * @param {function(Object, PluginSubscription): void} onData Called with each update's
 *   envelope ({pluginUuid, instances: [{instanceId, properties}]}) and the subscription.
 * @param {function({stage: string, code: string}, PluginSubscription): void} onFailure
 *   Called with each failure and the subscription.
 * @returns {PluginSubscription} The subscription.
 */
function watch(pebble, request, onData, onFailure) {
    var ended = false;
    var inner = null;   // what subscribeToSource handed back, once it has
    var handle = {
        unsubscribe: function () {
            var held = inner;
            ended = true;
            inner = null;
            if (held && typeof held.unsubscribe === 'function') {
                try { held.unsubscribe(); }
                catch (ex) { /* the subscription is gone either way */ }
            }
        },
        live: function () { return !ended; }
    };
    if (!available(pebble) || refused(pebble, request)) {
        ended = true;
        onFailure(failure('PLUGIN_UNAVAILABLE'), handle);
        return handle;
    }
    var config = {
        category: request.category,
        item: request.item,
        properties: request.properties,
        onData: function (envelope) {
            if (ended) { return; }
            if (fromNamedPlugin(envelope, request.plugin)) { onData(envelope, handle); }
            else { onFailure(failure('PLUGIN_UNAVAILABLE'), handle); }
        },
        onError: function (err) { if (!ended) { onFailure(failure(err && err.code), handle); } }
    };
    if (request.plugin) { config.plugin = request.plugin; }
    if (request.limit) { config.limit = request.limit; }
    try {
        inner = pebble.subscribeToSource(config) || null;
    }
    catch (ex) {
        if (!ended) {
            ended = true;
            onFailure(failure('UNKNOWN'), handle);
        }
        return handle;
    }
    // Ended by a callback that ran before subscribeToSource returned: end what it handed back.
    if (ended) { handle.unsubscribe(); }
    return handle;
}

/**
 * @param {?Object} envelope A source update.
 * @param {PluginRequest} request The request it answers.
 * @returns {boolean} Whether it brings a property the request asks for, in the instance it is
 *   for: any update does where the request names none. For a read of several readings, whether
 *   it brings every one of them.
 */
function bringsAsked(envelope, request) {
    var asked = request.properties;
    if (Array.isArray(request.reads)) {
        return request.reads.every(function (read) { return brings(envelope, read.property, read); });
    }
    if (!Array.isArray(asked) || !asked.length) { return true; }
    return asked.some(function (property) { return brings(envelope, property, request); });
}

/**
 * @param {?Object} envelope A source update.
 * @param {string} property A property asked for.
 * @param {{instance: (number|undefined), instanceId: (string|undefined)}} which The instance it
 *   is asked of (PluginRequest).
 * @returns {boolean} Whether the update brings it: in that instance (instanceFor: in any, where
 *   none is asked for); for an instance named by its id that the update leaves out, in any (the
 *   plugin answered, and has it no more).
 */
function brings(envelope, property, which) {
    var one = instanceFor(envelope, property, which.instance, which.instanceId);
    if (!one && named(which.instanceId)) { one = instanceFor(envelope, property); }
    return shapesIn(one, property) !== null;
}

/**
 * Read a source once: its first answer that brings a property the request asks for (each
 * reading, for a read of several: PluginRequest reads), or a failure, ends the subscription. An
 * answer that falls short is held FULLER_ANSWER_MS for a fuller one, and is the answer when none
 * comes, a failure after it included. A plugin that never answers fails as TIMEOUT.
 *
 * @param {?Object} pebble The Pebble object.
 * @param {PluginRequest} request The source to read.
 * @param {function(?Object, ?{stage: string, code: string}): void} done Called exactly once:
 *   with the envelope and null, or with null and the failure.
 * @param {Object} [timers] {setTimeout, clearTimeout, timeoutMs} in place of the host's
 *   timers and READ_TIMEOUT_MS (tests).
 * @returns {void}
 */
function readOnce(pebble, request, done, timers) {
    var finished = false;
    var timer = null;
    var fullerTimer = null;
    // The answer that brought none of the properties asked for, while a fuller one may come.
    var partial = null;
    var set = (timers && timers.setTimeout) || setTimeout;
    var clear = (timers && timers.clearTimeout) || clearTimeout;
    var timeoutMs = (timers && timers.timeoutMs) || READ_TIMEOUT_MS;
    var subscription;

    /**
     * @param {?Object} envelope The update, or null on a failure.
     * @param {?Object} fail The failure, or null on an update.
     * @param {PluginSubscription} held The subscription to end.
     * @returns {void}
     */
    function finish(envelope, fail, held) {
        // A timer the host had already queued can still fire after an answer.
        if (finished) { return; }
        finished = true;
        if (timer !== null) { clear(timer); }
        if (fullerTimer !== null) { clear(fullerTimer); }
        held.unsubscribe();
        done(envelope, fail);
    }

    /**
     * End the read with the answer held, if any, else with the failure.
     * @param {{stage: string, code: string}} fail The failure.
     * @param {PluginSubscription} held The subscription to end.
     * @returns {void}
     */
    function settle(fail, held) {
        if (partial) { finish(partial, null, held); }
        else { finish(null, fail, held); }
    }

    subscription = watch(pebble, request,
        function (envelope, held) {
            if (bringsAsked(envelope, request)) {
                finish(envelope, null, held);
                return;
            }
            partial = envelope;
            if (fullerTimer === null) {
                fullerTimer = set(function () { finish(partial, null, held); }, FULLER_ANSWER_MS);
            }
        },
        settle);
    if (finished) { return; }
    timer = set(function () { settle(failure('TIMEOUT'), subscription); }, timeoutMs);
}

/**
 * @param {*} instanceId An instance's id as a request names it (PluginRequest instanceId).
 * @returns {boolean} Whether it names one: a text that is not empty.
 */
function named(instanceId) {
    return typeof instanceId === 'string' && instanceId !== '';
}

/**
 * @param {?Object} envelope A source update.
 * @returns {Array<*>} Its instances, as the plugin sent them; [] for none.
 */
function instancesIn(envelope) {
    return envelope && Array.isArray(envelope.instances) ? envelope.instances : [];
}

/**
 * @param {?Object} envelope A source update.
 * @param {*} instanceId An instance's id, as a read names it (PluginRequest instanceId).
 * @returns {boolean} Whether the update lists that instance: false where it names none, so a
 *   read of it reads nothing, as the plugin has it no more (instanceFor).
 */
function lists(envelope, instanceId) {
    return named(instanceId) && instancesIn(envelope).some(function (one) {
        return Boolean(one) && one.instanceId === instanceId;
    });
}

/**
 * @param {Array<*>} instances An update's instances (instancesIn).
 * @param {*} id An instance's id.
 * @returns {boolean} Whether it names one of them alone, as the id of the instance read from last
 *   must (firstOf): where a plugin gives two instances one id, The first reads the first that
 *   brings the value each time.
 */
function namesOne(instances, id) {
    return named(id) && instances.filter(function (one) { return Boolean(one) && one.instanceId === id; }).length === 1;
}

/**
 * The instance a property is read from: the one asked for, by its id, else by its place. Where
 * neither is asked for, the first that brings a value of it a slot can print (printable), or the
 * one named kept where the update lists that one first, and alone by that id (firstOf). A weather
 * station's plugin lists its outdoor module first, and only its indoor one measures the pressure.
 * @param {?Object} envelope A source update.
 * @param {string} property The property's name.
 * @param {number} [index] Which instance, in the order the plugin sent them.
 * @param {string} [instanceId] Which instance by its id, in place of the index: the one the
 *   plugin names so, wherever it sent it.
 * @param {*} [kept] Where neither is asked for, the id of the instance read from last (firstOf).
 * @returns {*} The instance, or undefined where the update brings none so.
 */
function instanceFor(envelope, property, index, instanceId, kept) {
    var instances = instancesIn(envelope);
    if (named(instanceId)) {
        return instances.find(function (one) { return Boolean(one) && one.instanceId === instanceId; });
    }
    if (typeof index === 'number') { return instances[index]; }
    var keep = namesOne(instances, kept);
    return instances.find(function (one) {
        return printable(one, property) || (keep && Boolean(one) && one.instanceId === kept);
    });
}

/**
 * The id of the instance a read that asks for none reads (The first), to read again next time:
 * the first the update lists that brings a value of the property a slot can print, or the one the
 * value was read from last where the update lists that one first (instanceFor). An outdoor module
 * that cannot measure right now is still listed, so its temperature shows --, never the indoor
 * one's; once it is no longer listed, the first that brings the property is.
 * @param {?Object} envelope A source update.
 * @param {string} property The property's name.
 * @param {*} kept The id of the instance the value was read from last, or null for none.
 * @returns {?string} The instance's id; null where the update lists none so, or it has no id that
 *   names it alone (namesOne).
 */
function firstOf(envelope, property, kept) {
    var one = instanceFor(envelope, property, undefined, undefined, kept);
    return one && namesOne(instancesIn(envelope), one.instanceId) ? one.instanceId : null;
}

/**
 * A property's shapes in one of an update's instances: {shortText: {text}, numericValue:
 * {value, unit}, longText: {text}, ...} as the plugin sent them.
 * @param {*} instance The instance (instanceFor), or undefined.
 * @param {string} property A property's name.
 * @returns {?Object} The shapes, or null where the plugin did not send the property in it (a
 *   missing property means the plugin cannot serve it right now), or for no instance.
 */
function shapesIn(instance, property) {
    var shapes = instance && instance.properties && instance.properties[property];
    return shapes && typeof shapes === 'object' ? shapes : null;
}

/**
 * @param {*} instance One of an update's instances, or undefined.
 * @param {string} property A property's name.
 * @returns {boolean} Whether it brings the property in a shape a reading reads
 *   (plugin-value-reads.js SHAPES), not just an empty one or one a slot never prints.
 */
function printable(instance, property) {
    var shapes = shapesIn(instance, property);
    return Boolean(shapes) && pluginValueReads.SHAPES.some(function (shape) { return Boolean(shapes[shape]); });
}

/**
 * @param {*} value A shape's field.
 * @returns {?number} The value when it is a finite number, else null.
 */
function finite(value) {
    return typeof value === 'number' && isFinite(value) ? value : null;
}

/**
 * A property's number: its numericValue in the envelope's first instance, so the numbers a
 * reader takes from one answer come from one entry (Muninn's days left and when it made them).
 *
 * @param {?Object} envelope A source update.
 * @param {string} property The property's name.
 * @returns {?number} The number, or null where the plugin did not send one.
 */
function numberOf(envelope, property) {
    var shapes = shapesIn(instanceFor(envelope, property, 0), property);
    return finite(shapes && shapes.numericValue ? shapes.numericValue.value : null);
}

/**
 * @typedef {Object} PluginReading
 * @property {*} short The property's shortText's text.
 * @property {*} time Its timestamp's value: a moment, in epoch seconds.
 * @property {*} number Its numericValue's value.
 * @property {*} unit That value's unit ('%', '°C', 'kWh').
 * @property {*} state Its boolean's value.
 * @property {*} long Its longText's text.
 */

/**
 * A property's reading in one of the envelope's instances, the first that brings a value of it
 * a slot can print by default (instanceFor): the value of each shape the slot prints (each text shape's text, the
 * timestamp, the number with its unit, the boolean: plugin-value-reads.js FIELDS), as the
 * plugin sent them, unchecked. What of it is kept, and what the slot shows, are the status
 * bars' rules, checked once (plugin-value-reads.js valueOf).
 *
 * @param {?Object} envelope A source update.
 * @param {string} property The property's name.
 * @param {number} [index] Which instance (instanceFor).
 * @param {string} [instanceId] Which instance by its id, in place of the index (instanceFor).
 * @param {*} [kept] Where neither is asked for, the id of the instance read from last (firstOf).
 * @returns {?PluginReading} The reading, or null where the plugin did not send the property.
 */
function readingOf(envelope, property, index, instanceId, kept) {
    return readingIn(instanceFor(envelope, property, index, instanceId, kept), property);
}

/**
 * Another property's reading in the instance a property is read from (readingOf's): a span's end
 * beside its start (plugin-values.js SPAN), from the same entry.
 * @param {?Object} envelope A source update.
 * @param {string} property The property read (readingOf's).
 * @param {string} other The other property's name.
 * @param {number} [index] Which instance (readingOf's).
 * @param {string} [instanceId] Which instance by its id (readingOf's).
 * @param {*} [kept] The id of the instance read from last (readingOf's).
 * @returns {?PluginReading} The other's reading, or null where that instance does not bring it.
 */
function readingBeside(envelope, property, other, index, instanceId, kept) {
    return readingIn(instanceFor(envelope, property, index, instanceId, kept), other);
}

/**
 * @param {*} instance One of an update's instances, or undefined.
 * @param {string} property The property's name.
 * @returns {?PluginReading} Its reading of the property (readingOf), or null where it does not
 *   bring the property.
 */
function readingIn(instance, property) {
    var shapes = shapesIn(instance, property);
    var reading = {};
    if (!shapes) { return null; }
    pluginValueReads.FIELDS.forEach(function (f) {
        var shape = shapes[f.shape];
        reading[f.name] = shape ? shape[f.part] : null;
    });
    return reading;
}

/**
 * The instances an update brings, as it names them: each one's id, as the plugin sent it, and
 * its name (the short text of plugin-values.js INSTANCE_NAME, on one line; '' for none), in the
 * plugin's order, unchecked: plugin-value-list.js instancesKept keeps those a value's screen
 * can list. Another app's data, never logged.
 * @param {?Object} envelope A source update.
 * @returns {Array<{id: *, name: string}>} The instances; [] for none.
 */
function instancesOf(envelope) {
    return instancesIn(envelope).map(function (one) {
        var name = readingIn(one, pluginValues.INSTANCE_NAME);
        return { id: one ? one.instanceId : undefined, name: pluginValues.oneLine(name ? name.short : null) };
    });
}

/**
 * The entries an update brings, for a source that reads its item's whole list (plugin-values.js
 * sourceOf list: the Next event's events): the first `most`, in the plugin's order, each with its
 * id as the plugin sent it and its reading of each property (readingIn), unchecked:
 * plugin-value-reads.js valueOf keeps them. Another app's data, never logged.
 * @param {?Object} envelope A source update.
 * @param {string[]} properties The properties to read of each.
 * @param {number} most The most entries read.
 * @returns {Array<{id: *, values: Object<string, ?PluginReading>}>} The entries; [] for none.
 */
function listOf(envelope, properties, most) {
    return instancesIn(envelope).slice(0, most).map(function (one) {
        var values = {};
        properties.forEach(function (property) { values[property] = readingIn(one, property); });
        return { id: one ? one.instanceId : undefined, values: values };
    });
}

/**
 * The plugins on the phone and what each serves, as the Pebble app lists them
 * (Pebble.enumeratePlugins: [{uuid, name, sources: [{category, items, properties, ...}],
 * actions}]). Nothing runs for it: the list is what the plugins declared when they were
 * installed. A Pebble app without plugins has no enumeratePlugins, and one that cannot list
 * them answers [] (its bridge catches its own failure).
 *
 * @param {?Object} pebble The Pebble object.
 * @returns {Array<Object>} The list as the Pebble app hands it over, unchecked; [] for none.
 */
function plugins(pebble) {
    var list;
    if (!pebble || typeof pebble.enumeratePlugins !== 'function') { return []; }
    try {
        list = pebble.enumeratePlugins();
    }
    catch (ex) {
        return [];
    }
    return Array.isArray(list) ? list : [];
}

/** What permissionOf hands over: the Pebble app's words, after the browser's PermissionState. */
var PERMISSION_STATES = { granted: true, denied: true, prompt: true };

/**
 * What using a permission would get this app now, as the Pebble app says it
 * (Pebble.permissions.query): 'granted'; 'prompt' where the Pebble app would ask the user; 'denied'
 * where the user refused it. The query asks the user nothing and doesn't count as a use. A Pebble
 * app without the query answers null at once, and so does one whose query fails or says something
 * else: the caller then goes on as it would without the query.
 *
 * @param {?Object} pebble The Pebble object.
 * @param {string} permission The permission, as the Pebble app names it ('Calendar').
 * @param {function(?string): void} done Called once: with 'granted', 'prompt' or 'denied', or null.
 * @returns {void}
 */
function permissionOf(pebble, permission, done) {
    var answered = false;
    var asked;

    /**
     * @param {*} state The Pebble app's answer, or null for none.
     * @returns {void}
     */
    function settle(state) {
        if (answered) { return; }
        answered = true;
        done(typeof state === 'string' && PERMISSION_STATES[state] === true ? state : null);
    }

    if (!pebble || !pebble.permissions || typeof pebble.permissions.query !== 'function') {
        settle(null);
        return;
    }
    try {
        asked = pebble.permissions.query(permission);
    }
    catch (ex) {
        settle(null);
        return;
    }
    if (!asked || typeof asked.then !== 'function') {
        settle(null);
        return;
    }
    asked.then(settle, function () { settle(null); });
}

/**
 * Until when the plugin says its update holds (the envelope's validUntilMs): the plugin's
 * own word on when it has something new.
 *
 * @param {?Object} envelope A source update.
 * @returns {?number} The time in ms since the epoch, or null where it said nothing usable.
 */
function validUntilOf(envelope) {
    return pluginReads.timeOf(envelope ? envelope.validUntilMs : null);
}

module.exports = {
    READ_TIMEOUT_MS: READ_TIMEOUT_MS,
    FULLER_ANSWER_MS: FULLER_ANSWER_MS,
    available: available,
    pebbleOf: pebbleOf,
    failure: failure,
    itemOf: itemOf,
    together: together,
    watch: watch,
    readOnce: readOnce,
    numberOf: numberOf,
    readingOf: readingOf,
    readingBeside: readingBeside,
    firstOf: firstOf,
    instancesOf: instancesOf,
    lists: lists,
    listOf: listOf,
    validUntilOf: validUntilOf,
    plugins: plugins,
    permissionOf: permissionOf
};
