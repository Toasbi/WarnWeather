// src/pkjs/alerts/domain/countdown-reads.js
//
// A countdown's reads of its plugin (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md):
// what a read asks for (requestOf), what a countdown keeps of the answer (heard, valueOf), and
// when its plugin is checked next (nextCheckAt). The read itself, the record of the last one and
// the keeping are every plugin read's (status-bars/adapter/plugin-read-schedule.js); the source
// that runs them is alerts/adapter/countdown-source.js.
//
// A read asks for the item its Count down to names: the time counted to, the end of an event,
// the properties its rules and its pause read, and the values of its text card (Countdown text)
// that read that item. A value of another item shows -- (countdown-plugins.js presets).
//
// What it keeps: the entries that count (the kind's `need` rules) and still show (showsUntil:
// one to come, or an event that's on where the countdown shows it then), the soonest first, at
// most KEEP of them (one for a timer: the one that ends first), each with its time, its end where
// the countdown shows it while it's on (countdown-text.js showsWhileOn: Time left or End time, not
// Hide), the time left while it is paused, the readings its text card shows, and since when it is
// heard (`since`, which a read of the same entry keeps, so its window does not move at every
// read: countdown-entries.js).
//
// Check when (countdown-settings.js `check`), from the record of the last read
// ({at, failures, validUntil}, plugin-reads.js recordOf), with the waits countdown-checks.js
// keeps. Timer, Pomodoro and Calendar have no Check when (countdown-plugins.js updates): the
// timers always check Automatic at their kind's own interval, and the Pebble app's Calendar
// pushes its changes (`live`), so it is never checked.
//   - Automatic: for a timer (Show when While it's active), at its kind's interval while one runs
//     or is paused (Timer every 30 s, Pomodoro every 60 s), else at each start of the phone side
//     and every IDLE_MS. For the others, every Interval while shown while it shows; before, a
//     quarter of the time left until its time, from that interval up to MOST_MS (approachWait);
//     NOTHING_MS with nothing coming (twice a day); and a minute after the time it counts to
//     passes, or the end of an event that is on, for the next one (plugin-value-reads.js
//     PASSED_READ_MS). Never sooner than its plugin's own refresh after the last check
//     (countdown-plugins.js fastestOf).
//   - On a schedule: every Check interval, only on its days and in its hours.
//   - All the time: every Check interval.
//   - A failed read waits plugin-reads.js retryWait, at most the interval.
// None in the Night battery saver's hours unless it shows then (showsAt; the canvas: "if you set
// it then probably you want it"), or for a timer, the first check after a start: leaving the
// Timer app is what starts the phone side again (plugin-read-schedule.js readsInSleep). There, a
// check due in them waits for their end. On a schedule, nextCheckAt moves such a check to the first
// moment of its own hours outside them (nextAwakeInHours) or the first in them while it shows
// (nextShownInHours), whichever comes first, never to the saver's end outside its hours. With
// neither in the coming week, it checks NOTHING_MS after the last, as with no day picked, and the
// saver holds that check as any other. On a schedule plans from the look that asks where that
// comes later than its interval after the last check (a phone side that was off), so a check that
// a gap left due waits for its hours too.
//
// Pure. ES5 (PKJS), though only a watch that shows countdowns has any read.

var plugins = require('./countdown-plugins.js');
var checks = require('./countdown-checks.js');
var countdownText = require('./countdown-text.js');
var pluginValueReads = require('../../status-bars/domain/plugin-value-reads.js');
var pluginReads = require('../../status-bars/domain/plugin-reads.js');

/** The most entries a read asks for: Timer runs up to 8 timers. */
var MAX_INSTANCES = 8;

/** The most entries a countdown keeps: the next and the one after it (countdown-entries.js). */
var KEEP = 2;

/** The days after an instant's own that its hours are searched in (nextInHours): a week. */
var WEEK_DAYS = 7;

var SECOND_MS = 1000;
var MINUTE_MS = 60 * SECOND_MS;

/**
 * @param {Object} countdown A countdown (countdown-settings.js Countdown).
 * @returns {string} The item it reads: its Count down to's (countdown-plugins.js itemOf).
 */
