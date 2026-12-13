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
// settings page holds them (colors as '#RRGGBB'), but for a setting that holds the JSON text of
// an object or a list (graphStyles, the graphs), which a preset holds as that object or list
// (cleanValues): its JSON then pays for each quote once, not again as an escape in a text, and its
// text reads as the JSON it is. settingsValues gives the texts back, as Apply sets them. values
// holds only the settings that were off their default: one left out goes back to its default when
// the preset is applied (and each graph holds only its own values off their default:
// page/settings/saved-presets-look.js).
//
// THE TEXT is a header line, then the preset as JSON, one setting a line:
//
//   WarnWeather preset, format 1, v3.6.0 dev, watch emery
//   {"format": 1, "name": "Rain focus", "watch": "emery", ..., "values": {"theme": "light", ...}}
//
// The header is for people (and Claude) to read; reading takes the JSON. A text whose format is
// newer than FORMAT is refused, so a later app can change the shape. The text leaves out the id:
// a preset read from a text is the user's own, and only the app's own list gives one an id. A text
// or a stored list from before presets held the graphs as JSON reads the same: their text
// becomes the object it is (cleanValues).
//
// RESTORE puts back the app's presets (app-presets.js) a list lacks, by id (missing, restore): one
// the user renamed is still there. The page gets them from the phone (userData.appPresets).
//
// UNTRUSTED. A text comes from anywhere, and so, as far as this module knows, does a stored list:
// cleanPreset keeps an id, a name, a watch, a version, a build and values of the plain kinds
// settings take, of keys shaped like settings keys, and never a private setting (private-settings.js:
// the API keys, the location, the user's own words, another app's data). Whether a key is one a
// preset may hold, and whether its value is one that setting takes, is the page's to say (it
// has the schema): saved-presets-look.js lookKeys and fits.
//
// SIZE. The page gets the presets in its data: URL (userData.presets, and every one of the app's
// presets, userData.appPresets), whose every character counts against Android's 2 MiB cap
// (test/settings/adapter/settings-url-budget.test.js counts the heaviest case: MAX_PRESETS presets
// filling ROOM, beside every one of the app's presets). So there are at most MAX_PRESETS presets, and
// between them they cost the URL ROOM characters at most: sizeOf counts what the page's script
// really writes for a preset's values (lib/script-literal.js inlineScriptLiteral, which
// writes a key bare and a text in single quotes, so a '"' costs three characters and a "'" one),
// URI-encoded, and its other fields at their longest.
//
// Pure. ES5; dual context: the settings page loads it too (window.SavedPresets).
(function () {
    var node = typeof require !== 'undefined';
    var privateSettings = node ? require('./private-settings.js') : window.PrivateSettings;
    // A text on one line (plugin-values.js oneLine): a name's blanks and line breaks.
    var pluginValues = node ? require('../../status-bars/domain/plugin-values.js') : window.PluginValues;
    // How the page's script writes userData (inlineScriptLiteral): what a preset costs its URL.
    var scriptLiteral = node ? require('../../lib/script-literal.js') : window.ScriptLiteral;

    /**
     * The text's format: a text of a newer one is refused ('newer'). Still 1: presets are new in
     * 3.7.0, so no released app reads a text, and the dev builds' texts (the graphs as a string) still read.
     */
    var FORMAT = 1;
    /** How many presets there can be. */
    var MAX_PRESETS = 10;
    /** The longest name, in characters. */
    var NAME_MAX = 40;
    /** The URL characters the presets may cost between them (sizeOf). */
    var ROOM = 80000;
    /** The longest id of the app's presets (app-presets.js). */
    var ID_MAX = 24;
    /** The longest watch name ('emery'). */
    var WATCH_MAX = 16;
    /** The longest build profile ('release'). */
    var BUILD_MAX = 12;
    /** The longest text read, in characters: a text longer than any preset is no preset. */
    var TEXT_MAX = 100000;
    /**
     * The longest value, in characters: a text's, or the JSON text of an object or a list (the
     * graphs' item, graphStyles, holds up to about 15,000 with every graph's every value).
     */
    var VALUE_MAX = 16000;
    /** What the text's first line starts with. */
    var HEADER = 'WarnWeather preset';

    var KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
    var ID_RE = new RegExp('^[a-z][a-z0-9-]{0,' + (ID_MAX - 1) + '}$');
    var WATCH_RE = new RegExp('^[a-z][a-z0-9]{0,' + (WATCH_MAX - 1) + '}$');
    var VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
    var BUILD_RE = new RegExp('^[a-z]{1,' + BUILD_MAX + '}$');

    /**
     * @param {string} c A character. @param {number} n How many.
     * @returns {string} c, n times (ES5 has no String.prototype.repeat).
     */
    function repeat(c, n) {
        return new Array(n + 1).join(c);
    }

    /**
     * What a value costs the settings page's URL in userData: the literal the page's script
     * writes for it (lib/script-literal.js inlineScriptLiteral), URI-encoded.
     * @param {*} value A value JSON can write.
     * @returns {number} URL characters.
     */
    function urlCost(value) {
        return encodeURIComponent(scriptLiteral.inlineScriptLiteral(value)).length;
    }

    /**
     * What a preset costs the URL beside its values: its other fields at their longest (a name of
     * NAME_MAX characters that cost the URL the most a character can, nine), so a rename, or the
     * id Restore gives one back, never takes a list past ROOM; and the comma before the next one.
     */
    var FIELDS_COST = urlCost({ id: 'a' + repeat('-', ID_MAX - 1), name: repeat('\u20ac', NAME_MAX),
        watch: repeat('a', WATCH_MAX), version: '999.999.999', build: repeat('a', BUILD_MAX), values: {} })
        - urlCost({}) + encodeURIComponent(',').length;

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
     * @param {*} v A value.
     * @returns {?string} Its JSON text, or null where JSON can't write it (a cycle, a nesting too
     *   deep for the engine).
     */
    function jsonText(v) {
        try {
            return JSON.stringify(v);
        } catch (e) {
            return null;
        }
    }

    /**
     * A setting's value as a preset holds it (the module's header): the JSON text of an object or a
     * list as that object or list, where the text is the one JSON.stringify writes for it (so
     * settingsValues gives the same text back); any other value as it is.
     * @param {string} v A setting's value.
     * @returns {*} The value as a preset holds it.
     */
    function heldValue(v) {
        var parsed;
        if (v.charAt(0) !== '{' && v.charAt(0) !== '[') { return v; }
        try {
            parsed = JSON.parse(v);
        } catch (e) {
            return v;
        }
        return jsonText(parsed) === v ? parsed : v;
    }

    /**
     * The values a preset may keep: keys shaped like settings keys that aren't private
     * (private-settings.js isHidden), each with a boolean, a finite number, a string of at most
     * VALUE_MAX characters (heldValue: the JSON text of an object or a list as that object or
     * list), or an object or a list whose JSON text is at most VALUE_MAX characters (as plain
     * data, read anew from that text). Anything else is left out.
     * @param {*} values Values as given: as the settings hold them, or as a preset does.
     * @returns {Object} The values kept, key -> value.
     */
    function cleanValues(values) {
        var out = {};
        if (!isPlainObject(values)) { return out; }
        Object.keys(values).forEach(function (k) {
            var v = values[k], text;
            if (!KEY_RE.test(k) || privateSettings.isHidden(k)) { return; }
            if (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) {
                out[k] = v;
            } else if (typeof v === 'string') {
                if (v.length <= VALUE_MAX) { out[k] = heldValue(v); }
            } else if (isPlainObject(v) || Array.isArray(v)) {
                text = jsonText(v);
                if (text !== null && text.length <= VALUE_MAX) { out[k] = JSON.parse(text); }
            }
        });
        return out;
    }

    /**
     * A preset's values as the settings hold them: each object or list it holds as its JSON text
     * (cleanValues' way back), every other value as it is.
     * @param {Object} values A preset's values (cleanValues).
     * @returns {Object} A copy, key -> value.
     */
    function settingsValues(values) {
        var out = {};
        Object.keys(values || {}).forEach(function (k) {
            var v = values[k];
            out[k] = v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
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
     * What a preset costs the settings page's URL in userData.presets: what the page's script
     * writes for its values (urlCost), and FIELDS_COST for its other fields at their longest. For a
     * preset whose other fields are at their longest, that is what the page pays for it, to the
     * character, with the comma after it.
     * @param {{values: Object}} preset A preset.
     * @returns {number} URL characters: what it costs of ROOM.
     */
    function sizeOf(preset) {
        return urlCost(preset.values) + FIELDS_COST;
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
     * @param {Array<{id: string}>} list Presets.
     * @param {string} id An id.
     * @returns {number} The place of the preset with that id, -1 for none.
     */
    function indexOfId(list, id) {
        return list.findIndex(function (p) { return p.id === id; });
    }

    /**
     * The app's presets a list lacks (the module's header, RESTORE): those whose id no preset of
     * the list has, whatever its name.
     * @param {Array<{id: string}>} list The presets.
     * @param {Array<Object>} app The app's presets, in their order.
     * @returns {Array<Object>} Those of app the list lacks, in their order; [] when none is missing.
     */
    function missing(list, app) {
        return app.filter(function (p) { return indexOfId(list, p.id) === -1; });
    }

    /**
     * Restore: put back each of the app's presets a list lacks (missing), in the app's order,
     * each after the last of the app's presets before it that the list holds (at the top for the
     * first), under a name no other preset has (freeName), while one more fits (roomFor:
     * MAX_PRESETS and ROOM). A preset the list holds stays as it is; one that found no room stays
     * missing (missing of the list after).
     * @param {Array<Object>} list The presets.
     * @param {Array<Object>} app The app's presets, in their order.
     * @returns {{list: Array<Object>, restored: Array<Object>}} The list after (a new array), and
     *   the presets put back.
     */
    function restore(list, app) {
        var out = list.slice(), restored = [], at = 0;
        app.forEach(function (p) {
            var i = indexOfId(out, p.id), named;
            if (i !== -1) {
                at = i + 1;
                return;
            }
            named = Object.assign({}, p, { name: freeName(out, p.name) });
            if (roomFor(out, named)) { return; }
            out.splice(at, 0, named);
            at += 1;
            restored.push(named);
        });
        return { list: out, restored: restored };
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
        settingsValues: settingsValues,
        cleanPreset: cleanPreset,
        cleanList: cleanList,
        sizeOf: sizeOf,
        usedRoom: usedRoom,
        nextName: nextName,
        freeName: freeName,
        roomBeside: roomBeside,
        roomFor: roomFor,
        missing: missing,
        restore: restore,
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
