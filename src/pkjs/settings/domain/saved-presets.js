// src/pkjs/settings/domain/saved-presets.js
//
// Presets (CONTEXT.md, Saved preset): named snapshots of how the watch looks, which the settings
// page saves, applies, copies as text and adds from text (page/settings/saved-presets-look.js says which
// settings a preset holds). This is the shape every side keeps them in, and the text they travel as.
//
// A PRESET is {id, name, watch, version, build, values}: which of the app's presets it is
// (app-presets.js: an id that never changes, even when the preset is renamed; '' for the user's
// own), the name the user gave it, the watch it was saved on ('emery'), the app's version and
// build profile that saved it ('3.6.0', 'dev'), and the settings it holds, key -> value as the
// settings page holds them (colors as '#RRGGBB'). values holds only the settings that were off
// their default: one left out goes back to its default when the preset is applied.
//
// THE TEXT is a header line, then the preset as JSON, one setting a line:
//
//   WarnWeather preset, format 1, v3.6.0 dev, watch emery
//   {"format": 1, "name": "Rain focus", "watch": "emery", ..., "values": {"theme": "light", ...}}
//
// The header is for people (and Claude) to read; reading takes the JSON. A text whose format is
// newer than FORMAT is refused, so a later app can change the shape. The text leaves out the id:
// a preset read from a text is the user's own, and only the app's own list gives one an id.
//
// UNTRUSTED. A text comes from anywhere, and so, as far as this module knows, does a stored list:
// cleanPreset keeps an id, a name, a watch, a version, a build and values of the plain kinds
// settings take, of keys shaped like settings keys, and never a private setting (private-settings.js:
// the API keys, the location, the user's own words, another app's data). Whether a key is one a
// preset may hold, and whether its value is one that setting takes, is the page's to say (it
// has the schema): saved-presets-look.js lookKeys and fits.
//
// SIZE. The page gets the presets in its data: URL (userData.presets), whose every character
// counts against Android's 2 MiB cap (test/settings/adapter/settings-url-budget.test.js counts the
// heaviest case: MAX_PRESETS presets filling ROOM). So there are at most MAX_PRESETS presets, and
// between them they cost the URL ROOM characters at most (sizeOf, which counts a character at the
// most the page's script and the URL can make of it: a '€' nine).
//
// Pure. ES5; dual context: the settings page loads it too (window.SavedPresets).
(function () {
    var node = typeof require !== 'undefined';
    var privateSettings = node ? require('./private-settings.js') : window.PrivateSettings;
    // A text on one line (plugin-values.js oneLine): a name's blanks and line breaks.
    var pluginValues = node ? require('../../status-bars/domain/plugin-values.js') : window.PluginValues;

    /** The text's format: a text of a newer one is refused ('newer'). */
    var FORMAT = 1;
    /** How many presets there can be. */
    var MAX_PRESETS = 10;
    /** The longest name, in characters. */
    var NAME_MAX = 40;
    /** The URL characters the presets may cost between them (sizeOf). */
    var ROOM = 80000;
    /** The longest id of the app's presets (app-presets.js). */
    var ID_MAX = 24;
    /** What a preset costs the URL beside its name and values: its other fields, at their longest. */
    var FIELDS_COST = 150;
    /** The longest text read, in characters: a text longer than any preset is no preset. */
    var TEXT_MAX = 100000;
    /** The longest value, in characters (the graphs' item, graphStyles, holds up to about 15,000). */
    var VALUE_MAX = 16000;
    /** What the text's first line starts with. */
    var HEADER = 'WarnWeather preset';

    var KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
    var ID_RE = new RegExp('^[a-z][a-z0-9-]{0,' + (ID_MAX - 1) + '}$');
    var WATCH_RE = /^[a-z][a-z0-9]{0,15}$/;
    var VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
    var BUILD_RE = /^[a-z]{1,12}$/;

    /**
     * @param {*} o A value.
     * @returns {boolean} Whether it is a plain object (not an array, not null).
     */
    function isPlainObject(o) {
        return Object.prototype.toString.call(o) === '[object Object]';
    }

    /**
     * A name as a preset keeps it: its blanks and line breaks made single spaces, trimmed, at
     * most NAME_MAX characters.
     * @param {*} name A name.
     * @returns {string} The name, '' for none.
     */
    function cleanName(name) {
        return pluginValues.oneLine(name).slice(0, NAME_MAX).replace(/ +$/, '');
    }

    /**
     * The values a preset may keep: keys shaped like settings keys that aren't private
     * (private-settings.js isHidden), each with a boolean, a finite number or a string of at most
     * VALUE_MAX characters. Anything else is left out.
     * @param {*} values Values as given.
     * @returns {Object} The values kept, key -> value.
     */
    function cleanValues(values) {
        var out = {};
        if (!isPlainObject(values)) { return out; }
        Object.keys(values).forEach(function (k) {
            var v = values[k];
            if (!KEY_RE.test(k) || privateSettings.isHidden(k)) { return; }
            if (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))
                || (typeof v === 'string' && v.length <= VALUE_MAX)) {
                out[k] = v;
            }
        });
        return out;
    }

    /**
     * A preset as every side keeps it (the module's header), from whatever it was given.
     * @param {*} p A preset, or anything.
     * @returns {?{id: string, name: string, watch: string, version: string, build: string,
     *   values: Object}} The preset ('' for an id, name, watch, version or build it didn't give
     *   well), or null for one that isn't an object.
     */
    function cleanPreset(p) {
        if (!isPlainObject(p)) { return null; }
        return {
            id: typeof p.id === 'string' && ID_RE.test(p.id) ? p.id : '',
            name: cleanName(p.name),
            watch: typeof p.watch === 'string' && WATCH_RE.test(p.watch) ? p.watch : '',
            version: typeof p.version === 'string' && VERSION_RE.test(p.version) ? p.version : '',
            build: typeof p.build === 'string' && BUILD_RE.test(p.build) ? p.build : '',
            values: cleanValues(p.values)
        };
    }

    /**
     * What a preset costs the settings page's URL, at most: what its name and values cost as
     * JSON once URI-encoded, with three more for each apostrophe and five more for each '<', which
     * the page's script writes as \' and \u003c (config-ui/index.js inlineScriptLiteral, which
     * writes a quote inside a text as a bare one), and FIELDS_COST for its other fields.
     * @param {{name: string, values: Object}} preset A preset.
     * @returns {number} URL characters: what it costs of ROOM.
     */
    function sizeOf(preset) {
        var json = JSON.stringify([preset.name, preset.values]);
        return encodeURIComponent(json.split('\\"').join('"')).length + 3 * (json.split("'").length - 1)
            + 5 * (json.split('<').length - 1) + FIELDS_COST;
    }

    /**
     * @param {Array<{values: Object}>} list Presets.
     * @returns {number} What they cost the URL between them (sizeOf).
     */
    function usedRoom(list) {
        return list.reduce(function (n, p) { return n + sizeOf(p); }, 0);
    }

    /**
     * The name a new preset starts with: "Preset <n>", n one past the list's length, or the next
     * one no preset has.
     * @param {Array<{name: string}>} list The presets.
     * @returns {string}
     */
    function nextName(list) {
        var n = list.length + 1;
        var taken = function (name) { return list.some(function (p) { return p.name === name; }); };
        while (taken('Preset ' + n)) { n += 1; }
        return 'Preset ' + n;
    }

    /**
     * A name no other preset of a list has: the name, or with " 2", " 3" ... after it (shortened
     * to fit NAME_MAX).
     * @param {Array<{name: string}>} list The presets.
     * @param {string} name The name.
     * @param {number} [skip] The place of the preset being renamed, whose own name doesn't count.
     * @returns {string}
     */
    function freeName(list, name, skip) {
        var taken = function (n) {
            return list.some(function (p, i) { return i !== skip && p.name === n; });
        };
        var n = 2, out = name;
        while (taken(out)) {
            out = name.slice(0, NAME_MAX - String(n).length - 1) + ' ' + n;
            n += 1;
        }
        return out;
    }

    /**
     * Whether one more preset can join presets that number `count` and cost `used` between them
     * (usedRoom), and if not, why (roomFor).
     * @param {number} count How many presets there are.
     * @param {number} used What they cost the URL between them.
     * @param {{values: Object}} preset The one to add.
     * @returns {string} As roomFor.
     */
    function roomBeside(count, used, preset) {
        if (count >= MAX_PRESETS) { return 'full'; }
        if (used + sizeOf(preset) > ROOM) { return 'room'; }
        return '';
    }

    /**
     * Whether one more preset can join a list, and if not, why.
     * @param {Array<{values: Object}>} list The presets.
     * @param {{values: Object}} preset The one to add.
     * @returns {string} '' when it can; 'full' with MAX_PRESETS already, 'room' when its values
     *   would take the list past ROOM.
     */
    function roomFor(list, preset) {
        return roomBeside(list.length, usedRoom(list), preset);
    }

    /**
     * A list of presets as every side keeps it, from whatever it was given: each one cleaned
     * (cleanPreset), one without a name named as a new one would be (nextName), at most
     * MAX_PRESETS of them, and no more than fit ROOM, in their order. An id the list already
     * holds is the first one's: a later preset with it is the user's own.
     * @param {*} list A list, or anything.
     * @returns {Array<Object>} The presets ([] for none).
     */
    function cleanList(list) {
        var out = [], used = 0;
        if (!Array.isArray(list)) { return out; }
        list.forEach(function (p) {
            var preset = cleanPreset(p);
            if (!preset || roomBeside(out.length, used, preset)) { return; }
            if (!preset.name) { preset.name = nextName(out); }
            if (preset.id && out.some(function (q) { return q.id === preset.id; })) { preset.id = ''; }
            // What the kept presets cost between them (usedRoom(out)), counted as each joins.
            used += sizeOf(preset);
            out.push(preset);
        });
        return out;
    }

    /**
     * A preset's text (the module's header): the header line, then the preset as JSON with its
     * format, one setting a line.
     * @param {{name: string, watch: string, version: string, build: string, values: Object}} preset
     *   The preset.
     * @returns {string}
     */
    function toText(preset) {
        var head = HEADER + ', format ' + FORMAT
            + (preset.version ? ', v' + preset.version + (preset.build ? ' ' + preset.build : '') : '')
            + (preset.watch ? ', watch ' + preset.watch : '');
        var body = { format: FORMAT, name: preset.name, watch: preset.watch, version: preset.version,
            build: preset.build, values: preset.values };
        return head + '\n' + JSON.stringify(body, null, 1) + '\n';
    }

    /**
     * Read a preset from a text (toText's, or its JSON alone), as untrusted: the user's own,
     * whatever id the text gives it.
     * @param {*} text The text.
     * @returns {{preset: ?Object, error: string}} The preset (cleanPreset: its name '' when the
     *   text gives none, its id ''), and '', or null and why: 'empty' for no text, 'unreadable'
     *   for a text that holds no preset this app can read, 'newer' for a preset of a newer format.
     */
    function fromText(text) {
        var src = typeof text === 'string' ? text : '';
        var from, to, body, format, preset;
        if (!/\S/.test(src)) { return { preset: null, error: 'empty' }; }
        if (src.length > TEXT_MAX) { return { preset: null, error: 'unreadable' }; }
        from = src.indexOf('{');
        to = src.lastIndexOf('}');
        if (from < 0 || to < from) { return { preset: null, error: 'unreadable' }; }
        body = parseJson(src.slice(from, to + 1));
        if (!isPlainObject(body)) { return { preset: null, error: 'unreadable' }; }
        format = body.format;
        if (typeof format !== 'number' || format < 1 || Math.floor(format) !== format) {
            return { preset: null, error: 'unreadable' };
        }
        if (format > FORMAT) { return { preset: null, error: 'newer' }; }
        if (!isPlainObject(body.values)) { return { preset: null, error: 'unreadable' }; }
        preset = cleanPreset(body);
        preset.id = '';
        return { preset: preset, error: '' };
    }

    /**
     * JSON.parse that answers undefined where it would throw; a second try reads typographic
     * double quotes (a phone's keyboard or chat app may have curled them) as plain ones.
     * @param {string} s JSON text.
     * @returns {*} The value, or undefined.
     */
    function parseJson(s) {
        try {
            return JSON.parse(s);
        } catch (e) {
            try {
                return JSON.parse(s.replace(/[\u201c\u201d\u201e\u201f\u2033]/g, '"'));
            } catch (e2) {
                return undefined;
            }
        }
    }

    var api = {
        FORMAT: FORMAT,
        MAX_PRESETS: MAX_PRESETS,
        NAME_MAX: NAME_MAX,
        ROOM: ROOM,
        ID_MAX: ID_MAX,
        TEXT_MAX: TEXT_MAX,
        VALUE_MAX: VALUE_MAX,
        cleanName: cleanName,
        cleanValues: cleanValues,
        cleanPreset: cleanPreset,
        cleanList: cleanList,
        sizeOf: sizeOf,
        usedRoom: usedRoom,
        nextName: nextName,
        freeName: freeName,
        roomFor: roomFor,
        toText: toText,
        fromText: fromText
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresets = api;
    }
})();
