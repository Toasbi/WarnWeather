// src/pkjs/weather/domain/sun-events.js
var SunCalc = require('suncalc');

var DAY_MS = 24 * 60 * 60 * 1000;
var MINUTE_MS = 60 * 1000;
// SunCalc's sunrise/sunset altitude (upper limb on the horizon, refraction
// included). A day whose solar-noon altitude stays below it has no sunrise.
var SUNRISE_ALTITUDE_RAD = -0.833 * Math.PI / 180;
// A SUN_EVENTS pair further apart than this is the polar encoding built by
// polarSunEvents. Real consecutive sunrise/sunset events are always under a
// day apart; the polar pair is five days apart.
var POLAR_PAIR_MIN_GAP_S = 2 * 24 * 60 * 60;
// Civil dawn and dusk: the sun 6 degrees below the horizon, SunCalc's dawn and dusk.
var CIVIL_TWILIGHT_RAD = -6 * Math.PI / 180;
// How far ahead the Sunrise/sunset slot looks for a dawn or dusk (its Shows: Dawn and
// dusk, and Both): with none in two days the sky has none (white nights, midnight sun,
// the heart of the polar night).
var TWILIGHT_REACH_MS = 2 * DAY_MS;

/**
 * Whether a sun event carries a real date. SunCalc answers Invalid Date for
 * the sunrise/sunset of a polar day or night, and a provider may omit one.
 *
 * @param {{type: string, date: Date}} sunEvent Candidate sun event.
 * @returns {boolean} True when the event's date is a finite time.
 */
function isValidSunEvent(sunEvent) {
    return Boolean(sunEvent) && sunEvent.date instanceof Date && !isNaN(sunEvent.date.getTime());
}

/**
 * Encode sun events into the SUN_EVENTS wire array: a leading byte (0 when the
 * series starts on a sunrise, else 1) followed by each event's epoch-seconds
 * reinterpreted as little-endian Int32 bytes, rounded to the nearest whole
 * minute. Nothing reads them finer: the sun slot prints HH:MM, and the watch
 * shades the forecast's nights (forecast_night.h) at far less than a pixel a
 * minute. In whole seconds a phone fix that wandered by a few metres moved the
 * sunrise across a second now and then, and the changed bytes woke the watch
 * for the same sky.
 *
 * Null when fewer than two events carry a real date, and getPayload then
 * leaves the key out. The watch needs the start byte plus two epochs
 * (handle_sun_events ignores anything shorter), and an Invalid Date would pack
 * as epoch 0, which the watch persists over its last good pair before
 * get_valid_sun_events rejects it.
 *
 * @param {{type: string, date: Date}[]} sunEvents Ordered sun events.
 * @returns {?number[]} SUN_EVENTS wire bytes, or null when there is no pair.
 */
function encodeSunEvents(sunEvents) {
    sunEvents = Array.isArray(sunEvents) ? sunEvents.filter(isValidSunEvent) : [];
    if (sunEvents.length < 2) {
        return null;
    }
    var intView = new Int32Array(sunEvents.map(function(sunEvent) {
        return Math.round(sunEvent.date.getTime() / MINUTE_MS) * 60; // Seconds since epoch, whole minutes
    }));
    var byteArray = Array.prototype.slice.call(new Uint8Array(intView.buffer));
    return [sunEvents[0].type === 'sunrise' ? 0 : 1].concat(byteArray);
}

/**
 * Select the next (up to) two sun events after `now`, preserving order.
 * Both providers gather a 4-event window (today + tomorrow) and need the
 * next 24 hours' worth — i.e. the first two still in the future.
 *
 * @param {{type: string, date: Date}[]} events Candidate sun events.
 * @param {Date} now Reference time.
 * @returns {{type: string, date: Date}[]} At most two future events.
 */
function pickNext24hSunEvents(events, now) {
    return events.filter(function(sunEvent) {
        return isValidSunEvent(sunEvent) && sunEvent.date > now;
    }).slice(0, 2);
}

/**
 * Today's and tomorrow's sunrise/sunset from SunCalc, in order. Tomorrow is
 * `now` + 24 h, which always lands on the next solar day (a calendar +1 day
 * is 23 h across a DST change and can land on today's again). During polar
 * day or night the dates are Invalid Date.
 *
 * @param {Date} now Reference time.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @returns {{type: string, date: Date}[]} Four candidate sun events.
 */
