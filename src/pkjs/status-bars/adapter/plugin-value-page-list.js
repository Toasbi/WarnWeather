// src/pkjs/status-bars/adapter/plugin-value-page-list.js
//
// The settings page's list of the plugins, which it asks for as it opens: the answer to its
// pluginList message (settings/adapter/page-messages.js), {type}. The page's URL carries none of
// it, so the list is as long as the caps let it be (plugin-value-list.js listOf), and the page
// opens however many plugins the phone has. While the answer is on its way, the Plugin value
// slots' Edit buttons wait (page/status-bars/plugin-value-page.js loadPlugins).
//
// The answer: {plugins, values, instances, countdowns}. The plugins the Plugin value slots'
// dialogs list (listOf; listing runs no plugin), the values read last of the sources the slots
// show (plugin-value-source.js forPage), the instances the reads brought of the items the slots
// pick (instancesForPage) and the values the countdown alerts' plugins were heard with last, by
// kind (the injected countdowns: alerts/adapter/countdown-source.js forPage). Or {error:
// 'NOT_OFFERED'} where the status lists leave the slot out (on aplite, or a Pebble app that reads
// no plugins). Another app's data: never logged.
//
// ES5 only (aplite's JavaScriptCore): var + function.

var pluginReader = require('./plugin-reader.js');
var pluginValueSource = require('./plugin-value-source.js');
var pluginValueList = require('../domain/plugin-value-list.js');

/**
 * The pluginList message's answer (page-messages.js handler), by the environment the Plugin value
 * slots read in.
 * @param {Object} options The environment.
 * @param {function(): boolean} options.offered Whether the status lists offer the Plugin value
 *   slot (index.js pluginValueOffered).
 * @param {function(): ?Object} options.getSettings The settings: the values their slots hold stay
 *   listed (plugin-value-list.js listOf).
 * @param {function(): ?Array<Object>} options.getComplications The user's complications
 *   (complication-list.js current).
 * @param {string[]} options.permissions What this app declares (plugin-reads.js declaredKeys).
 * @param {string} options.ownUuid This app's uuid, which the list leaves out.
 * @param {function(): Object<string, Object>} options.countdowns The values the countdown alerts'
 *   plugins were heard with last, by kind (countdown-source.js forPage).
 * @param {?Object} [options.pebble] The Pebble object (tests); else the global one
 *   (plugin-reader.js pebbleOf).
 * @returns {function(Object, function(Object): void): void} The handler.
 */
function create(options) {
    return function (message, respond) {
        var known;
        if (!options.offered()) {
            respond({ error: 'NOT_OFFERED' });
            return;
        }
        known = options.getComplications();
        respond({
            plugins: pluginValueList.listOf(pluginReader.plugins(pluginReader.pebbleOf(options)), options.permissions,
                options.ownUuid, known, options.getSettings()),
            values: pluginValueSource.forPage(known),
            instances: pluginValueSource.instancesForPage(),
            countdowns: options.countdowns()
        });
    };
}

module.exports = {
    create: create
};