function itemOf(countdown) {
    return plugins.itemOf(countdown.kind, countdown.to);
}

/**
 * @param {Object} countdown A countdown.
 * @returns {string[]} The properties its text card's values read (countdown-plugins.js
 *   propertyOf), each once, in the card's order.
 */
function cardProperties(countdown) {
    var out = [];
    countdown.text.values.forEach(function (value) {
        var property = plugins.propertyOf(countdown, value);
        if (property !== null && out.indexOf(property) === -1) { out.push(property); }
    });
    return out;
}

/**
 * The read a countdown makes of its plugin (plugin-reader.js PluginRequest).
 * @param {Object} countdown A countdown.
 * @param {string[]} permissions What this app declares, as the Pebble app keys it
 *   (plugin-reads.js declaredKeys): a read never starts where it would ask for another.
 * @returns {Object} The request: the time counted to first, then the end, the rules' and the
 *   pause's properties and the text card's, of up to MAX_INSTANCES entries.
 */
function requestOf(countdown, permissions) {
    var kind = countdown.kind;
    var properties = [];
    /** @param {?string} property A property to ask for. @returns {void} */
    function ask(property) {
        if (property && properties.indexOf(property) === -1) { properties.push(property); }
    }
    ask(countdown.to.id);
    ask(kind.end);
    kind.need.forEach(function (rule) { ask(rule.property); });
    if (kind.paused) {
        ask(kind.paused.property);
        ask(kind.paused.left);
    }
    cardProperties(countdown).forEach(ask);
    return { category: kind.category, item: itemOf(countdown), properties: properties, plugin: kind.plugin,
        limit: MAX_INSTANCES, permissions: permissions };
}

/**
 * @param {Object} countdown A countdown.
 * @param {Object} request Its read (requestOf).
 * @returns {string} What its record and its value are kept under: another kind, item or set of
 *   properties is another key, read at once (plugin-read-schedule.js consider).
 */
function keyOf(countdown, request) {
    return countdown.kind.id + '/' + request.item + '/' + request.properties.join(',');
}

/**
 * @param {Object} kind A kind. @param {string} item The item read. @param {string} property A property.
 * @returns {string} The source a reading of it names (plugin-values.js sourceOf's key), which
 *   plugin-value-reads.js valueOf reads the property from.
 */
function sourceOf(kind, item, property) {
    return kind.plugin + '/' + kind.category + '/' + item + '/' + property;
}

/**
 * @param {Object} kind A kind. @param {string} item The item read. @param {string} property A property.
 * @param {*} raw Its reading as the plugin sent it (plugin-reader.js PluginReading) or as kept.
 * @param {number} at When it was read.
 * @returns {?Object} The reading as a value keeps it (plugin-value-reads.js valueOf); null for none.
 */
function keptReading(kind, item, property, raw, at) {
    var value = raw && typeof raw === 'object'
        ? pluginValueReads.valueOf({ source: sourceOf(kind, item, property), reading: raw, at: at }) : null;
    return value ? value.reading : null;
}

/**
 * @param {?Object} reading A reading (keptReading's), or null.
 * @param {Array<*>} values The values a rule names.
 * @returns {boolean} Whether its state, its number or its text is one of them; a text that is
 *   one in any case.
 */
function isOneOf(reading, values) {
    return Boolean(reading) && values.some(function (v) {
        return v === reading.state || v === reading.number
            || (typeof v === 'string' && typeof reading.short === 'string' && v.toLowerCase() === reading.short.toLowerCase());
    });
}

/**
 * @param {Object} rule One of a kind's `need` rules.
 * @param {?Object} reading The reading of its property, or null.
 * @returns {boolean} Whether an entry passes it: `is` one of its values; `not` none of them, or
 *   no reading; `notLike` no text with its words in it, in any case.
 */
function passes(rule, reading) {
    if (rule.is) { return isOneOf(reading, rule.is); }
    if (rule.not) { return !isOneOf(reading, rule.not); }
    return !reading || typeof reading.short !== 'string'
        || reading.short.toLowerCase().indexOf(rule.notLike.toLowerCase()) === -1;
}

