// src/pkjs/settings/adapter/page-messages.js
//
// The phone's end of the settings page's line to PKJS (page/settings/phone-messages.js). From
// Pebble app 2.0.0 (1.16 to 1.18: with the plugins preview on), the page can ask PKJS something
// while it is open: its Pebble.sendMessage('pkjs', message) arrives here as a `configmessage`
// event ({data, respond}), and respond(reply) settles the page's promise. A message is
// {type, ...}:
//   ping → {ok: true}. The page pings until one is answered: the Pebble app tells the page that
//     PKJS is ready before this script has run, and a message sent then is lost.
//   any other type → the handler init() was given for it, handler(message, respond), which
//     answers once, now or later.
// A message that is no object, or has no type, answers {error: 'BAD_MESSAGE'}; a type with no
// handler {error: 'UNKNOWN'}; a handler that throws {error: 'FAILED'}. A second answer to one
// message is dropped. The Pebble app tells the page "did not answer" by itself after 30 s.
//
// The log names a type and an error code at most: a message and its answer can carry another
// app's data (a plugin's values), which is never logged.
//
// ES5 only (aplite's JavaScriptCore): var + function.

var NAME = 'page-messages';

/**
 * @param {?Object} pebble The Pebble object, or null where there is none.
 * @returns {boolean} Whether this Pebble app hands PKJS the settings page's messages: it has
 *   Pebble.sendConfigMessage, the line's other way.
 */
function available(pebble) {
    return Boolean(pebble) && typeof pebble.sendConfigMessage === 'function';
}

/**
 * @param {*} respond A configmessage event's respond.
 * @returns {function(*): void} It, answering once (a second answer is dropped); a function that
 *   does nothing where the event brought none.
 */
function once(respond) {
    var settled = false;
    return function (reply) {
        if (settled || typeof respond !== 'function') { return; }
        settled = true;
        respond(reply);
    };
}

/**
 * Answer one message of the page's.
 * @param {*} message The message (the event's data).
 * @param {function(*): void} respond Settles the page's promise, once (once).
 * @param {Object<string, function(Object, function(*): void): void>} handlers The answer to each
 *   type but ping.
 * @returns {void}
 */
function answer(message, respond, handlers) {
    var type = message && typeof message === 'object' ? message.type : null;
    if (typeof type !== 'string' || !type) {
        respond({ error: 'BAD_MESSAGE' });
        return;
    }
    if (type === 'ping') {
        respond({ ok: true });
        return;
    }
    if (!Object.prototype.hasOwnProperty.call(handlers, type) || typeof handlers[type] !== 'function') {
        // Not the type: the page sends only this app's, so another is a page that is not this one.
        console.log(NAME + ': a message of no type known (UNKNOWN).');
        respond({ error: 'UNKNOWN' });
        return;
    }
    try {
        handlers[type](message, respond);
    }
    catch (ex) {
        console.log(NAME + ': ' + type + ' failed (FAILED).');
        respond({ error: 'FAILED' });
    }
}

/**
 * Listen for the page's messages, once a PKJS start. A Pebble app that never hands PKJS one
 * has nothing to listen to, and one that refuses the event's name is left alone.
 * @param {?Object} pebble The Pebble object, or null where there is none.
 * @param {Object<string, function(Object, function(*): void): void>} handlers The answer to each
 *   type but ping (answer).
 * @returns {boolean} Whether it listens.
 */
function init(pebble, handlers) {
    if (!pebble || typeof pebble.addEventListener !== 'function') { return false; }
    try {
        pebble.addEventListener('configmessage', function (e) {
            answer(e ? e.data : null, once(e ? e.respond : null), handlers || {});
        });
    }
    catch (ex) {
        return false;
    }
    return true;
}

module.exports = {
    available: available,
    answer: answer,
    init: init
};
