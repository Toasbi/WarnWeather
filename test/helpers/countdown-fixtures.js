// test/helpers/countdown-fixtures.js
//
// A countdown alert and what it keeps of its plugin, for the tests of its reads and entries and of
// the settings page (docs/adr/0010): a countdown at its defaults (countdown), an event of an answer
// as the adapter hands it over (event), what a countdown keeps of an answer (hear), a value as the
// phone keeps it and the settings page gets it (keptValue, keptEvent), the settings whose
// countdown's text card is one of its kind's presets (presetSettings), the checks the phone
// makes of a countdown in a span (phoneChecks), and On a schedule's days all picked (EVERY_DAY).
// Times are built on the phone's calendar (new Date(y, m, d, h, min)), as a countdown's days and
// hours are.
'use strict';
const reads = require('../../src/pkjs/alerts/domain/countdown-reads.js');
const settingsLib = require('../../src/pkjs/alerts/domain/countdown-settings.js');
const plugins = require('../../src/pkjs/alerts/domain/countdown-plugins.js');
const catalog = require('../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { reading } = require('./plugin-host.js');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
/** Monday 30 November 2026, 9:00 on the phone's calendar. */
const AT = new Date(2026, 10, 30, 9, 0).getTime();
/** On a schedule's days, every day of the week picked (countdown-settings.js days). */
const EVERY_DAY = Object.freeze([true, true, true, true, true, true, true]);

/** @param {number} ms An instant. @returns {number} It in seconds, as a plugin's time reading holds it. */
const S = (ms) => ms / 1000;

/**
 * @param {string} id A kind's id. @param {Object} [over] Fields to change.
 * @returns {Object} The countdown with its defaults, changed so.
 */
function countdown(id, over) {
  return Object.assign(settingsLib.countdownOf({}, id), over);
}

/**
 * @param {Object} c A countdown. @param {Array<Object>} instances The answer's entries.
 * @param {Object} [opts] {at: when it was heard (AT), before: the value kept before (none),
 *   validUntil: until when the plugin said it holds (none)}.
 * @returns {?Object} What the countdown keeps of them (countdown-reads.js heard).
 */
function hear(c, instances, opts) {
  const o = Object.assign({ at: AT, before: null, validUntil: null }, opts);
  return reads.heard(c, reads.requestOf(c, []), instances, o.at, o.validUntil, o.before);
}

/**
 * @param {string} id Its id. @param {string} name Its name. @param {number} start Its start.
 * @param {number} end Its end. @param {Object} [more] More readings, or others in their place.
 * @returns {Object} A calendar event, as the adapter hands it over.
 */
function event(id, name, start, end, more) {
  return { id: id, readings: Object.assign({ starts_at: { time: S(start) }, ends_at: { time: S(end) },
    name: { short: name }, all_day: { state: false } }, more) };
}

/**
 * A countdown's value as the phone keeps it (countdown-reads.js valueOf), and as the settings page
 * gets it (userData.countdownValues, or its own read's answer).
 * @param {string} id A kind's id. @param {Array<Object>} items Its entries kept.
 * @param {number} at When it was heard.
 * @returns {Object} The value, of a read of its kind's item and its first Count down to.
 */
function keptValue(id, items, at) {
  const kind = plugins.kindOf(id);
  return { source: id + '/' + kind.item + '/' + kind.to[0].id, at: at, validUntil: null, items: items };
}

/**
 * @param {string} name The event's name, and its id. @param {number} to Its start.
 * @param {number} end Its end. @param {number} since Since when it is heard.
 * @returns {Object} An event as a calendar countdown keeps it: its name and its start read.
 */
function keptEvent(name, to, end, since) {
  return { id: name, to: to, end: end, left: null, since: since,
    readings: { name: reading({ short: name }), starts_at: reading({ time: to }) } };
}

/**
 * Settings whose countdown's text card is one of its kind's presets, as the settings page stores it.
 * @param {string} id A kind's id. @param {number} index The preset.
 * @returns {Object} The settings.
 */
function presetSettings(id, index) {
  const keys = catalog.pluginValueKeys(settingsLib.keyOf(id));
  const stored = settingsLib.storedPreset(plugins.kindOf(id), index);
  const settings = {};
  Object.keys(stored).forEach((part) => { settings[keys[part]] = stored[part]; });
  return settings;
}

/**
 * The checks the phone makes of a countdown in a span: each when the one before says
 * (countdown-reads.js nextCheckAt, with the Night battery saver's hours), as the read schedule's
 * tick lets it through (plugin-read-schedule.js consider): planned again from each tick's time once
 * it is due (a check On a schedule waits for its hours), and held in the saver's hours to the first
 * minute out of them, unless it reads in them then (readsInSleep).
 * @param {Object} c A countdown. @param {?Object} value Its value kept, or null.
 * @param {?Array<number>} sleep The saver's hours (countdown-checks.js sleepWindow), or null.
 * @param {number} from The first check. @param {number} to The span's end, not in it.
 * @returns {number[]} The checks, the first one first.
 */
function phoneChecks(c, value, sleep, from, to) {
  const asleep = (ms) => {
    const d = new Date(ms);
    const m = d.getHours() * 60 + d.getMinutes();
    return Boolean(sleep) && (sleep[0] < sleep[1] ? m >= sleep[0] && m < sleep[1] : m >= sleep[0] || m < sleep[1]);
  };
  const out = [];
  for (let at = from; at < to;) {
    const record = { at: at, failures: 0 };
    let due = reads.nextCheckAt(c, record, value, 0, sleep);
    out.push(at);
    for (;;) {
      const planned = reads.nextCheckAt(c, record, value, 0, sleep, due);
      if (planned > due) {
        due = planned;
      } else if (asleep(due) && !reads.readsInSleep(c, record, value, due, 0)) {
        due = (Math.floor(due / MIN) + 1) * MIN;
      } else {
        break;
      }
    }
    at = due;
  }
  return out;
}

module.exports = { MIN, HOUR, AT, EVERY_DAY, S, countdown, hear, event, keptValue, keptEvent, presetSettings,
  phoneChecks };