/**
 * @param {Object} kind A kind (its `paused` rule).
 * @param {?Object} reading The reading of the rule's property, or null.
 * @returns {boolean} Whether the entry is paused.
 */
function isPaused(kind, reading) {
    return Boolean(kind.paused) && isOneOf(reading, [kind.paused.is]);
}

/**
 * @param {Object} kind A kind (its `paused` rule's unit).
 * @param {?Object} reading The reading of the time left while paused, or null.
 * @returns {?number} The time left in milliseconds; null for none.
 */
function leftOf(kind, reading) {
    var n = reading ? reading.number : null;
    if (typeof n !== 'number' || !isFinite(n) || n < 0) { return null; }
    return Math.round(n * (kind.paused.unit === 'min' ? MINUTE_MS : SECOND_MS));
}

/**
 * @param {Object} entry An entry kept.
 * @returns {number} The instant it stops showing: its end while it is on (an event, with While
 *   it's on not Hide), else its time; a paused one never by its own time (Infinity).
 */
function showsUntil(entry) {
    return entry.to === null ? Infinity : entry.end !== null ? entry.end : entry.to;
}

/**
 * @param {?Object} before The value kept before (valueOf), or null.
 * @param {*} id An entry's id.
 * @returns {?number} Since when the entry with that id is heard, where the value kept before
 *   has it; null for none, or for an entry without an id of its own.
 */
function sinceOf(before, id) {
    var match = before && typeof id === 'string' && id !== '' ? before.items.filter(function (item) {
        return item.id === id;
    })[0] : null;
    return match ? match.since : null;
}

/**
 * What a countdown keeps of an answer of its plugin.
 * @param {Object} countdown A countdown.
 * @param {Object} request Its read (requestOf).
 * @param {Array<{id: *, readings: Object<string, *>}>} instances The answer's entries in the
 *   plugin's order, each its id and its readings by property as the plugin sent them
 *   (plugin-reader.js readingOf, the adapter's).
 * @param {number} at When it was heard, in epoch milliseconds.
 * @param {?number} validUntil Until when the plugin said it holds, or null.
 * @param {?Object} before The value kept before (valueOf), or null.
 * @returns {?Object} The value (valueOf's shape); null where no entry counts.
 */
function heard(countdown, request, instances, at, validUntil, before) {
    var kind = countdown.kind;
    var shown = cardProperties(countdown);
    var end = countdownText.showsWhileOn(countdown) ? kind.end : null;
    var items = [];
    instances.forEach(function (one) {
        var raw = one && one.readings ? one.readings : {};
        var read = function (property) { return keptReading(kind, request.item, property, raw[property], at); };
        var paused = kind.paused ? isPaused(kind, read(kind.paused.property)) : false;
        var to = paused ? null : read(countdown.to.id);
        var ends;
        var item;
        if (!kind.need.every(function (rule) { return passes(rule, read(rule.property)); })) { return; }
        item = { id: typeof one.id === 'string' && one.id !== '' ? one.id : null,
            to: to && to.time !== null ? to.time : null, end: null, left: null, since: at, readings: {} };
        if (paused) { item.left = leftOf(kind, read(kind.paused.left)); }
        if (item.to === null && item.left === null) { return; }
        if (end && item.to !== null) {
            ends = read(end);
            item.end = ends && ends.time !== null && ends.time > item.to ? ends.time : null;
        }
        if (showsUntil(item) <= at) { return; }
        item.since = sinceOf(before, item.id) || at;
        shown.forEach(function (property) {
            var reading = read(property);
            if (reading) { item.readings[property] = reading; }
        });
        items.push(item);
    });
    // The soonest first, a paused one after those that run; a timer shows one alone.
    items.sort(function (a, b) {
        return (a.to === null ? Infinity : a.to) - (b.to === null ? Infinity : b.to);
    });
    items = items.slice(0, kind.show === 'active' ? 1 : KEEP);
    return items.length ? { source: keyOf(countdown, request), at: at, validUntil: validUntil, items: items } : null;
}

/**
 * @param {*} n A number kept.
 * @returns {?number} It, when it is an instant (plugin-reads.js timeOf); null for none.
 */
