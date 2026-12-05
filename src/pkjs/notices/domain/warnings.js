// src/pkjs/notices/domain/warnings.js — ES5, watch runtime. The warnings the settings page lists:
// what keeps the watch from showing what the user set up, derived from what the phone already
// knows as the page opens (assess), never kept as such. Only a small record of each is kept
// (track: when it came, whether the user saw it and whether they hid it), so a warning the facts
// say is fixed leaves the list by itself, and its record goes. Where a fact isn't known as the
// page opens (the Pebble app hasn't answered on a permission yet, the last read failed in
// another way, the place wasn't looked up again yet, the watch isn't known), the record stays,
// unlisted, so a warning the user OK'd or hid doesn't come back new (assess's carry).
//
// What each says, and when it no longer holds on the page, is warning-texts.js'. A warning carries
// codes and references only: its kind, the slot and the place of its value there, the countdown,
// the key's picker and source, the weather provider's name (WarnWeather's own words) and the
// notice's watch line. Never another app's names or values: the page has those in the settings.
// What the record keeps of what a warning is about (ref: the place typed in, the source a slot's
// value reads) is a fingerprint (key-fingerprint.js), never the text.
//
// When it came: a notice's time, the key's answer, the read that found it, LocationIQ's answer,
// else the open that found it. A notice that came again, or a key refused again (another key),
// is new again; another place, or another source in the slot, is another warning.
//
// The phone's notices (notices/adapter/notices.js: no location, the provider's failures) are
// warnings too, each by its key; OK on one takes its line off the watch (acknowledge hands the
// keys back). The auth notice of the weather provider joins its key's warning where there is
// one. A provider's notice of another provider than the one picked waits, unlisted: the user
// switched, and switching back brings it back.
//
// The kinds of the first set (warning-texts.js KINDS), from:
//   - the notices;
//   - the keys of the sources picked (key-result.js: none typed, or refused) — the radar's only
//     while a radar call is made;
//   - the place typed in, which LocationIQ can't find (weather/adapter/location.js);
//   - the slots that hold values (the Plugin value's, the app slots': app-slots.js) of the bars
//     the watch is sent (status-lines.js wantedPluginValues): no plugins in this Pebble app; a
//     plugin the phone no longer lists; and the record of a value's last read (plugin-reads.js
//     recordOf code): NOT_LISTED for an entry the plugin no longer lists, PERMISSION_DENIED, and
//     PLUGIN_UNAVAILABLE where the phone lists no plugin at all (the Pebble app's plugins off).
//     Once for each plugin, or entry, a slot reads, however many of its values read it (firstOf).
//     The Pebble app's own plugins (the Next event's Calendar) are read live, and always there: of
//     those reads only a refusal is kept (plugin-value-live.js), so theirs is PERMISSION_DENIED
//     alone. The complications have none of theirs;
//   - the countdowns that may show (countdown-settings.js wanted), on a watch with countdowns: a
//     permission the Pebble app waits for (countdown-source.js waitsForPage), a plugin the phone
//     no longer lists, a last read refused, and PLUGIN_UNAVAILABLE as for the slots. A slot's
//     refusal of the plugin a countdown's permission warning is about is that one warning
//     (foldRefusals: the Calendar countdown and the Next event read the same Calendar);
//   - notifications refused (ShowNotifications).
//
// Pure (ES5): the adapter (notices/adapter/warnings-store.js) gathers the facts and keeps the
// records.

var texts = require('./warning-texts.js');
var statusLines = require('../../status-bars/domain/status-lines.js');
var pluginSlots = require('../../status-bars/domain/plugin-value-slots.js');
var appSlots = require('../../status-bars/domain/app-slots.js');
var pluginValues = require('../../status-bars/domain/plugin-values.js');
var pluginReads = require('../../status-bars/domain/plugin-reads.js');
var countdownSettings = require('../../alerts/domain/countdown-settings.js');
var platform = require('../../config-ui/lib/platform.js');
var keyFingerprint = require('../../weather/domain/keys/key-fingerprint.js');

/** The most warnings handed to the page, the newest: each rides its URL. */
var MAX_SHOWN = 20;

