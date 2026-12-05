// src/pkjs/notices/domain/warnings.js — ES5, watch runtime. The warnings the settings page lists:
// what keeps the watch from showing what the user set up, derived from what the phone already
// knows as the page opens (derive), never kept as such. Only a small record of each is kept
// (track: when it came, whether the user saw it and whether they hid it), so a warning that no
// longer derives is fixed: it leaves the list by itself, and its record goes.
//
// What each says, and when it no longer holds on the page, is warning-texts.js'. A warning carries
// codes and references only: its kind, the slot and the place of its value there, the countdown,
// the key's picker and source, the weather provider's name (WarnWeather's own words) and the
// notice's watch line. Never another app's names or values: the page has those in the settings.
//
// The phone's notices (notices/adapter/notices.js: no location, the provider's failures) are
// warnings too, each by its key; OK on one takes its line off the watch, as Understood did
// (acknowledge hands the keys back). The auth notice of the weather provider joins its key's
// warning where there is one.
//
// The kinds of the first set (warning-texts.js KINDS), from:
//   - the notices;
//   - the keys of the sources picked (key-result.js: none typed, or refused) — the radar's only
//     while a radar call is made;
//   - the place typed in, which LocationIQ can't find (weather/adapter/location.js);
//   - the Plugin value slots of the bars the watch is sent (status-lines.js wantedPluginValues):
//     no plugins in this Pebble app; a plugin the phone no longer lists; and the record of a
//     value's last read (plugin-reads.js recordOf code): NOT_LISTED for an entry the plugin no
//     longer lists, PERMISSION_DENIED, and PLUGIN_UNAVAILABLE where the phone lists no plugin at
//     all (the Pebble app's plugins off). The Pebble app's own plugins and the complications are
//     read live, with no record: none of theirs;
//   - the countdowns that may show (countdown-settings.js wanted), on a watch with countdowns: a
//     permission the Pebble app waits for (countdown-source.js waitsForPage), a plugin the phone
//     no longer lists, a last read refused;
//   - notifications refused (ShowNotifications).
//
// Pure (ES5): the adapter (notices/adapter/warnings-store.js) gathers the facts and keeps the
// records.

var texts = require('./warning-texts.js');
var statusLines = require('../../status-bars/domain/status-lines.js');
var pluginSlots = require('../../status-bars/domain/plugin-value-slots.js');
var pluginValues = require('../../status-bars/domain/plugin-values.js');
var pluginReads = require('../../status-bars/domain/plugin-reads.js');
var countdownSettings = require('../../alerts/domain/countdown-settings.js');
var platform = require('../../config-ui/lib/platform.js');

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

/**
 * What the phone knows as the settings page opens, which the warnings come from.
 * @typedef {Object} WarningFacts
 * @property {?Object} settings The settings as stored.
 * @property {?Object} watchInfo Pebble.getActiveWatchInfo().
 * @property {Array<Object>} notices notices.js list.
 * @property {string} providerName The weather provider's name, for a notice from before notices
 *   named theirs.
 * @property {?string} keyResults The keys' answers as stored (key-result.js).
 * @property {?Object} keySources page/weather/keys/key-sources.js.
 * @property {boolean} placeNotFound Whether the place typed in was not found (location.js).
 * @property {{available: boolean, list: string[]}} plugins Whether this Pebble app reads plugins,
 *   and the uuids of those it lists, in lower case ([] where it lists none).
 * @property {Object<string, Object>} pluginReads The Plugin values' read records, by source key.
 * @property {Object<string, Object>} countdownReads The countdowns' read records, by kind.
 * @property {Object<string, string>} countdownWaits Which countdowns wait for a permission:
 *   'prompt' or 'denied', by kind.
 * @property {?string} notifications ShowNotifications as the Pebble app says it, or null.
 */

/**
 * @param {Object} map A map. @param {string} key A key.
 * @returns {*} Its own entry, or null.
 */
function entryOf(map, key) {
    return map && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
}

/**
 * @param {*} record A read record (plugin-reads.js recordOf), as stored.
 * @param {?string} [source] The key it must be of, or none.
 * @returns {?string} Its code, or null.
 */
function codeOf(record, source) {
    if (!record || typeof record !== 'object' || (source && record.source !== source)) { return null; }
    return pluginReads.codeOf(record.code);
}

/**
 * @param {WarningFacts} facts The facts.
 * @returns {Array<Object>} The notices' warnings, in the list's order.
 */