function instantOf(n) {
    return pluginReads.timeOf(n);
}

/**
 * A countdown's value as kept, checked: where storage comes in, once.
 * @param {*} value What was stored (parsed JSON), or a value just heard.
 * @param {Object} countdown The countdown it is kept for: its readings are checked as its item's.
 * @returns {?{source: string, at: number, validUntil: ?number, items: Array<Object>}} The value;
 *   null for none, or for one with no entry left that is well-formed.
 */
function valueOf(value, countdown) {
    var at = value ? instantOf(value.at) : null;
    var kind = countdown.kind;
    var shown = cardProperties(countdown);
    var items;
    if (!value || typeof value.source !== 'string' || at === null || !Array.isArray(value.items)) { return null; }
    items = value.items.slice(0, KEEP).map(function (item) {
        var out = item && typeof item === 'object' ? { id: typeof item.id === 'string' && item.id ? item.id : null,
            to: instantOf(item.to), end: instantOf(item.end), left: null, since: instantOf(item.since), readings: {} } : null;
        if (!out || out.since === null) { return null; }
        out.left = typeof item.left === 'number' && isFinite(item.left) && item.left >= 0 ? item.left : null;
        if ((out.to === null) === (out.left === null)) { return null; }
        if (out.end !== null && (out.to === null || out.end <= out.to)) { out.end = null; }
        shown.forEach(function (p) {
            var kept = item.readings && typeof item.readings === 'object' ? item.readings[p] : null;
            var reading = kept ? keptReading(kind, itemOf(countdown), p, kept, at) : null;
            if (reading) { out.readings[p] = reading; }
        });
        return out;
    }).filter(Boolean);
    return items.length ? { source: value.source, at: at, validUntil: instantOf(value.validUntil), items: items } : null;
}

/**
 * @param {number} ms An instant.
 * @returns {{day: number, minute: number}} Its weekday on the phone's calendar, Monday 0, and its
 *   minute of the day.
 */
function localOf(ms) {
    var d = new Date(ms);
    return { day: (d.getDay() + 6) % 7, minute: d.getHours() * 60 + d.getMinutes() };
}

/**
 * @param {Object} countdown A countdown (its days and hours).
 * @param {number} ms An instant.
 * @returns {boolean} Whether it falls in the countdown's hours on one of its days: a range that
 *   runs past midnight counts as its start's day.
 */
function inHours(countdown, ms) {
    var now = localOf(ms);
    return countdown.hours.some(function (range) {
        var from = range[0];
        var to = range[1];
        if (from < to) { return countdown.days[now.day] && now.minute >= from && now.minute < to; }
        return (countdown.days[now.day] && now.minute >= from) || (countdown.days[(now.day + 6) % 7] && now.minute < to);
    });
}

/**
 * @param {Object} countdown A countdown (its days and hours).
 * @param {number} ms An instant.
 * @returns {?number} The first instant from it that falls in its hours (inHours): it, or else the
 *   soonest start of one of its ranges on one of its days, on the phone's calendar; null where
 *   none comes in the coming week (its day and WEEK_DAYS more).
 */
function nextInHours(countdown, ms) {
    var d = new Date(ms);
    var best = null;
    if (inHours(countdown, ms)) { return ms; }
    for (var k = 0; k <= WEEK_DAYS && best === null; k++) {
        var day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + k);
        if (!countdown.days[(day.getDay() + 6) % 7]) { continue; }
        countdown.hours.forEach(function (range) {
            var start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, range[0]).getTime();
            if (start > ms && (best === null || start < best)) { best = start; }
        });
    }
    return best;
}

/**
 * @param {?Array<number>} sleep The Night battery saver's hours (countdown-checks.js sleepWindow),
 *   or null while it is off.
 * @param {number} ms An instant.
 * @returns {number} It where it falls outside the saver's hours, else the end of the hours that
 *   hold it, on the phone's calendar (countdown-checks.js awakeAt).
 */