/** The notices that are warnings, by their key: each one's kind. */
var NOTICE_KINDS = { location: 'location', coverage: 'coverage', server: 'noAnswer', unavailable: 'noAnswer',
    ratelimit: 'rateLimit', auth: 'auth' };

/**
 * The location notice's reason by its watch line, for a notice from before it kept its reason
 * (notices.js locationNotice).
 */
var LOCATION_REASONS = { 'No location access': 'refused', 'Location unavailable': 'off',
    'Location not found': 'timeout' };

/** The kinds of the warnings of the slots that hold values, and of the countdowns'. */
var SLOT_KINDS = ['pluginGone', 'itemGone', 'pluginRefused'];
var COUNTDOWN_KINDS = ['countdownGone', 'countdownPermission'];

/** A warning's parts that are the phone's own: kept in its record, never handed to the page. */
var PHONE_PARTS = { notice: true, from: true, ref: true };

/**
 * What the phone knows as the settings page opens, which the warnings come from.
 * @typedef {Object} WarningFacts
 * @property {?Object} settings The settings as stored.
 * @property {?Object} watchInfo Pebble.getActiveWatchInfo(): null, or without its platform,
 *   while the watch isn't known.
 * @property {Array<Object>} notices notices.js list.
 * @property {string} providerName The weather provider's name: a provider's notice of another
 *   is skipped, and one from before notices named theirs is its.
 * @property {?string} keyResults The keys' answers as stored (key-result.js).
 * @property {?Object} keySources page/weather/keys/key-sources.js.
 * @property {?{ref: string, notFoundAt: ?number, found: boolean}} place The place typed in (an
 *   address: null for the phone's location or coordinates): its fingerprint, when LocationIQ
 *   didn't find it while that answer stands (location.js geocodeNotFoundAt), and whether it found
 *   it since.
 * @property {{available: boolean, list: string[]}} plugins Whether this Pebble app reads plugins,
 *   and the uuids of those it lists, in lower case ([] where it lists none).
 * @property {Object<string, Object>} pluginReads The Plugin values' read records, by source key.
 * @property {Object<string, Object>} countdownReads The countdowns' read records, by kind.
 * @property {Object<string, string>} countdownWaits Which countdowns wait for a permission:
 *   'prompt' or 'denied', by kind.
 * @property {string[]} countdownUnheard The countdowns whose permission the Pebble app hasn't
 *   answered yet (countdown-source.js unheardForPage).
 * @property {?string} notifications ShowNotifications as the Pebble app says it, or null while
 *   it hasn't.
 */

/**
 * @param {Object} map A map. @param {string} key A key.
 * @returns {*} Its own entry, or null.
 */
function entryOf(map, key) {
    return map && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
}

/**
 * @param {*} value A time as kept. @returns {?number} It, a finite number; else null.
 */
function timeOf(value) {
    return typeof value === 'number' && isFinite(value) ? value : null;
}

/**
 * @param {*} record A read record (plugin-reads.js recordOf), as stored.
 * @param {?string} [source] The key it must be of, or none.
 * @returns {?{record: Object, code: ?string}} It and its code; null for none.
 */
function readOf(record, source) {
    if (!record || typeof record !== 'object' || (source && record.source !== source)) { return null; }
    return { record: record, code: pluginReads.codeOf(record.code) };
}

/**
 * @param {WarningFacts} facts The facts. @returns {boolean} Whether the watch is known.
 */
function watchKnown(facts) {
    return Boolean(facts.watchInfo && facts.watchInfo.platform);
}

/**
 * @param {string[]} carry The ids whose records stay. @param {string[]} kinds Kinds: each one's
 *   every record stays.
 * @returns {void}
 */
function carryKinds(carry, kinds) {
    kinds.forEach(function (kind) { carry.push(kind + ':'); });
}

/**
 * @param {string[]} carry assess's carry. @param {string} id A record's id.
 * @returns {boolean} Whether its record stays: its id is carried, or its kind (an entry ending
 *   in ':').
 */
function carried(carry, id) {
    return (carry || []).some(function (entry) {
        return entry === id || (entry.charAt(entry.length - 1) === ':' && id.indexOf(entry) === 0);
    });
}

