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
//           Every free text in it (an id, a name) is URI-encoded, '!' and '~' too.
//
// A slot whose values setting is not set yet reads the settings it kept before
// (fromOldKeys): one value, and the label it printed in place of a value that is on or off.
//
// How often a plugin's values are read is the plugin's, one setting for every slot (EVERY_KEY:
// 'uuid=15~uuid=60', each an Updates choice, plugin-values.js EVERY_CHOICES); a complication's
// under the Preferences plugin's uuid, whose entry the list calls Complications. A slot that
// reads the settings it kept before reads its own (everyFor).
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
     * @property {*} every How often its value is read, from the settings it kept before
     *   (fromOldKeys); undefined for a slot of the values setting, whose plugins each have theirs.
     */

    /**
     * @param {string} text A free text.
     * @returns {string} It URI-encoded, with the two separators too, which encodeURIComponent
     *   leaves as they are.
     */
    function enc(text) {
        return encodeURIComponent(text).replace(/!/g, '%21').replace(/~/g, '%7E');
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
     * @param {*} path A value's path as stored.
     * @returns {boolean} Whether it is 'category/item/property', each part there.
     */
    function pathOk(path) {
        var parts = typeof path === 'string' ? path.split('/') : [];
        return parts.length === 3 && Boolean(parts[0]) && Boolean(parts[1]) && Boolean(parts[2]);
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
        if (!UUID.test(source) || !pathOk(fields[1])) { return null; }
        value.path = fields[1];
        if (POSITION.test(place)) {
            value.position = Number(place);
            return value;
        }
        exact = place.charAt(0) === EXACT ? place.slice(1).split(EXACT) : [];
        value.id = exact.length === 2 ? dec(exact[0]) : null;
        if (!pluginValues.instanceIdOk(value.id)) { return null; }
        value.position = 0;
        value.name = (dec(exact[1]) || '').slice(0, NAME_MAX);
        return value;
    }

    /**
     * @param {SlotValue} value A value.
     * @returns {string} It as the values setting stores it (parseValue reads it back).
     */
    function formatValue(value) {
        var place = value.position > 0 ? String(value.position) : EXACT + enc(value.id) + EXACT
            + enc(value.name.slice(0, NAME_MAX));
        var names = value.pluginName || value.valueName ? enc(value.pluginName) + NAMES_SEP + enc(value.valueName) : '';
        return [value.source, value.path, complicationOf(value.source) === null ? place : '', value.format,
            value.decimals, names].join(FIELD_SEP).replace(/!+$/, '');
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
     * @param {*} text The slot text setting as stored.
     * @returns {string} The slot text: at most TEXT_MAX characters; TEXT_DEFAULT where none is set.
     */
    function textOf(text) {
        return typeof text === 'string' && text !== '' ? text.slice(0, TEXT_MAX) : TEXT_DEFAULT;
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
     * What a slot shows, from the settings it kept before it had a values setting: the source it
     * picks as its one value (the first of the source's entries, or the one it picks: Which), and
     * as its text that value alone, or the label alone where it printed the label in place of a
     * value that is on or off (plugin-values.js labelText), its icon showing which.
     * @param {?Object} pick What the slot picks (plugin-values.js pickOf).
     * @returns {SlotModel}
     */
    function fromOldKeys(pick) {
        var source = pluginValues.sourceOf(pick);
        var label = pluginValues.labelText(pick);
        var value = null;
        if (source) {
            value = { source: source.complication !== null ? 'c' + source.complication : source.plugin,
                path: source.complication !== null ? '' : source.id, position: source.instance ? 0 : 1,
                id: source.instance, name: '', format: '', decimals: '', pluginName: '', valueName: '' };
        }
        return { text: label ? asText(label).slice(0, TEXT_MAX) : TEXT_DEFAULT, values: value ? [value] : [],
            look: pick && pick.look, icon: pick && pick.icon, every: pick && pick.every };
    }

    /**
     * @param {?Object} settings Settings.
     * @param {string} slotKey A slot's settings key, e.g. 'statusTopMid'.
     * @returns {SlotModel} What the slot shows, from its values setting where it is set, else
     *   from the settings it kept before (fromOldKeys).
     */
    function slotOf(settings, slotKey) {
        var keys = catalog.pluginValueKeys(slotKey);
        var s = settings || {};
        if (typeof s[keys.values] !== 'string') { return fromOldKeys(pluginValues.pickOf(s, slotKey)); }
        return { text: textOf(s[keys.text]), values: valuesOf(s[keys.values]), look: s[keys.look],
            icon: s[keys.icon], every: undefined };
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
     * How often a value of a slot is read (plugin-values.js everyMs reads it): the slot's own
     * where it reads the settings it kept before (fromOldKeys), else its plugin's (EVERY_KEY).
     * @param {?Object} settings Settings.
     * @param {SlotModel} slot The slot (slotOf). @param {SlotValue} value One of its values.
     * @returns {*} The Updates choice; undefined for none set, which everyMs reads as the default.
     */
    function everyFor(settings, slot, value) {
        if (slot.every !== undefined) { return slot.every; }
        return everiesOf(settings && settings[EVERY_KEY])[pluginOf(value).toLowerCase()];
    }

    var api = {
        MAX_VALUES: MAX_VALUES,
        TEXT_MAX: TEXT_MAX,
        NAME_MAX: NAME_MAX,
        TEXT_DEFAULT: TEXT_DEFAULT,
        enc: enc,
        valuesOf: valuesOf,
        formatValues: formatValues,
        textOf: textOf,
        piecesOf: piecesOf,
        asText: asText,
        fromOldKeys: fromOldKeys,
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
