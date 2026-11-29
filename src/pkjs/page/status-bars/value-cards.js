// src/pkjs/page/status-bars/value-cards.js — ES5. The text card of a dialog that writes a text
// with values in it (the canvas's TextCard): a Plugin value slot's Slot text, and later a
// countdown alert's Alert text. Its rows, as cardHtml draws them:
//   - the Values head;
//   - a row for each value, with what it shows now;
//   - the text in a field where each value is a chip (its name, its place in its plugin's list,
//     and × to take it out) among the user's own words, and under it what the watch shows of it
//     and how many of the slot's letters that takes, then the help.
// The holder (plugin-value-page.js) says what each part holds (CardModel) and writes the settings.
//
// The field is a contenteditable box: the user types around the chips, and a chip goes as one
// piece. It writes the text with a token for each chip ('{1}' for the first value), the user's
// braces doubled, as plugin-value-slots.js piecesOf reads it (textOfNodes). A value goes only
// where the user takes its chip out (× or deleting it: afterEdit); a value no token names stays.
// While the user types, the page is never drawn again: that would take the field, its caret and
// the phone's keyboard away. The holder draws the rows and the watch line again in place
// (refresh), and the dialog's pinned bars (the engine's repaintPin).
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings
// page (scripts/build-config-page.js APP_FILES, after plugin-value-slots.js; window.ValueCards).
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var slots = node ? require('../../status-bars/domain/plugin-value-slots.js') : window.PluginValueSlots;

    /** What the field puts between two chips, and before or after one at either end: room for the caret. */
    var CARET_ROOM = '\u200b';

    /**
     * A card's parts, as the holder says them.
     * @typedef {Object} CardModel
     * @property {string} id What the card writes for (a slot's settings key): its field, rows and
     *   watch line carry it, and Take out's argument starts with it.
     * @property {string} label The text's name ('Slot text').
     * @property {Array<{name: string, shown: string}>} rows A row for each value: its name and
     *   what it shows now.
     * @property {?Array<Object>} pieces The text's pieces (fieldPieces), each token a chip with
     *   its name and place; null for a card that draws no field (the Icon look prints no text).
     * @property {string} watch The line under the field (watchLine), HTML.
     * @property {string} help The help line, HTML.
     * @property {string} takeOut The action a chip's × runs (PConf.actions), its argument the id,
     *   '/' and the value's number.
     */

    /**
     * The pieces of a text as its field draws them: the user's words, and a chip for each token
     * that names one of the values. A token past the values names none, and draws nothing.
     * @param {string} text A text (plugin-value-slots.js textOf).
     * @param {number} count How many values there are.
     * @param {function(number): {name: string, place: string}} chipOf A token's chip: its value's
     *   name and its place in its plugin's list ('' for none), by the value's number.
     * @returns {Array<{words: string}|{token: number, name: string, place: string}>}
     */
    function fieldPieces(text, count, chipOf) {
        return slots.piecesOf(text).filter(function (piece) {
            return !piece.token || piece.token <= count;
        }).map(function (piece) {
            var chip = piece.token ? chipOf(piece.token) : null;
            return chip ? { token: piece.token, name: chip.name, place: chip.place } : piece;
        });
    }

    /**
     * @param {string} id What the card writes for. @param {Object} piece A token's piece.
     * @param {string} takeOut Take out's action.
     * @returns {string} Its chip: the value's name, its place, and × to take it out.
     */
    function chipHtml(id, piece, takeOut) {
        return '<span class="vchip" contenteditable="false" data-vt="' + piece.token + '">' + html.esc(piece.name)
            + (piece.place ? '<span class="vp">' + html.esc(piece.place) + '</span>' : '')
            + '<button type="button" class="vx" tabindex="-1" data-action="' + html.esc(takeOut)
            + '" data-action-arg="' + html.esc(id + '/' + piece.token) + '" aria-label="Take out '
            + html.esc(piece.name) + '">\u00d7</button></span>';
    }

    /**
     * The field: the user's words as they are, each value as its chip (chipHtml), and room for the
     * caret between two chips and beside one at either end (CARET_ROOM, which the field never
     * writes into the text).
     * @param {CardModel} model The card.
     * @returns {string} HTML.
     */
    function fieldHtml(model) {
        var inner = '';
        var lastChip = true;
        model.pieces.forEach(function (piece) {
            if (piece.token) {
                inner += (lastChip ? CARET_ROOM : '') + chipHtml(model.id, piece, model.takeOut);
            } else {
                inner += html.esc(piece.words);
            }
            lastChip = Boolean(piece.token);
        });
        if (lastChip && model.pieces.length) { inner += CARET_ROOM; }
        return '<div class="value-field" contenteditable="true" role="textbox" spellcheck="false" aria-label="'
            + html.esc(model.label) + '" data-vf="' + html.esc(model.id) + '">' + inner + '</div>';
    }

    /**
     * @param {CardModel} model The card.
     * @returns {string} Its value rows: each one's name and what it shows now; a line that there is
     *   none for a card without one.
     */
    function rowsHtml(model) {
        if (!model.rows.length) { return '<div class="row vrow nbl"><span class="vv">None yet.</span></div>'; }
        return model.rows.map(function (row, i) {
            return '<div class="row vrow' + (i < model.rows.length - 1 ? ' nbl' : '') + '"><span class="vn">'
                + html.esc(row.name) + '</span><span class="vv">' + html.esc(row.shown) + '</span></div>';
        }).join('');
    }

    /**
     * The card's rows: the Values head, the value rows, then the text: its label, the field, the
     * watch line and the help; without a field, the watch line alone.
     * @param {CardModel} model The card.
     * @returns {string} HTML.
     */
    function cardHtml(model) {
        var id = html.esc(model.id);
        var text = '<div class="hint ow" data-vw="' + id + '">' + model.watch + '</div>'
            + (model.help ? '<div class="hint">' + model.help + '</div>' : '');
        return '<div class="subhdr grp vhead"><span>Values</span></div>'
            + '<div data-vr="' + id + '">' + rowsHtml(model) + '</div>'
            + (model.pieces ? '<div class="row stack vtext"><div class="lbl">' + html.esc(model.label) + '</div>'
                + '<div>' + fieldHtml(model) + text + '</div></div>'
                : '<div class="row vtext">' + text + '</div>');
    }

    /**
     * The line under the field: what the watch shows, and how many of the slot's letters (its
     * bytes) that takes.
     * @param {string} shown What the watch shows now, as it writes it.
     * @param {number} room The bytes it takes in the slot (plugin-value-text.js roomOf).
     * @param {number} cap The slot's bytes.
     * @param {string} [after] A sentence after it, HTML ('' for none).
     * @returns {string} HTML.
     */
    function watchLine(shown, room, cap, after) {
        return 'On the watch: <b>' + html.esc(shown) + '</b>, ' + room + ' of ' + cap + ' letters.'
            + (after ? ' ' + after : '');
    }

    /**
     * A field's text, as the settings keep it: its words with each brace doubled (asText), and a
     * token for each chip. A line break or a tab is a blank, so is a no-break space (a browser
     * writes one for a blank it would otherwise drop), and the caret's room is left out.
     * @param {Object} el The field, or any node in it (a DOM node: childNodes, nodeType,
     *   nodeValue, getAttribute, tagName).
     * @returns {string}
     */
    function textOfNodes(el) {
        var out = '';
        var nodes = el.childNodes || [];
        for (var i = 0; i < nodes.length; i++) {
            var n = nodes[i];
            if (n.nodeType === 3) {
                out += slots.asText(String(n.nodeValue).replace(/\u200b/g, '').replace(/[\u00a0\r\n\t]/g, ' '));
            } else if (n.nodeType === 1 && n.getAttribute('data-vt')) {
                out += '{' + n.getAttribute('data-vt') + '}';
            } else if (n.nodeType === 1 && n.tagName === 'BR') {
                out += ' ';
            } else if (n.nodeType === 1) {
                // A box the browser wrapped words in as they were typed (a div, a span).
                out += textOfNodes(n);
            }
        }
        return out;
    }

    /**
     * @param {string} text A text. @returns {Object<string, boolean>} The values its tokens name,
     *   by number.
     */
    function tokensIn(text) {
        var out = {};
        slots.piecesOf(text).forEach(function (piece) { if (piece.token) { out[piece.token] = true; } });
        return out;
    }

    /**
     * A text cut to TEXT_MAX characters at the end of its words, a token whole or not at all.
     * @param {Array<Object>} pieces Its pieces (piecesOf), each token as the number it is written with.
     * @returns {string} The text.
     */
    function capped(pieces) {
        var out = '';
        pieces.forEach(function (piece) {
            var token = piece.token ? '{' + piece.token + '}' : '';
            if (token) {
                if (out.length + token.length <= slots.TEXT_MAX) { out += token; }
                return;
            }
            for (var i = 0; i < piece.words.length; i++) {
                var c = slots.asText(piece.words.charAt(i));
                if (out.length + c.length > slots.TEXT_MAX) { return; }
                out += c;
            }
        });
        return out;
    }

    /**
     * A text and its values after an edit: a value whose every token the edit took out goes, and
     * the tokens after it count one less; a value no token named before stays. At most TEXT_MAX
     * characters (capped).
     * @param {string} before The text before the edit.
     * @param {string} text The text the edit wrote.
     * @param {Array<?Object>} values The values before (plugin-value-slots.js SlotValue).
     * @returns {{text: string, values: Array<?Object>, renumbered: Object<string, number>}} The
     *   text, the values left, and each one's number now by its number before (renumberChips).
     */
    function afterEdit(before, text, values) {
        var had = tokensIn(before);
        var has = tokensIn(text);
        var kept = [];
        var renumbered = {};
        values.forEach(function (value, i) {
            if (had[i + 1] && !has[i + 1]) { return; }
            kept.push(value);
            renumbered[i + 1] = kept.length;
        });
        return { values: kept, renumbered: renumbered, text: capped(slots.piecesOf(text).filter(function (piece) {
            return !piece.token || renumbered[piece.token];
        }).map(function (piece) {
            return piece.token ? { token: renumbered[piece.token] } : piece;
        })) };
    }

    /**
     * Number a card's chips again in place once a value went (afterEdit), so the field writes
     * each value's token as the settings number it now: each chip's token and its ×'s argument.
     * @param {Object} host The element the card is in (the dialog).
     * @param {string} id What the card writes for.
     * @param {Object<string, number>} renumbered Each value's number now, by its number before.
     * @returns {void}
     */
    function renumberChips(host, id, renumbered) {
        var field = host.querySelector('[data-vf="' + id + '"]');
        var chips = field ? field.querySelectorAll('[data-vt]') : [];
        for (var i = 0; i < chips.length; i++) {
            var n = renumbered[chips[i].getAttribute('data-vt')];
            var x = chips[i].querySelector('[data-action-arg]');
            if (!n) { continue; }
            chips[i].setAttribute('data-vt', String(n));
            if (x) { x.setAttribute('data-action-arg', id + '/' + n); }
        }
    }

    /**
     * A text and its values with one value taken out (its chip's ×): the value, its tokens and
     * one blank of the two that met where a token was; the tokens after it count one less.
     * @param {string} text The text. @param {Array<?Object>} values Its values.
     * @param {number} n The value's number, 1 for the first.
     * @returns {{text: string, values: Array<?Object>}}
     */
    function takeOut(text, values, n) {
        var out = [];
        var dropped = false;
        slots.piecesOf(text).forEach(function (piece) {
            var last = out[out.length - 1];
            var words;
            if (piece.token === n) {
                dropped = true;
                return;
            }
            if (piece.token) {
                out.push({ token: piece.token > n ? piece.token - 1 : piece.token });
            } else {
                words = dropped && (!last || /\s$/.test(last.words || '')) ? piece.words.replace(/^\s/, '') : piece.words;
                if (words) { out.push({ words: words }); }
            }
            dropped = false;
        });
        return { text: capped(out), values: values.slice(0, n - 1).concat(values.slice(n)) };
    }

    /**
     * Listen to every card's field on the page, once: a change of its text goes to onEdit as it is
     * typed (input; keyup too, for an old WebView without input on a contenteditable box). The
     * field takes no line break (Enter), and a paste as plain text.
     * @param {Object} doc The document.
     * @param {function(string, string): void} onEdit Handed the field's id and its text.
     * @returns {void}
     */
    function wireFields(doc, onEdit) {
        /** @param {Object} e An event. @returns {?Object} The field it happened in, or null. */
        function fieldOf(e) {
            return e.target && e.target.closest ? e.target.closest('[data-vf]') : null;
        }
        /** @param {Object} e An input or keyup. @returns {void} */
        function edited(e) {
            var field = fieldOf(e);
            if (field) { onEdit(field.getAttribute('data-vf'), textOfNodes(field)); }
        }
        doc.addEventListener('input', edited, true);
        doc.addEventListener('keyup', edited, true);
        doc.addEventListener('keydown', function (e) {
            if ((e.key === 'Enter' || e.keyCode === 13) && fieldOf(e)) { e.preventDefault(); }
        }, true);
        doc.addEventListener('paste', function (e) {
            var data = e.clipboardData || (typeof window !== 'undefined' ? window.clipboardData : null);
            var text = data && data.getData ? data.getData('text') : '';
            if (!fieldOf(e) || !text || !doc.execCommand) { return; }
            e.preventDefault();
            doc.execCommand('insertText', false, text.replace(/[\r\n\t]+/g, ' '));
        }, true);
    }

    /**
     * Draw a card's value rows and watch line again in place, its field left as it is.
     * @param {Object} host The element the card is in (the dialog).
     * @param {CardModel} model The card.
     * @returns {void}
     */
    function refresh(host, model) {
        var rows = host.querySelector('[data-vr="' + model.id + '"]');
        var watch = host.querySelector('[data-vw="' + model.id + '"]');
        if (rows) { rows.innerHTML = rowsHtml(model); }
        if (watch) { watch.innerHTML = model.watch; }
    }

    var api = { fieldPieces: fieldPieces, cardHtml: cardHtml, watchLine: watchLine, textOfNodes: textOfNodes,
        afterEdit: afterEdit, renumberChips: renumberChips, takeOut: takeOut, wireFields: wireFields,
        refresh: refresh };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.ValueCards = api; }
})();