/**
 * @param {WarningFacts} facts The facts. @param {string[]} carry Gets the ids that wait.
 * @returns {Array<Object>} The notices' warnings, in the list's order.
 */
function noticeWarnings(facts, carry) {
    var out = [];
    (Array.isArray(facts.notices) ? facts.notices : []).forEach(function (n) {
        var kind = n && typeof n.key === 'string' ? entryOf(NOTICE_KINDS, n.key) : null;
        var own = n && typeof n.provider === 'string' ? n.provider : '';
        var w;
        if (!kind) { return; }
        w = { id: kind === 'noAnswer' ? texts.idOf(kind, n.key) : kind, kind: kind, notice: n.key };
        if (kind !== 'location' && own && facts.providerName && own !== facts.providerName) {
            carry.push(w.id);
            return;
        }
        if (typeof n.since === 'number') { w.since = n.since; }
        if (kind === 'location') {
            w.reason = typeof n.reason === 'string' ? n.reason : entryOf(LOCATION_REASONS, n.watch) || 'off';
        } else {
            w.provider = own || facts.providerName || '';
        }
        if (typeof n.watch === 'string' && n.watch) {
            w.watch = n.watch;
            if (n.whenStale === true) { w.stale = true; }
        }
        out.push(w);
    });
    return out;
}

/**
 * The keys' warnings: the source each picker picks that needs a key the user didn't type, or one
 * it refused, once for a key two pickers share (the weather provider's first). The radar's only
 * while a radar call is made.
 * @param {WarningFacts} facts The facts. @param {string[]} carry Gets the ids that wait.
 * @returns {Array<Object>} The warnings.
 */
function keyWarnings(facts, carry) {
    var settings = facts.settings || {};
    var out = [];
    var fields = {};
    ['provider', 'radarProvider'].forEach(function (picker) {
        var id = settings[picker];
        var table = entryOf(facts.keySources, picker);
        var source = table && typeof id === 'string' ? entryOf(table.sources, id) : null;
        var verdict;
        var w;
        if (!source || fields[source.keyField]) { return; }
        if (picker === 'radarProvider' && (settings.radarMode || 'graph') === 'off') { return; }
        if (picker === 'radarProvider' && !watchKnown(facts)) {
            carry.push(texts.idOf('keyMissing', source.keyField), texts.idOf('keyRejected', source.keyField));
            return;
        }
        if (picker === 'radarProvider' && !platform.computeEnv(facts.watchInfo).radar) { return; }
        fields[source.keyField] = true;
        verdict = texts.keyVerdict(source, id, settings, facts.keyResults);
        // A key typed in that no answer has come for yet.
        if (verdict.state === 'untested') { carry.push(texts.idOf('keyRejected', source.keyField)); }
        if (verdict.state !== 'missing' && verdict.state !== 'rejected') { return; }
        w = { id: texts.idOf(verdict.state === 'missing' ? 'keyMissing' : 'keyRejected', source.keyField),
            kind: verdict.state === 'missing' ? 'keyMissing' : 'keyRejected', picker: picker, source: id };
        if (typeof verdict.at === 'number') { w.since = verdict.at; }
        out.push(w);
    });
    return out;
}

/**
 * The place typed in that LocationIQ can't find.
 * @param {WarningFacts} facts The facts. @param {string[]} carry Gets the ids that wait.
 * @returns {Array<Object>} Its warning, or none.
 */
function placeWarnings(facts, carry) {
    var place = facts.place;
    if (!place || typeof place !== 'object') { return []; }
    if (timeOf(place.notFoundAt) !== null) {
        return [{ id: 'placeNotFound', kind: 'placeNotFound', from: place.notFoundAt, ref: place.ref }];
    }
    // Not looked up again since the last answer went (it stands a day), or the lookup failed.
    if (place.found !== true) { carry.push('placeNotFound'); }
    return [];
}

