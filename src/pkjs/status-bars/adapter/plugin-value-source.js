// src/pkjs/status-bars/adapter/plugin-value-source.js
//
// The values the Plugin value slots show: each one property of one plugin the user picks in the
// slot's own dialog (plugin-value-slots.js slotOf, sourceOfValue), read from that plugin of the
// Pebble app.
// Or one of the user's complications in the Pebble app, by its place (complications.js): the
// reading the complication at that place names, read from whichever plugin the Pebble app picks
// for its source. The value's key names that reading after the complication's own, so a change
// of the complication in the Pebble app is another key: the old reading's value is dropped and
// the new one is read at once (complication-list.js calls complicationsChanged when the list
// changes).
//
// Each value is read in a lane of its own (a read schedule, plugin-read-schedule.js), once
// however many slots show it: its source is the lane's key, and the lane keeps its read and its
// value under that key (storage-keys.js PLUGIN_VALUE_READS, PLUGIN_VALUES). A value is read once
// at a time, when its plugin's Updates setting and the plugin's own word say, and a minute after
// a time it shows passes (domain/plugin-value-reads.js); picking a source reads at once. How a
// read goes, and what is kept of it, is every plugin read's (plugin-read-schedule.js). A value
// of one of the Pebble app's own plugins is read live instead: a subscription for each of the
// plugin's items stays while a slot shows one of its values, and each update the Pebble app
// pushes is the value (plugin-value-live.js), whose lane keeps a refusal alone as its read.
//
// The values of one plugin's item are read together, so its script runs once for them, and asks
// once for any permission of its app's that the user has not answered: the reads that come at
// one look (or one answer) are one read (flush), and every other value of the item is read with
// it, due or not (plugin-read-schedule.js join). It asks for each of their properties and ends at
// the first answer that brings them all (plugin-reader.js together, readOnce), and each lane takes
// its own reading from it. A read that names no plugin (a complication's: the Pebble app picks the
// plugin) is never read with one that names a plugin (plugin-reader.js itemOf).
//
// Only while it is wanted: a slot of a bar the watch is sent shows it (status-lines.js
// wantedPluginValues). A lane no slot shows any more stops. Its read and its value stay in
// storage while a slot still picks its source, in a bar the watch is not sent now (another
// watch's, or one no screen shows), so shown again the value shows at once and is read when due;
// at a start and at a save, what storage keeps of a source no slot picks goes, so a value picked
// again is read at once (keepPicked). A bake shows a value only in a slot whose source it was
// read from, and drops it once it is too old for that slot (plugin-values.js shownFrom); when
// what the slots show changes, with a read or with the time (that, a midnight, which can change
// how a moment's day prints, its weekday in the coming week or its date beyond, or an icon
// turning: shownSlots), the watch is owed the status that shows it. The settings page gets each
// value only while a slot shows its source, and for a complication only while its place names
// the reading it was read from (forPage).
//
// ES5 only (aplite's JavaScriptCore): var + function, and never *construct* a Promise.

var KEYS = require('../../settings/domain/storage-keys.js');
var statusLines = require('../domain/status-lines.js');
var pluginValues = require('../domain/plugin-values.js');
var pluginText = require('../domain/plugin-value-text.js');
var appSlots = require('../domain/app-slots.js');
var pluginValueList = require('../domain/plugin-value-list.js');
var pluginValueReads = require('../domain/plugin-value-reads.js');
var catalog = require('../domain/status-line-catalog.js');
var complications = require('../domain/complications.js');
var pluginReadSchedule = require('./plugin-read-schedule.js');
var pluginValueLive = require('./plugin-value-live.js');
var pluginReader = require('./plugin-reader.js');
var storedJson = require('./stored-json.js');

/** What the log calls the reads and their storage (never a value: it is another app's data). */
var NAME = 'plugin-value';

