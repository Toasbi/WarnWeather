// src/pkjs/forecast-graphs/domain/graph-styles.js — ES5. Graph styles (Pebble Time 2): named sets of the forecast
// graph's settings, of which each screen's forecast graph draws one, at the screen's own Forecast
// length (THE LENGTH below).
//
// THE MODEL. Style 1 is the flat keys every reader already reads (secondaryLine, barSource,
// forecastHours, the gc* colours ...), so an install without styles has one, its own graph,
// and nothing migrates. Styles 2 to 6 live in one hidden settings item, graphStyles, a JSON
// string: {"names": ["", "Long", ""], "styles": [null, {...}, null]}, each extra style
// an object of the GOVERNED keys' values (style 1's slot is always null: the flat keys hold
// it). A screen names its style in the per-view key viewStyle<i> ('1' to '6';
// view-cycle.js buildCustomCycle puts it on the view's spec as graphStyle, its index, and
// screens.js carries it on the forecast block). settingsFor(S, k) is THE reading of a style:
// the settings with style k's values laid over the flat keys, for every packer, preview and
// picture.
//
// THE WATCH'S SLOTS. The watch keeps three styles (WATCH_SLOTS: three records, a 2-bit code
// in the view word's ext bits 9-10), one per screen at most, while the phone keeps up to six
// to switch between. Only the styles the screens show reach the watch (see ONLY WHAT IS SHOWN
// COUNTS below), and three screens show three at most, so each gets a slot (slotsFor): a shown
// style 1 to 3 keeps its own slot, so a setup with three graphs or fewer sends what it sent
// before there could be more, and a shown style 4 to 6 takes a slot no shown style needs.
// wireCycle writes the slots into the views the watch is sent; graph-style-wire.js sends each
// record in its slot.
//
// WHAT A STYLE HOLDS (GOVERNED): everything in a graph's dialog (Graphs › Forecast) that draws
// the graph — the four lines' metric and style, the Draw from keys, the Main metric's fill, the
// rain bars (on/off, colour, Bars from), Day / night shading, High and low, Grid lines and Grid
// line values (ADR 0013),
// the lines' Show: All | Alert (the owner's, 2026-11-10: each graph its own Visible values) and
// the graph colours. What shapes the data the phone bakes stays ONE setting for every style
// (SHARED): the wind and pressure scales, the left axis's scale option (it decides TEMP_MIN /
// TEMP_MAX) and Larger graph fonts, a watch-wide tier.
//
// THE UNION. The weather message carries five metric rows (ROWS): the trends SECOND..FIFTH,
// one per line, and a spare row no graph's own line is (line-style.js SPARE_LINE). So the
// shown styles draw at most five series between them, a series being a metric drawn as a line
// or as a stripe, with all its values or Show: Alert (the phone bakes a stripe's bytes and an
// Alert line's differently, so a metric drawn two ways takes two rows: the owner's,
// 2026-11-10, "count it as an additional metric"), while each style keeps its four lines
// (TRENDS). assign() lays the shown
// styles' series into the rows, style by style and line by line: a series another style draws
// too reuses its row, any other takes its own line's row when that is free (so the first style
// keeps its own rows), else the first free one, the spare last. Each style's map then names
// the row each of its lines reads (src/c/appendix/graph_style.h). A sixth series is dropped
// (map 0), the last style's last lines first: the settings page keeps the shown styles within
// five.
//
// THE LENGTH (docs/adr/0016, the owner's, 2026-12-07: "set the forecast length of the graph in the
// screen edit screen"). A screen's forecast graph draws the screen's Forecast length, viewLength<i>
// (view-cycle.js GRAPH_LENGTHS, on the view's spec as graphLength), which the screen editor sets.
// A screen without one, stored before the length was the screen's (and a preset's), draws the
// length its style stores (forecastHours, still GOVERNED: the dialog no longer shows it, and it
// is read only as that fallback), so no watch changes when the length moves. lengthOf is THE
// reading and graphSettings the settings a screen's graph draws: settingsFor with that length.
// So the graphs the screens show are pairs, a style at a length (graphsShown): one style at 24
// hours on one screen and at 5 days on another draws two graphs, each a record in a watch slot of
// its own (graph-style-wire.js), which three screens always have room for.
//
// THE DISPLAY (docs/adr/0017, the owner's, 2026-12-11: "we move the graph ui settings out of the
// graph tab"). High and low, Grid lines, Grid line values and Day / night shading are each screen's
// too, as its length is: a screen's own values (view-cycle.js GRAPH_DISPLAY, on the view's spec as
// graphDisplay) laid over its graph's (graph-display.js over), the four still GOVERNED as each
// graph's stored value, which a screen without a value of its own draws. graphSettings lays them;
// a graph the screens show is a style at a length with a display (graphsIn: two screens that draw
// one style at one length alike draw one graph), and the records ride while a screen's display is
// not the flat keys' (recordsRide), which only a record then carries.
//
// TEMPLATE GRAPHS (the owner's, 2026-11-10). A screen Add a screen adds from a template draws
// the template's graph without making one of the six (Your graphs): its values sit after them,
// at indices 6 to 8 (TEMPLATES, one per screen at most), in the same item ({"styles": [...9],
// "looks": [...9]}: looks names the template each was made from), and the screen names it
// viewStyle 't1' to 't3' (view-cycle.js styleCode). Everything that reads a shown style reads one
// the same way (settingsFor, stylesShown, the union, the records), so it counts toward the
// metrics the screens show, while count, freeSlot and the page's Your graphs never see one. A
// template graph no screen names is dropped (pruneTemplates), so a deleted screen leaves nothing
// behind; editing one makes it one of the six (the settings page's job). An item without one
// stores as it did before there were template graphs.
//
// ONLY WHAT IS SHOWN COUNTS. The styles the screens' forecast graphs draw (stylesShown, off the
// views the watch runs) are the ones sent. While no screen shows a style other than the first,
// nothing changes on the wire: no records, today's bake (stylesSent is empty). The exceptions
// are what only a record carries: Grid lines (ADR 0013), a days graph (ADR 0014), a second
// length of the first style (THE LENGTH) and a screen's own display (THE DISPLAY): while a shown
// graph draws one, the records ride
// (recordsSent) for the first style alone too, and the bake stays the first style's own
// (stylesSent stays empty), which a lone style's record maps one to one. The phone side of the
// wire (the records, the bake's settings) is forecast-graphs/domain/graph-style-wire.js.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated <script>
// in the settings-page webview (after view-cycle.js, line-style.js, line-alert.js, draw-from.js
// and forecast-axis.js, which it reads at load), which has no require().
(function () {
    var node = typeof require !== 'undefined';
    var VC = node ? require('../../layout/domain/view-cycle.js') : window.VIEW_CYCLE;
    var lineStyle = node ? require('./line-style.js') : window.LineStyle;
    var lineAlert = node ? require('../../alerts/domain/line-alert.js') : window.LineAlert;
    var drawFrom = node ? require('./draw-from.js') : window.DrawFrom;
    var forecastAxis = node ? require('./forecast-axis.js') : window.ForecastAxis;
    var spanHours = node ? require('../../weather/domain/forecast-span-hours.js') : window.ForecastSpanHours;
    var graphDisplay = node ? require('./graph-display.js') : window.GraphDisplay;

    // At most six styles to switch between; the screens show three of them at most.
    var MAX_STYLES = VC.GRAPH_STYLES;
    // The template graphs after them, one per screen at most (TEMPLATE GRAPHS above).
    var TEMPLATES = VC.GRAPH_TEMPLATES;
    var ALL_STYLES = MAX_STYLES + TEMPLATES;
    // The watch's style slots: three records and the view word's codes 0 to 2 (src/c/windows/
    // layout.h view_ext_graph_style), one per screen.
    var WATCH_SLOTS = VC.GRAPH_STYLE_SLOTS;
    // The view slots that name a style (viewStyle0..2: screens.js MAX_SCREENS).
    var SCREENS = 3;
    // A style's lines, each one of the trends SECOND..FIFTH (src/c/appendix/series.h).
    var TRENDS = lineStyle.FORECAST_LINES.length;
    // The weather message's metric rows: the four lines' trends and the spare
    // (src/c/appendix/graph_style.h GS_TREND_SPARE).
    var ROWS = lineStyle.BAKE_LINES.length;

    // The keys a style holds, named by the modules that own them: the four lines' metric and
    // style keys, the Main metric's fill, the rain bars, the Draw from keys, the shading, the
    // length (a screen's fallback alone: THE LENGTH), High and low, Grid lines and Grid line
    // values (forecast-axis.js; with the shading, a screen's fallback alone: THE DISPLAY), the
    // lines' Show: All | Alert and every graph colour.
    var GOVERNED = [];
    lineStyle.FORECAST_LINES.forEach(function (line) { GOVERNED.push(line.key, line.styleKey); });
    GOVERNED = GOVERNED.concat(['secondaryLineFill', 'barSource', 'rainBarColor', drawFrom.BAR_KEYS.rain],
        drawFrom.ROWS.map(function (row) { return row.key; }),
        ['dayNightShading', 'forecastHours', forecastAxis.KEYS.numbers, forecastAxis.KEYS.gridLines,
            forecastAxis.KEYS.gridValues],
        lineAlert.METRIC_IDS.map(lineAlert.settingKey),
        lineStyle.graphColorKeys());

    // The keys every style shares, because the phone bakes them into the weather data (or, for
    // Larger graph fonts, because every graph on the watch reads it).
    var SHARED = ['windScale', 'pressureScale', forecastAxis.KEYS.scale, 'largeGraphFont'];
    // A Forecast length as stored (forecast-span-hours.js CHOICES and DAYS_CHOICES, view-cycle.js
    // GRAPH_LENGTHS), and what an absent or unknown stored value reads as (storedHours: 24 hours).
    var LENGTHS = VC.GRAPH_LENGTHS;
    var DAY_LENGTH = String(spanHours.DAY_HOURS);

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
     * Whether a style index is a template graph's (TEMPLATE GRAPHS above).
     * @param {number} k A style index.
     * @returns {boolean}
     */
    function isTemplate(k) {
        return k >= MAX_STYLES && k < ALL_STYLES;
    }

    // The last graphStyles item parsed, as stored and as parsed (itemOf): a render of the
    // settings page reads it some fifty times.
    var lastRaw = null, lastItem = null;

    /**
     * The graphStyles item's JSON parsed, the last one kept: the same string reads as the same
     * object, so what parse hands out of it is shared and never written into.
     * @param {string} raw The item as stored.
     * @returns {*} Its value, null when it is no JSON.
     */
    function itemOf(raw) {
        if (raw !== lastRaw) {
            try { lastItem = JSON.parse(raw); } catch (e) { lastItem = null; }
            lastRaw = raw;
        }
        return lastItem;
    }

    /**
     * The graphStyles item read: the six names ('' when unnamed; a template graph has none),
     * the styles, the first always null (the flat keys hold it), another null when it does not
     * exist, the six and then the template graphs, and the template each template graph was
     * made from ('' for the six). A malformed item reads as no extra styles; an item stored
     * before there were six reads its own. The lists are this read's own; the styles in them
     * are shared with every read of the same item (itemOf), so a caller copies one to change
     * it (withStyle does).
     * @param {?Object} S Settings.
     * @returns {{names: string[], styles: Array<?Object>, looks: string[]}}
     */
    function parse(S) {
        var raw = S && S.graphStyles, o = null;
        if (typeof raw === 'string' && raw) {
            o = itemOf(raw);
        } else if (isRecord(raw)) {
            o = raw;
        }
        var names = [], styles = [null], looks = [];
        for (var k = 0; k < ALL_STYLES; k++) {
            // A template graph is one only with the template it was made from.
            var look = isTemplate(k) && isRecord(o) && o.looks && typeof o.looks[k] === 'string' ? o.looks[k] : '';
            if (k < MAX_STYLES) { names.push(isRecord(o) && o.names && typeof o.names[k] === 'string' ? o.names[k] : ''); }
            if (k > 0) {
                styles.push(isRecord(o) && o.styles && isRecord(o.styles[k]) && (k < MAX_STYLES || look) ? o.styles[k] : null);
            }
            looks.push(styles[k] ? look : '');
        }
        return { names: names, styles: styles, looks: looks };
    }

    /**
     * @param {?Object} S Settings.
     * @param {number} k A style index (0 = the first).
     * @returns {boolean} whether style k exists (the first always does)
     */
    function exists(S, k) {
        return k === 0 || (k > 0 && k < ALL_STYLES && parse(S).styles[k] !== null);
    }

    /**
     * @param {?Object} S Settings.
     * @returns {number} how many styles exist, 1 to MAX_STYLES
     */
    function count(S) {
        var styles = parse(S).styles, n = 1;
        for (var k = 1; k < MAX_STYLES; k++) {
            if (styles[k]) { n++; }
        }
        return n;
    }

    /**
     * A style's name as the settings page shows it, where a style is "a graph": its own, else
     * "Graph <n>" (defaultName).
     * @param {?Object} S Settings.
     * @param {number} k A style index.
     * @returns {string}
     */
    function name(S, k) {
        return parse(S).names[k] || defaultName(k);
    }

    /**
     * The name a style has until it is renamed: "Graph <n>".
     * @param {number} k A style index.
     * @returns {string}
     */
    function defaultName(k) {
        return 'Graph ' + (k + 1);
    }

    /**
     * The settings as style k draws the graph: S with the style's own values of the governed
     * keys laid over the flat keys. The first style, and a style that does not exist, is S
     * itself. A governed key the style holds no value of reads as the first style's (the page
     * writes every governed key of a style).
     * @param {Object} S Settings.
     * @param {number} k A style index.
     * @returns {Object} S, or a copy with the style's values
     */
    function settingsFor(S, k) {
        var st = k > 0 ? parse(S).styles[k] : null;
        if (!st) { return S; }
        var out = Object.assign({}, S);
        GOVERNED.forEach(function (key) {
            if (Object.prototype.hasOwnProperty.call(st, key)) { out[key] = st[key]; }
        });
        return out;
    }

    /**
     * A style's values of the governed keys, as it draws the graph (settingsFor): the values a
     * copy of it starts from, and what the settings page compares a style against.
     * @param {Object} S Settings.
     * @param {number} k A style index.
     * @returns {Object<string, *>} governed key -> value (keys S lacks left out)
     */
    function valuesOf(S, k) {
        var Sk = settingsFor(S, k), out = {};
        GOVERNED.forEach(function (key) {
            if (has(Sk, key)) { out[key] = Sk[key]; }
        });
        return out;
    }

    /**
     * The graphStyles item as the settings store it: '' while it holds no extra style and no
     * name (what an install without styles has, so making a style and deleting it again
     * stores what was there before), else its JSON.
     * @param {{names: string[], styles: Array<?Object>, looks: string[]}} o parse()'s shape.
     * @returns {string}
     */
    function stringify(o) {
        var empty = true, templates = false;
        for (var k = 0; k < ALL_STYLES; k++) {
            if ((k < MAX_STYLES && o.names[k]) || (k > 0 && o.styles[k])) { empty = false; }
            if (isTemplate(k) && o.styles[k]) { templates = true; }
        }
        if (empty) { return ''; }
        var out = { names: o.names, styles: o.styles.slice(0, templates ? ALL_STYLES : MAX_STYLES) };
        if (templates) { out.looks = o.looks.slice(0, ALL_STYLES); }
        return JSON.stringify(out);
    }

    /**
     * Rewrite every extra style the graphStyles item holds (2 to 6 and the template graphs; the
     * first is null, the flat keys hold it) in place, the item as stored: written again only
     * when a style changed, so an untouched one stays byte for byte. For a rewrite of the flat
     * keys that every style holds its own copy of: a theme's flip (theme-flip.js) and a
     * built-in colour's re-tune (settings/domain/migrations/precip-colors.js).
     * @param {Object} S Settings: the page's, or the phone's stored blob (mutated).
     * @param {function(Object): boolean} fn Rewrites one style's values in place, and answers
     *   whether it changed them.
     * @returns {boolean} Whether a style changed.
     */
    function rewriteStoredStyles(S, fn) {
        var o = null, i, changed = false;
        if (typeof S.graphStyles !== 'string' || !S.graphStyles) { return false; }
        try { o = JSON.parse(S.graphStyles); } catch (e) { return false; }
        if (!o || !Array.isArray(o.styles)) { return false; }
        for (i = 1; i < o.styles.length; i += 1) {
            if (o.styles[i] && typeof o.styles[i] === 'object' && fn(o.styles[i])) { changed = true; }
        }
        if (changed) { S.graphStyles = JSON.stringify(o); }
        return changed;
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
     * the first style's, settingsFor), and then any other key it holds. The page writes a style so,
     * so a style leanItem left on the same watch comes back as it was stored.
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
     * as settingsFor reads it (a style stored before the key joined GOVERNED draws as it did), and
     * the item as stringify writes it. Two settings whose graphs draw alike then hold one text (the
     * presets' on check, page/settings/saved-presets-page.js).
     * @param {Object} S Settings (changed in place: graphStyles, where its text differs).
     * @returns {void}
     */
    function healItem(S) {
        if (typeof S.graphStyles !== 'string') { return; }
        var text = stringify(fullItem(parse(S), function (key) { return S[key]; }));
        if (text !== S.graphStyles) { S.graphStyles = text; }
    }

    /**
     * The graphStyles item with style k's values replaced: a copy of `values` (null deletes
     * the style and its name). The first style has no stored values (the flat keys hold it).
     * @param {?Object} S Settings.
     * @param {number} k A style index, 1 to MAX_STYLES - 1.
     * @param {?Object} values Its governed values, or null.
     * @returns {string} The item to store.
     */
    function withStyle(S, k, values) {
        var o = parse(S);
        if (k > 0 && k < MAX_STYLES) {
            o.styles[k] = values ? Object.assign({}, values) : null;
            if (!values) { o.names[k] = ''; }
        }
        return stringify(o);
    }

    /**
     * The graphStyles item with style k's name replaced ('' for the default name).
     * @param {?Object} S Settings.
     * @param {number} k A style index.
     * @param {string} label The name.
     * @returns {string} The item to store.
     */
    function withName(S, k, label) {
        var o = parse(S);
        if (k >= 0 && k < MAX_STYLES) { o.names[k] = String(label || ''); }
        return stringify(o);
    }

    /**
     * The style a screen's viewStyle value names, as a forecast block carries it too ('1' to
     * '6', 't1' to 't3': view-cycle.js GRAPH_STYLE_CODE).
     * @param {*} code The value.
     * @returns {number} a style index: 0 for the first, for none and for a value it does not know
     */
    function styleOf(code) {
        return VC.GRAPH_STYLE_CODE[code] || 0;
    }

    /**
     * The template a template graph was made from (TEMPLATE GRAPHS above).
     * @param {?Object} S Settings.
     * @param {number} k A style index.
     * @returns {string} its id ('' for one of the six, or a template graph that does not exist)
     */
    function lookOf(S, k) {
        return isTemplate(k) ? parse(S).looks[k] : '';
    }

    /**
     * The graphStyles item with template graph k replaced: its values (a copy) and the template
     * they were made from; null values delete it.
     * @param {?Object} S Settings.
     * @param {number} k A template graph's index (isTemplate).
     * @param {string} look The template's id.
     * @param {?Object} values Its governed values, or null.
     * @returns {string} The item to store.
     */
    function withTemplate(S, k, look, values) {
        var o = parse(S);
        if (isTemplate(k)) {
            o.styles[k] = values ? Object.assign({}, values) : null;
            o.looks[k] = values ? String(look || '') : '';
        }
        return stringify(o);
    }

    /**
     * The template graphs the screens name (TEMPLATE GRAPHS above): each screen's viewStyle,
     * the screen count's screens only.
     * @param {?Object} S Settings.
     * @returns {number[]} style indices
     */
    function templatesNamed(S) {
        var T = S || {}, out = [], n = Math.min(parseInt(T.viewCount, 10) || 1, SCREENS);
        for (var i = 0; i < n; i++) {
            var k = VC.GRAPH_STYLE_CODE[T['viewStyle' + i]] || 0;
            if (isTemplate(k) && out.indexOf(k) === -1) { out.push(k); }
        }
        return out;
    }

    /**
     * The first template graph index no screen names, for a screen being added: one is always
     * free while a screen can be (three screens at most, one forecast graph each).
     * @param {?Object} S Settings.
     * @returns {number} a style index (isTemplate), -1 when the screens name every one
     */
    function freeTemplate(S) {
        var named = templatesNamed(S);
        for (var k = MAX_STYLES; k < ALL_STYLES; k++) {
            if (named.indexOf(k) === -1) { return k; }
        }
        return -1;
    }

    /**
     * The graphStyles item without the template graphs no screen names (a screen deleted, its
     * graph switched or made one of the six): what a deleted screen leaves behind. The item is
     * S's own while there is nothing to drop.
     * @param {?Object} S Settings.
     * @returns {string} The item to store.
     */
    function pruneTemplates(S) {
        var o = parse(S), named = templatesNamed(S), dropped = false;
        for (var k = MAX_STYLES; k < ALL_STYLES; k++) {
            if (o.styles[k] && named.indexOf(k) === -1) {
                o.styles[k] = null;
                o.looks[k] = '';
                dropped = true;
            }
        }
        return dropped ? stringify(o) : (S && S.graphStyles) || '';
    }

    /**
     * @param {?Object} S Settings.
     * @returns {number} the first style index without a style (1 to MAX_STYLES - 1), -1 with
     *   MAX_STYLES styles
     */
    function freeSlot(S) {
        var styles = parse(S).styles;
        for (var k = 1; k < MAX_STYLES; k++) {
            if (!styles[k]) { return k; }
        }
        return -1;
    }

    /**
     * Delete style k: its values and name go, and every screen that drew it draws the first
     * style at the length it drew (screenLength, kept as the screen's own: THE LENGTH) and with the
     * display it drew (kept as the screen's own: THE DISPLAY). The other styles keep their slots (a
     * later new style takes the free one). Mutates S.
     * @param {Object} S Settings.
     * @param {number} k A style index, 1 to MAX_STYLES - 1.
     * @returns {number[]} the view slots that drew it (for an Undo)
     */
    function deleteStyle(S, k) {
        var moved = [];
        if (!(k > 0 && k < MAX_STYLES)) { return moved; }
        for (var i = 0; i < SCREENS; i++) {
            if (S['viewStyle' + i] === String(k + 1)) {
                S[VC.GRAPH_LENGTH_KEY + i] = screenLength(S, i);
                graphDisplay.write(S, i, graphDisplay.drawn(graphDisplay.over(settingsFor(S, k), graphDisplay.ofScreen(S, i))));
                S['viewStyle' + i] = '1';
                moved.push(i);
            }
        }
        S.graphStyles = withStyle(S, k, null);
        return moved;
    }

    /**
     * A Forecast length as stored in a style (forecastHours: THE LENGTH's fallback): a stored
     * length as it is, an absent or unknown one as 24 hours, as the phone reads it
     * (forecast-span-hours.js storedHours).
     * @param {?Object} Sk A style's settings (settingsFor).
     * @returns {string} one of LENGTHS
     */
    function storedLength(Sk) {
        var v = String(Sk && Sk.forecastHours);
        return LENGTHS.indexOf(v) !== -1 ? v : DAY_LENGTH;
    }

    /**
     * The Forecast length a view's forecast graph draws (THE LENGTH): the screen's own
     * (graphLength), else the one its style stores (a screen stored before the length was the
     * screen's, a preset's).
     * @param {?Object} S Settings.
     * @param {?Object} v A compiled view (view-cycle.js), its graphStyle the style it draws.
     * @returns {string} one of LENGTHS
     */
    function lengthOf(S, v) {
        var own = String(v && v.graphLength);
        return LENGTHS.indexOf(own) !== -1 ? own : storedLength(settingsFor(S || {}, (v && v.graphStyle) || 0));
    }

    /**
     * Screen i's Forecast length from its keys (lengthOf over the custom layout's per-view keys):
     * viewLength<i>, else the length stored in the style its viewStyle names (the first where that
     * style does not exist).
     * @param {?Object} S Settings.
     * @param {number} i View slot.
     * @returns {string} one of LENGTHS
     */
    function screenLength(S, i) {
        var T = S || {}, k = VC.GRAPH_STYLE_CODE[T['viewStyle' + i]] || 0;
        return lengthOf(T, { graphLength: T[VC.GRAPH_LENGTH_KEY + i], graphStyle: exists(T, k) ? k : 0 });
    }

    /**
     * A style's settings at a Forecast length: settingsFor's, the length laid over the one it
     * stores (the same object while they agree).
     * @param {Object} Sk A style's settings (settingsFor).
     * @param {string} len A Forecast length (LENGTHS).
     * @returns {Object}
     */
    function atLength(Sk, len) {
        return storedLength(Sk) === len ? Sk : Object.assign({}, Sk, { forecastHours: len });
    }

    /**
     * The settings a view's forecast graph draws (THE LENGTH, THE DISPLAY): its style's
     * (settingsFor) at the view's length (lengthOf), with the view's own display laid over
     * (graph-display.js over). For every packer, preview and picture of a screen's graph.
     * @param {Object} S Settings.
     * @param {?Object} v A compiled view, as the watch draws it (drawnCycle: its graphStyle a
     *   style that exists, its display only where the watch has styles).
     * @returns {Object} S, a style's settings, or a copy at the screen's length and display
     */
    function graphSettings(S, v) {
        return graphDisplay.over(atLength(settingsFor(S, (v && v.graphStyle) || 0), lengthOf(S, v)),
            graphDisplay.ofView(v));
    }
    /**
     * @param {?Object} v A compiled view.
     * @returns {boolean} whether it draws the forecast graph (the body, or the top band's graph)
     */
    function hasForecast(v) {
        return Boolean(v) && (v.body === VC.BODY_FC
            || (v.top === VC.TOP_GRAPH && (v.topKind || 0) === VC.TOP_KIND_FORECAST));
    }

    /**
     * A view cycle with each view's graph style as the watch draws it, still by style index:
     * dropped on a watch without styles (only emery has them: env.graphStyles) and where the
     * style does not exist; a screen's own display (THE DISPLAY) dropped on a watch without
     * styles too, which draws the flat keys' on every screen. A view that changes is a copy; the
     * rest are the cycle's own.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Array<?Object>} cycle view-cycle.js resolveViewCycle (or screensCycle) result.
     * @returns {Array<?Object>}
     */
    function drawnCycle(S, env, cycle) {
        var on = Boolean(env && env.graphStyles);
        var styles = parse(S).styles;
        return cycle.map(function (v) {
            var style = Boolean(v && v.graphStyle) && !(on && styles[v.graphStyle]);
            var display = Boolean(v && v.graphDisplay) && !on;
            if (!style && !display) { return v; }
            var c = VC.cloneSpec(v);
            if (style) { delete c.graphStyle; }
            if (display) { delete c.graphDisplay; }
            return c;
        });
    }

    /**
     * The styles a cycle's forecast graphs draw (drawnCycle's), ascending.
     * @param {Array<?Object>} drawn drawnCycle's result.
     * @returns {number[]}
     */
    function shownIn(drawn) {
        var out = [];
        drawn.forEach(function (v) {
            if (!hasForecast(v)) { return; }
            var k = v.graphStyle || 0;
            if (out.indexOf(k) === -1) { out.push(k); }
        });
        return out.sort(function (a, b) { return a - b; });
    }

    /**
     * The watch slot each shown style draws from (see THE WATCH'S SLOTS above): a style below
     * WATCH_SLOTS keeps its own, the others take the free ones in order. A style past the
     * slots (more shown than the watch keeps, which three screens cannot show) gets none.
     * @param {number[]} shown The shown styles, ascending (stylesShown).
     * @returns {Object<string, number>} style index -> slot
     */
    function slotsFor(shown) {
        var out = {}, taken = [], next = 0;
        shown.forEach(function (k) {
            if (k < WATCH_SLOTS) { out[k] = k; taken.push(k); }
        });
        shown.forEach(function (k) {
            if (k < WATCH_SLOTS) { return; }
            while (taken.indexOf(next) !== -1) { next++; }
            if (next < WATCH_SLOTS) { out[k] = next; taken.push(next); }
        });
        return out;
    }

    /**
     * The graphs a drawn cycle's forecast graphs draw (THE LENGTH, THE DISPLAY): each pair of a
     * style and a Forecast length once per display (graph-display.js sameLook), with the views that
     * draw it and, where its first screen has a display of its own, that (display), ascending by
     * style and, within a style, in the order of the first screen that draws each. Each has its
     * watch slot (see THE WATCH'S SLOTS above): a style below WATCH_SLOTS keeps its own for its
     * first graph, every other graph takes the free ones in order (so a style at one length takes
     * the slot slotsFor gives it). Three screens draw three graphs at most, and each gets a slot.
     * @param {?Object} S Settings.
     * @param {Array<?Object>} drawn drawnCycle's result.
     * @returns {Array<{style: number, length: string, views: number[], slot: number,
     *   display: (Object|undefined)}>} slot -1 past the watch's slots (more graphs than three
     *   screens can show)
     */
    function graphsIn(S, drawn) {
        var out = [], looks = [];
        drawn.forEach(function (v, i) {
            if (!hasForecast(v)) { return; }
            var k = v.graphStyle || 0, len = lengthOf(S, v), own = graphDisplay.ofView(v), at = -1;
            var look = graphSettings(S || {}, v);
            out.forEach(function (g, n) {
                if (g.style === k && g.length === len && graphDisplay.sameLook(looks[n], look)) { at = n; }
            });
            if (at === -1) {
                var g = { style: k, length: len, views: [i], slot: -1 };
                if (own) { g.display = own; }
                out.push(g);
                looks.push(look);
            } else {
                out[at].views.push(i);
            }
        });
        // Stable by style: a style's lengths keep the order of their first screens.
        out = out.map(function (g, n) { return { g: g, n: n }; }).sort(function (a, b) {
            return a.g.style - b.g.style || a.n - b.n;
        }).map(function (x) { return x.g; });
        var taken = [], next = 0;
        out.forEach(function (g, n) {
            var first = n === 0 || out[n - 1].style !== g.style;
            if (first && g.style < WATCH_SLOTS) { g.slot = g.style; taken.push(g.style); }
        });
        out.forEach(function (g) {
            if (g.slot !== -1) { return; }
            while (taken.indexOf(next) !== -1) { next++; }
            if (next < WATCH_SLOTS) { g.slot = next; taken.push(next); }
        });
        return out;
    }

    /**
     * A view cycle as the watch is sent it: each view's graph as the watch draws it (drawnCycle:
     * its style, at its length) in its watch slot (graphsIn), the first slot by no field at all.
     * A view that changes is a copy; the rest are the cycle's own.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Array<?Object>} cycle view-cycle.js resolveViewCycle (or screensCycle) result.
     * @returns {Array<?Object>}
     */
    function wireCycle(S, env, cycle) {
        var drawn = drawnCycle(S, env, cycle);
        // A watch without styles draws one graph, the flat look, at the hours it is sent.
        if (!(env && env.graphStyles)) { return drawn; }
        var slotOf = {};
        graphsIn(S, drawn).forEach(function (g) {
            g.views.forEach(function (i) { slotOf[i] = g.slot > 0 ? g.slot : 0; });
        });
        return drawn.map(function (v, i) {
            var slot = slotOf[i] || 0;
            if (!v || !hasForecast(v) || (v.graphStyle || 0) === slot) { return v; }
            var c = VC.cloneSpec(v);
            if (slot) { c.graphStyle = slot; } else { delete c.graphStyle; }
            return c;
        });
    }

    /**
     * The styles the screens' forecast graphs draw, off the views the watch runs
     * (resolveViewCycle, through drawnCycle), ascending. [0] on a watch without styles while a
     * screen shows the forecast; [] while none does.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {number[]}
     */
    function stylesShown(S, env) {
        return shownIn(drawnCycle(S, env, VC.resolveViewCycle(S || {}, env)));
    }

    /**
     * The graphs the screens' forecast graphs draw, off the views the watch runs (graphsIn over
     * resolveViewCycle, through drawnCycle): each style at each Forecast length once, with its
     * views and its watch slot. None on a watch without styles (only emery has them:
     * env.graphStyles), which draws one graph at the hours it is sent.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {Array<{style: number, length: string, views: number[], slot: number}>}
     */
    function graphsShown(S, env) {
        if (!(env && env.graphStyles)) { return []; }
        return graphsIn(S || {}, drawnCycle(S, env, VC.resolveViewCycle(S || {}, env)));
    }

    /**
     * The settings each view's forecast graph draws, off the views the watch runs (graphSettings
     * over resolveViewCycle, through drawnCycle), one per view: null for a view without the
     * forecast graph (or a screen the watch skips).
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {Array<?Object>}
     */
    function viewGraphs(S, env) {
        var T = S || {};
        return drawnCycle(T, env, VC.resolveViewCycle(T, env)).map(function (v) {
            return hasForecast(v) ? graphSettings(T, v) : null;
        });
    }

    /**
     * The settings a graph the screens show draws (graphsShown's): its style's at its length, with
     * its display laid over (THE DISPLAY).
     * @param {Object} S Settings.
     * @param {{style: number, length: string, display: (Object|undefined)}} g A graph.
     * @returns {Object}
     */
    function pairSettings(S, g) {
        return graphDisplay.over(atLength(settingsFor(S, g.style), g.length), g.display);
    }

    /**
     * Whether the graphs the screens show need their records (ONLY WHAT IS SHOWN COUNTS): a style
     * other than the first, the first style at two lengths or with two displays, or a graph that
     * draws grid lines (ADR 0013), the days (ADR 0014) or another display than the flat keys' (THE
     * DISPLAY: a screen's own), which only a record carries.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {Array<{style: number, length: string}>} graphs graphsShown's.
     * @returns {boolean}
     */
    function recordsRide(S, env, graphs) {
        if (graphs.length > 1) { return true; }
        return graphs.some(function (g) {
            var Sk = pairSettings(S, g);
            return g.style > 0 || forecastAxis.gridDrawn(Sk, env) || spanHours.storedDays(Sk, env) > 0
                || !graphDisplay.sameLook(Sk, S);
        });
    }

    /**
     * The graphs whose records the watch is sent (recordsRide), each in its slot: every graph the
     * screens show, or none.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {Array<{style: number, length: string, views: number[], slot: number}>}
     */
    function graphsSent(S, env) {
        var graphs = graphsShown(S, env);
        return recordsRide(S || {}, env, graphs) ? graphs : [];
    }

    /**
     * The styles whose records the watch is sent: every shown style while one of them is not
     * the first, else none (the watch then draws the first style's look, the flat tuples, on
     * every screen, as before graph styles).
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {number[]} ascending
     */
    function stylesSent(S, env) {
        var shown = stylesShown(S, env);
        for (var i = 0; i < shown.length; i++) {
            if (shown[i] > 0) { return shown; }
        }
        return [];
    }

    /**
     * The styles whose records the watch is sent (ADR 0013, ADR 0016): stylesSent's, and while
     * none of those but the first style shows at two lengths or a shown graph draws grid lines
     * (forecast-axis.js gridDrawn) or the days, every shown style, the first alone included: those
     * ride the record alone (recordsRide).
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {number[]} ascending
     */
    function recordsSent(S, env) {
        var out = [];
        graphsSent(S, env).forEach(function (g) {
            if (out.indexOf(g.style) === -1) { out.push(g.style); }
        });
        return out;
    }

    /**
     * The graphs the screens show that are days graphs (ADR 0014: a Forecast length of 3 days or
     * 5 days on a known emery, forecast-span-hours.js storedDays), each with its style and days. A
     * days graph's record always rides (recordsRide): the watch reads its hours byte to draw the
     * days series.
     * @param {?Object} S Settings.
     * @param {?Object} env Platform env.
     * @returns {Array<{style: number, days: number}>} ascending by style
     */
    function daysShown(S, env) {
        var out = [];
        graphsShown(S, env).forEach(function (g) {
            var days = spanHours.storedDays(pairSettings(S, g), env);
            if (days) { out.push({ style: g.style, days: days }); }
        });
        return out;
    }

    /**
     * How many of a graph's lines the watch draws: all TRENDS where it draws the line styles (an
     * unknown watch too), else the first two (line-style.js firstDrawnLine's allLines).
     * @param {?Object} env Platform env.
     * @returns {number}
     */
    function linesDrawn(env) {
        return drawFrom.capable(env) ? TRENDS : 2;
    }

    /**
     * The series each line of a style draws on this watch: its effective metric (line-style.js
     * effectiveLineMetric: an off line or a repeat of an earlier line's pick draws nothing; so
     * does a line past the ones the watch draws, linesDrawn), whether it draws it as a stripe,
     * which needs a watch that draws the line styles, and whether it shows it Show: Alert, which
     * needs a watch with Alert settings (line-alert.js capable 'onDemand').
     * @param {Object} Sk A style's settings (settingsFor).
     * @param {?Object} env Platform env.
     * @returns {Array<?{metric: string, stripe: boolean, alert: boolean}>} one per line
     *   SECOND..FIFTH
     */
    function seriesOf(Sk, env) {
        var drawn = linesDrawn(env), styled = drawn === TRENDS, alerts = lineAlert.capable(env, 'onDemand');
        return lineStyle.FORECAST_LINES.map(function (line, i) {
            var metric = i < drawn ? lineStyle.effectiveLineMetric(Sk, line.key) : null;
            if (!metric) { return null; }
            return { metric: metric, stripe: styled && lineStyle.isStripeStyle(Sk, line.styleKey),
                alert: alerts && lineAlert.showsAlert(Sk, metric) };
        });
    }

    /**
     * Whether two series are one (THE UNION): the same metric, drawn the same way.
     * @param {?{metric: string, stripe: boolean, alert: boolean}} a A series.
     * @param {?{metric: string, stripe: boolean, alert: boolean}} b A series.
     * @returns {boolean}
     */
    function sameSeries(a, b) {
        return Boolean(a && b) && a.metric === b.metric && a.stripe === b.stripe && Boolean(a.alert) === Boolean(b.alert);
    }

    /**
     * @param {Array<?Object>} rows The rows so far.
     * @param {{metric: string, stripe: boolean, alert: boolean}} s A series.
     * @returns {number} the row that carries it, -1 when none does
     */
    function rowOf(rows, s) {
        for (var t = 0; t < rows.length; t++) {
            if (sameSeries(rows[t], s)) { return t; }
        }
        return -1;
    }

    /**
     * How many of the weather message's rows the styles' series take between them (THE
     * UNION): the distinct series their lines draw. More than ROWS do not fit.
     * @param {Object[]} list The styles' settings (settingsFor), one per style.
     * @param {?Object} env Platform env.
     * @returns {number}
     */
    function rowsNeeded(list, env) {
        var rows = [];
        list.forEach(function (Sk) {
            seriesOf(Sk, env).forEach(function (s) {
                if (s && rowOf(rows, s) === -1) { rows.push(s); }
            });
        });
        return rows.length;
    }

    /**
     * Lay the styles' series into the weather message's five rows (see THE UNION above), in
     * the order given: the first style keeps its own rows when it is in the list.
     * @param {Object} S Settings.
     * @param {?Object} env Platform env.
     * @param {number[]} styles Style indices, ascending.
     * @returns {{rows: Array<?{metric: string, stripe: boolean, alert: boolean}>, maps: Object<string, number[]>}}
     *   rows: the series each row carries (null: none), ROWS of them, the spare last; maps: by
     *   style index, the row + 1 each of its lines SECOND..FIFTH reads, 0 for a line that is
     *   off or dropped.
     */
    function assign(S, env, styles) {
        var rows = [];
        var maps = {};
        for (var t = 0; t < ROWS; t++) { rows.push(null); }
        styles.forEach(function (k) {
            var series = seriesOf(settingsFor(S, k), env);
            maps[k] = series.map(function (s, j) {
                if (!s) { return 0; }
                // The row that carries the series already, else its own line's row while that
                // is free (so the first style's rows are its own), else the first free one.
                var row = rowOf(rows, s);
                if (row === -1) { row = rows[j] === null ? j : rows.indexOf(null); }
                if (row === -1) { return 0; }   // a sixth series: dropped
                rows[row] = s;
                return row + 1;
            });
        });
        return { rows: rows, maps: maps };
    }

    var api = {
        MAX_STYLES: MAX_STYLES,
        TEMPLATES: TEMPLATES,
        ALL_STYLES: ALL_STYLES,
        WATCH_SLOTS: WATCH_SLOTS,
        TRENDS: TRENDS,
        ROWS: ROWS,
        GOVERNED: GOVERNED,
        SHARED: SHARED,
        parse: parse,
        exists: exists,
        count: count,
        name: name,
        defaultName: defaultName,
        settingsFor: settingsFor,
        valuesOf: valuesOf,
        stringify: stringify,
        rewriteStoredStyles: rewriteStoredStyles,
        leanItem: leanItem,
        fullItem: fullItem,
        healItem: healItem,
        withStyle: withStyle,
        withName: withName,
        isTemplate: isTemplate,
        styleOf: styleOf,
        codeOf: VC.styleCode,
        lookOf: lookOf,
        withTemplate: withTemplate,
        freeTemplate: freeTemplate,
        pruneTemplates: pruneTemplates,
        freeSlot: freeSlot,
        deleteStyle: deleteStyle,
        hasForecast: hasForecast,
        LENGTHS: LENGTHS,
        storedLength: storedLength,
        lengthOf: lengthOf,
        screenLength: screenLength,
        atLength: atLength,
        graphSettings: graphSettings,
        pairSettings: pairSettings,
        drawnCycle: drawnCycle,
        slotsFor: slotsFor,
        graphsIn: graphsIn,
        wireCycle: wireCycle,
        stylesShown: stylesShown,
        graphsShown: graphsShown,
        graphsSent: graphsSent,
        viewGraphs: viewGraphs,
        stylesSent: stylesSent,
        recordsSent: recordsSent,
        daysShown: daysShown,
        linesDrawn: linesDrawn,
        seriesOf: seriesOf,
        sameSeries: sameSeries,
        rowsNeeded: rowsNeeded,
        assign: assign
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/line-style.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.GraphStyles = api;
    }
})();