function sunCalcSunEvents(now, lat, lon) {
    var today = SunCalc.getTimes(now, lat, lon);
    var tomorrow = SunCalc.getTimes(new Date(now.getTime() + DAY_MS), lat, lon);
    return [
        { type: 'sunrise', date: today.sunrise },
        { type: 'sunset', date: today.sunset },
        { type: 'sunrise', date: tomorrow.sunrise },
        { type: 'sunset', date: tomorrow.sunset }
    ];
}

/**
 * The partner of a lone upcoming event, mirrored the way a day is shaped: a
 * sunrise and its sunset sit symmetrically about solar noon, and a sunset
 * and the next sunrise about solar midnight. This happens on the last
 * ordinary day before polar day or night, when tomorrow has no sunrise or
 * sunset. The pair is under a day apart, which the watch expects: it repeats
 * the pair a day either side to shade the chart.
 *
 * @param {{type: string, date: Date}} sunEvent The lone upcoming event.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @returns {{type: string, date: Date}} The opposite event after it.
 */
function mirroredSunEvent(sunEvent, lat, lon) {
    var t = sunEvent.date.getTime();
    var noon = SunCalc.getTimes(sunEvent.date, lat, lon).solarNoon.getTime();
    if (sunEvent.type === 'sunset') {
        if (noon > t) { noon -= DAY_MS; } // a sunset follows its own noon
        return { type: 'sunrise', date: new Date(2 * (noon + DAY_MS / 2) - t) };
    }
    if (noon < t) { noon += DAY_MS; } // a sunrise precedes its own noon
    return { type: 'sunset', date: new Date(2 * noon - t) };
}

/**
 * A pair for polar day or night, when neither today nor tomorrow has a
 * sunrise or sunset. The watch repeats a pair a day either side and shades
 * each sunset-to-sunrise span. Two events five days apart therefore read as
 * one long period between them: a sunset then a sunrise shades the whole
 * chart (polar night), a sunrise then a sunset shades none of it (polar
 * day). They sit two days before and three days after today's UTC midnight,
 * so the pair changes once a day like a real one, and the shaded span runs
 * from yesterday to the end of tomorrow (UTC): the whole 23 h chart of any
 * fetch made today. A graph longer than a day (the watch repeats the pair up to
 * two days on) moves the far end a day out, six days apart: the span then runs
 * from today to three days on, the whole 47 h chart of any fetch made today.
 * Emery's long span (68 h) moves it one more day, seven apart: its watch also
 * shades from the last sunset listed to the graph's end (forecast_night.h's
 * trailing close), so the far event repeated a day nearer (midnight + 4 d) must
 * lie past any long graph's end (now + 68 h, at most midnight + 92 h). The sun
 * status slot reads '--' for it (isPolarSunPair).
 *
 * @param {Date} now Reference time.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {number} [spanHours] The forecast graph's hours (options.forecastHours).
 * @returns {{type: string, date: Date}[]} The two-event polar pair.
 */
function polarSunEvents(now, lat, lon, spanHours) {
    // Classify by the coming solar noon rather than by `now`: in the last
    // short night before polar day the sun is below the horizon, but the day
    // ahead has no sunset.
    var noon = SunCalc.getTimes(now, lat, lon).solarNoon.getTime();
    if (noon < now.getTime()) { noon += DAY_MS; }
    var sunUp = SunCalc.getPosition(new Date(noon), lat, lon).altitude > SUNRISE_ALTITUDE_RAD;
    var utcMidnight = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
    var before = new Date(utcMidnight - 2 * DAY_MS);
    var after = new Date(utcMidnight + (spanHours > 2 * 24 ? 5 : (spanHours > 24 ? 4 : 3)) * DAY_MS);
    return sunUp
        ? [{ type: 'sunrise', date: before }, { type: 'sunset', date: after }]
        : [{ type: 'sunset', date: before }, { type: 'sunrise', date: after }];
}

/**
 * Whether the first upcoming event is more than a day away. The watch
 * repeats the pair only a day back, so such a pair leaves the start of the
 * chart unshaded. It happens on the day before polar night ends: tomorrow's
 * sunrise is the first one, up to ~36 h out, and the whole chart (23 h) is
 * still polar night.
 *
 * @param {{type: string, date: Date}[]} upcoming Upcoming events, in order.
 * @param {Date} now Reference time.
 * @returns {boolean} True when the first event is beyond the next 24 h.
 */
function startsAfterNextDay(upcoming, now) {
    return upcoming.length > 0 && upcoming[0].date.getTime() - now.getTime() > DAY_MS;
}

