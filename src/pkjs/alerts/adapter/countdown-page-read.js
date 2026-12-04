// src/pkjs/alerts/adapter/countdown-page-read.js
//
// The settings page's read of a countdown's plugin while it is open: the answer to its
// countdownRead message (settings/adapter/page-messages.js), {type, kind, settings}. Only for a
// kind whose source the Pebble app asks the user for a permission to read (countdown-plugins.js
// permission: its own Calendar's). The Pebble app asks at the read, and while the page is open it
// asks under the page ("WarnWeather wants to read your calendar", with Review), as the user turns
// the countdown on, or as the page opens where the countdown's lane waits for that OK
// (countdown-source.js waitsForPage), not with a notification on the phone and the watch. After
// the read, a lane that waits asks the Pebble app again, and subscribes once it is granted. A
// permission the user refused is not asked again: the read fails with PERMISSION_DENIED. Never
// another kind's plugin: a read of another app's plugin runs its script, and that app's own
// permissions the user hasn't answered come up as notifications.
//
// The countdown is the page's, as its settings stand (settings: its own setting and its text
// card's, countdown-settings.js ownSettings), only while it is on (countdown-settings.js wanted:
// enabled, with a slot ticked), as a lane reads. Its value is its lane's where the lane holds one
// of the same read (the permission was given); else its plugin is read now with the read its lane
// makes, 25 s at most (countdown-source.js readForPage).
//
// The answer: the countdown's value (countdown-reads.js valueOf's {source, at, validUntil, items};
// no entry where none counts), which its dialog shows (userData.countdownValues). Or {error: code}:
// NOT_READ for a kind whose source asks for no permission and for a countdown that is disabled or
// in no slot, or the plugin system's (PERMISSION_DENIED, PLUGIN_UNAVAILABLE, TIMEOUT, ...).
// Another app's data: never logged, a failure by its code alone.
//
// ES5 only (aplite's JavaScriptCore): var + function.

var countdownPlugins = require('../domain/countdown-plugins.js');
var countdownSettings = require('../domain/countdown-settings.js');
var countdownSource = require('./countdown-source.js');

/** What the log calls the reads (never a value: it is another app's data). */
var NAME = 'countdown';

/**
 * The countdownRead message's answer (page-messages.js handler).
 * @param {Object} message The page's message: {kind, settings}.
 * @param {function(Object): void} respond Settles the page's question, once.
 * @returns {void}
 */
function answer(message, respond) {
    var kind = countdownPlugins.kindOf(message.kind);
    var settings = message.settings && typeof message.settings === 'object' ? message.settings : null;
    var countdown = kind && kind.permission
        ? countdownSettings.countdownOf(countdownSettings.ownSettings(settings, kind.id), kind.id) : null;
    if (!countdown || !countdownSettings.wanted(countdown)) {
        respond({ error: 'NOT_READ' });
        return;
    }
    countdownSource.readForPage(countdown, function (value, code) {
        if (!value) {
            console.log(NAME + ': the settings page\'s read failed (' + code + ').');
            respond({ error: code });
            return;
        }
        respond(value);
    });
}

module.exports = {
    answer: answer
};
