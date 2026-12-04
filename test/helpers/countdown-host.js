// test/helpers/countdown-host.js
//
// The countdown alerts' source (alerts/adapter/countdown-source.js) booted with every dependency
// injected, for the tests of the source and of the settings page's read of a countdown's plugin
// (countdown-source.test.js, countdown-page-read.test.js), and the Pebble app's answers they hear:
// a plugin's as the Pebble app sends it (answer, its properties built with at, text and flag),
// and its own Calendar's (calendar). Require it before any other watch module.
'use strict';
const { fakePebble, heldTimers } = require('./plugin-host.js');

// AGENTS.md: a module that touches storage needs `global.localStorage` mocked BEFORE the watch
// modules load (the pattern is test/wire/adapter/change-detector.test.js). One store object,
// emptied in place, so a test reads it (storage[KEY]) through the same reference.
const storage = {};
global.localStorage = {
  getItem(k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
  setItem(k, v) { storage[k] = String(v); },
  removeItem(k) { delete storage[k]; }
};

const countdownSource = require('../../src/pkjs/alerts/adapter/countdown-source.js');
const plugins = require('../../src/pkjs/alerts/domain/countdown-plugins.js');
const { MIN, HOUR } = require('./countdown-fixtures.js');

/** Monday 30 November 2026, 12:00 on the phone's calendar: outside the Night battery saver's hours. */
const NOON = new Date(2026, 10, 30, 12, 0).getTime();
/** The Pebble app's own Calendar. */
const CALENDAR = plugins.OWN_CALENDAR;

/** @param {number} ms An instant. @returns {Object} A time property, as the Pebble app sends it. */
const at = (ms) => ({ timestamp: { value: ms / 1000 } });
/** @param {string} s Words. @returns {Object} A text property, as the Pebble app sends it. */
const text = (s) => ({ shortText: { text: s } });
/** @param {boolean} b A state. @returns {Object} A true or false property, as the Pebble app sends it. */
const flag = (b) => ({ boolean: { value: b } });

/**
 * @param {string} plugin Its plugin. @param {Array<Object>} instances Each {id, properties}.
 * @returns {Object} An answer, as the Pebble app sends it.
 */
function answer(plugin, instances) {
  return { pluginUuid: plugin, validUntilMs: null,
    instances: instances.map((one) => ({ instanceId: one.id, properties: one.properties })) };
}

/**
 * @param {Array<Array>} events [id, name, start, end] each.
 * @returns {Object} The Calendar's answer, as the Pebble app sends it.
 */
function calendar(events) {
  return answer(CALENDAR, events.map((e) => ({ id: e[0], properties: { starts_at: at(e[2]), ends_at: at(e[3]),
    name: text(e[1]), all_day: flag(false) } })));
}

/**
 * Keep every line logged while the suite runs, for the tests that no answer is.
 * @param {Object} test The suite's node:test (its before and after hooks).
 * @returns {string[]} The lines logged, as they come.
 */
function captureLog(test) {
  const logged = [];
  const realLog = console.log;
  test.before(() => { console.log = function () { logged.push(Array.prototype.join.call(arguments, ' ')); }; });
  test.after(() => { console.log = realLog; });
  return logged;
}

/**
 * Start the source, every dependency injected: a PKJS start.
 * @param {Object} [opts] {settings, clock, keepStorage, watchInfo, pebble}.
 * @returns {Object} Handle: mutable .clock/.settings/.watchInfo, .pebble, .changes (the scheduler
 *   told), .reads (a read's timeouts) and .own (the source's own timers).
 */
function boot(opts) {
  opts = opts || {};
  if (!opts.keepStorage) { Object.keys(storage).forEach((k) => { delete storage[k]; }); }
  const h = {
    clock: opts.clock || NOON,
    settings: opts.settings || {},
    watchInfo: opts.watchInfo || { platform: 'emery' },
    pebble: Object.prototype.hasOwnProperty.call(opts, 'pebble') ? opts.pebble : fakePebble(),
    changes: 0,
    reads: [],
    own: []
  };
  countdownSource.init({
    pebble: h.pebble,
    getSettings: () => h.settings,
    getWatchInfo: () => h.watchInfo,
    now: () => h.clock,
    timers: heldTimers(h.reads),
    permissions: [],
    setTimeout: (fn, ms) => { h.own.push({ fn: fn, ms: ms }); return h.own.length; },
    onChange: () => { h.changes += 1; }
  });
  return h;
}

module.exports = { storage, MIN, HOUR, NOON, CALENDAR, at, text, flag, answer, calendar, captureLog, boot };
