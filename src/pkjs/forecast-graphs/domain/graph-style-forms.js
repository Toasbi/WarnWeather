// src/pkjs/forecast-graphs/domain/graph-style-forms.js — ES5. The forms the graphs' item
// (graphStyles: graph-styles.js THE MODEL) takes beside the one the page writes:
//  - lean (leanItem): each graph with only its governed values off their default, as a saved
//    preset holds it (page/settings/saved-presets-look.js), which holds only the settings off
//    their default;
//  - full (fullItem): every graph with every governed value, in GOVERNED's order, one it left out
//    at its default: the item as the page writes a graph, so a lean item comes back, on the watch
//    it was saved on, as it was stored;
//  - healed (healItem): the full form with each value a graph lacks at the first graph's, as
//    settingsFor reads it, written as graph-styles.js stringify writes the item: the one form a
//    visit holds it in (a heal, page/forecast-graphs/graph-styles-page.js), so two settings whose
//    graphs draw alike hold one text (the presets' on check, page/settings/saved-presets-page.js).
// Each reads the item as JSON parsed it, and copies it without a key '__proto__' (mapStyles).
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated <script> in
// the settings-page webview (after graph-styles.js, which it reads at load), which has no require().
(function () {
    var node = typeof require !== 'undefined';
    var GS = node ? require('./graph-styles.js') : window.GraphStyles;
    var GOVERNED = GS.GOVERNED;

    /**
     * @param {*} v A value.
     * @returns {boolean} whether it is a plain object (not null, not an array)
     */
    function isRecord(v) {
        return Boolean(v) && typeof v === 'object' && Object.prototype.toString.call(v) !== '[object Array]';
    }

    /**
     * @param {Object} o An object.
     * @param {string} k A key.
     * @returns {boolean} whether o holds k itself
     */
    function has(o, k) {
        return Object.prototype.hasOwnProperty.call(o, k);
    }

    /**
     * A copy of an object's own keys, but a key '__proto__' JSON.parse made a property: a copy
     * written key by key would take that one as its prototype.
     * @param {Object} o An object.
     * @returns {Object}
     */
    function ownCopy(o) {
        var out = {};
        Object.keys(o).forEach(function (k) {
            if (k !== '__proto__') { out[k] = o[k]; }
        });
        return out;
    }

    /**
     * A copy of the graphStyles item (its JSON, parsed) with fn's copy of each style it holds: the
     * names, the template graphs' looks and anything else it holds stay as they are. The item and
     * each style fn gets are copies without a key '__proto__' (ownCopy), so fn may copy a style key
     * by key.
     * @param {*} item The item, parsed: anything but an object holding a styles list comes back
     *   as it is.
     * @param {function(Object): Object} fn Copies one style (an object, the caller's own).
     * @returns {*}
     */
    function mapStyles(item, fn) {
        var out;
        if (!isRecord(item) || !Array.isArray(item.styles)) { return item; }
        out = ownCopy(item);
        out.styles = item.styles.map(function (st) { return isRecord(st) ? fn(ownCopy(st)) : st; });
        return out;
    }

    /**
     * The graphStyles item with each style's governed values that are at their default left out:
     * what a saved preset holds of it, as it holds only the settings off their default
     * (page/settings/saved-presets-look.js). A style left with none stays, as {}: it exists. fullItem
     * puts the values back.
     * @param {*} item The item, parsed (mapStyles).
     * @param {function(string, *): boolean} isDefault Whether a governed key's value is its default.
     * @returns {*} A copy.
     */
    function leanItem(item, isDefault) {
        return mapStyles(item, function (st) {
            var out = {};
            Object.keys(st).forEach(function (key) {
                if (GOVERNED.indexOf(key) !== -1 && isDefault(key, st[key])) { return; }
                out[key] = st[key];
            });
            return out;
        });
    }

    /**
     * The graphStyles item as the settings store it: every style holds every governed key, in
     * GOVERNED's order, one it leaves out at its default (a key a style leaves out would read as
     * the first style's, graph-styles.js settingsFor), and then any other key it holds. The page
     * writes a style so, so a style leanItem left on the same watch comes back as it was stored.
     * @param {*} item The item, parsed (mapStyles).
     * @param {function(string): *} defaultOf A governed key's default (undefined: none, left out).
     * @returns {*} A copy.
     */
    function fullItem(item, defaultOf) {
        return mapStyles(item, function (st) {
            var out = {};
            GOVERNED.forEach(function (key) {
                var d = has(st, key) ? st[key] : defaultOf(key);
                if (d !== undefined) { out[key] = d; }
            });
            Object.keys(st).forEach(function (key) {
                if (!has(out, key)) { out[key] = st[key]; }
            });
            return out;
        });
    }

    /**
     * The graphStyles item in the one form a visit holds it (a heal: page/forecast-graphs/
     * graph-styles-page.js): fullItem's, each governed key a style lacks at the first style's value,
     * as graph-styles.js settingsFor reads it (a style stored before the key joined GOVERNED draws as
     * it did), and the item as graph-styles.js stringify writes it. Two settings whose graphs draw
     * alike then hold one text (the presets' on check, page/settings/saved-presets-page.js).
     * @param {Object} S Settings (changed in place: graphStyles, where its text differs).
     * @returns {void}
     */
    function healItem(S) {
        if (typeof S.graphStyles !== 'string') { return; }
        var text = GS.stringify(fullItem(GS.parse(S), function (key) { return S[key]; }));
        if (text !== S.graphStyles) { S.graphStyles = text; }
    }

    var api = {
        leanItem: leanItem,
        fullItem: fullItem,
        healItem: healItem
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.GraphStyleForms = api;
    }
})();
