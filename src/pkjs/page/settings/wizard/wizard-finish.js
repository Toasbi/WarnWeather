// src/pkjs/page/settings/wizard/wizard-finish.js — ES5, WebView. What the setup wizard does as it closes: it
// turns on what a finished setup gets beyond the settings' own defaults (SETUP_SETS). Plus the lookup
// of a schema item by its key the wizard uses everywhere. Touches no DOM.
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings-page
// webview (scripts/build-config-page.js' APP_FILES, ahead of wizard.js), which has no require().
/* global PConf */
var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
    : (typeof window !== 'undefined' && window.PConf) ? window.PConf
    : (typeof PConf !== 'undefined' && PConf) ? PConf
    : {};
(function () {
    // Of the readings shown by default, air quality is the one that can turn unhealthy on an
    // ordinary day, so setup turns on its Alert highlighting. The switch alone, as a tap on it
    // leaves it: the levels stay blank, so they follow the Air quality scale. Setup turns on no
    // Bold values (the owner, 2026-11-06), moves no slot (2026-11-09) and sets no goal: a goal
    // nobody chose would celebrate on the watch.
    var SETUP_SETS = { threshAqiOn: true };

    // "Save to watch" and "Keep customizing" are the two buttons of the LAST step, so both mean
    // the wizard was walked to the end. "Skip setup" (the welcome step) means the user answered
    // nothing, so nothing is set for them.
    var COMPLETING_NAVS = { save: true, tweak: true };

    /**
     * A key's item: its last one in schema order, the one the engine's own findItem answers.
     * @param {Object} schema Config schema.
     * @param {string} key Setting messageKey.
     * @returns {?Object} The item, or null.
     */
    function findItem(schema, key) {
        var found = null;
        PConf.schemaWalk.eachItem(schema, function (it) { if (it.messageKey === key) { found = it; } });
        return found;
    }

    /**
     * Write SETUP_SETS onto the live state when a nav finishes the wizard, so the save persists
     * them with everything else it set. Skip, Back and Next write nothing.
     * @param {Object} S Live settings state.
     * @param {string} nav The footer button pressed ('save'|'tweak'|'skip'|'next'|'back').
     * @returns {void}
     */
    function applyWizardDefaults(S, nav) {
        if (COMPLETING_NAVS[nav]) { Object.assign(S, SETUP_SETS); }
    }

    var api = {
        SETUP_SETS: SETUP_SETS,
        findItem: findItem,
        applyWizardDefaults: applyWizardDefaults
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/forecast-axis.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.WizardFinish = api;
    }
})();
