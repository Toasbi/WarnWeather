// src/pkjs/page/status-bars/slot-icon-page.js — ES5, WebView. The status slots' Icon rows (status-bars-schema.js
// slotIconRow): one per item with one fixed drawing (status-line-catalog.js iconPick), in the item's
// dialog, which picks the drawing every slot set to the item draws (slot-icons.js).
//
// The list (resolver 'slotIcons'): Default first, the item's own icon, then None, no icon at all
// (slot-icons.js NONE), then the Plugin value's icons that have one form, in its Icon row's
// groups (plugin-value-page.js groupedIcons): an icon that turns with a value that is on or off
// has nothing to turn with here. Every Icon row offers None, Air pressure's too, whose Default
// draws none either: one list for every item. The pictures (resolver 'slotIconPicture',
// args.code the item): Default draws what slot-icons.js pickOf says it draws, the item's own glyph
// (status-slot-icons.js, by its code), else None's picture, as for Air pressure, which draws none
// of its own; None and every other the Plugin value's (plugin-value-page.js iconPicture: None's a
// dash, as in its own Icon row).
//
// Dual-context: required under Node, concatenated on the page after plugin-value-page.js
// (scripts/build-config-page.js APP_FILES), window.SlotIconPage.
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var slotIcons = node ? require('../../status-bars/domain/slot-icons.js') : window.SlotIcons;
    var pluginValuePage = node ? require('./plugin-value-page.js') : window.PluginValuePage;

    /**
     * The Icon row's list: Default, None, then the icons a pick may hold (slot-icons.js names) in
     * the Plugin value's groups.
     * @returns {Array<Array>} [label, value, meta?] options.
     */
    function pickOptions() {
        var kept = {};
        slotIcons.names().forEach(function (name) { kept[name] = true; });
        var first = [['Default', slotIcons.DEFAULT], ['None', slotIcons.NONE]];
        return first.concat(pluginValuePage.groupedIcons(function (name) {
            return kept[name] === true;
        }));
    }

    /**
     * An option's picture: for Default, what the item draws with no pick (slot-icons.js pickOf, the
     * one rule): its own glyph for a null pick, else None's, as Today's high and low draws none
     * until one is picked; None's too where the item draws no icon of its own (Air pressure). For
     * None and the icons, the Plugin value's picture. The row shows only on a watch that draws a
     * pick (status-bars-schema.js slotIconRow), the one pickOf answers for.
     * @param {Object} S Settings. @param {Object} env Platform env.
     * @param {{value: string, code: string}} args The option's value and the row's item.
     * @returns {string} Its markup.
     */
    function pickPicture(S, env, args) {
        if (args.value === slotIcons.DEFAULT) {
            var own = PConf && PConf.icons && slotIcons.pickOf(args.code, null, env) === null
                ? PConf.icons.get(args.code) : null;
            return own || pluginValuePage.iconPicture(S, env, {value: slotIcons.NONE});
        }
        return pluginValuePage.iconPicture(S, env, args);
    }

    if (PConf && PConf.optionsResolvers) {
        PConf.optionsResolvers.register('slotIcons', pickOptions);
        PConf.pictureResolvers.register('slotIconPicture', pickPicture);
    }

    var api = {pickOptions: pickOptions, pickPicture: pickPicture};
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.SlotIconPage = api; }
})();
