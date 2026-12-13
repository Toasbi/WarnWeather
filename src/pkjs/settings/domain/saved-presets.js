// src/pkjs/settings/domain/saved-presets.js
//
// Presets (CONTEXT.md, Saved preset): named snapshots of how the watch looks, which the settings
// page saves, applies, copies as text and adds from text (page/settings/saved-presets-look.js says which
// settings a preset holds). This is the shape every side keeps them in, and the text they travel as.
//
// A PRESET is {id, name, watch, version, build, values}: which of the app's presets it is, or is a
// copy of (app-presets.js: an id that never changes, even when the preset is renamed, the same for
// the same idea on every watch; Add to My presets keeps it in the copy, with the watch, so Discover
// presets on that watch knows the list holds it; '' for the user's own),
// the name the user gave it, the watch it was saved on ('emery'), the app's version and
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
// Reading takes the packed part: the letters after the header line, or with none the longest run of
// lines of them, wherever a paste broke them or put blanks among them, less a few lines of the
// sender's own words at either end (fromText). A text whose format is newer than FORMAT is refused,
// so a later app can change the shape; one garbled or cut reads as no preset ('unreadable'), never
// as a throw. Format 1, the dev builds' text, was the JSON itself, one setting a line, and still
// reads: the owner has such texts, and app-presets.js holds the owner's presets so. The text leaves
// out the id: a preset read from a text is the user's own, and only the app's presets give one an
// id. A text or a stored list from before presets held the graphs as JSON reads the same: their
// text becomes the object it is (cleanValues).
//
// THE APP'S PRESETS (app-presets.js) ride apart from the list, packed as a list too (packList), those
// of the watch the page is for: the page's Discover presets shows them, and its Add to My presets
// adds a copy of one to the list.
//
// UNTRUSTED. A text comes from anywhere, and so, as far as this module knows, does a stored list:
// cleanPreset keeps an id, a name, a watch, a version, a build and values of the plain kinds
// settings take, of keys shaped like settings keys, and never a private setting (private-settings.js:
// the API keys, the location, the user's own words, another app's data). Whether a key is one a
// preset may hold, and whether its value is one that setting takes, is the page's to say (it
// has the schema): saved-presets-look.js lookKeys and fits.
//
// SIZE. The page gets the presets in its data: URL, whose every character counts against Android's
// 2 MiB cap: the list, packed (listText: lib/text-pack.js, whose every character costs the URL one),
// and apart from it the app's presets of the watch, packed too. Each has a budget of its own: the
// list's text takes ROOM characters at most (cleanList cuts a list that doesn't fit), and a watch's
// app's presets APP_ROOM (test/settings/domain/app-presets.test.js holds every watch's within it).
// The list is one for every watch, and so is its budget: a list that fits on one watch fits on every
// other, whatever app's presets each has. There are at most MAX_PRESETS presets in the list. The
// page counts a list as the phone would hand it next time before it adds a preset (New preset,
// Import, Add to My presets) or renames one, and leaves SPARE of ROOM free (fits; roomFor, editFits):
// a Delete, which nothing refuses, changes how the presets after it pack, and may take the list's
// text a little longer, but never past ROOM, where the phone would cut it. A rename that would take
// the list past what an addition may fill is refused (the page's), unless its text gets no longer.
// test/settings/adapter/settings-url-budget.test.js counts the heaviest case: MAX_PRESETS presets
// as little as the codec can pack them, filling ROOM, and the app's presets at APP_ROOM. The phone
// stores the list packed too (listText), and so does a Save hand it back (packList): as JSON its
// every '"' would cost the URL three characters. The phone hands the page the stored text as it is,
// and stores the one a Save hands back as it is, where it holds a list as clean as listText makes it
// (keptText): read again, never packed again.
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
     * The characters the list's text may take (listText: packed, each character one of the URL's):
     * the share of the URL the presets had before they were packed (80,000 for the list, about 16,000
     * for the app's five at their heaviest), which the list and the app's presets shared until each
     * had a budget of its own (SIZE above), so no list a phone stored then is cut now
     * (test/settings/adapter/settings-url-budget.test.js).
     */
    var ROOM = 96000;
    /**
     * The characters a watch's app's presets may take, packed as a list (packList): every watch's
     * within it (test/settings/domain/app-presets.test.js), so the page's URL holds them beside a list
     * at ROOM.
     */
    var APP_ROOM = 4000;
    /**
     * What New preset, Import, Add to My presets and a rename leave free of ROOM (fits, editFits):
     * room for a Delete, which may take the list's text longer, since the presets after the deleted
     * one pack anew without it. A Delete of one preset took lists like users' 30 characters longer
     * at most (each Delete of 100 presets of the app's looks, in four orders), so 1,000 leaves it
     * thirty times that.
     */
    var SPARE = 1000;
    /** The longest id of the app's presets (app-presets.js). */
    var ID_MAX = 24;
    /** The longest watch name ('emery'). */
    var WATCH_MAX = 16;
    /** The longest build profile ('release'). */
    var BUILD_MAX = 12;
    /** The longest text read, in characters: a text longer than any preset is no preset. */
    var TEXT_MAX = 100000;
    /**
     * The most lines a paste's letters are read without at either end (packedBody): a word or two
     * of the sender's own, each tried, so a long paste costs a few tries at most.
     */
    var TRIM_LINES = 4;
    /**
     * The longest value, in characters: a text's, or the JSON text of an object or a list (the
     * graphs' item, graphStyles, holds up to about 15,000 with every graph's every value).
     */
    var VALUE_MAX = 16000;
    /**
     * The longest JSON text a packed list unpacks to: MAX_PRESETS presets, each as long as the
     * longest text a preset is read from, and ten more (a watch's app's presets unpack within it
     * too). A packed text that says it holds more is no list (lib/text-pack.js unpack writes none of
     * it).
     */
    var LIST_TEXT_MAX = (MAX_PRESETS + 10) * TEXT_MAX;
    /**
     * What one more preset may add to a packed list beyond what it packs to alone (roomBeside): the
     * few bits where the two meet.
     */
    var SEAM = 256;
    /** What the text's first line starts with. */
    var HEADER = 'WarnWeather preset';
    /**
     * A watch, a version and a build profile, as a preset holds them (cleanPreset) and its text's
     * header line names them.
     */
    var WATCH_PART = '[a-z][a-z0-9]{0,' + (WATCH_MAX - 1) + '}';
    var VERSION_PART = '\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}';
    var BUILD_PART = '[a-z]{1,' + BUILD_MAX + '}';
    /** A text's header line as toText writes it: its format, and the watch it names. */
    var HEADER_RE = new RegExp(HEADER + ', format (\\d+)(?:, v' + VERSION_PART + '(?: ' + BUILD_PART + ')?)?(?:, watch ('
        + WATCH_PART + '))?');

    var KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
    var ID_RE = new RegExp('^[a-z][a-z0-9-]{0,' + (ID_MAX - 1) + '}$');
    var WATCH_RE = new RegExp('^' + WATCH_PART + '$');
    var VERSION_RE = new RegExp('^' + VERSION_PART + '$');
    var BUILD_RE = new RegExp('^' + BUILD_PART + '$');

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
     * A list as a Save hands it back and the phone hands the app's presets to the page (SIZE): its
     * JSON, packed.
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
     * What a list costs: the length of its text as the phone would hand it next time (listText), each
     * preset as cleanPreset keeps it.
     * @param {Array<Object>} list The presets.
     * @returns {number} Characters, of ROOM.
     */
    function packedSize(list) {
        return packList(list.map(cleanPreset)).length;
    }

    /**
     * Whether a list that costs so much fits ROOM with SPARE free: what a list may grow to with a
     * preset added.
     * @param {number} size What the list costs (packedSize).
     * @returns {boolean}
     */
    function sizeFits(size) {
        return size <= ROOM - SPARE;
    }

    /**
     * Whether a list fits ROOM with SPARE free (sizeFits of its packedSize): what a list may grow to
     * with a preset added.
     * @param {Array<Object>} list The presets.
     * @returns {boolean}
     */
    function fits(list) {
        return sizeFits(packedSize(list));
    }

    /**
     * Whether a list edited in place (a preset renamed) may be kept: it fits as a list with a preset
     * added does (sizeFits: ROOM, SPARE free), or its text is no longer than before the edit.
     * @param {number} size What the list costs after the edit (packedSize).
     * @param {number} before What it cost before.
     * @returns {boolean}
     */
    function editFits(size, before) {
        return sizeFits(size) || size <= before;
    }

    /**
     * The longest start of a list that fits ROOM, and its text: the whole list nearly always, packed
     * once.
     * @param {Array<Object>} list The presets, each as cleanPreset keeps it.
     * @returns {{list: Array<Object>, text: string}}
     */
    function fitted(list) {
        var text = packList(list), fit = 0, over = list.length, mid, t;
        if (text.length <= ROOM) { return { list: list, text: text }; }
        // A start of `fit` presets fits, one of `over` doesn't.
        text = packList([]);
        while (over - fit > 1) {
            mid = Math.floor((fit + over) / 2);
            t = packList(list.slice(0, mid));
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
     * A list with one more preset at its end, whether it can have it, and if not, why (roomFor), and
     * what it costs, counted for the answer (packedSize): what the page stores and keeps the count of.
     * @param {Array<Object>} list The presets.
     * @param {Object} preset The one to add, at the list's end.
     * @returns {{why: string, list: Array<Object>, size: number}} roomFor's answer, the list with the
     *   preset, and what that costs (0 with MAX_PRESETS already: not counted).
     */
    function withPreset(list, preset) {
        var next = list.concat([preset]), size;
        if (list.length >= MAX_PRESETS) { return { why: 'full', list: next, size: 0 }; }
        size = packedSize(next);
        return { why: sizeFits(size) ? '' : 'room', list: next, size: size };
    }

    /**
     * Whether one more preset can join a list, and if not, why: the list as the phone would hand it
     * next time, packed (withPreset).
     * @param {Array<Object>} list The presets.
     * @param {Object} preset The one to add, at the list's end.
     * @returns {string} '' when it can; 'full' with MAX_PRESETS already, 'room' when the list with it
     *   wouldn't fit (sizeFits: ROOM, SPARE free).
     */
    function roomFor(list, preset) {
        return withPreset(list, preset).why;
    }

    /**
     * roomFor, from what the list costs already (packedSize): a preset that packs to little enough
     * alone fits beside it with no packing of the list; one that may not is counted with it
     * (roomFor). The preset is counted first by the most its text could pack to (lib/text-pack.js
     * packedMax), so one far from filling the room isn't packed either. What the page asks as its
     * settings change (saved-presets-page.js roomNow).
     * @param {Array<Object>} list The presets.
     * @param {number} used What they cost (packedSize), or more.
     * @param {Object} preset The one to add, at the list's end.
     * @returns {string} As roomFor.
     */
    function roomBeside(list, used, preset) {
        var json;
        if (list.length >= MAX_PRESETS) { return 'full'; }
        json = JSON.stringify([cleanPreset(preset)]);
        if (used + textPack.packedMax(json.length) + SEAM <= ROOM - SPARE
            || used + textPack.pack(json).length + SEAM <= ROOM - SPARE) { return ''; }
        return roomFor(list, preset);
    }

    /**
     * Whether a list holds a copy of one of the app's presets: one with its id, saved on the same
     * watch (Add to My presets keeps both). The same idea has the same id on every watch
     * (app-presets.js), so a copy saved on another watch holds that watch's preset, not this one. A
     * preset with no id is the user's own, and no list holds a copy of it.
     * @param {Array<{id: string, watch: string}>} list The presets.
     * @param {{id: string, watch: string}} preset The preset.
     * @returns {boolean}
     */
    function holdsCopy(list, preset) {
        return Boolean(preset.id) && list.some(function (p) {
            return p.id === preset.id && (p.watch || '') === (preset.watch || '');
        });
    }

    /**
     * A list of presets as every side keeps it, from whatever it was given: each one cleaned
     * (cleanPreset), one without a name named as a new one would be (nextName), at most
     * MAX_PRESETS of them, in their order. A preset of an id the list already holds on the same watch
     * (holdsCopy) loses it: the first one's is the copy, a later one the user's own. The same id saved
     * on another watch is a copy of that watch's app's preset, and keeps it.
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
            if (holdsCopy(out, preset)) { preset.id = ''; }
            out.push(preset);
        });
        return out;
    }

    /**
     * A list of presets as every side keeps it, from whatever it was given (cleaned), and no more
     * of them than fit ROOM (fitted): the longest start of it that does.
     * @param {*} list A list, or anything.
     * @returns {Array<Object>} The presets ([] for none).
     */
    function cleanList(list) {
        return fitted(cleaned(list)).list;
    }

    /**
     * A list's text as the phone stores it and hands it to the page (userData.presets): the list as
     * cleanList keeps it, packed (packList), ROOM characters at most.
     * @param {*} list The list, as untrusted as a stored one.
     * @returns {string}
     */
    function listText(list) {
        return fitted(cleaned(list)).text;
    }

    /**
     * listText's of the list a packed text holds, as untrusted as what is stored or handed back: the
     * text itself where it holds a list listText would keep as it is (each preset as cleanPreset keeps
     * it, named, one id a watch, within MAX_PRESETS and ROOM), so the phone reads it but never packs
     * it again; else listText's of what it holds.
     * @param {string} text A packed text (packList's, as the phone stored it or a Save handed it back).
     * @returns {string}
     * @throws {Error} For a text that holds no list (unpackList): a broken store or page, which the
     *   phone reads as no list.
     */
    function keptText(text) {
        var json = textPack.unpack(text, LIST_TEXT_MAX), list = JSON.parse(json), clean;
        if (!Array.isArray(list)) { throw new Error('Not a packed list of presets'); }
        clean = cleaned(list);
        return text.length <= ROOM && JSON.stringify(clean) === json ? text : fitted(clean).text;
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
     * The preset a packed text holds (toText's): its letters (lettersRun: a paste may break them, or
     * put blanks among them), less a few lines at either end where they won't read with them (words
     * of the sender's own, TRIM_LINES at most), unpacked, as JSON reads it.
     * @param {string} src The text.
     * @param {?Array} head Its header line (HEADER_RE's match), null for none.
     * @returns {*} The JSON's value, or undefined for letters that hold none (garbled, cut).
     */
    function packedBody(src, head) {
        var lines = (head ? src.slice(head.index + head[0].length) : src).split(/\r\n|\r|\n|\u2028|\u2029/);
        var run = lettersRun(lines, Boolean(head)), from, to;
        for (from = run.from; from < run.to && from <= run.from + TRIM_LINES; from++) {
            for (to = run.to; to > from && to >= run.to - TRIM_LINES; to--) {
                try {
                    return JSON.parse(textPack.unpack(textPack.fromLetters(lines.slice(from, to).join('')), TEXT_MAX));
                } catch (e) {
                    // A text from anywhere: letters that don't read hold no preset (fromText's 'unreadable').
                }
            }
        }
        return undefined;
    }

    /**
     * Where a text's letters are (packedBody): a run of lines that hold letters alone, blanks aside
     * (lib/text-pack.js isLetters), which plain words may be too: after a header, the one that
     * starts on the header's line; with none, the one that holds the most.
     * @param {string[]} lines The text's lines, from the header's on where it has one.
     * @param {boolean} first Whether the letters' run is the first (after a header).
     * @returns {{from: number, to: number}} Its lines' places, `to` past its last.
     */
    function lettersRun(lines, first) {
        var best = { from: 0, to: 0, size: -1 }, from = 0, size = 0, i;
        for (i = 0; i <= lines.length; i++) {
            if (i < lines.length && textPack.isLetters(lines[i])) {
                size += lines[i].length;
                continue;
            }
            if (size > best.size) { best = { from: from, to: i, size: size }; }
            if (first) { break; }
            from = i + 1;
            size = 0;
        }
        return best;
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
        head = HEADER_RE.exec(src);
        if (head && Number(head[1]) > FORMAT) { return { preset: null, error: 'newer' }; }
        from = src.indexOf('{');
        to = src.lastIndexOf('}');
        if ((head && Number(head[1]) >= 2) || from === -1) {
            body = packedBody(src, head);
        } else {
            // Format 1: the JSON itself; or, with no header to say which, letters that came with a
            // message holding braces.
            body = to < from ? undefined : parseJson(src.slice(from, to + 1));
            if (!isPlainObject(body) && !head) { body = packedBody(src, null); }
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
     * The watch a text's header line names (HEADER_RE), read without the rest of the text: what the
     * app's presets are sorted by before any is read (app-presets.js).
     * @param {*} text The text.
     * @returns {string} The watch, '' for a header that names none, or for no header.
     */
    function headerWatch(text) {
        var head = typeof text === 'string' ? HEADER_RE.exec(text) : null;
        return head && head[2] ? head[2] : '';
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
        APP_ROOM: APP_ROOM,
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
        listText: listText,
        keptText: keptText,
        packedSize: packedSize,
        fits: fits,
        editFits: editFits,
        nextName: nextName,
        freeName: freeName,
        holdsCopy: holdsCopy,
        withPreset: withPreset,
        roomFor: roomFor,
        roomBeside: roomBeside,
        toText: toText,
        fromText: fromText,
        headerWatch: headerWatch
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresets = api;
    }
})();
