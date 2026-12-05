// src/pkjs/status-bars/domain/slot-icons.js — the status slots' Icon picks: the drawing a slot
// draws in place of its item's own icon, picked in the Icon row of the item's dialog. One pick per
// item (status-line-catalog.js iconPick, slotIconKey), which every slot set to the item draws:
// Default ('') draws the item's own icon, any other the Plugin value's icon of that name that has
// one form (plugin-values.js ICON_FORMS; an icon that turns with a value that is on or off has
// two).
//
// A pick costs no wire byte (status_line.h STATUS_KIND_DRAWN). A text slot keeps its item's own id
// in its icon byte, which says whose slot it is (its bold kind at a warn level, its short forms, its
// text cap), and its pick rides its kind byte: the drawn bit with the drawing's id. A live slot's
// (Steps, Walked distance, Heart rate, Sleep) rides its icon byte, as its kind says whose slot it
// is. Every watch but aplite draws picks (platform.js env.slotIcons, wscript WW_SLOT_ICONS):
// aplite's walk refuses the bit, and a watch that didn't say is sent none either. A pick needs no
// fetch: the status re-bake at every settings close brings it (render-signature.js).
//
// The settings page loads this file too (window.SlotIcons): the Icon rows' list and the pictures
// of the watch. Pure. ES5 only (aplite PKJS).
(function () {
    var node = typeof require !== 'undefined';
    var catalog = node ? require('./status-line-catalog.js') : window.StatusLineCatalog;
    var pluginValues = node ? require('./plugin-values.js') : window.PluginValues;

    // The Icon row's first choice: the item's own icon. Its row is not sticky, so a slot on it
    // stores nothing.
    var DEFAULT = '';

    /**
     * The names an Icon pick may hold, in the Plugin value's order: its icons with one form.
     * @returns {string[]} e.g. ['plug', 'phone', ...].
     */
    function names() {
        return Object.keys(pluginValues.ICON_FORMS).filter(function (name) {
            return pluginValues.ICON_FORMS[name].length === 1;
        });
    }

    /**
     * Whether an item's dialog has an Icon row (status-line-catalog.js iconPick).
     * @param {*} code An item's code.
     * @returns {boolean}
     */
    function takesPick(code) {
        var item = catalog.byCode(code);
        return Boolean(item && item.iconPick === true);
    }

    /**
     * The drawing every slot of an item draws in place of the item's own on this watch: its Icon
     * pick.
     * @param {*} code The slot's item.
     * @param {?Object} settings Clay settings.
     * @param {?Object} env Platform env: only a watch that draws picks (env.slotIcons) gets one.
     * @returns {?number} The drawing's STATUS_ICON_* id; null for Default, a name no one-form icon
     *   has, an item without an Icon row, and a watch that draws none.
     */
    function pickOf(code, settings, env) {
        if (!env || env.slotIcons !== true || !settings || !takesPick(code)) { return null; }
        var name = settings[catalog.slotIconKey(code)];
        var forms = typeof name === 'string' && Object.prototype.hasOwnProperty.call(pluginValues.ICON_FORMS, name)
            ? pluginValues.ICON_FORMS[name] : null;
        return forms && forms.length === 1 ? forms[0] : null;
    }

    /**
     * A slot's kind and icon bytes with its Icon pick (status_line.h STATUS_KIND_DRAWN): a text
     * slot's pick in its kind byte with the drawn bit, its icon byte its item's own; a live slot's
     * in its icon byte.
     * @param {number} kind The kind the slot packs as (slot-text.js wireKind).
     * @param {number} icon The icon it packs (status-lines.js iconFor).
     * @param {?number} pick Its pick (pickOf); null for none.
     * @returns {{kind: number, icon: number}} The two bytes.
     */
    function packed(kind, icon, pick) {
        if (pick === null) { return {kind: kind, icon: icon}; }
        return kind === catalog.KINDS.TEXT ? {kind: catalog.KIND_DRAWN | pick, icon: icon}
            : {kind: kind, icon: pick};
    }

    var api = {DEFAULT: DEFAULT, names: names, takesPick: takesPick, pickOf: pickOf, packed: packed};
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.SlotIcons = api; }
})();