function awakeFrom(sleep, ms) {
    var d = new Date(ms);
    var ofDay = ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * SECOND_MS + d.getMilliseconds();
    var woke = checks.awakeAt(sleep, ofDay);
    return woke === ofDay ? ms : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, woke).getTime();
}

/**
 * @param {Object} countdown A countdown (its days and hours).
 * @param {number} ms An instant.
 * @param {?Array<number>} sleep The Night battery saver's hours (countdown-checks.js sleepWindow),
 *   or null while it is off.
 * @returns {?number} The first instant from it that falls in its hours (nextInHours) and outside
 *   the saver's (awakeFrom), on the phone's calendar; null where none comes in the days
 *   nextInHours searches from it.
 */
function nextAwakeInHours(countdown, ms, sleep) {
    var d = new Date(ms);
    var end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + WEEK_DAYS + 1).getTime();
    var due = nextInHours(countdown, ms);
    // Each turn moves due on to a range's start or the saver's end, later than the last: there are
    // only so many of them before end.
    while (due !== null && due < end) {
        var woke = awakeFrom(sleep, due);
        if (woke === due) { return due; }
        due = nextInHours(countdown, woke);
    }
    return null;
}

/**
 * @param {Object} countdown A countdown (its days and hours).
 * @param {?Object} value Its value kept (valueOf), or null.
 * @param {number} ms An instant.
 * @returns {?number} The first instant from it, and from when its first entry kept starts to show
 *   (showsFrom), that falls in its hours (nextInHours) while the countdown shows (showsAt), on the
 *   phone's calendar; null where it doesn't show in them before that entry ends, or none of its
 *   hours comes in the days nextInHours searches.
 */
function nextShownInHours(countdown, value, ms) {
    var item = value ? value.items[0] : null;
    var due = item ? nextInHours(countdown, Math.max(ms, showsFrom(countdown, item))) : null;
    return due !== null && showsAt(countdown, value, due) ? due : null;
}

/**
 * @param {?number} a An instant, or null. @param {?number} b Another, or null.
 * @returns {?number} The earlier of the two, or the one there is; null for neither.
 */
function earlier(a, b) {
    return a === null ? b : b === null ? a : Math.min(a, b);
}

/**
 * @param {Object} countdown A countdown (its days and hours).
 * @param {number} ms An instant in its hours (inHours).
 * @returns {?number} When the range that holds it ends, on the phone's calendar (the latest end,
 *   where two ranges hold it); null where none does.
 */
function hoursEndAt(countdown, ms) {
    var d = new Date(ms);
    var best = null;
    for (var k = -1; k <= 0; k++) {
        var day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + k);
        if (!countdown.days[(day.getDay() + 6) % 7]) { continue; }
        countdown.hours.forEach(function (range) {
            var y = day.getFullYear();
            var m = day.getMonth();
            var date = day.getDate();
            var start = new Date(y, m, date, 0, range[0]).getTime();
            var end = new Date(y, m, date + (range[1] <= range[0] ? 1 : 0), 0, range[1]).getTime();
            if (start <= ms && ms < end && (best === null || end > best)) { best = end; }
        });
    }
    return best;
}

/**
 * When a countdown's first entry kept starts to show (countdown-entries.js windows): its time
 * less the lead, or since when it is heard for one that shows while it is active.
 * @param {Object} countdown A countdown.
 * @param {Object} item Its first entry kept.
 * @returns {number} The instant.
 */
function showsFrom(countdown, item) {
    return countdown.lead === null || item.to === null ? item.since : item.to - countdown.lead * MINUTE_MS;
}

/**
 * @param {Object} countdown A countdown.
 * @param {?Object} value Its value kept (valueOf), or null.
 * @param {number} at An instant.
 * @returns {boolean} Whether it shows then: an entry kept that is still to come, from when it
 *   starts to show (showsFrom), in its hours for one that shows only then.
 */
function showsAt(countdown, value, at) {
    var item = value ? value.items[0] : null;
    if (!item || showsUntil(item) <= at || at < showsFrom(countdown, item)) { return false; }
    return countdown.kind.show !== 'hours' || inHours(countdown, at);
}