function noticeWarnings(facts) {
    var out = [];
    (Array.isArray(facts.notices) ? facts.notices : []).forEach(function (n) {
        var kind = n && typeof n.key === 'string' ? entryOf(NOTICE_KINDS, n.key) : null;
        var w;
        if (!kind) { return; }
        w = { id: kind === 'noAnswer' ? texts.idOf(kind, n.key) : kind, kind: kind, notice: n.key };
        if (typeof n.since === 'number') { w.since = n.since; }
        if (kind === 'location') {
            w.reason = typeof n.reason === 'string' ? n.reason : entryOf(LOCATION_REASONS, n.watch) || 'off';
        } else {
            w.provider = typeof n.provider === 'string' && n.provider ? n.provider : facts.providerName || '';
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
 * @param {WarningFacts} facts The facts.
 * @returns {boolean} Whether the watch gets a radar call: one with a radar, and not Off.
 */
function radarCalls(facts) {
    var settings = facts.settings || {};
    return platform.computeEnv(facts.watchInfo).radar && (settings.radarMode || 'graph') !== 'off';
}

/**
 * The keys' warnings: the source each picker picks that needs a key the user didn't type, or one
 * it refused, once for a key two pickers share (the weather provider's first).
 * @param {WarningFacts} facts The facts.
 * @returns {Array<Object>} The warnings.
 */
function keyWarnings(facts) {
    var settings = facts.settings || {};
    var out = [];
    var fields = {};
    ['provider', 'radarProvider'].forEach(function (picker) {
        var id = settings[picker];
        var table = entryOf(facts.keySources, picker);
        var source = table && typeof id === 'string' ? entryOf(table.sources, id) : null;
        var state;
        if (!source || fields[source.keyField] || (picker === 'radarProvider' && !radarCalls(facts))) { return; }
        fields[source.keyField] = true;
        state = texts.keyState(source, id, settings, facts.keyResults);
        if (state !== 'missing' && state !== 'rejected') { return; }
        out.push({ id: texts.idOf(state === 'missing' ? 'keyMissing' : 'keyRejected', source.keyField),
            kind: state === 'missing' ? 'keyMissing' : 'keyRejected', picker: picker, source: id });
    });
    return out;
}

/**
 * The warnings of the Plugin value slots of the bars the watch is sent.
 * @param {WarningFacts} facts The facts.
 * @param {function(): void} off Called where this Pebble app can't read plugins.
 * @returns {Array<Object>} The warnings, in the bars' order.
 */
function slotWarnings(facts, off) {
    var settings = facts.settings || {};
    var reads = statusLines.wantedPluginValues(settings, facts.watchInfo);
    var listed = facts.plugins.list;
    var out = [];
    if (reads.length && !facts.plugins.available) { off(); }
    if (!facts.plugins.available) { return out; }
    reads.forEach(function (read) {
        var source = read.source;
        var values = pluginSlots.slotOf(settings, read.slotKey).values;
        var index = -1;
        var code;
        var kind = null;
        if (source.complication !== null || pluginValues.isBuiltIn(source.plugin)) { return; }
        values.forEach(function (value, i) {
            var own = pluginSlots.sourceOfValue(value);
            if (index === -1 && own && own.key === source.key) { index = i; }
        });
        if (index === -1) { return; }
        code = codeOf(entryOf(facts.pluginReads, source.key), source.key);
        if (listed.length && listed.indexOf(source.plugin.toLowerCase()) === -1) { kind = 'pluginGone'; }
        else if (code === 'PLUGIN_UNAVAILABLE' && !listed.length) { off(); }
        else if (code === 'NOT_LISTED' && source.instance) { kind = 'itemGone'; }
        else if (code === 'PERMISSION_DENIED') { kind = 'pluginRefused'; }
        if (kind) { out.push({ id: texts.idOf(kind, read.slotKey, index), kind: kind, slot: read.slotKey, value: index }); }
    });
    return out;
}

/**
 * The warnings of the countdowns that may show, on a watch with countdowns.
 * @param {WarningFacts} facts The facts.
 * @param {function(): void} off Called where this Pebble app can't read plugins and the user
 *   picked the countdowns (countdownList set: a new install's Calendar countdown, which starts
 *   enabled, is none of theirs).
 * @returns {Array<Object>} The warnings, in the countdowns' order.
 */
function countdownWarnings(facts, off) {
    var settings = facts.settings || {};
    var info = facts.watchInfo;
    var listed = facts.plugins.list;
    var out = [];
    var kept = platform.isCountdownPlatform(info && info.platform)
        ? countdownSettings.countdownsOf(settings).filter(countdownSettings.wanted) : [];
    if (!kept.length) { return out; }
    if (!facts.plugins.available) {
        if (typeof settings[countdownSettings.LIST_KEY] === 'string') { off(); }
        return out;
    }
    kept.forEach(function (countdown) {
        var kind = countdown.kind;
        var wait = entryOf(facts.countdownWaits, kind.id);
        var w = null;
        if (wait === 'prompt' || wait === 'denied') {
            w = { kind: 'countdownPermission', state: wait };
        } else if (!pluginValues.isBuiltIn(kind.plugin) && listed.length
                && listed.indexOf(kind.plugin.toLowerCase()) === -1) {
            w = { kind: 'countdownGone' };
        } else if (codeOf(entryOf(facts.countdownReads, kind.id)) === 'PERMISSION_DENIED') {
            w = { kind: 'countdownPermission', state: 'denied' };
        }
        if (w) {
            w.id = texts.idOf(w.kind, kind.id);
            w.countdown = kind.id;
            out.push(w);
        }
    });
    return out;
}

/**
 * The warnings that hold now.
 * @param {WarningFacts} facts What the phone knows.
 * @returns {Array<Object>} Each {id, kind, ...its references}, and for a notice's its notice key,
 *   when it came (since), its provider or reason, and its watch line; each id once.
 */
function derive(facts) {
    var out = [];
    var off = false;
    var notices = noticeWarnings(facts);
    var keys = keyWarnings(facts);
    var auth = notices.filter(function (w) { return w.kind === 'auth'; })[0];
    var providerKey = keys.filter(function (w) { return w.picker === 'provider'; })[0];
    /** No plugins in this Pebble app. */
    function noPlugins() { off = true; }
    // The provider's refusal is its key's warning, where it has one: OK on it takes the line off.
    if (auth && providerKey) {
        notices.splice(notices.indexOf(auth), 1);
        providerKey.notice = auth.notice;
        if (typeof auth.since === 'number') { providerKey.since = auth.since; }
        if (auth.watch) { providerKey.watch = auth.watch; }
    }
    out = out.concat(notices, keys);
    if (facts.placeNotFound === true) { out.push({ id: 'placeNotFound', kind: 'placeNotFound' }); }
    out = out.concat(slotWarnings(facts, noPlugins), countdownWarnings(facts, noPlugins));
    if (off) { out.push({ id: 'pluginsOff', kind: 'pluginsOff' }); }
    if (facts.notifications === 'denied') { out.push({ id: 'notifications', kind: 'notifications' }); }
    // A slot that reads one source twice: one warning, of its first value.
    return out.filter(function (w, at) {
        return !out.slice(0, at).some(function (before) { return before.id === w.id; });
    });
}

/**
 * @param {*} value A record as stored.
 * @returns {?{since: number, seen: boolean, hidden: boolean, notice: (string|undefined)}} It,
 *   checked; null for none.
 */
function recordOf(value) {
    var out;
    if (!value || typeof value !== 'object' || typeof value.since !== 'number' || !isFinite(value.since)) { return null; }
    out = { since: value.since, seen: value.seen === true, hidden: value.hidden === true };
    if (typeof value.notice === 'string' && value.notice) { out.notice = value.notice; }
    return out;
}

/**
 * The warnings that hold now with what the phone keeps of each: a new one (or a notice's that
 * came again since: its since is later) gets a record of its own, unseen, from when it came (its
 * notice's since, else now); the records of those that no longer hold go.
 * @param {Array<Object>} current derive's.
 * @param {*} records The records as stored: {<id>: {since, seen, hidden, notice?}}.
 * @param {number} nowMs Now, in epoch milliseconds.
 * @returns {{records: Object, list: Array<Object>}} The records to keep, and the warnings for the
 *   page: newest first, MAX_SHOWN at most, each with its since and, where true, seen and hidden;
 *   without its notice key.
 */
function track(current, records, nowMs) {
    var next = {};
    var list = current.map(function (w) {
        var held = recordOf(entryOf(records, w.id));
        var came = typeof w.since === 'number' && w.since > 0 && w.since <= nowMs ? w.since : null;
        var out = {};
        if (!held || (came !== null && came > held.since)) {
            held = { since: came !== null ? came : nowMs, seen: false, hidden: false };
        }
        if (w.notice) { held.notice = w.notice; } else { delete held.notice; }
        next[w.id] = held;
        Object.keys(w).forEach(function (key) { if (key !== 'notice') { out[key] = w[key]; } });
        out.since = held.since;
        if (held.seen) { out.seen = true; }
        if (held.hidden) { out.hidden = true; }
        return out;
    });
    list.sort(function (a, b) { return b.since - a.since; });
    return { records: next, list: list.slice(0, MAX_SHOWN) };
}

/**
 * What the user did on the page's warnings, as the Save return brings it (warningsAck): OK files
 * a warning under Seen, Don't show again hides one that offers it, Show brings a hidden one back.
 * @param {*} records The records as stored.
 * @param {*} ack warningsAck (warning-texts.js formatAck).
 * @returns {{records: Object, notices: string[]}} The records with it, and the keys of the
 *   notices OK'd or hidden, whose line comes off the watch.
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
            held.seen = true;
            if (what === 'h') { held.hidden = true; }
            if (held.notice) { notices.push(held.notice); }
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
    derive: derive,
    track: track,
    acknowledge: acknowledge
};
