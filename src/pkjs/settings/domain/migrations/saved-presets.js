// src/pkjs/settings/domain/migrations/saved-presets.js
//
// The migrations a saved preset's values take (CONTEXT.md, Saved preset): the registry's entries
// marked presets (registry.js), in the ledger's order, each with the release that brought it.
//
// A preset holds the look as the settings page held it when it was saved, and Apply puts that back
// on the page. So a migration that re-tunes stored look values (a built-in colour moved:
// migrations/precip-colors.js) reaches the stored settings at boot, and a preset saved before it,
// or one of the app's presets or a text made before it, brings the old values back. The settings
// page runs these entries over a copy of a preset's values as it applies or imports one
// (page/settings/saved-presets-look.js applyPlan and fromText), the app's presets too: each entry
// whose release came after the app that saved the preset, every one for a preset that names no
// version. A preset saved by that release or a later one holds what the page held after the entry
// ran at boot, so an old value in it is a pick, which stays: what the entry's marker does for the
// stored settings.
//
// An entry is { since, run }: the release that brought it ('3.7.0'), and the registry entry's
// body, which takes no ctx here and changes only the look's values, in the form the settings hold
// them (the page's '#RRGGBB' strings, the graphStyles item's JSON text, which migrate gives it back
// from the object a preset holds: saved-presets.js settingsValues). A new one goes here, in the
// ledger's order, its body dual context and on the page ahead of this file;
// test/settings/domain/migrations/saved-presets.test.js holds this list to the registry's.
//
// Pure. ES5; dual context: the settings page loads it (window.SavedPresetMigrations) after the
// bodies it runs and the presets' shape (window.SavedPresets).
(function () {
    var node = typeof require !== 'undefined';
    var precipColors = node ? require('./precip-colors.js') : window.PrecipColors;
    var presets = node ? require('../saved-presets.js') : window.SavedPresets;

    var VERSION_RE = /^\d+\.\d+\.\d+$/;

    var api;

    /**
     * Whether a preset was saved before a release: by an app older than it, or by one that named
     * no version (a text written by hand, say).
     * @param {*} version The preset's version ('3.6.1'; '' for none).
     * @param {string} release The release ('3.7.0').
     * @returns {boolean}
     */
    function savedBefore(version, release) {
        var a, b, i;
        if (typeof version !== 'string' || !VERSION_RE.test(version)) { return true; }
        a = version.split('.');
        b = release.split('.');
        for (i = 0; i < 3; i += 1) {
            if (Number(a[i]) !== Number(b[i])) { return Number(a[i]) < Number(b[i]); }
        }
        return false;
    }

    /**
     * A preset's values as the settings page holds the look now: a copy of them as the settings
     * hold them (saved-presets.js settingsValues: an object or a list as its JSON text), each entry
     * run over it that came after the app that saved the preset (the file's header). Every function
     * reads api.ENTRIES when it is called, so a test can stand its own entries in.
     * @param {{version: string, values: Object}} preset The preset.
     * @returns {Object} The values, key -> value (a new object: the preset's stay as they were).
     */
    function migrate(preset) {
        var values = presets.settingsValues(preset.values);
        api.ENTRIES.forEach(function (entry) {
            if (savedBefore(preset.version, entry.since)) { entry.run(values); }
        });
        return values;
    }

    api = {
        ENTRIES: [
            { since: '3.7.0', run: precipColors.migrateDarkPrecipColors }
        ],
        savedBefore: savedBefore,
        migrate: migrate
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresetMigrations = api;
    }
})();