/**
 * Whether two upcoming events form a pair the watch reads correctly: one
 * sunrise and one sunset (the watch takes the second event's type as the
 * opposite of the first's), in order (it rejects a pair that is not), and
 * under a day apart (it repeats the pair a day either side). SunCalc's pairs
 * always are. A provider's daily list can break this around polar day and
 * night, when some days have only a sunrise or only a sunset: the next two
 * are then two sunrises, out of order, or two days apart.
 *
 * @param {{type: string, date: Date}[]} upcoming Upcoming events.
 * @returns {boolean} True when the first two events make a usable pair.
 */
function isWatchPair(upcoming) {
    if (upcoming.length < 2 || upcoming[0].type === upcoming[1].type) { return false; }
    var gap = upcoming[1].date.getTime() - upcoming[0].date.getTime();
    return gap > 0 && gap < DAY_MS;
}

/**
 * The two sun events the SUN_EVENTS payload carries: the next sunrise/sunset
 * pair, from the provider's own candidates when their next two make a usable
 * pair (isWatchPair), else from SunCalc. Always exactly two, in order and
 * under a day apart, except for the polar pair (polarSunEvents). Near and
 * above the polar circles SunCalc has fewer than two upcoming events: one
 * on the last ordinary day before polar day or night (mirroredSunEvent adds
 * its partner), none during it, and on the day before polar night ends the
 * first one is more than a day out (startsAfterNextDay).
 *
 * @param {Date} now Reference time.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {{type: string, date: Date}[]} [candidates] A provider's own
 *   sunrise/sunset list, day by day (OpenWeatherMap's daily data).
 * @param {number} [spanHours] The forecast graph's hours (options.forecastHours):
 *   the polar pair's reach (polarSunEvents).
 * @returns {{type: string, date: Date}[]} Exactly two sun events.
 */
function nextSunEvents(now, lat, lon, candidates, spanHours) {
    var upcoming = candidates ? pickNext24hSunEvents(candidates, now) : [];
    if (!isWatchPair(upcoming) || startsAfterNextDay(upcoming, now)) {
        upcoming = pickNext24hSunEvents(sunCalcSunEvents(now, lat, lon), now);
    }
    if (upcoming.length === 0 || startsAfterNextDay(upcoming, now)) {
        return polarSunEvents(now, lat, lon, spanHours);
    }
    if (upcoming.length === 1) {
        return [upcoming[0], mirroredSunEvent(upcoming[0], lat, lon)];
    }
    return upcoming;
}

/**
 * Whether a SUN_EVENTS pair is the polar encoding. It carries no real sunrise
 * or sunset time, so the sun status slot shows '--' for it.
 *
 * @param {number} firstEpoch The pair's first event, epoch seconds.
 * @param {number} secondEpoch The pair's second event, epoch seconds.
 * @returns {boolean} True for a polar day or polar night pair.
 */
function isPolarSunPair(firstEpoch, secondEpoch) {
    return secondEpoch - firstEpoch > POLAR_PAIR_MIN_GAP_S;
}

/**
 * SunCalc's times for one of the phone's days, asked at its local noon: SunCalc
 * answers for the solar day nearest the moment it is given, and noon keeps that
 * the day's own across a DST change, where adding 24 h would not.
 *
 * @param {Date} now Any moment of the day the offset counts from.
 * @param {number} offset Days after now's day (negative before it).
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @returns {Object} SunCalc.getTimes' answer for that day.
 */
function timesOfDay(now, offset, lat, lon) {
    return SunCalc.getTimes(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12), lat, lon);
}

/**
 * The first of the given turns of the sun within two days: SunCalc's civil dawn
 * and dusk ('dawn', 'dusk') and its sunrise and sunset. Yesterday's count too:
 * far north in summer a dusk comes after midnight.
 *
 * @param {Date} now Reference time.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @param {string[]} types The turns to look for, by SunCalc's names.
 * @returns {?{type: string, date: Date}} null when none comes within two days.
 */
function nextTurnOf(now, lat, lon, types) {
    var t = now.getTime();
    var next = null;
    [-1, 0, 1, 2].forEach(function(offset) {
        var times = timesOfDay(now, offset, lat, lon);
        types.forEach(function(type) {
            var event = { type: type, date: times[type] };
            if (!isValidSunEvent(event)) { return; }
            var at = event.date.getTime();
            if (at > t && at - t <= TWILIGHT_REACH_MS && (next === null || at < next.date.getTime())) {
                next = event;
            }
        });
    });
    return next;
}

