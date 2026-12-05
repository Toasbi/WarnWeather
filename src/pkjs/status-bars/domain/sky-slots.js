// src/pkjs/status-bars/domain/sky-slots.js — the sun and moon slots that are worked out on the
// phone from the clock and the place, with no weather fetch: Sunrise/sunset in a slot whose Shows
// is Dawn and dusk or Both, Day length and Moon phase. Which reading a slot shows (codeOf), for
// one bake what they read (readingsAt), each slot's text and icon (textOf, iconOf), and the next
// instant one of them changes (turnAt, worked out without the readings), at which
// status-rebake.js bakes them again between fetches. Sunrise/sunset's default Shows is not one of
// them: it prints the forecast's sun events.
//
// Phone-only: sun-events.js needs SunCalc, which the settings page does not load. The texts are
// slot-text.js's, which the page prints its samples with. Pure; ES5 only (aplite PKJS, though
// aplite has none of these slots).
var catalog = require('./status-line-catalog.js');
var slotText = require('./slot-text.js');
var sunEvents = require('../../weather/domain/sun-events.js');
var moon = require('../../weather/domain/moon.js');

/**
 * The readings this module works out, one for each thing a slot can show: 'twilight' and
 * 'sunBoth' for Sunrise/sunset in a slot whose Shows is Dawn and dusk or Both, 'dayLength' and
 * 'moon' for Day length and Moon phase.
 */
var CODES = ['twilight', 'sunBoth', 'dayLength', 'moon'];

// The reading Sunrise/sunset's Shows picks (slot-text.js sunShows); none for 'sun', the
// forecast's sun events.
var SUN_READINGS = { twilight: 'twilight', both: 'sunBoth' };

/**
 * The reading a slot shows, if this module works it out.
 * @param {string} code The slot's item code.
 * @param {Object} settings Clay settings blob: Sunrise/sunset's Shows.
 * @param {string} slotKey The slot's settings key, e.g. 'statusForecastLeft'.
 * @param {Object} [env] Platform env: aplite's Sunrise/sunset shows the forecast's alone.
 * @returns {?string} A CODES entry; null for a slot this module doesn't work out.
 */
function codeOf(code, settings, slotKey, env) {
    if (code === 'sun') { return SUN_READINGS[slotText.sunShows(settings, slotKey, env)] || null; }
    return code === 'dayLength' || code === 'moon' ? code : null;
}

/**
 * @param {string[]} codes The readings a bake shows (of CODES).
 * @param {string} code A CODES entry.
 * @returns {boolean} Whether the bake shows it.
 */
function shows(codes, code) {
    return codes.indexOf(code) !== -1;
}

/**
 * Where the sun's readings are worked out for, read only while the bake shows one of them.
 * @param {string[]} codes The readings a bake shows.
 * @param {function(): ?{lat: number, lon: number}} place Reads where the sky is seen from.
 * @returns {?{lat: number, lon: number}} null while none is shown or no place is known.
 */
function sunPlace(codes, place) {
    return shows(codes, 'twilight') || shows(codes, 'sunBoth') || shows(codes, 'dayLength') ? place() : null;
}

/**
 * The turns of the sun a bake shows, each worked out once: what both readingsAt and turnAt read.
 * @param {string[]} codes The readings a bake shows.
 * @param {Date} now The bake's instant.
 * @param {?{lat: number, lon: number}} at The sun's place (sunPlace).
 * @returns {{twilight: ?{type: string, date: ?Date}, sunBoth: ?{type: string, date: ?Date}}} The
 *   next dawn or dusk (sun-events.js nextTwilight) and the next of the four turns (nextSunTurn),
 *   each while it is shown and a place is known; else null.
 */
function turnsOf(codes, now, at) {
    return {
        twilight: shows(codes, 'twilight') && at ? sunEvents.nextTwilight(now, at.lat, at.lon) : null,
        sunBoth: shows(codes, 'sunBoth') && at ? sunEvents.nextSunTurn(now, at.lat, at.lon) : null
    };
}

/**
 * What the sun and moon slots of one bake read, each worked out once.
 * @typedef {Object} SkyReadings
 * @property {?{type: string, date: ?Date}} twilight The next dawn or dusk (sun-events.js
 *   nextTwilight), while a slot shows Dawn and dusk and a place is known; else null.
 * @property {?{type: string, date: ?Date}} sunBoth The next dawn, sunrise, sunset or dusk
 *   (sun-events.js nextSunTurn), while a slot shows Both and a place is known; else null.
 * @property {?number} dayLength Today's minutes from sunrise to sunset (dayLengthMinutes), while
 *   Day length is shown and a place is known; else null.
 * @property {?{phase: number, picture: number, lit: number, fullDay: Date}} moon Tonight's phase
 *   (moon.js phaseOfDay), its picture as the place sees it (seenFrom), the share of the moon lit
 *   now (litShare) and the day of the next full moon (nextDayOf), while Moon phase is shown; else
 *   null. The moon needs no place: it is seen as the north sees it until one is known.
 */