/**
 * When a countdown's plugin is checked next.
 * @param {Object} countdown A countdown.
 * @param {{at: number, failures: number}} record The last read (plugin-reads.js recordOf).
 * @param {?Object} value Its value kept (valueOf), or null.
 * @param {number} startedAt When this phone side started, in epoch milliseconds: a timer's
 *   check with none running is due at a start.
 * @param {?Array<number>} sleep The Night battery saver's hours (countdown-checks.js sleepWindow),
 *   or null while it is off: a check On a schedule that they would hold back is due at the first
 *   moment of its hours outside them, or in them while it shows, whichever comes first.
 * @param {number} [at] The instant of the look that asks (plugin-read-schedule.js consider), where
 *   there is one: a check On a schedule is planned from it where it comes later than the interval
 *   after the last check (a phone side that was off), so a check that a gap left due waits for its
 *   hours. Without it, from the last check alone.
 * @returns {number} The instant, in epoch milliseconds.
 */
function nextCheckAt(countdown, record, value, startedAt, sleep, at) {
    var every = countdown.every * SECOND_MS;
    var fastest = plugins.fastestOf(countdown.kind) * SECOND_MS;
    var item = value ? value.items[0] : null;
    var due;
    var from;
    var passes;
    if (record.failures > 0) { return record.at + pluginReads.retryWait(record.failures, every); }
    if (countdown.check === 'always') { return record.at + every; }
    if (countdown.check === 'schedule') {
        from = typeof at === 'number' ? Math.max(record.at + every, at) : record.at + every;
        due = nextInHours(countdown, from);
        // Where the saver's hours hold it back (plugin-read-schedule.js consider), it is due at the
        // first moment of its own hours outside them, or in them while it shows, whichever comes
        // first: never at their end outside its own.
        if (due !== null && awakeFrom(sleep, due) !== due && !readsInSleep(countdown, record, value, due, startedAt)) {
            due = earlier(nextAwakeInHours(countdown, from, sleep), nextShownInHours(countdown, value, due));
        }
        return due === null ? record.at + checks.NOTHING_MS : due;
    }
    if (countdown.kind.show === 'active') {
        if (item) { return record.at + every; }
        return record.at < startedAt ? startedAt : record.at + checks.IDLE_MS;
    }
    if (!item) { return record.at + checks.NOTHING_MS; }
    from = showsFrom(countdown, item);
    due = record.at + (record.at >= from ? every
        : checks.approachWait((item.to !== null ? item.to : from) - record.at, every));
    // The time it counts to, or the end of an event that is on, passing: the next one shows then.
    passes = item.to > record.at ? item.to : item.end !== null && item.end > record.at ? item.end : null;
    if (passes !== null) { due = Math.min(due, passes + pluginValueReads.PASSED_READ_MS); }
    return Math.max(due, record.at + fastest);
}

/**
 * Whether a check due inside the Night battery saver's hours goes ahead.
 * @param {Object} countdown A countdown.
 * @param {?{at: number}} record The last read, or null for none.
 * @param {?Object} value Its value kept, or null.
 * @param {number} at The instant.
 * @param {number} startedAt When this phone side started.
 * @returns {boolean} Whether it shows then (showsAt), or it is a timer's first check after a
 *   start, which leaving the Timer app is.
 */
function readsInSleep(countdown, record, value, at, startedAt) {
    return showsAt(countdown, value, at)
        || (countdown.kind.show === 'active' && (!record || record.at < startedAt));
}

module.exports = {
    MAX_INSTANCES: MAX_INSTANCES,
    KEEP: KEEP,
    IDLE_MS: checks.IDLE_MS,
    MOST_MS: checks.MOST_MS,
    NOTHING_MS: checks.NOTHING_MS,
    cardProperties: cardProperties,
    requestOf: requestOf,
    keyOf: keyOf,
    heard: heard,
    valueOf: valueOf,
    showsUntil: showsUntil,
    showsFrom: showsFrom,
    inHours: inHours,
    nextInHours: nextInHours,
    nextAwakeInHours: nextAwakeInHours,
    hoursEndAt: hoursEndAt,
    showsAt: showsAt,
    nextCheckAt: nextCheckAt,
    readsInSleep: readsInSleep
};