/**
 * The sun's altitude at a day's solar noon: with no turn in reach it says
 * which one the sky waits for.
 *
 * @param {Date} now Any moment of the day the offset counts from.
 * @param {number} offset Days after now's day.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @returns {number} Radians.
 */
function noonAltitude(now, offset, lat, lon) {
    return SunCalc.getPosition(timesOfDay(now, offset, lat, lon).solarNoon, lat, lon).altitude;
}

/**
 * The next civil dawn or dusk within two days, for the Sunrise/sunset slot's
 * Shows: Dawn and dusk. With none in reach, the type says which one the sky
 * waits for: a dusk where it stays light all night (white nights, midnight
 * sun), a dawn where it stays dark all day (the heart of the polar night).
 *
 * @param {Date} now Reference time.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @returns {{type: string, date: ?Date}} 'dawn' or 'dusk', and its time; null
 *   when none comes within two days.
 */
function nextTwilight(now, lat, lon) {
    var next = nextTurnOf(now, lat, lon, ['dawn', 'dusk']);
    if (next !== null) { return next; }
    return { type: noonAltitude(now, 0, lat, lon) > CIVIL_TWILIGHT_RAD ? 'dusk' : 'dawn', date: null };
}

/**
 * The next of the sun's four turns within two days, for the Sunrise/sunset
 * slot's Shows: Both: the civil dawn, the sunrise, the sunset or the civil
 * dusk, whichever comes first, each until it passes. With none in reach, the
 * type says which one the sky waits for: a sunset where the sun stays up (the
 * midnight sun), a dawn where it stays dark all day (the heart of the polar
 * night), and where it stays in civil twilight all day, which only the last 3
 * degrees before a pole see, near an equinox, the sunrise while the sun climbs
 * and the dusk while it sinks. White nights have a sunrise and a sunset and no
 * dawn or dusk, so the slot shows those two there.
 *
 * @param {Date} now Reference time.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @returns {{type: string, date: ?Date}} 'dawn', 'sunrise', 'sunset' or
 *   'dusk', and its time; null when none comes within two days.
 */
function nextSunTurn(now, lat, lon) {
    var next = nextTurnOf(now, lat, lon, ['dawn', 'sunrise', 'sunset', 'dusk']);
    if (next !== null) { return next; }
    var altitude = noonAltitude(now, 0, lat, lon);
    var type = 'dawn';
    if (altitude > SUNRISE_ALTITUDE_RAD) {
        type = 'sunset';
    } else if (altitude > CIVIL_TWILIGHT_RAD) {
        type = noonAltitude(now, 1, lat, lon) > altitude ? 'sunrise' : 'dusk';
    }
    return { type: type, date: null };
}

/**
 * How long the sun is up on the phone's today, for the Day length slot: from
 * sunrise to sunset, each in whole minutes as the sun slot shows them. A day
 * with neither has the sun up all of it or none, told apart by the sun at
 * solar noon (as polarSunEvents does).
 *
 * @param {Date} now Reference time.
 * @param {number} lat Latitude.
 * @param {number} lon Longitude.
 * @returns {number} Minutes: 1440 on a day the sun never sets, 0 on one it
 *   never rises.
 */
function dayLengthMinutes(now, lat, lon) {
    var times = timesOfDay(now, 0, lat, lon);
    var rise = { type: 'sunrise', date: times.sunrise };
    var set = { type: 'sunset', date: times.sunset };
    if (isValidSunEvent(rise) && isValidSunEvent(set)) {
        return Math.round(set.date.getTime() / MINUTE_MS) - Math.round(rise.date.getTime() / MINUTE_MS);
    }
    return SunCalc.getPosition(times.solarNoon, lat, lon).altitude > SUNRISE_ALTITUDE_RAD ? DAY_MS / MINUTE_MS : 0;
}

module.exports = {
    isValidSunEvent: isValidSunEvent,
    encodeSunEvents: encodeSunEvents,
    pickNext24hSunEvents: pickNext24hSunEvents,
    sunCalcSunEvents: sunCalcSunEvents,
    mirroredSunEvent: mirroredSunEvent,
    polarSunEvents: polarSunEvents,
    nextSunEvents: nextSunEvents,
    isPolarSunPair: isPolarSunPair,
    nextTwilight: nextTwilight,
    nextSunTurn: nextSunTurn,
    dayLengthMinutes: dayLengthMinutes
};