/**
 * @param {string[]} codes The readings a bake shows (of CODES).
 * @param {Date} now The bake's instant.
 * @param {function(): ?{lat: number, lon: number}} place Reads where the sky is seen from (null
 *   before a place is known), only for what needs it.
 * @returns {SkyReadings}
 */
function readingsAt(codes, now, place) {
    var nowMs = now.getTime();
    var at = sunPlace(codes, place);
    var turns = turnsOf(codes, now, at);
    var phase = shows(codes, 'moon') ? moon.phaseOfDay(nowMs) : null;
    return {
        twilight: turns.twilight,
        sunBoth: turns.sunBoth,
        dayLength: shows(codes, 'dayLength') && at ? sunEvents.dayLengthMinutes(now, at.lat, at.lon) : null,
        moon: phase === null ? null : { phase: phase, picture: moon.seenFrom(phase, place),
            lit: moon.litShare(nowMs), fullDay: moon.nextDayOf(nowMs, moon.FULL) }
    };
}

/**
 * A sun and moon slot's text (slot-text.js): '--' for the sun's readings until a place is known.
 * @param {string} code A CODES entry the readings were worked out for.
 * @param {SkyReadings} sky The bake's readings (readingsAt).
 * @param {Object} settings Clay settings blob.
 * @param {number} cap The slot's byte cap.
 * @param {Date} now The bake's instant.
 * @returns {string}
 */
function textOf(code, sky, settings, cap, now) {
    if (code === 'moon') { return slotText.moonText(sky.moon, settings, cap, now.getTime()); }
    if (code === 'dayLength') { return sky.dayLength === null ? '--' : slotText.dayLengthText(sky.dayLength); }
    var turn = sky[code];
    return slotText.sunTurnText(turn && turn.date, now.getTime(), settings, cap);
}

// The icon of each turn of the sun: the dawn and the dusk drawn, the sunrise and the sunset as
// the sun with the arrow the phone points (status_line.h STATUS_ICON_DRAWN_SUNRISE).
var TURN_ICONS = { dawn: catalog.ICONS.DAWN, sunrise: catalog.ICONS.DRAWN_SUNRISE,
    sunset: catalog.ICONS.DRAWN_SUNSET, dusk: catalog.ICONS.DUSK };

/**
 * A sun and moon slot's icon. A turn of the sun draws the one that comes next, until a place is
 * known the evening's: the dusk for Dawn and dusk, the sunset for Both. Day length draws the sun.
 * The Moon phase's is slot-text.js moonIcon's: tonight's moon as the place sees it, the full moon
 * where it shows the next full moon's day, and none in its Text look.
 * @param {string} code A CODES entry the readings were worked out for.
 * @param {SkyReadings} sky The bake's readings (readingsAt).
 * @param {Object} settings Clay settings blob.
 * @returns {number} A catalog ICONS id.
 */
function iconOf(code, sky, settings) {
    if (code === 'moon') { return slotText.moonIcon(sky.moon.picture, settings); }
    if (code === 'dayLength') { return catalog.ICONS.DAY_LENGTH; }
    var turn = sky[code];
    return TURN_ICONS[turn ? turn.type : (code === 'twilight' ? 'dusk' : 'sunset')];
}

/**
 * The next instant after `now` at which a sun and moon slot of a bake changes, for a bake between
 * fetches (status-rebake.js onTick), worked out without the slots' readings: only the turns of
 * the sun are needed. Day length and the moon change with the day: local midnight, Day length only
 * once a place is known. A turn of the sun changes when the turn it shows comes, as the next one
 * shows then, and a day before it, when its day leaves the text (slot-text.js sunTurnText). How
 * much of the moon is lit changes all the time, a point every few hours at most: each fetch's
 * bake brings it.
 * @param {string[]} codes The readings the bake shows (of CODES).
 * @param {Date} now The bake's instant.
 * @param {function(): ?{lat: number, lon: number}} place Reads where the sky is seen from, only
 *   for the sun's readings.
 * @param {boolean} [midnightToo] Whether something else the bake sends changes at local midnight
 *   (status-lines.js skyTurnAt: the On demand Moon phase item).
 * @returns {?number} Epoch milliseconds; null when nothing changes by itself.
 */
function turnAt(codes, now, place, midnightToo) {
    var nowMs = now.getTime();
    var at = sunPlace(codes, place);
    var turns = turnsOf(codes, now, at);
    var turn = null;
    /**
     * @param {number} ms A candidate instant. @returns {void}
     */
    function consider(ms) {
        if (ms > nowMs && (turn === null || ms < turn)) { turn = ms; }
    }
    if (midnightToo || shows(codes, 'moon') || (shows(codes, 'dayLength') && at)) {
        consider(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime());
    }
    [turns.twilight, turns.sunBoth].forEach(function (sun) {
        if (!sun || !sun.date) { return; }
        consider(sun.date.getTime());
        consider(sun.date.getTime() - slotText.CLOCK_AHEAD_MS);
    });
    return turn;
}

module.exports = {
    CODES: CODES,
    codeOf: codeOf,
    readingsAt: readingsAt,
    textOf: textOf,
    iconOf: iconOf,
    turnAt: turnAt
};
