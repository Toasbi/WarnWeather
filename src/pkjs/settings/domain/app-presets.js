// src/pkjs/settings/domain/app-presets.js
//
// The app's presets (CONTEXT.md, App's presets): the presets WarnWeather comes with, which its
// owner made. A list of presets with nothing stored (a new install, or one that never saved its
// list) starts with them (startList), and from then on they are presets like any other: Apply,
// Copy, rename and delete, each counting towards saved-presets.js MAX_PRESETS and ROOM. Each carries
// its id in the list (saved-presets.js), so one renamed still counts as there. The Presets card's
// Restore puts back each one the list lacks (restore), and shows while one is missing (missing).
// The page shows them with no heading or label of their own.
//
// ENTRIES holds them, in the order a list starts with them. Each is:
//  - id: a name for it that never changes, even when the preset is renamed here later. A stored
//    copy keeps its id, and Restore goes by it, so a new id would bring the preset back beside
//    the stored copy. Lower case letters, digits and '-', at most saved-presets.js ID_MAX characters.
//  - text: the preset's text as the card's Copy gives it (saved-presets.js toText), pasted as is: the
//    header line, then the JSON. In ES5 it is one string, a line of the text a line here:
//      { id: 'rain-focus',
//        text: 'WarnWeather preset, format 1, v3.6.1 release, watch emery\n'
//          + '{\n'
//          + ' "format": 1,\n'
//          + ' ...\n'
//          + '}\n' }
// test/settings/domain/app-presets.test.js reads every entry back, and
// test/page/settings/saved-presets-look.test.js checks that the settings page keeps each of its values
// on the watch it was saved on.
//
// The settings page's script carries the texts, so its data: URL pays for them on every phone, a
// stored list or not: URL_RESERVE is what they may cost it (the module's test measures them, and
// test/settings/adapter/settings-url-budget.test.js keeps that much of the URL for them).
//
// Pure. ES5; dual context: the settings page loads it too (window.AppPresets). Every function
// reads api.ENTRIES when it is called, so a test can stand its own presets in; the entries are
// read once for each list of them (all), and a new list is read anew.
(function () {
    var node = typeof require !== 'undefined';
    var presets = node ? require('./saved-presets.js') : window.SavedPresets;

    // ═════════════════════════════════════════════════════════════════════════════════════════
    // THE APP'S PRESETS. Empty until the owner's texts arrive: add each as { id, text } (above).
    // ═════════════════════════════════════════════════════════════════════════════════════════
    var ENTRIES = [];

    /** The URL characters the app's presets may cost the settings page's script, at most. */
    var URL_RESERVE = 40000;

    var api;

    // The presets all read, and the list of entries they were read from: the Watchface tab asks
    // for them at every render (saved-presets-page.js, Restore's gate).
    var read = { entries: null, presets: [] };

    /**
     * @param {Array<{id: string}>} list Presets.
     * @param {string} id An id.
     * @returns {number} The place of the preset with that id, -1 for none.
     */
    function indexOfId(list, id) {
        return list.findIndex(function (p) { return p.id === id; });
    }

    /**
     * The app's presets, in their order: each entry's text read as a text is (saved-presets.js
     * fromText), with the entry's id. An entry that doesn't read as a preset is left out (the
     * module's test keeps every one readable). Read once for each list of entries.
     * @returns {Array<Object>} New presets (saved-presets.js cleanPreset), the caller's to change.
     */
    function all() {
        if (read.entries !== api.ENTRIES) {
            read.presets = [];
            api.ENTRIES.forEach(function (entry) {
                var r = presets.fromText(entry && entry.text);
                var preset = r.preset ? presets.cleanPreset(Object.assign({}, r.preset, { id: entry.id })) : null;
                if (preset && preset.id) { read.presets.push(preset); }
            });
            read.entries = api.ENTRIES;
        }
        return read.presets.map(function (p) { return Object.assign({}, p, { values: Object.assign({}, p.values) }); });
    }

    /**
     * The list a page starts with when nothing is stored: the app's presets, as a list keeps
     * them (saved-presets.js cleanList).
     * @returns {Array<Object>}
     */
    function startList() {
        return presets.cleanList(all());
    }

    /**
     * The app's presets a list lacks: those whose id no preset of the list has, whatever its
     * name.
     * @param {Array<{id: string}>} list The presets.
     * @returns {Array<Object>} The presets (all's), in the app's order; [] when none is missing.
     */
    function missing(list) {
        return all().filter(function (p) { return indexOfId(list, p.id) === -1; });
    }

    /**
     * Restore: put back each of the app's presets a list lacks (missing), in the app's order,
     * each after the last of the app's presets before it that the list holds (at the top for the
     * first), under a name no other preset has (saved-presets.js freeName), while one more fits
     * (saved-presets.js roomFor: MAX_PRESETS and ROOM). A preset the list holds stays as it is.
     * @param {Array<Object>} list The presets.
     * @returns {{list: Array<Object>, restored: Array<Object>, left: Array<Object>}} The list
     *   after (a new array), the presets put back, and those that found no room (under the
     *   app's names).
     */
    function restore(list) {
        var out = list.slice(), restored = [], left = [], at = 0;
        all().forEach(function (p) {
            var i = indexOfId(out, p.id), named;
            if (i !== -1) {
                at = i + 1;
                return;
            }
            named = Object.assign({}, p, { name: presets.freeName(out, p.name) });
            if (presets.roomFor(out, named)) {
                left.push(p);
                return;
            }
            out.splice(at, 0, named);
            at += 1;
            restored.push(named);
        });
        return { list: out, restored: restored, left: left };
    }

    api = {
        ENTRIES: ENTRIES,
        URL_RESERVE: URL_RESERVE,
        all: all,
        startList: startList,
        missing: missing,
        restore: restore
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.AppPresets = api;
    }
})();
