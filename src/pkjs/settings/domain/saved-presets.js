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
// THE TEXT is a header line for people (and Claude) to read, then the preset packed (lib/text-pack.js:
// its JSON, the same codec the list rides the URL in, written in letters and digits alone, toLetters,
// which chat apps pass on as they are), one paste with its header:
//
//   WarnWeather preset, format 2, v3.6.1 dev, watch emery
//   aakub5seztpojwwc5bchizcyitomfwwkir2ejlwkylunbsxez3smfygqiblebeg...
//
// Reading takes the packed part: the letters after the header line, wherever a paste broke them or
// put blanks among them (fromText). A text whose format is newer than FORMAT is refused, so a later
// app can change the shape; one garbled or cut reads as no preset ('unreadable'), never as a throw.
// Format 1, the dev builds' text, was the JSON itself, one setting a line, and still reads: the
// owner has such texts, and app-presets.js holds the app's presets so. The text leaves out the id:
// a preset read from a text is the user's own, and only the app's own list gives one an id. A text
// or a stored list from before presets held the graphs as JSON reads the same: their text becomes
// the object it is (cleanValues).
//
// RESTORE puts back the app's presets (app-presets.js) a list lacks, by id (missing, restore): one
// the user renamed is still there. The page gets them from the phone, beside the list (pageText).
//
// UNTRUSTED. A text comes from anywhere, and so, as far as this module knows, does a stored list:
// cleanPreset keeps an id, a name, a watch, a version, a build and values of the plain kinds
// settings take, of keys shaped like settings keys, and never a private setting (private-settings.js:
// the API keys, the location, the user's own words, another app's data). Whether a key is one a
// preset may hold, and whether its value is one that setting takes, is the page's to say (it
// has the schema): saved-presets-look.js lookKeys and fits.
//
// SIZE. The page gets the presets in its data: URL, whose every character counts against Android's
// 2 MiB cap: the list and every one of the app's presets, packed together into one text
// (pageText: lib/text-pack.js, whose every character costs the URL one). So there are at most
// MAX_PRESETS presets, and the text the phone hands over holds them and the app's presets in ROOM
// characters at most (cleanList cuts a list that doesn't fit). The page counts a list as the phone
// would hand it next time before it adds a preset or restores the app's, and leaves SPARE of ROOM
// free (fits; roomFor, restore): a rename or a Delete changes how the presets after it pack, and the
// app's presets may grow in a later version, and none of it may take a list past ROOM, where the
// phone would cut it. A rename that would is refused (the page's). test/settings/adapter/
// settings-url-budget.test.js counts the heaviest case: MAX_PRESETS presets as little as the codec
// can pack them, filling ROOM beside every one of the app's. The phone stores the list packed too
// (packList), and so does a Save hand it back: as JSON its every '"' would cost the URL three
// characters.
//
// Pure. ES5; dual context: the settings page loads it too (window.SavedPresets).
(function () {
    var node = typeof require !== 'undefined';
    var privateSettings = node ? require('./private-settings.js') : window.PrivateSettings;
    // A text on one line (plugin-values.js oneLine): a name's blanks and line breaks.
    var pluginValues = node ? require('../../status-bars/domain/plugin-values.js') : window.PluginValues;
    // The packer the list and a preset's text travel in (SIZE, THE TEXT).
    var textPack = node ? require('../../lib/text-pack.js') : window.TextPack;

    /**
     * The text's format: a text of a newer one is refused ('newer'). 2 since the text is packed
     * (3.7.0, the release presets are new in): format 1, the dev builds' JSON (the graphs as an
     * object or, older, a string), still reads.
     */
    var FORMAT = 2;
    /** How many presets there can be. */
    var MAX_PRESETS = 100;
    /** The longest name, in characters. */
    var NAME_MAX = 40;
    /**
     * The characters the text the phone hands the page may take (pageText: the list and the app's
     * presets, packed, each character one of the URL's): the share of the URL the presets had before
     * they were packed (80,000 for the list, about 16,000 for the app's five at their heaviest), so the
     * page's other parts keep theirs (test/settings/adapter/settings-url-budget.test.js).
     */
    var ROOM = 96000;
    /**
     * What New preset, Import and Restore leave free of ROOM (fits): about what the app's presets
     * pack to now, twice over.
     */
    var SPARE = 4000;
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
    /**
     * The longest JSON text a packed list unpacks to: MAX_PRESETS presets, each as long as the
     * longest text a preset is read from, and the app's beside them. A packed text that says it
     * holds more is no list (lib/text-pack.js unpack writes none of it).
     */
    var LIST_TEXT_MAX = (MAX_PRESETS + 10) * TEXT_MAX;
    /**
     * What one more preset may add to a packed list beyond what it packs to alone (roomBeside): the
     * few bits where the two meet.
     */
    var SEAM = 256;
    /** What the text's first line starts with. */
    var HEADER = 'WarnWeather preset';
    /** A text's header line as toText writes it, and its format. */
    var HEADER_RE = /WarnWeather preset, format (\d+)(?:, v\d{1,3}\.\d{1,3}\.\d{1,3}(?: [a-z]{1,12})?)?(?:, watch [a-z][a-z0-9]{0,15})?/;
    /** A character a preset's packed part never holds (lib/text-pack.js toLetters), blanks aside. */
    var NOT_LETTER_RE = /[^A-Za-z2-7\s\u200b-\u200d\u2060]/;

    var KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
    var ID_RE = new RegExp('^[a-z][a-z0-9-]{0,' + (ID_MAX - 1) + '}$');
    var WATCH_RE = new RegExp('^[a-z][a-z0-9]{0,' + (WATCH_MAX - 1) + '}$');
    var VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
    var BUILD_RE = new RegExp('^[a-z]{1,' + BUILD_MAX + '}$');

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

    // ── The list, packed ────────────────────────────────────────────────────

    /**
     * A list as the phone stores it and a Save hands it back (SIZE): its JSON, packed.
     * @param {Array<Object>} list The presets.
     * @returns {string} The packed text (lib/text-pack.js pack).
     */
    function packList(list) {
        return textPack.pack(JSON.stringify(list));
    }

    /**
     * A list packList packed, as untrusted as what is stored or handed back: cleanList cleans it.
     * @param {string} text The packed text.
     * @returns {Array} The list as JSON reads it.
     * @throws {Error} For a text that holds no list (lib/text-pack.js unpack): a broken store or
     *   page, which the phone's reader turns into no list.
     */
    function unpackList(text) {
        var list = JSON.parse(textPack.unpack(text, LIST_TEXT_MAX));
        if (!Array.isArray(list)) { throw new Error('Not a packed list of presets'); }
        return list;
    }

    /**
     * The text of the app's presets and a list, packed together as the phone hands them to the page
     * (pageText), the app's first: a preset added at the list's end then costs about what it packs
     * to alone (roomBeside).
     * @param {Array<Object>} list The presets, each as cleanPreset keeps it.
     * @param {Array<Object>} app The app's presets.
     * @returns {string}
     */
    function packBoth(list, app) {
        return textPack.pack(JSON.stringify([app, list]));
    }

    /**
     * What a list costs the text the phone hands the page, beside the app's presets: its length as
     * the phone would hand it next time, each preset as cleanPreset keeps it.
     * @param {Array<Object>} list The presets.
     * @param {Array<Object>} app The app's presets, as the phone hands them (pageLists).
     * @returns {number} Characters, of ROOM.
     */
    function packedSize(list, app) {
        return packBoth(list.map(cleanPreset), app).length;
    }

    /**
     * Whether a list fits ROOM beside the app's presets with SPARE free (packedSize): what a list
     * may grow to with a preset added.
     * @param {Array<Object>} list The presets.
     * @param {Array<Object>} app The app's presets, as the phone hands them.
     * @returns {boolean}
     */
    function fits(list, app) {
        return packedSize(list, app) <= ROOM - SPARE;
    }

    /**
     * The longest start of a list that fits ROOM beside the app's presets, and their text: the whole
     * list nearly always, packed once.
     * @param {Array<Object>} list The presets, each as cleanPreset keeps it.
     * @param {Array<Object>} app The app's presets.
     * @returns {{list: Array<Object>, text: string}}
     */
    function fitted(list, app) {
        var text = packBoth(list, app), fit = 0, over = list.length, mid, t;
        if (text.length <= ROOM) { return { list: list, text: text }; }
        // A start of `fit` presets fits, one of `over` doesn't.
        text = packBoth([], app);
        while (over - fit > 1) {
            mid = Math.floor((fit + over) / 2);
            t = packBoth(list.slice(0, mid), app);
            if (t.length <= ROOM) {
                fit = mid;
                text = t;
            } else {
                over = mid;
            }
        }
        return { list: list.slice(0, fit), text: text };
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
     * Whether one more preset can join a list, and if not, why: the list as the phone would hand it
     * next time, beside the app's presets, packed (fits).
     * @param {Array<Object>} list The presets.
     * @param {Object} preset The one to add, at the list's end.
     * @param {Array<Object>} app The app's presets, as the phone hands them (pageLists).
     * @returns {string} '' when it can; 'full' with MAX_PRESETS already, 'room' when the list with it
     *   wouldn't fit (fits: ROOM, SPARE free).
     */
    function roomFor(list, preset, app) {
        if (list.length >= MAX_PRESETS) { return 'full'; }
        return fits(list.concat([preset]), app) ? '' : 'room';
    }

    /**
     * roomFor, from what the list costs already (packedSize): a preset that packs to little enough
     * alone fits beside it with no packing of the list; one that may not is counted with it
     * (roomFor). What the page asks as its settings change (saved-presets-on.js roomNow).
     * @param {Array<Object>} list The presets.
     * @param {number} used What they cost beside the app's presets (packedSize), or more.
     * @param {Object} preset The one to add, at the list's end.
     * @param {Array<Object>} app The app's presets, as the phone hands them.
     * @returns {string} As roomFor.
     */
    function roomBeside(list, used, preset, app) {
        if (list.length >= MAX_PRESETS) { return 'full'; }
        if (used + packList([cleanPreset(preset)]).length + SEAM <= ROOM - SPARE) { return ''; }
        return roomFor(list, preset, app);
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
     * Put back each of the app's presets a list lacks, in the app's order, each after the last of
     * the app's presets before it that the list holds (at the top for the first), under a name no
     * other preset has (freeName), where `takes` takes the list with it.
     * @param {Array<Object>} list The presets.
     * @param {Array<Object>} app The app's presets, in their order.
     * @param {function(Array<Object>): boolean} takes Whether a list with one more is kept.
     * @returns {{list: Array<Object>, restored: Array<Object>}}
     */
    function putBack(list, app, takes) {
        var out = list.slice(), restored = [], at = 0;
        app.forEach(function (p) {
            var i = indexOfId(out, p.id), named, next;
            if (i !== -1) {
                at = i + 1;
                return;
            }
            named = Object.assign({}, p, { name: freeName(out, p.name) });
            next = out.slice(0, at).concat([named], out.slice(at));
            if (!takes(next)) { return; }
            out = next;
            at += 1;
            restored.push(named);
        });
        return { list: out, restored: restored };
    }

    /**
     * Restore: put back each of the app's presets a list lacks (missing), in the app's order,
     * each after the last of the app's presets before it that the list holds (at the top for the
     * first), under a name no other preset has (freeName), while one more fits: MAX_PRESETS, and
     * ROOM beside the app's presets as the phone hands them (fits; all at once where they fit, so
     * the list is packed once). A preset the list holds stays as it is; one that found no room stays
     * missing (missing of the list after).
     * @param {Array<Object>} list The presets.
     * @param {Array<Object>} app The app's presets, in their order, as the list puts them back.
     * @param {Array<Object>} beside The app's presets as the phone hands them, which count towards
     *   ROOM (pageLists).
     * @returns {{list: Array<Object>, restored: Array<Object>}} The list after (a new array), and
     *   the presets put back.
     */
    function restore(list, app, beside) {
        var all = putBack(list, app, function () { return true; });
        if (all.list.length <= MAX_PRESETS && fits(all.list, beside)) { return all; }
        return putBack(list, app, function (next) { return next.length <= MAX_PRESETS && fits(next, beside); });
    }

    /**
     * A list of presets as every side keeps it, from whatever it was given: each one cleaned
     * (cleanPreset), one without a name named as a new one would be (nextName), at most
     * MAX_PRESETS of them, in their order. An id the list already holds is the first one's: a later
     * preset with it is the user's own.
     * @param {*} list A list, or anything.
     * @returns {Array<Object>} The presets ([] for none).
     */
    function cleaned(list) {
        var out = [];
        if (!Array.isArray(list)) { return out; }
        list.forEach(function (p) {
            var preset = cleanPreset(p);
            if (!preset || out.length >= MAX_PRESETS) { return; }
            if (!preset.name) { preset.name = nextName(out); }
            if (preset.id && out.some(function (q) { return q.id === preset.id; })) { preset.id = ''; }
            out.push(preset);
        });
        return out;
    }

    /**
     * A list of presets as every side keeps it, from whatever it was given (cleaned), and no more
     * of them than fit ROOM beside the app's presets (fitted): the longest start of it that does.
     * @param {*} list A list, or anything.
     * @param {Array<Object>} app The app's presets, as the phone hands them beside it.
     * @returns {Array<Object>} The presets ([] for none).
     */
    function cleanList(list, app) {
        return fitted(cleaned(list), app).list;
    }

    /**
     * What the phone hands the page as its presets (userData.presets): the app's presets and a list
     * as cleanList keeps it, packed together (packBoth), ROOM characters at most.
     * @param {*} list The list, as untrusted as a stored one.
     * @param {Array<Object>} app The app's presets.
     * @returns {string}
     */
    function pageText(list, app) {
        return fitted(cleaned(list), app).text;
    }

    /**
     * What the page reads of pageText's text: the list it opens on and the app's presets beside it.
     * The phone made the text, so the page trusts it (docs/adr/0005).
     * @param {string} text pageText's.
     * @returns {{list: Array<Object>, app: Array<Object>}}
     * @throws {Error} For a text pageText didn't write: a bug.
     */
    function pageLists(text) {
        var both = JSON.parse(textPack.unpack(text, LIST_TEXT_MAX));
        return { list: both[1], app: both[0] };
    }

    // ── The text ────────────────────────────────────────────────────────────

    /**
     * A preset's text (the module's header): the header line, then the preset with its format,
     * packed, in letters (lib/text-pack.js toLetters).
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
        return head + '\n' + textPack.toLetters(textPack.pack(JSON.stringify(body))) + '\n';
    }

    /**
     * The preset a packed text holds (toText's): its letters, from the line after its header to the
     * first line that holds anything else (a paste may break them, or put blanks among them), or
     * with no header the lines after the last one that holds anything else; less the last lines
     * where they won't read without them (a word or two of the sender's own); unpacked, as JSON
     * reads it.
     * @param {string} src The text.
     * @returns {*} The JSON's value, or undefined for letters that hold none (garbled, cut).
     */
    function packedBody(src) {
        var head = HEADER_RE.exec(src), lines, from = 0, to, i;
        lines = (head ? src.slice(head.index + head[0].length) : src).split(/\r\n|\r|\n|\u2028|\u2029/);
        to = lines.length;
        for (i = 0; i < lines.length; i++) {
            if (!NOT_LETTER_RE.test(lines[i])) { continue; }
            if (head) {
                to = i;
                break;
            }
            from = i + 1;
        }
        for (; to > from; to--) {
            try {
                return JSON.parse(textPack.unpack(textPack.fromLetters(lines.slice(from, to).join('')), TEXT_MAX));
            } catch (e) {
                // A text from anywhere: letters that don't read hold no preset (fromText's 'unreadable').
            }
        }
        return undefined;
    }

    /**
     * Read a preset from a text (toText's, or format 1's, the dev builds' JSON, or the JSON alone),
     * as untrusted: the user's own, whatever id the text gives it.
     * @param {*} text The text.
     * @returns {{preset: ?Object, error: string}} The preset (cleanPreset: its name '' when the
     *   text gives none, its id ''), and '', or null and why: 'empty' for no text, 'unreadable'
     *   for a text that holds no preset this app can read, 'newer' for a preset of a newer format.
     */
    function fromText(text) {
        var src = typeof text === 'string' ? text : '';
        var head, from, to, body, format, preset;
        if (!/\S/.test(src)) { return { preset: null, error: 'empty' }; }
        if (src.length > TEXT_MAX) { return { preset: null, error: 'unreadable' }; }
        head = /WarnWeather preset, format (\d+)/.exec(src);
        if (head && Number(head[1]) > FORMAT) { return { preset: null, error: 'newer' }; }
        from = src.indexOf('{');
        to = src.lastIndexOf('}');
        if ((head && Number(head[1]) >= 2) || from === -1) {
            body = packedBody(src);
        } else {
            // Format 1: the JSON itself; or, with no header to say which, letters that came with a
            // message holding braces.
            body = to < from ? undefined : parseJson(src.slice(from, to + 1));
            if (!isPlainObject(body) && !head) { body = packedBody(src); }
        }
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
        SPARE: SPARE,
        ID_MAX: ID_MAX,
        WATCH_MAX: WATCH_MAX,
        BUILD_MAX: BUILD_MAX,
        TEXT_MAX: TEXT_MAX,
        VALUE_MAX: VALUE_MAX,
        LIST_TEXT_MAX: LIST_TEXT_MAX,
        cleanName: cleanName,
        cleanValues: cleanValues,
        settingsValues: settingsValues,
        cleanPreset: cleanPreset,
        cleanList: cleanList,
        packList: packList,
        unpackList: unpackList,
        pageText: pageText,
        pageLists: pageLists,
        packedSize: packedSize,
        fits: fits,
        nextName: nextName,
        freeName: freeName,
        roomFor: roomFor,
        roomBeside: roomBeside,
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