/**
 * What a lane reads for its source, whether a bar shows it or not: its property of the instance
 * it picks, and, where a value's screen may offer its Select by (plugin-values.js whichMayOffer) or
 * it picks an instance, the names of the source's first instances, which the screen lists
 * (keepInstances). Where it picks none, the first instance that brings the property, or the one
 * its value was read from last while the plugin lists it (heard, firstAt), where the screen may
 * offer others; else the first instance alone, whatever it brings (the next event), even
 * where the plugin sends more. Nothing
 * of the Preferences plugin's but a complication: its own readings are the user's position and
 * plumbing, which this app never reads (plugin-reads.js neverRead), and a pick of one from before
 * the complications (3.4.0 listed them) shows nothing. Nor a value that is no value to show
 * (plugin-values.js notAValue: an id, a link, a code), which Add value does not list; one a
 * slot picked before then shows nothing. The name of a source's one instance, which the list
 * leaves out too, is read where a slot holds it: the phone does not know how many it serves. A
 * source that reads its item's whole list (plugin-values.js sourceOf list: the Next event's
 * events) reads the properties it names of the item's first LIST_MOST entries (heard keeps them).
 * @param {Object} source The source (plugin-values.js sourceOf).
 * @param {?Array<Object>} list The user's complications as last heard, or null while none are
 *   known.
 * @param {string[]} permissions What this app declares, as the Pebble app keys it
 *   (plugin-reads.js declaredKeys): a read never starts where it would ask the user for another
 *   permission (plugin-reads.js refusal).
 * @returns {{key: string, request: ?Object}} What is wanted (complications.js wantOf's for a
 *   complication); no request for one of the Preferences plugin's own readings, nor for no value.
 */
function readOf(source, list, permissions) {
    var request;
    if (source.complication !== null) { return complications.wantOf(source, list, permissions); }
    if (source.plugin.toLowerCase() === pluginValues.PREFERENCES
            || pluginValues.notAValue(source.category, source.item, source.property, true)) {
        return { key: source.key, request: null };
    }
    if (source.list) {
        return { key: source.key, request: { category: source.category, item: source.item,
            properties: source.list.slice(), plugin: source.plugin, limit: pluginValues.LIST_MOST,
            permissions: permissions } };
    }
    request = { category: source.category, item: source.item, properties: [source.property], plugin: source.plugin,
        limit: 1, permissions: permissions };
    if (source.instance || pluginValues.whichMayOffer(source)) {
        request.limit = pluginValueList.MAX_INSTANCES;
        if (source.property !== pluginValues.INSTANCE_NAME) { request.properties.push(pluginValues.INSTANCE_NAME); }
    }
    // A span's start is read with its end, which its Time until says "now" till (heard).
    if (source.property === pluginValues.SPAN.start) { request.properties.push(pluginValues.SPAN.end); }
    if (source.instance) { request.instanceId = source.instance; }
    else if (source.position > 1) {
        request.instance = source.position - 1;
        request.limit = Math.max(request.limit, source.position);
    } else if (!pluginValues.whichMayOffer(source)) { request.instance = 0; }
    return { key: source.key, request: request };
}

/**
 * What the slots that show a source show of its value at an instant, each as a bake sends it at
 * the widest a Plugin value slot is (plugin-value-text.js bakeSlot): its slot text with the value
 * in each token of this source's, the values of its other sources as their lanes keep them
 * (laneValue), and its icon, which turns with a value that is on or off; an app slot what it draws
 * of them at the instant (app-slots.js drawnOf: the Next event picks its event by the time, so what
 * it shows changes as an event's time window opens, as it starts and ends, and at midnight, and the
 * Tide's next of either tide moves on to the other as one passes, each a change a tick's look owes
 * the watch). A value grown too old for a slot shows nothing
 * there (plugin-values.js shownFrom), and a moment prints its day once it is on another
 * (slot-text.js momentText). Never logged: it is another app's data.
 * @param {?Object} value The value kept, or null.
 * @param {Array<{slotKey: string, source: Object}>} slots The slots that show its source
 *   (status-lines.js wantedPluginValues), in their order.
 * @param {?Object} settings Settings: each slot's values and slot text, and the clock's format.
 * @param {number} nowMs The instant, in epoch milliseconds.
 * @returns {?Array<?{text: string, icon: number}>} What each slot shows, or null for nothing
 *   in any (a start with empty slots owes nothing).
 */
function shownSlots(value, slots, settings, nowMs) {
    var shown = slots.map(function (slot) {
        var model = appSlots.slotOf(settings, slot.slotKey);
        var drawn = appSlots.drawnOf(model, appSlots.readsOf(settings, slot.slotKey, model).map(function (read) {
            var kept = !read.source ? null : read.source.key === slot.source.key ? value : laneValue(read.source.key);
            return kept ? pluginValues.shownFrom(kept, read.source, read.every, nowMs) : null;
        }), settings, nowMs);
        return drawn.readings.some(Boolean)
            ? pluginText.bakeSlot(drawn.slot, drawn.readings, catalog.CAPS.MID_TEXT_MAX, settings, nowMs) : null;
    });
    return shown.some(Boolean) ? shown : null;
}