/**
 * The first of a slot's values that a warning of a kind about a source is about (warning-texts.js
 * aboutOf: its plugin, or its entry), so a slot warns once of each, however many of its values read
 * it: an app slot's Show choice writes the ticker and today's change of one stock.
 * @param {Array<?Object>} values The slot's values (app-slots.js slotOf).
 * @param {Object} source A read's source. @param {string} kind A slot's kind.
 * @returns {number} Its place among them; -1 for none.
 */
function firstOf(values, source, kind) {
    var about = texts.aboutOf(source, kind);
    var index = -1;
    values.forEach(function (value, i) {
        if (index === -1 && about && texts.aboutOf(pluginSlots.sourceOfValue(value), kind) === about) { index = i; }
    });
    return index;
}

/**
 * The warnings of the slots that hold values (the Plugin value's, the app slots': app-slots.js)
 * of the bars the watch is sent.
 * @param {WarningFacts} facts The facts.
 * @param {function(?number): void} off Called where this Pebble app can't read plugins, with the
 *   time of the read that says so, if one does.
 * @param {string[]} carry Gets the ids that wait.
 * @returns {Array<Object>} The warnings, in the bars' order.
 */
function slotWarnings(facts, off, carry) {
    var settings = facts.settings || {};
    var reads = statusLines.wantedPluginValues(settings, facts.watchInfo);
    var listed = facts.plugins.list;
    var out = [];
    // A watch not known yet may show bars that a known one wouldn't send.
    if (!watchKnown(facts)) { carryKinds(carry, SLOT_KINDS); }
    if (reads.length && !facts.plugins.available) { off(null); }
    if (!facts.plugins.available) {
        carryKinds(carry, SLOT_KINDS);
        return out;
    }
    reads.forEach(function (read) {
        var source = read.source;
        var values = appSlots.slotOf(settings, read.slotKey).values;
        var last;
        var kind = null;
        var at;
        var w;
        /**
         * @param {string} one A slot's kind. @returns {string} The id of the slot's warning of it
         *   about this read's source.
         */
        function idOf(one) {
            return texts.idOf(one, read.slotKey, firstOf(values, source, one));
        }
        if (source.complication !== null) { return; }
        if (firstOf(values, source, 'pluginGone') === -1) { return; }
        last = readOf(entryOf(facts.pluginReads, source.key), source.key);
        // The Pebble app's own plugin (the Next event's Calendar), read live: always there, and of
        // its reads only a refusal is kept, so nothing else waits to be known either.
        if (pluginValues.isBuiltIn(source.plugin)) {
            if (!last || last.code !== 'PERMISSION_DENIED') { return; }
            kind = 'pluginRefused';
        } else if (listed.length && listed.indexOf(source.plugin.toLowerCase()) === -1) { kind = 'pluginGone'; }
        else if (last && last.code === 'PLUGIN_UNAVAILABLE' && !listed.length) { off(timeOf(last.record.at)); }
        else if (last && last.code === 'NOT_LISTED' && source.instance) { kind = 'itemGone'; }
        else if (last && last.code === 'PERMISSION_DENIED') { kind = 'pluginRefused'; }
        if (kind) {
            at = firstOf(values, source, kind);
            w = { id: texts.idOf(kind, read.slotKey, at), kind: kind, slot: read.slotKey, value: at,
                ref: keyFingerprint.fingerprint(texts.aboutOf(source, kind)) };
            if (kind !== 'pluginGone' && timeOf(last.record.at) !== null) { w.from = last.record.at; }
            out.push(w);
            return;
        }
        // What the phone can't tell yet: whether the plugin is there (it lists none), and whether
        // the entry is and the read is allowed (no read yet, or the last failed otherwise).
        if (!listed.length) { carry.push(idOf('pluginGone')); }
        if (!last || last.code) { carry.push(idOf('itemGone'), idOf('pluginRefused')); }
    });
    return out;
}

/**
 * The warnings of the countdowns that may show, on a watch with countdowns.
 * @param {WarningFacts} facts The facts.
 * @param {function(?number): void} off Called where this Pebble app can't read plugins and the
 *   user picked the countdowns (countdownList set: a new install's Calendar countdown, which
 *   starts enabled, is none of theirs), or a read says so, with the time of that read.
 * @param {string[]} carry Gets the ids that wait.
 * @returns {Array<Object>} The warnings, in the countdowns' order.
 */
