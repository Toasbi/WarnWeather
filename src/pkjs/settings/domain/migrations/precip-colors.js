// src/pkjs/settings/domain/migrations/precip-colors.js
//
// The 3.7.0 re-tune of Chance of rain's dark colours. Registry body
// (settings/domain/migrations/registry.js): run(blob, ctx) -> {changed, send}, mutating the blob
// in place; the runner in clay-migrations.js owns the marker, the save and the send.
//
// It ALWAYS asks for the send, rewrite or not, and its marker rides the Clay ACK (registry
// markOn 'ack'), so a NACK retries on the next boot: the colour migrations' one rule, which
// light-theme.js's header explains. The send also brings every watch the filled area's night
// hatch byte the phone decides from 3.7.0 on (line-style.js nightAreaHatch), which the watch
// draws as it is sent.
//
// A saved preset's values take it too (the registry's presets): one saved before 3.7.0, or a
// text made then, holds the old colours, which Apply and Import would bring back. The settings
// page runs it over a copy of such a preset's values (migrations/saved-presets.js), so it is
// dual context: a CommonJS module on the phone and in the tests, a plain concatenated <script>
// on the settings page (window.PrecipColors), after line-style.js and graph-styles.js.
(function () {
    var node = typeof require !== 'undefined';
    // The graph-colour keys and built-ins, each style's own copy, and the page's '#RRGGBB' form.
    var lineStyle = node ? require('../../../forecast-graphs/domain/line-style') : window.LineStyle;
    var graphStyles = node ? require('../../../forecast-graphs/domain/graph-styles.js') : window.GraphStyles;
    var color = node ? require('../../../lib/color.js') : PConf.color;

    // The DARK Chance of rain colours seedDefaults wrote before the owner's re-tune (12 Dec 2026:
    // "line Cyan #00FFFF, fill by day Duke blue #0000AA, fill at night Oxford blue #000055"). An
    // install still holding one of these holds a SEEDED value, not a choice.
    //
    // A FROZEN historical record, never re-derived from line-style.js, whose built-ins have moved
    // away from these (ADR-0003 §4, "Re-tuning a built-in needs a migration of its own").
    var SUPERSEDED_DARK_PRECIP_COLORS = [
        { role: 'Line',  was: 0x55AAFF },  // PictonBlue -> Cyan
        { role: 'Fill',  was: 0x0055AA },  // CobaltBlue -> DukeBlue
        { role: 'Night', was: 0x0000AA }   // DukeBlue   -> OxfordBlue
    ];

    /**
     * Rewrite each superseded cell one set of values holds onto today's built-in, in the
     * encoding it holds: the stored blob's ints (parseResponse stores ints), a graph style's and
     * a saved preset's '#RRGGBB' strings (the page writes them from its live state; graph-styles.js
     * rewriteStoredStyles hands each style over).
     * @param {Object} values The flat settings, a preset's values, or one graph style's values
     *   (mutated).
     * @returns {boolean} Whether a cell moved.
     */
    function retuneCells(values) {
        var changed = false;
        var i, cell, key, now;
        for (i = 0; i < SUPERSEDED_DARK_PRECIP_COLORS.length; i++) {
            cell = SUPERSEDED_DARK_PRECIP_COLORS[i];
            key = lineStyle.graphColorKey('precip_prob', cell.role, 'Dark');
            // Absent, or a style holding none (it reads the flat key's): nothing to move. Anything
            // else that is not the old built-in is a colour somebody chose.
            if (lineStyle.colorPick(values[key]) !== cell.was) { continue; }
            now = lineStyle.graphColorDefault('precip_prob', cell.role, 'Dark', values);
            values[key] = typeof values[key] === 'string' ? color.intToHex(now) : now;
            changed = true;
        }
        return changed;
    }

    /**
     * Move every install onto Chance of rain's re-tuned DARK colours (the owner, 12 Dec 2026:
     * "everybody"): its line Cyan, its fill Duke blue by day and Oxford blue at night.
     *
     * The graph colours are stored CONCRETE (seedDefaults writes every gc* key), so moving a
     * built-in reaches no one already installed: their stored colour is the old built-in, which
     * no longer equals the new one, so it reads as a pick. So each of the three cells that still
     * holds the old built-in takes the new one, in the flat keys and in every graph style, and
     * anything else is a colour somebody chose and stays. As with migrateLightGraphColorRetune, a
     * colour picked on purpose that equals the old built-in moves too: the stored bytes are the
     * same.
     *
     * The night cell moves with the fill: under the old built-ins a fill on its built-in and a
     * night on its built-in drew the built-in pair, and a fill picked away from it carried the
     * night tint from it (line-style.js graphNightTint). Left on the old value, the night cell
     * would read as a pick under the new built-ins and stop following the fill.
     *
     * LIGHT is untouched: its built-ins did not move. The black and white watches draw none of
     * these colours: their line and fill take the black and white built-ins (line-style.js
     * resolveGraphColors), and they read no night colour (forecast_layer.c NIGHT_C).
     *
     * After the carried-tint release (graph-colors.js migrateCarriedGraphNightTints), which finds
     * a carry by night === fill: run first, this would move a carried old fill and strand the
     * night cell holding it as a pick.
     *
     * A saved preset's values are moved the same way (the file's header): the flat keys and the
     * graphStyles item a preset holds are the settings' own, as the page holds them.
     *
     * @param {Object} blob Stored settings, or a copy of a saved preset's values, mutated in place.
     * @returns {{changed: boolean, send: boolean}} Always a send (see the file header).
     */
    function migrateDarkPrecipColors(blob) {
        var flat = retuneCells(blob);
        // The graph styles 2 to 6 and the template graphs (Pebble Time 2) each hold their own graph
        // colours: each style moves as the flat keys do.
        var styles = graphStyles.rewriteStoredStyles(blob, retuneCells);
        if (flat || styles) {
            console.log('Re-tuned the old dark Chance of rain colours');
        }
        return { changed: flat || styles, send: true };
    }

    var api = {
        migrateDarkPrecipColors: migrateDarkPrecipColors
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.PrecipColors = api;
    }
})();
