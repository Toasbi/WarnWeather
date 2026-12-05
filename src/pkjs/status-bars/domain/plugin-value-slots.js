// src/pkjs/status-bars/domain/plugin-value-slots.js
//
// What a Plugin value slot shows: up to MAX_VALUES values, each of a plugin's item or one of the
// user's complications, and its slot text: the user's words with a token for each value, '{1}'
// to '{4}' (canvas rows 1 to 3). Beside them the slot's Look and its icon. The slot keeps them in
// settings of its own (status-line-catalog.js pluginValueKeys: text, values, look, icon):
//
//   text    The slot text: words, and '{n}' for the n-th value; '{{' and '}}' write a brace.
//           At most TEXT_MAX characters. Not set, or empty: '{1}', the first value alone.
//   values  The values, '~' between them, and in each its fields, '!' between them:
//             source!path!place!format!decimals!names
//           source    The plugin's uuid in lower case, or 'c<n>' for the user's complication at
//                     place n (0 for the first, as plugin-values.js complicationId counts them).
//           path      'category/item/property'; none for a complication.
//           place     'n' for the item's n-th entry (a list position, 1 for the first), or
//                     '=id=name' for one entry (an exact item: its id, and its name, at most
//                     NAME_MAX characters, which the page shows before the plugin is read).
//           format    A value-format.js FORMATS code, '' for Auto (and for any other).
//           decimals  '' for As sent, or '0' to '3'.
//           names     The plugin's name and the value's, '/' between them, which the page shows
//                     before the plugin is read.
//           Every free text in it (each part of the path, an id, a name) is written as it is,
//           but for '%', the separators, control characters and the three the page's script
//           escapes ('<', '\', '"'), each URI-encoded as decodeURIComponent reads it (enc): the
//           settings ride the settings page's URL, where a character URI-encoded twice costs it
//           twice. A slot's values cost VALUES_COST of that URL at most (costOf, fitValues):
//           where they would cost more, the names kept for the page go first, the last value's
//           first.
//
// A slot that kept the settings before these (its plugin, value, Which, label and Updates) took
// them as its one value and its words in 3.5.0 (settings/domain/migrations/status-slots.js
// movePluginValueOntoValues).
//
// How often a plugin's values are read is the plugin's, one setting for every slot (EVERY_KEY:
// 'uuid=15~uuid=60', each an Updates choice, plugin-values.js EVERY_CHOICES); a complication's
// under the Preferences plugin's uuid, whose entry the list calls Complications (everyFor).
//
// Pure. ES5 only (aplite PKJS); dual context, as plugin-values.js is, for the settings page
// (window.PluginValueSlots).
(function () {
    var node = typeof require !== 'undefined';
    var catalog = node ? require('./status-line-catalog.js') : window.StatusLineCatalog;
    var pluginValues = node ? require('./plugin-values.js') : window.PluginValues;
    var valueFormat = node ? require('./value-format.js') : window.ValueFormat;

    /** The most values a slot shows, and the tokens of its text that name them. */
    var MAX_VALUES = 4;
    var TOKEN = /^\{([1-4])\}/;

    /** The longest slot text, in characters, and the longest exact item's name kept. */
    var TEXT_MAX = 48;
    var NAME_MAX = 32;

    /**
     * The most a slot's values may cost in the settings page's URL, in its characters (costOf):
     * the page opens as one data: URL, which Android's WebView refuses past 2 MiB, and the
     * settings ride it (test/settings/adapter/settings-url-budget.test.js holds every slot at
     * this). Four values that each pick an exact item, with their names, cost about 450.
     */
    var VALUES_COST = 512;

    /** The slot text where none is set: the first value alone. */
    var TEXT_DEFAULT = '{1}';

    var VALUE_SEP = '~';
    var FIELD_SEP = '!';
    var EXACT = '=';
    var NAMES_SEP = '/';

    /** A complication's source: its place in the user's list, one digit (complicationId). */
    var COMPLICATION = /^c([0-9])$/;
    var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

    /** A list position: 1 to the most entries a plugin's item keeps (plugin-values.js MAX_POSITION). */
    var POSITION = /^(?:[1-9]|1[0-6])$/;

    /** The setting each plugin's Updates are kept in, '~' between the plugins, '=' after each uuid. */
    var EVERY_KEY = 'pluginValueEvery';
    var DECIMALS = /^[0-3]?$/;

    /** Every format a value may keep: each shape's (value-format.js FORMATS). */
    var FORMAT_CODES = Object.keys(valueFormat.FORMATS).reduce(function (codes, shape) {
        return codes.concat(valueFormat.FORMATS[shape]);
    }, []);

    /**
     * A value a slot shows.
     * @typedef {Object} SlotValue
     * @property {string} source The plugin's uuid, or 'c<n>' for the user's complication at place n.
     * @property {string} path 'category/item/property'; '' for a complication.
     * @property {number} position The entry's place in the item's list, 1 for the first; 0 for an
     *   exact item.
     * @property {string} id An exact item's id; '' for a list position.
     * @property {string} name An exact item's name; '' for none.
     * @property {string} format A value-format.js FORMATS code, '' for Auto.
     * @property {string} decimals '' for As sent, or '0' to '3'.
     * @property {string} pluginName The plugin's name; '' for none.
     * @property {string} valueName The value's name; '' for none.
     */

    /**
     * What a slot shows (slotOf).
     * @typedef {Object} SlotModel
     * @property {string} text Its slot text (textOf).
     * @property {Array<?SlotValue>} values Its values, in their tokens' order: null for one that
     *   is not well-formed, so the tokens after it keep their values.
     * @property {*} look Its Look, as stored (plugin-values.js lookOf reads it).
     * @property {*} icon Its icon, as stored (plugin-values.js iconName reads it).
     * @property {boolean} [own] True where its text and values are its own, kept from a Plugin
     *   value slot that moved to the Next event (status-line-catalog.js PLUGIN_VALUE_PARTS own);
     *   none otherwise.
     */

    /**
     * @param {string} text A text, another app's or the user's.
     * @param {number} max The most characters (UTF-16 units) it keeps.
     * @returns {string} Its first max characters, less half of a character that would not fit
     *   whole (an emoji's first unit), which encodeURIComponent refuses.
     */
    function cutText(text, max) {
        var out = String(text).slice(0, max);
        return /[\ud800-\udbff]$/.test(out) ? out.slice(0, -1) : out;
    }

    /**
     * @param {string} text A free text.
     * @returns {string} It as the values setting writes it (dec reads it back): each '%', each of
     *   the separators ('~', '!', '/', '='), each control character and each character the page's
     *   script writes escaped ('<', '\\', '"': config-ui/index.js inlineScriptLiteral) URI-encoded,
     *   so that costOf counts every character at what it costs the page's URL; the rest as it is.
     *   A half character another app sent is a U+FFFD, which decodeURIComponent would refuse.
     */
    function enc(text) {
        return text.replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, function (c) {
            return c.length === 2 ? c : '\ufffd';
        }).replace(/[%~!\/=<\\"\u0000-\u001f\u007f]/g, function (c) {
            var code = c.charCodeAt(0);
            return (code < 16 ? '%0' : '%') + code.toString(16).toUpperCase();
        });
    }

    /**
     * @param {string} text A free text as enc writes it.
     * @returns {?string} The text, or null where it is no URI component.
     */
    function dec(text) {
        try {
            return decodeURIComponent(text);
        } catch (e) {
            return null;
        }
    }

    /**
     * @param {string} source A value's source (SlotValue.source).
     * @returns {?number} The place of the complication it names, or null for a plugin's.
     */
    function complicationOf(source) {
        var match = COMPLICATION.exec(source);
        return match ? Number(match[1]) : null;
    }

    /**
     * @param {*} path A value's path as stored: its parts URI-encoded (formatValue).
     * @returns {?string} The path, 'category/item/property' with each part there; null where it
     *   is not one.
     */
    function pathOf(path) {
        var parts = typeof path === 'string' ? path.split('/').map(dec) : [];
        var ok = parts.length === 3 && parts.every(function (part) {
            return Boolean(part) && part.indexOf('/') === -1;
        });
        return ok ? parts.join('/') : null;
    }

    /**
     * @param {string} text One value as stored (between two VALUE_SEP).
     * @returns {?SlotValue} The value, or null where it is not well-formed.
     */
    function parseValue(text) {
        var fields = text.split(FIELD_SEP);
        var source = (fields[0] || '').toLowerCase();
        var place = fields[2] || '';
        var complication = complicationOf(source);
        var names = (fields[5] || '').split(NAMES_SEP);
        var value = { source: source, path: '', position: 1, id: '', name: '',
            format: FORMAT_CODES.indexOf(fields[3] || '') !== -1 ? fields[3] || '' : '',
            decimals: DECIMALS.test(fields[4] || '') ? fields[4] || '' : '',
            pluginName: dec(names[0] || '') || '', valueName: dec(names[1] || '') || '' };
        var exact;
        if (complication !== null) { return value; }
        value.path = pathOf(fields[1]);
        if (!UUID.test(source) || value.path === null) { return null; }
        if (POSITION.test(place)) {
            value.position = Number(place);
            return value;
        }
        exact = place.charAt(0) === EXACT ? place.slice(1).split(EXACT) : [];
        value.id = exact.length === 2 ? dec(exact[0]) : null;
        if (!pluginValues.instanceIdOk(value.id)) { return null; }
        value.position = 0;
        value.name = cutText(dec(exact[1]) || '', NAME_MAX);
        return value;
    }

    /**
     * @param {SlotValue} value A value.
     * @returns {string} It as the values setting stores it (parseValue reads it back).
     */
    function formatValue(value) {
        var place = value.position > 0 ? String(value.position) : EXACT + enc(value.id) + EXACT
            + enc(cutText(value.name, NAME_MAX));
        var names = value.pluginName || value.valueName ? enc(value.pluginName) + NAMES_SEP + enc(value.valueName) : '';
        var plugin = complicationOf(value.source) === null;
        return [value.source, plugin ? value.path.split('/').map(enc).join('/') : '', plugin ? place : '',
            value.format, value.decimals, names].join(FIELD_SEP).replace(/!+$/, '');
    }

    /**
     * @param {*} text The values setting as stored.
     * @returns {Array<?SlotValue>} Its values (parseValue), at most MAX_VALUES; none for a
     *   setting that is no text.
     */
    function valuesOf(text) {
        if (typeof text !== 'string' || text === '') { return []; }
        return text.split(VALUE_SEP).slice(0, MAX_VALUES).map(parseValue);
    }

    /**
     * @param {Array<?SlotValue>} values Values, a null one written empty.
     * @returns {string} The values setting that holds them (valuesOf reads it back).
     */
    function formatValues(values) {
        return values.slice(0, MAX_VALUES).map(function (value) { return value ? formatValue(value) : ''; })
            .join(VALUE_SEP);
    }

    /**
     * @param {Array<?SlotValue>} values Values.
     * @returns {number} What their setting (formatValues) costs in the settings page's URL, in its
     *   characters: URI-encoded, as the page's URL writes it (enc leaves nothing in it that the
     *   page's script would write escaped, which would cost more).
     */
    function costOf(values) {
        return encodeURIComponent(formatValues(values)).length;
    }

    /**
     * Values as a slot may keep them (VALUES_COST): where they cost more, the names kept for the
     * page (an exact item's, the plugin's and the value's) go, the last value's first; the page
     * then names each value as the phone lists it.
     * @param {Array<?SlotValue>} values Values.
     * @returns {?Array<?SlotValue>} The values; null where they cost more even without their names.
     */
    function fitValues(values) {
        var out = values.slice(0, MAX_VALUES);
        for (var i = out.length - 1; i >= 0 && costOf(out) > VALUES_COST; i--) {
            if (out[i]) { out[i] = Object.assign({}, out[i], { name: '', pluginName: '', valueName: '' }); }
        }
        return costOf(out) <= VALUES_COST ? out : null;
    }

    /**
     * @param {*} text The slot text setting as stored.
     * @returns {string} The slot text: at most TEXT_MAX characters; TEXT_DEFAULT where none is set.
     */
    function textOf(text) {
        return typeof text === 'string' && text !== '' ? cutText(text, TEXT_MAX) : TEXT_DEFAULT;
    }

    /**
     * A slot text in its pieces: the user's words, and a token for each value it names.
     * @param {string} text A slot text (textOf).
     * @returns {Array<{words: string}|{token: number}>} In the text's order: words with each
     *   '{{' and '}}' as one brace, and a token's value's number, 1 for the first. A brace of
     *   anything else is a word.
     */
    function piecesOf(text) {
        var pieces = [];
        var words = '';
        var i = 0;
        var c;
        var token;
        while (i < text.length) {
            c = text.charAt(i);
            token = c === '{' ? TOKEN.exec(text.slice(i)) : null;
            if ((c === '{' || c === '}') && text.charAt(i + 1) === c) {
                words += c;
                i += 2;
            } else if (token) {
                if (words) { pieces.push({ words: words }); }
                words = '';
                pieces.push({ token: Number(token[1]) });
                i += token[0].length;
            } else {
                words += c;
                i += 1;
            }
        }
        if (words) { pieces.push({ words: words }); }
        return pieces;
    }

    /**
     * @param {string} words The user's words.
     * @returns {string} They as a slot text writes them: each brace doubled (piecesOf).
     */
    function asText(words) {
        return words.replace(/[{}]/g, '$&$&');
    }

    /**
     * @param {?Object} settings Settings.
     * @param {string} slotKey A slot's settings key, e.g. 'statusTopMid'.
     * @returns {SlotModel} What the slot shows: none of a values setting not set.
     */
    function slotOf(settings, slotKey) {
        var keys = catalog.pluginValueKeys(slotKey);
        var s = settings || {};
        var slot = { text: textOf(s[keys.text]), values: valuesOf(s[keys.values]), look: s[keys.look],
            icon: s[keys.icon] };
        if (s[keys.own] === true) { slot.own = true; }
        return slot;
    }

    /**
     * The source a value is read from (plugin-values.js sourceOf): its plugin's item and property,
     * at its place in the item's list or the entry it names; a complication's place.
     * @param {?SlotValue} value A value.
     * @returns {?Object} The source; null for none.
     */
    function sourceOfValue(value) {
        var complication = value ? complicationOf(value.source) : null;
        if (!value) { return null; }
        if (complication !== null) {
            return pluginValues.sourceOf({ plugin: pluginValues.PREFERENCES,
                id: pluginValues.complicationId(complication) });
        }
        return pluginValues.sourceOf({ plugin: value.source, id: value.path, instance: value.id,
            position: value.position });
    }

    /**
     * @param {SlotValue} value A value.
     * @returns {string} The plugin whose Updates it is read by (EVERY_KEY): its own, or for a
     *   complication the Preferences plugin, whose entry the list calls Complications.
     */
    function pluginOf(value) {
        return complicationOf(value.source) !== null ? pluginValues.PREFERENCES : value.source;
    }

    /**
     * @param {*} text The plugins' Updates setting as stored (EVERY_KEY).
     * @returns {Object<string, string>} Each plugin's Updates choice, by its uuid in lower case:
     *   only well-formed entries, each an EVERY_CHOICES entry.
     */
    function everiesOf(text) {
        var out = {};
        (typeof text === 'string' && text ? text.split(VALUE_SEP) : []).forEach(function (entry) {
            var at = entry.indexOf('=');
            var plugin = at > 0 ? entry.slice(0, at).toLowerCase() : '';
            var every = at > 0 ? entry.slice(at + 1) : '';
            if (UUID.test(plugin) && pluginValues.EVERY_CHOICES.indexOf(every) !== -1) { out[plugin] = every; }
        });
        return out;
    }

    /**
     * @param {Object<string, string>} everies Each plugin's Updates choice, by its uuid.
     * @returns {string} The setting that keeps them (EVERY_KEY), the plugins in their uuids'
     *   order; '' for none.
     */
    function formatEveries(everies) {
        return Object.keys(everies).sort().map(function (plugin) { return plugin + '=' + everies[plugin]; })
            .join(VALUE_SEP);
    }

    /**
     * How often a value of a slot is read (plugin-values.js everyMs reads it): its plugin's
     * (EVERY_KEY).
     * @param {?Object} settings Settings.
     * @param {SlotModel} slot The slot (slotOf). @param {SlotValue} value One of its values.
     * @returns {*} The Updates choice; undefined for none set, which everyMs reads as the default.
     */
    function everyFor(settings, slot, value) {
        return everiesOf(settings && settings[EVERY_KEY])[pluginOf(value).toLowerCase()];
    }

    var api = {
        MAX_VALUES: MAX_VALUES,
        TEXT_MAX: TEXT_MAX,
        VALUES_COST: VALUES_COST,
        costOf: costOf,
        fitValues: fitValues,
        NAME_MAX: NAME_MAX,
        TEXT_DEFAULT: TEXT_DEFAULT,
        cutText: cutText,
        enc: enc,
        valuesOf: valuesOf,
        formatValues: formatValues,
        textOf: textOf,
        piecesOf: piecesOf,
        asText: asText,
        slotOf: slotOf,
        sourceOfValue: sourceOfValue,
        EVERY_KEY: EVERY_KEY,
        pluginOf: pluginOf,
        everiesOf: everiesOf,
        formatEveries: formatEveries,
        everyFor: everyFor
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.PluginValueSlots = api;
    }
})();