function countdownWarnings(facts, off, carry) {
    var settings = facts.settings || {};
    var listed = facts.plugins.list;
    var unheard = Array.isArray(facts.countdownUnheard) ? facts.countdownUnheard : [];
    var out = [];
    var kept;
    if (!watchKnown(facts)) {
        carryKinds(carry, COUNTDOWN_KINDS);
        return out;
    }
    kept = platform.isCountdownPlatform(facts.watchInfo.platform)
        ? countdownSettings.countdownsOf(settings).filter(countdownSettings.wanted) : [];
    if (!kept.length) { return out; }
    if (!facts.plugins.available) {
        if (typeof settings[countdownSettings.LIST_KEY] === 'string') { off(null); }
        carryKinds(carry, COUNTDOWN_KINDS);
        return out;
    }
    kept.forEach(function (countdown) {
        var kind = countdown.kind;
        var wait = entryOf(facts.countdownWaits, kind.id);
        var last = readOf(entryOf(facts.countdownReads, kind.id));
        var ownPlugin = pluginValues.isBuiltIn(kind.plugin);
        var w = null;
        if (wait === 'prompt' || wait === 'denied') {
            w = { kind: 'countdownPermission', state: wait };
        } else if (!ownPlugin && listed.length && listed.indexOf(kind.plugin.toLowerCase()) === -1) {
            w = { kind: 'countdownGone' };
        } else if (last && last.code === 'PERMISSION_DENIED') {
            w = { kind: 'countdownPermission', state: 'denied' };
            if (timeOf(last.record.at) !== null) { w.from = last.record.at; }
        } else if (last && last.code === 'PLUGIN_UNAVAILABLE' && !listed.length) {
            off(timeOf(last.record.at));
        }
        if (w) {
            w.id = texts.idOf(w.kind, kind.id);
            w.countdown = kind.id;
            out.push(w);
            return;
        }
        // What the phone can't tell yet, as for the slots; a live countdown (the Calendar's)
        // learns its permission from the Pebble app, which may not have answered yet.
        if (!ownPlugin && !listed.length) { carry.push(texts.idOf('countdownGone', kind.id)); }
        if (kind.live ? unheard.indexOf(kind.id) !== -1 : (!last || last.code)) {
            carry.push(texts.idOf('countdownPermission', kind.id));
        }
    });
    return out;
}

/**
 * A refusal a countdown's permission warning is about already (on a watch with countdowns, the
 * Calendar countdown reads the Pebble app's own Calendar, as the Next event does): the slot's
 * own warning of it goes, and the countdown's names the slot too (slots: warning-texts.js
 * countdownPermission), so the page says it once. The countdown's names it the more usefully:
 * the permission as the Pebble app's shield lists it, Allow now while the Pebble app can still
 * ask, and it leaves the list as soon as the page sees the permission granted.
 *
 * What a countdown's permission warning is about (ref) is its slots too, none for the countdown's
 * alone: one that takes a slot is a warning of its own (track), never hidden or Seen as the
 * countdown's alone was, and the page offers it no Don't show again while it names a slot.
 * @param {Array<Object>} slotList slotWarnings'. @param {Array<Object>} countdownList
 *   countdownWarnings': a countdown's that takes a slot's gets its slot key in its `slots`, and
 *   every permission warning its ref.
 * @param {Object} settings The settings.
 * @returns {Array<Object>} slotList without the slots' refusals a countdown's warning took.
 */