/**
 * @param {*} a What the slots showed (shownSlots). @param {*} b What they show now.
 * @returns {boolean} Whether the two are the same.
 */
function sameShown(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

// The lanes, by their source's key: {slots, schedule}. A lane's slots are the Plugin value slots
// that show its source as of the last look (status-lines.js wantedPluginValues): what it reads,
// how often, and what it shows (laneSpec). Every change of the settings or the complications is
// a look, and so is every tick (look).
var lanes = {};

/**
 * @param {string} key A source's key (plugin-values.js sourceOf).
 * @returns {?Object} The value its lane keeps (plugin-read-schedule.js value), as a bake reads it
 *   (bakeFacts); null where no lane reads it.
 */
function laneValue(key) {
    return Object.prototype.hasOwnProperty.call(lanes, key) ? lanes[key].schedule.value() : null;
}
// init's options: the environment every lane's schedule is handed.
var deps = null;
// The reads the lanes made at a look or an answer ({request, done, item}, in the order they
// came), made at the flush it ends with, so the reads of one plugin's item are one. Every read a
// lane makes comes at a look, an answer or a flush (laneSpec readOnce). The settings page's read
// is held here too, marked `page` (readForPage).
var pending = [];
// The reads out, by their plugin's item (plugin-reader.js itemOf): {request, held}. A read of an
// item made while one is out waits for its answer, so the plugin's script runs once at a time
// (flush, readTogether).
var out = {};

/**
 * @returns {boolean} Whether this Pebble app can read plugins at all: before init, as the global
 *   Pebble says (plugin-reader.js pebbleOf), so a bake then shows -- where it has no value yet.
 */
function available() {
    return pluginReader.available(pluginReader.pebbleOf(deps));
}

/**
 * @returns {Array<{slotKey: string, source: Object, every: *}>} The values the Plugin value slots
 *   read now, each with its slot, its source and its Updates (status-lines.js wantedPluginValues):
 *   none where this Pebble app reads no plugins.
 */
function wanted() {
    return available() ? statusLines.wantedPluginValues(deps.getSettings(), deps.getWatchInfo()) : [];
}

/**
 * @param {Array<Object>} list Things.
 * @param {function(Object): string} keyOf A thing's key: a source's (wanted) or a plugin's item's
 *   (plugin-reader.js itemOf), never an array index.
 * @returns {Object<string, Array<Object>>} The things by their key, each key in the order its first
 *   thing comes.
 */
function groupBy(list, keyOf) {
    var out = {};
    list.forEach(function (thing) {
        var key = keyOf(thing);
        if (!Object.prototype.hasOwnProperty.call(out, key)) { out[key] = []; }
        out[key].push(thing);
    });
    return out;
}

/**
 * @param {{source: Object}} slot A value a Plugin value slot reads (wanted).
 * @returns {string} Its source's key, its lane's.
 */
function sourceKeyOf(slot) {
    return slot.source.key;
}

/**
 * @param {{item: string}} read A read held (pending).
 * @returns {string} The plugin's item it reads (plugin-reader.js itemOf).
 */
function itemOfRead(read) {
    return read.item;
}

/**
 * What a lane reads now (readOf), by init's options: what this app declares (permissions; none:
 * a source that names a permission is then never read) and the user's complications
 * (getComplications, complication-list.js current; none: not known).
 * @param {{slots: Array<Object>}} lane The lane.
 * @returns {{key: string, request: ?Object}} What is wanted.
 */
function wantOf(lane) {
    return readOf(lane.slots[0].source, typeof deps.getComplications === 'function' ? deps.getComplications() : null,
        Array.isArray(deps.permissions) ? deps.permissions : []);
}

/**
 * Have every lane that reads one of the items the held reads read join them (plugin-read-schedule.js
 * join): the plugin's script runs once for all of them. A lane whose read is under way, held here
 * among them, reads nothing more (join).
 * @returns {void}
 */
function joinIdle() {
    var items = groupBy(pending, itemOfRead);
    Object.keys(lanes).forEach(function (key) {
        var want = wantOf(lanes[key]);
        if (want.request && Object.prototype.hasOwnProperty.call(items, pluginReader.itemOf(want.request))) {
            lanes[key].schedule.join();
        }
    });
}

/**
 * Call fn on each thing of a list, on the ones after a thing it throws on too: the throw goes on
 * once it ran on them all. A read held for one slot's value is made, and an answer handed on,
 * whatever another slot's value does (flush, readTogether): one left out would wait for its
 * answer, and its slots read nothing more, until PKJS starts again.
 * @param {Array} list The things.
 * @param {function(*): void} fn The call.
 * @returns {void}
 */
function callEach(list, fn) {
    if (!list.length) { return; }
    try {
        fn(list[0]);
    }
    finally {
        callEach(list.slice(1), fn);
    }
}

/**
 * Keep the instances an answer brings of a plugin's item, those a value's screen can list
 * (plugin-value-list.js instancesKept), for its slots' dialogs (instancesForPage), where its
 * read names the plugin and asks for more than one (readOf): a complication's names none, and
 * its place names its instance. Written only when they changed. Another app's data: never logged.
 * @param {Object} request The read (plugin-reader.js together).
 * @param {Object} envelope Its answer.
 * @returns {void}
 */
function keepInstances(request, envelope) {
    var entry;
    if (!request.plugin || request.limit <= 1) { return; }
    entry = storedJson.entryOf(KEYS.PLUGIN_INSTANCES, pluginValues.itemKeyOf(request));
    entry.write(pluginValueList.instancesKept(pluginReader.instancesOf(envelope)), entry.read(),
        NAME + ': the instances');
}

/**
 * Where a lane's read asks for no instance (readOf: The first), the place in storage of the one
 * its value was read from last (KEYS.PLUGIN_FIRSTS), which it reads again while the plugin lists
 * it (plugin-reader.js firstOf): a module that cannot measure right now shows --, never the next
 * one's reading. Another app's data: never logged.
 * @param {string} key The lane's key.
 * @param {Object} request Its read (readOf).
 * @returns {?StoredPlace} The place; null for a read that names its instance, by its id or by
 *   its place (the next event, a complication's).
 */
function firstAt(key, request) {
    return typeof request.instance === 'number' || request.instanceId ? null
        : storedJson.entryOf(KEYS.PLUGIN_FIRSTS, key);
}

/**
 * @param {Object} request A read out (plugin-reader.js together).
 * @param {{request: Object}} read A read held while it was out.
 * @returns {boolean} Whether the answer to the one is the other's too: it asks for every property
 *   the other does, of at least as many instances.
 */
function covers(request, read) {
    var asked = read.request;
    return asked.properties.every(function (property) { return request.properties.indexOf(property) !== -1; })
        && (asked.limit || 1) <= request.limit && !(asked.instance >= request.limit);
}

/**
 * Make the reads of one plugin's item as one read (plugin-reader.js together), keep the
 * instances its answer brings (keepInstances), and hand the answer to each (callEach), and to each
 * read held while it was out that it answers too (covers), a failure to every one; the others,
 * and the reads the answer makes, go at the flush after it, whatever another value did with it.
 * @param {string} item The plugin's item (plugin-reader.js itemOf).
 * @param {Array<{request: Object, done: function(?Object, ?Object): void}>} reads Reads held
 *   (pending), of that item.
 * @returns {void}
 */
function readTogether(item, reads) {
    var request = pluginReader.together(reads.map(function (read) { return read.request; }));
    var made = out[item] = { request: request, held: [] };
    pluginReader.readOnce(pluginReader.pebbleOf(deps), request, function (envelope, fail) {
        var answered = reads.concat(made.held.filter(function (read) { return !envelope || covers(request, read); }));
        if (out[item] === made) { delete out[item]; }
        pending = pending.concat(made.held.filter(function (read) { return answered.indexOf(read) === -1; }));
        try {
            // The settings page's read alone keeps nothing: no slot reads the item.
            if (envelope && answered.some(function (read) { return !read.page; })) { keepInstances(request, envelope); }
            callEach(answered, function (read) { read.done(envelope, fail); });
        }
        finally {
            flush();
        }
    }, deps.timers);
}

/**
 * Read a plugin's item for the settings page (plugin-value-page-read.js), with the slots' reads
 * of the item, which join it (flush): the plugin's script runs once for all of them, and the
 * read counts in each slot's schedule. While a read of the item is out, it waits for that answer,
 * and takes it where it asks for nothing more (readTogether). Before init there is nothing to
 * read with.
 * @param {Object} request The read (plugin-reader.js PluginRequest), naming its plugin.
 * @param {function(?Object, ?{code: string}): void} done Handed the answer, or the failure.
 * @returns {void}
 */
function readForPage(request, done) {
    if (!deps) {
        done(null, pluginReader.failure('PLUGIN_UNAVAILABLE'));
        return;
    }
    pending.push({ request: request, done: done, item: pluginReader.itemOf(request), page: true });
    flush();
}

/**
 * Make the reads held: with the other values of each plugin's item read with them (joinIdle), one
 * read for each item (readTogether, callEach), and for an item read now, none till its answer
 * comes (out). An answer that comes at once (a read that may not start) makes no read: its record
 * is the one its read stamped (plugin-read-schedule.js read).
 * @returns {void}
 */
function flush() {
    var items;
    if (!pending.length) { return; }
    joinIdle();
    items = groupBy(pending, itemOfRead);
    pending = [];
    callEach(Object.keys(items), function (item) {
        if (out[item]) {
            out[item].held = out[item].held.concat(items[item]);
        } else {
            readTogether(item, items[item]);
        }
    });
}

/**
 * A lane's rules (plugin-read-schedule.js PluginReadSpec): what it reads, how often (the shortest
 * Updates of its slots), and what its slots show of it, all of its slots as of the last look,
 * which the settings handed to the rules are of. Its reads are made with the others of its
 * plugin's item (flush).
 * @param {{slots: Array<Object>}} lane The lane: its slots, which every look sets.
 * @returns {Object} The spec.
 */
function laneSpec(lane) {
    var key = lane.slots[0].source.key;
    return {
        name: NAME,
        recordAt: storedJson.entryOf(KEYS.PLUGIN_VALUE_READS, key),
        valueAt: storedJson.entryOf(KEYS.PLUGIN_VALUES, key),
        // Until when the plugin said its last answer holds: its own word on when it has something new.
        timeField: 'validUntil',
        wanted: function () { return wantOf(lane); },
        // Held until the look or the answer that makes it ends (flush).
        readOnce: function (request, done) {
            pending.push({ request: request, done: done, item: pluginReader.itemOf(request) });
        },
        nextReadAt: function (record, value) {
            return pluginValueReads.nextReadAt(record, Math.min.apply(Math, lane.slots.map(function (slot) {
                return pluginValues.everyMs({ every: slot.every });
            })), value);
        },
        heard: function (envelope, want, nowMs) {
            var until = pluginReader.validUntilOf(envelope);
            var property = want.request.properties[0];
            var list = lane.slots[0].source.list;
            var first = list ? null : firstAt(want.key, want.request);
            var kept;
            var reading;
            var end;
            // A list source's entries, each with the properties it names (readOf), kept as its reading.
            if (list) {
                return { time: until, value: pluginValueReads.valueOf({ source: want.key,
                    reading: { list: pluginReader.listOf(envelope, list, pluginValues.LIST_MOST) }, at: nowMs,
                    validUntil: until }) };
            }
            kept = first ? first.read() : null;
            reading = pluginReader.readingOf(envelope, property, want.request.instance, want.request.instanceId,
                kept);
            // A span's start, with its end where the same entry brings it (readOf asks for both).
            end = reading && property === pluginValues.SPAN.start ? pluginReader.readingBeside(envelope,
                property, pluginValues.SPAN.end, want.request.instance, want.request.instanceId, kept) : null;
            if (end) { reading.endTime = end.time; }
            // The instance it was read from, to read again while the plugin lists it.
            if (first && reading) {
                first.write(pluginReader.firstOf(envelope, property, kept), kept, NAME + ': the first');
            }
            // Checked as a stored value is, once: valueOf. An entry the slot picks that the plugin
            // no longer lists is kept in the record (NOT_LISTED), for the settings page's warning.
            return { time: until, value: pluginValueReads.valueOf({ source: want.key, reading: reading, at: nowMs,
                validUntil: until }),
                code: want.request.instanceId && !pluginReader.lists(envelope, want.request.instanceId)
                    ? 'NOT_LISTED' : undefined };
        },
        valueOf: pluginValueReads.valueOf,
        shown: function (value, settings, nowMs) {
            return shownSlots(value, lane.slots, settings, nowMs);
        },
        sameShown: sameShown
    };
}

/**
 * Keep in storage only the values, the reads and the instances read from last (firstAt) of the
 * sources a slot picks (status-lines.js pickedPluginValues), shown or not, and the instances of
 * their plugins' items.
 * @param {Array<{source: Object}>} picked The slots that pick a source.
 * @returns {void}
 */
function keepPicked(picked) {
    var keys = Object.keys(groupBy(picked, sourceKeyOf));
    var items;
    storedJson.keepOnly(KEYS.PLUGIN_VALUES, keys, NAME + ': the values');
    storedJson.keepOnly(KEYS.PLUGIN_VALUE_READS, keys, NAME + ': the times of the reads');
    storedJson.keepOnly(KEYS.PLUGIN_FIRSTS, keys, NAME + ': the firsts');
    items = picked.filter(function (slot) { return slot.source.complication === null; })
        .map(function (slot) { return pluginValues.itemKeyOf(slot.source); });
    storedJson.keepOnly(KEYS.PLUGIN_INSTANCES, items, NAME + ': the instances');
}

/**
 * A look: bring the lanes in line with the slots wanted now. A lane no slot shows any more
 * stops, with its read and its value left in storage, a lane is made for a source a slot shows
 * now, with what storage keeps of it, and each lane left takes its slots and reads when a read
 * is due. A save also takes out of storage what no slot picks any more (keepPicked).
 * @param {Array<{source: Object}>} slots The values the Plugin value slots read now (wanted).
 * @param {boolean} fromSave Whether the settings were just saved (plugin-read-schedule.js
 *   refresh), else a tick's look.
 * @returns {void}
 */
function look(slots, fromSave) {
    var groups = groupBy(slots, sourceKeyOf);
    Object.keys(lanes).forEach(function (key) {
        if (groups[key]) { return; }
        lanes[key].schedule.stop();
        delete lanes[key];
    });
    // Only a save changes what the slots pick: a tick or another complication changes what is shown.
    if (fromSave) { keepPicked(statusLines.pickedPluginValues(deps.getSettings())); }
    Object.keys(groups).forEach(function (key) {
        var lane = lanes[key];
        if (lane) {
            lane.slots = groups[key];
        } else {
            lane = lanes[key] = { slots: groups[key], schedule: null };
            lane.schedule = (pluginValueLive.isLive(lane.slots[0].source) ? pluginValueLive.create
                : pluginReadSchedule.create)(laneSpec(lane));
            lane.schedule.load(deps);
        }
        if (fromSave) { lane.schedule.refresh(); } else { lane.schedule.onTick(); }
    });
    pluginValueLive.sync(liveReads(), fromSave, deps);
    flush();
}

/**
 * @returns {Array<{schedule: Object, want: {key: string, request: ?Object}}>} The lanes read live
 *   (plugin-value-live.js isLive) and what each reads now (wantOf), for their subscriptions.
 */
function liveReads() {
    return Object.keys(lanes).filter(function (key) { return pluginValueLive.isLive(lanes[key].slots[0].source); })
        .map(function (key) { return { schedule: lanes[key].schedule, want: wantOf(lanes[key]) }; });
}

/**
 * A look at the slots wanted now (look); none before init.
 * @param {boolean} fromSave look's.
 * @returns {void}
 */
function sync(fromSave) {
    if (deps) { look(wanted(), fromSave); }
}

/**
 * Move what the app kept before 3.5.0, when the item had one source for every slot (one value,
 * one read), into the lane of the source it was read from, and remove it. The settings moved
 * that source into each slot that showed it (settings/domain/migrations/status-slots.js
 * movePluginValueIntoSlots), so those slots show the value kept from the start. A value of no
 * source a slot picks goes, and so does a read without a value.
 * @param {Array<{source: Object}>} slots The slots that pick a source (status-lines.js
 *   pickedPluginValues).
 * @returns {void}
 */
function moveSingleValue(slots) {
    var stored = storedJson.read(KEYS.PLUGIN_VALUE);
    var record = storedJson.read(KEYS.PLUGIN_VALUE_READ);
    var value = pluginValueReads.valueOf(stored);
    var owner = value ? slots.filter(function (slot) { return pluginValues.readFrom(value, slot.source); })[0] : null;
    if (owner) {
        storedJson.entryOf(KEYS.PLUGIN_VALUES, owner.source.key).write(value, null, NAME + ': the value');
        if (record && record.source === value.source) {
            storedJson.entryOf(KEYS.PLUGIN_VALUE_READS, owner.source.key).write(record, null,
                NAME + ': the time of the read');
        }
    }
    // Whatever they hold, a value that does not parse too.
    storedJson.remove(KEYS.PLUGIN_VALUE, NAME + ': the value');
    storedJson.remove(KEYS.PLUGIN_VALUE_READ, NAME + ': the time of the read');
}

/**
 * Wire the source up: a lane for each source a slot shows now, with what storage keeps of it,
 * each taking its first look (plugin-read-schedule.js init); what storage keeps of a source no
 * slot picks goes (keepPicked). Call once, from the 'ready' handler, after statusRebake.init() and
 * complication-list.js' init. Re-calling starts afresh from storage, which is what the tests
 * rely on.
 * @param {Object} options plugin-read-schedule.js init's options, with what this app declares
 *   (permissions: plugin-reads.js declaredKeys) and the user's complications as last heard
 *   (getComplications: complication-list.js current).
 * @returns {void}
 */
function init(options) {
    var picked;
    pluginReadSchedule.checkOptions(options, NAME);
    pluginValueLive.reset();
    deps = options;
    lanes = {};
    pending = [];
    out = {};
    picked = statusLines.pickedPluginValues(deps.getSettings());
    moveSingleValue(picked);
    keepPicked(picked);
    look(wanted(), false);
}

/**
 * The Plugin value slots' facts a status-line bake reads (status-lines.js PluginValueFacts):
 * whether this Pebble app reads plugins, and the function that reads the value last heard of a
 * source. The bake asks only for the sources of the slots it bakes.
 *
 * @returns {{available: boolean, valueOf: function(Object): ?Object}}
 */
function bakeFacts() {
    return {
        available: available(),
        valueOf: function (source) { return laneValue(source.key); }
    };
}

/**
 * The values last heard, for the settings page as it asks for its plugins
 * (plugin-value-page-list.js; the page keeps them as userData.pluginValues), by their source's key:
 * each only while a slot shows its source, and for a complication only while its place names
 * the reading it was read from, so the page never prints another's as a slot's value, nor one
 * the slot no longer reads. The page judges each against the source of each value of a slot, as
 * a bake does (plugin-values.js shownFrom).
 * @param {?Array<Object>} list The user's complications as last heard (complication-list.js
 *   current), or null while none are known.
 * @returns {Object<string, Object>} The values ({source, reading, at, validUntil};
 *   plugin-value-reads.js valueOf), by their source's key; {} for none.
 */
function forPage(list) {
    var out = {};
    Object.keys(lanes).forEach(function (key) {
        var value = lanes[key].schedule.value();
        // What this app declares changes neither the key nor whether anything is read.
        var want = readOf(lanes[key].slots[0].source, list, []);
        if (value && want.request && value.source === want.key) { out[key] = value; }
    });
    return out;
}

/**
 * The instances the reads brought last of the plugins' items the slots pick, for the settings
 * page as it asks for its plugins (plugin-value-page-list.js; the page keeps them as
 * userData.pluginInstances): by the item (plugin-values.js itemKeyOf), each one's id and
 * name, which a value's screen lists.
 * @returns {Object<string, Array<{id: string, name: string}>>} The instances; {} for none.
 */
function instancesForPage() {
    return storedJson.mapAt(KEYS.PLUGIN_INSTANCES);
}

module.exports = {
    init: init,
    // Per-minute hook, driven by the channel scheduler's 60 s tick: reads a value again once its
    // next read is due.
    onTick: function () { sync(false); },
    // The settings were saved: a source just picked is read at once.
    refresh: function () { sync(true); },
    // The user's complications changed (complication-list.js): the reading a slot's place names
    // now is read at once, as a tick reads (outside the Night battery saver's window).
    complicationsChanged: function () { sync(false); },
    bakeFacts: bakeFacts,
    forPage: forPage,
    instancesForPage: instancesForPage,
    readForPage: readForPage
};