function foldRefusals(slotList, countdownList, settings) {
    var byPlugin = {};
    var kept = countdownSettings.countdownsOf(settings);
    var out;
    countdownList.forEach(function (w) {
        var countdown = w.kind === 'countdownPermission'
            ? kept.filter(function (c) { return c.kind.id === w.countdown; })[0] : null;
        if (countdown) { byPlugin[countdown.kind.plugin.toLowerCase()] = w; }
    });
    out = slotList.filter(function (w) {
        var value = w.kind === 'pluginRefused' ? appSlots.slotOf(settings, w.slot).values[w.value] : null;
        var source = value ? pluginSlots.sourceOfValue(value) : null;
        var into = source && source.complication === null ? entryOf(byPlugin, source.plugin.toLowerCase()) : null;
        if (!into) { return true; }
        // A Plugin value slot with two of the plugin's values has two refusals: the slot once.
        if (!into.slots || into.slots.indexOf(w.slot) === -1) { into.slots = (into.slots || []).concat(w.slot); }
        return false;
    });
    countdownList.forEach(function (w) {
        if (w.kind === 'countdownPermission') {
            w.ref = keyFingerprint.fingerprint([w.id].concat(w.slots || []).join('/'));
        }
    });
    return out;
}

/**
 * The warnings that hold now, and the ids of those whose fact isn't known now.
 * @param {WarningFacts} facts What the phone knows.
 * @returns {{warnings: Array<Object>, carry: string[]}} Each warning {id, kind, ...its
 *   references}, with what its record keeps (notice: a notice's key; ref: what it is about) and
 *   when it came (since: a notice's time, or the key's answer, a later one of which makes it new
 *   again; from: the read or the answer that found it); each id once. carry: the ids, or kinds
 *   (ending in ':'), whose records stay unlisted (track).
 */
function assess(facts) {
    var out = [];
    var carry = [];
    var off = false;
    var offAt = null;
    var notices = noticeWarnings(facts, carry);
    var keys = keyWarnings(facts, carry);
    var auth = notices.filter(function (w) { return w.kind === 'auth'; })[0];
    var providerKey = keys.filter(function (w) { return w.picker === 'provider'; })[0];
    var countdowns;
    var plugins;
    /**
     * No plugins in this Pebble app: noted, with the earliest read that said so.
     * @param {?number} at When a read said so, if one did.
     * @returns {void}
     */
    function noPlugins(at) {
        off = true;
        if (at !== null && (offAt === null || at < offAt)) { offAt = at; }
    }
    // The provider's refusal is its key's warning, where it has one: OK on it takes the line off.
    // When it came is the key's answer, where the answers keep it.
    if (auth && providerKey) {
        notices.splice(notices.indexOf(auth), 1);
        providerKey.notice = auth.notice;
        if (typeof providerKey.since !== 'number' && typeof auth.since === 'number') { providerKey.since = auth.since; }
        if (auth.watch) { providerKey.watch = auth.watch; }
    }
    out = out.concat(notices, keys, placeWarnings(facts, carry));
    plugins = slotWarnings(facts, noPlugins, carry);
    countdowns = countdownWarnings(facts, noPlugins, carry);
    plugins = foldRefusals(plugins, countdowns, facts.settings || {}).concat(countdowns);
    out = out.concat(plugins);
    if (off) {
        out.push(offAt !== null ? { id: 'pluginsOff', kind: 'pluginsOff', from: offAt } : { id: 'pluginsOff', kind: 'pluginsOff' });
    } else if (facts.plugins.available && !facts.plugins.list.length) {
        // The phone lists no plugin: their being off in the Pebble app's settings shows only in a read.
        carry.push('pluginsOff');
    }
    if (facts.notifications === 'denied') { out.push({ id: 'notifications', kind: 'notifications' }); }
    else if (facts.notifications === null || facts.notifications === undefined) { carry.push('notifications'); }
    // A slot that reads one source twice: one warning, of its first value.
    return {
        warnings: out.filter(function (w, at) {
            return !out.slice(0, at).some(function (before) { return before.id === w.id; });
        }),
        carry: carry
    };
}

/**
 * The warnings that hold now (assess).
 * @param {WarningFacts} facts What the phone knows.
 * @returns {Array<Object>} assess's warnings.
 */
function derive(facts) {
    return assess(facts).warnings;
}

/**
 * @param {*} value A record as stored.
 * @returns {?{since: number, seen: boolean, hidden: boolean, notice: (string|undefined),
 *   ref: (string|undefined)}} It, checked; null for none.
 */
function recordOf(value) {
    var out;
    if (!value || typeof value !== 'object' || timeOf(value.since) === null) { return null; }
    out = { since: value.since, seen: value.seen === true, hidden: value.hidden === true };
    if (typeof value.notice === 'string' && value.notice) { out.notice = value.notice; }
    if (typeof value.ref === 'string' && value.ref) { out.ref = value.ref; }
    return out;
}

/**
 * @param {*} value A warning's time. @param {number} nowMs Now.
 * @returns {?number} It, where it is a time up to now; else null.
 */
function cameAt(value, nowMs) {
    var at = timeOf(value);
    return at !== null && at > 0 && at <= nowMs ? at : null;
}

/**
 * The warnings that hold now with what the phone keeps of each: a new one gets a record of its
 * own, unseen, from when it came (its since or from, else now), and so does one that came again
 * (a since later than its record's) or is about something else now (another ref than its
 * record's; a record without one takes the warning's); the records of those that no longer hold
 * go, but those whose fact isn't known now (carry), which stay unlisted.
 * @param {Array<Object>} current assess's warnings.
 * @param {*} records The records as stored: {<id>: {since, seen, hidden, notice?, ref?}}.
 * @param {number} nowMs Now, in epoch milliseconds.
 * @param {string[]} [carry] assess's carry.
 * @returns {{records: Object, list: Array<Object>}} The records to keep, and the warnings for the
 *   page: newest first, MAX_SHOWN at most, each with its since and, where true, seen and hidden;
 *   without what only the phone keeps (its notice key, its ref).
 */
function track(current, records, nowMs, carry) {
    var next = {};
    var list = current.map(function (w) {
        var held = recordOf(entryOf(records, w.id));
        var again = cameAt(w.since, nowMs);
        var came = again !== null ? again : cameAt(w.from, nowMs);
        var out = {};
        if (!held || (w.ref && held.ref && held.ref !== w.ref) || (again !== null && again > held.since)) {
            held = { since: came !== null ? came : nowMs, seen: false, hidden: false };
        }
        if (w.notice) { held.notice = w.notice; } else { delete held.notice; }
        if (w.ref) { held.ref = w.ref; } else { delete held.ref; }
        next[w.id] = held;
        Object.keys(w).forEach(function (key) { if (!PHONE_PARTS[key]) { out[key] = w[key]; } });
        out.since = held.since;
        if (held.seen) { out.seen = true; }
        if (held.hidden) { out.hidden = true; }
        return out;
    });
    Object.keys(records && typeof records === 'object' ? records : {}).forEach(function (id) {
        var held;
        if (Object.prototype.hasOwnProperty.call(next, id) || !carried(carry, id)) { return; }
        held = recordOf(records[id]);
        if (held) { next[id] = held; }
    });
    list.sort(function (a, b) { return b.since - a.since; });
    return { records: next, list: list.slice(0, MAX_SHOWN) };
}

/**
 * What the user did on the page's warnings, as the page's line to the phone or the Save return
 * brings it (warningsAck): OK files a warning under Seen, Don't show again hides one that offers
 * it, Show brings a hidden one back. Each word counts once: the Save return brings again what the
 * line brought, and a notice's line that came back since (its failure again) stays.
 * @param {*} records The records as stored.
 * @param {*} ack warningsAck (warning-texts.js formatAck).
 * @returns {{records: Object, notices: string[]}} The records with it, and the keys of the
 *   notices OK'd or hidden now, whose line comes off the watch.
 */
function acknowledge(records, ack) {
    var acks = texts.parseAck(ack);
    var next = {};
    var notices = [];
    Object.keys(records && typeof records === 'object' ? records : {}).forEach(function (id) {
        var held = recordOf(records[id]);
        var what = entryOf(acks, id);
        if (!held) { return; }
        if (what === 's' || (what === 'h' && texts.hideable(id))) {
            if (held.notice && !held.seen) { notices.push(held.notice); }
            held.seen = true;
            if (what === 'h') { held.hidden = true; }
        } else if (what === 'u') {
            held.seen = true;
            held.hidden = false;
        }
        next[id] = held;
    });
    return { records: next, notices: notices };
}

module.exports = {
    MAX_SHOWN: MAX_SHOWN,
    assess: assess,
    derive: derive,
    track: track,
    acknowledge: acknowledge
};
