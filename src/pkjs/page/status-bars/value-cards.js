// src/pkjs/page/status-bars/value-cards.js — ES5. The text card of a dialog that writes a text
// with values in it (the canvas's TextCard): a Plugin value slot's Slot text, and later a
// countdown alert's Alert text. Its rows, as cardHtml draws them:
//   - the Values head;
//   - a row for each value, with what it shows now;
//   - the text in a field where each value is a chip (its name, its place in its plugin's list,
//     and × to take it out) among the user's own words, and under it what the watch shows of it
//     and how many of the slot's characters that takes, then the help.
// A tap on a value's row, or on its chip's name, opens the value's screen (the canvas's
// AltValue), which screenHtml draws: how it picks its entry, the plugin's read, a row for each
// place in the plugin's list, its Format and Decimals as chips, and a line under them.
// The holder (plugin-value-page.js) says what each part holds (CardModel, ScreenModel) and writes
// the settings.
//
// The field is a contenteditable box: the user types around the chips, and a chip goes as one
// piece. It writes the text with a token for each chip ('{1}' for the first value), the user's
// braces doubled, as plugin-value-slots.js piecesOf reads it (textOfNodes). A value goes only
// where the user takes its chip out (× or deleting it: afterEdit); a value no token names stays.
// The Values head's Add value opens the holder's list of plugins (its data-select), and a value
// picked there goes in where the caret was in the field as the button was pressed (takeCaret,
// addValue), else at the end: the press takes the focus from the field, and the field is drawn
// anew while the lists are open.
// While the user types, the page is never drawn again: that would take the field, its caret and
// the phone's keyboard away. The holder draws the rows and the watch line again in place
// (refresh), and the dialog's pinned bars (the engine's repaintPin). The field takes TEXT_MAX
// characters at most: what is typed past them goes again as it is typed, a chip never (fitTyped),
// and the field is drawn anew with the caret where it was (writeField).
//
// Dual-context: a CommonJS module in the tests, a plain concatenated <script> in the settings
// page (scripts/build-config-page.js APP_FILES, after plugin-value-slots.js; window.ValueCards).
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var kit = node ? require('../../config-ui/lib/ui.js') : PConf.ui;
    var slots = node ? require('../../status-bars/domain/plugin-value-slots.js') : window.PluginValueSlots;

    /** What the field puts between two chips, and before or after one at either end: room for the caret. */
    var CARET_ROOM = '\u200b';
    /** A character of the user's words: one UTF-16 unit, or the two of an emoji. */
    var CHAR = /[\ud800-\udbff][\udc00-\udfff]|[\s\S]/g;

    /** @param {string} words Words. @returns {Array<string>} Their characters, each whole (CHAR). */
    function charsOf(words) {
        return words.match(CHAR) || [];
    }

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
     * @property {string} [screen] The sheet id of a value's screen: a tap on a value's row or on
     *   its chip's name opens it for the value (data-edit-sheet, its argument the id, '/' and the
     *   value's number); none, and neither opens anything.
     * @property {{key: (string|undefined), sheet: (string|undefined), off: boolean}} [add] The
     *   Values head's Add value: the list it opens (key, the engine's data-select), or the dialog
     *   (sheet, its data-edit-sheet), and whether it is greyed out (the help says why).
     */

    /**
     * The pieces of a text as its field draws them: the user's words, and a chip for each token
     * that names one of the values. A token past the values names none, and draws nothing.
     * @param {string} text A text (plugin-value-slots.js textOf).
     * @param {number} count How many values there are.
     * @param {function(number): {name: string, place: string, row: (string|undefined)}} chipOf A
     *   token's chip, by the value's number: its value's name, its place in its plugin's list ('' for
     *   none), and its row's name, which says both (its name where it brings none).
     * @returns {Array<{words: string}|{token: number, name: string, place: string, row: string}>}
     */
    function fieldPieces(text, count, chipOf) {
        return slots.piecesOf(text).filter(function (piece) {
            return !piece.token || piece.token <= count;
        }).map(function (piece) {
            var chip = piece.token ? chipOf(piece.token) : null;
            return chip ? { token: piece.token, name: chip.name, place: chip.place, row: chip.row || chip.name } : piece;
        });
    }

    /**
     * @param {CardModel} model The card. @param {number} n A value's number, 1 for the first.
     * @returns {string} The sheet id of the value's screen (model.screen), '' for none.
     */
    function screenOf(model, n) {
        return model.screen ? model.screen + ':' + model.id + '/' + n : '';
    }

    /**
     * @param {CardModel} model The card. @param {Object} piece A token's piece.
     * @returns {string} Its chip: the value's name, which opens its screen (screenOf), its place,
     *   and × to take it out, which a screen reader names by the value's row, place and all: two
     *   values of one plugin may differ only by their places.
     */
    function chipHtml(model, piece) {
        var name = html.esc(piece.name);
        var screen = screenOf(model, piece.token);
        return '<span class="vchip" contenteditable="false" data-vt="' + piece.token + '">'
            + (screen ? '<span class="vo" data-edit-sheet="' + html.esc(screen) + '">' + name + '</span>' : name)
            + (piece.place ? '<span class="vp">' + html.esc(piece.place) + '</span>' : '')
            + '<button type="button" class="vx" tabindex="-1" data-action="' + html.esc(model.takeOut)
            + '" data-action-arg="' + html.esc(model.id + '/' + piece.token) + '" aria-label="Remove '
            + html.esc(piece.row || piece.name) + '">\u00d7</button></span>';
    }

    /**
     * What the field holds: the user's words as they are, each value as its chip (chipHtml), and
     * room for the caret between two chips and beside one at either end (CARET_ROOM, which the
     * field never writes into the text).
     * @param {CardModel} model The card.
     * @returns {string} HTML.
     */
    function fieldInner(model) {
        var inner = '';
        var lastChip = true;
        model.pieces.forEach(function (piece) {
            if (piece.token) {
                inner += (lastChip ? CARET_ROOM : '') + chipHtml(model, piece);
            } else {
                inner += html.esc(piece.words);
            }
            lastChip = Boolean(piece.token);
        });
        return inner + (lastChip && model.pieces.length ? CARET_ROOM : '');
    }

    /**
     * @param {CardModel} model The card.
     * @returns {string} The field (fieldInner in its box), HTML.
     */
    function fieldHtml(model) {
        return '<div class="value-field" contenteditable="true" role="textbox" spellcheck="false" aria-label="'
            + html.esc(model.label) + '" data-vf="' + html.esc(model.id) + '">' + fieldInner(model) + '</div>';
    }

    /**
     * @param {CardModel} model The card.
     * @returns {string} Its value rows: each one's name and what it shows now, and the red arrow
     *   of one that opens the value's screen (screenOf); a line that there is none for a card
     *   without one.
     */
    function rowsHtml(model) {
        if (!model.rows.length) { return '<div class="row vrow nbl"><span class="vv">No values yet</span></div>'; }
        return model.rows.map(function (row, i) {
            var screen = screenOf(model, i + 1);
            return '<div class="row vrow' + (screen ? ' nav' : '') + (i < model.rows.length - 1 ? ' nbl' : '') + '"'
                + (screen ? ' data-edit-sheet="' + html.esc(screen) + '" role="button" tabindex="0"' : '') + '>'
                + '<span class="vn">' + html.esc(row.name) + '</span><span class="vv">' + html.esc(row.shown) + '</span>'
                + (screen ? kit.navArrow() : '') + '</div>';
        }).join('');
    }

    /**
     * @param {CardModel} model A card with an Add value (model.add).
     * @returns {string} Its button, an Edit button (ui.js editButton): it opens the holder's list
     *   (data-select) or dialog (data-edit-sheet), and marks the field it adds to (data-vadd: the
     *   caret is taken as it is pressed, wireFields); greyed out, it opens nothing.
     */
    function addHtml(model) {
        var opens = model.add.sheet ? { 'data-edit-sheet': model.add.sheet } : { 'data-select': model.add.key };
        return kit.editButton('Add value', model.add.off ? { disabled: true, 'aria-disabled': 'true' }
            : Object.assign(opens, { 'data-vadd': model.id }));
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
        return '<div class="subhdr grp vhead"><span>Values</span>' + (model.add ? addHtml(model) : '') + '</div>'
            + '<div data-vr="' + id + '">' + rowsHtml(model) + '</div>'
            + (model.pieces ? '<div class="row stack vtext"><div class="lbl">' + html.esc(model.label) + '</div>'
                + '<div>' + fieldHtml(model) + text + '</div></div>'
                : '<div class="row vtext">' + text + '</div>');
    }

    /**
     * The line under the field: what the watch shows, and how many of the slot's characters (its
     * bytes) that takes.
     * @param {string} shown What the watch shows now, as it writes it.
     * @param {number} room The bytes it takes in the slot (plugin-value-text.js roomOf).
     * @param {number} cap The slot's bytes.
     * @param {string} [after] A sentence after it, HTML ('' for none).
     * @returns {string} HTML.
     */
    function watchLine(shown, room, cap, after) {
        return 'On the watch: <b>' + html.esc(shown) + '</b> (' + room + ' of ' + cap + ' characters).'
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
     * A text cut to TEXT_MAX characters at the end of its words, a token, an emoji and a doubled
     * brace whole or not at all.
     * @param {Array<Object>} pieces Its pieces (piecesOf), each token as the number it is written with.
     * @returns {string} The text.
     */
    function capped(pieces) {
        var out = '';
        pieces.forEach(function (piece) {
            var token = piece.token ? '{' + piece.token + '}' : '';
            var chars = token ? [] : charsOf(piece.words);
            if (token) {
                if (out.length + token.length <= slots.TEXT_MAX) { out += token; }
                return;
            }
            for (var i = 0; i < chars.length; i++) {
                var c = slots.asText(chars[i]);
                if (out.length + c.length > slots.TEXT_MAX) { return; }
                out += c;
            }
        });
        return out;
    }

    /**
     * A field's text as the settings may keep it: TEXT_MAX characters at most. Where the edit
     * wrote more, what does not fit goes from just before the caret, where the field took the
     * typing or the paste in, then from the end; a token never goes, nor half an emoji or of a
     * doubled brace.
     * @param {string} typed The field's text (textOfNodes).
     * @param {?number} caret Where its caret is, a count of the text's characters before it
     *   (writtenBefore); null where it is not known.
     * @returns {{text: string, at: ?number}} The text, and the caret in it (null where not known).
     */
    function fitTyped(typed, caret) {
        var over = typed.length - slots.TEXT_MAX;
        var at = typeof caret === 'number' ? Math.min(caret, typed.length) : null;
        var units = [];
        var cut = 0;
        var written = 0;
        var i;
        /** @param {number} k A unit's index. @returns {void} It gone, the caret with it where it was after it. */
        function drop(k) {
            over -= units[k].text.length;
            if (k < cut) {
                at -= units[k].text.length;
                cut -= 1;
            }
            units.splice(k, 1);
        }
        if (over <= 0) { return { text: typed, at: at }; }
        slots.piecesOf(typed).forEach(function (piece) {
            if (piece.token) {
                units.push({ text: '{' + piece.token + '}', token: true });
                return;
            }
            charsOf(piece.words).forEach(function (c) { units.push({ text: slots.asText(c), token: false }); });
        });
        // The units before the caret: each one that ends where it is or before.
        while (at !== null && cut < units.length && written + units[cut].text.length <= at) {
            written += units[cut].text.length;
            cut += 1;
        }
        for (i = cut - 1; i >= 0 && over > 0; i--) {
            if (!units[i].token) { drop(i); }
        }
        for (i = units.length - 1; i >= 0 && over > 0; i--) {
            if (!units[i].token) { drop(i); }
        }
        return { text: units.map(function (unit) { return unit.text; }).join(''), at: at };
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
     * each value's token as the settings number it now: each chip's token, its ×'s argument and
     * the screen its name opens.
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
            var screen = chips[i].querySelector('[data-edit-sheet]');
            if (!n) { continue; }
            chips[i].setAttribute('data-vt', String(n));
            if (x) { x.setAttribute('data-action-arg', id + '/' + n); }
            if (screen) { screen.setAttribute('data-edit-sheet', screen.getAttribute('data-edit-sheet').replace(/\/\d+$/, '/' + n)); }
        }
    }

    /**
     * A text and its values with one value taken out (its chip's ×): the value, its tokens and
     * one blank of the two that met where a token was; the tokens after it count one less.
     * @param {string} text The text. @param {Array<?Object>} values Its values.
     * @param {number} n The value's number, 1 for the first.
     * @param {?number} [at] A caret in the text (addValue's at), which keeps its place among what
     *   is left.
     * @returns {{text: string, values: Array<?Object>, at: ?number}} The text, the values, and the
     *   caret in the text (null for none).
     */
    function takeOut(text, values, n, at) {
        var out = [];
        var dropped = false;
        var written = 0;
        var gone = 0;
        var caret = typeof at === 'number' ? at : null;
        /** @param {number} length Characters taken out where the text before has written. @returns {void} */
        function cut(length) {
            if (caret !== null && caret > written) { gone += Math.min(length, caret - written); }
        }
        slots.piecesOf(text).forEach(function (piece) {
            var last = out[out.length - 1];
            var length = piece.token ? ('{' + piece.token + '}').length : slots.asText(piece.words).length;
            var words;
            if (piece.token === n) {
                cut(length);
                dropped = true;
            } else if (piece.token) {
                out.push({ token: piece.token > n ? piece.token - 1 : piece.token });
                dropped = false;
            } else {
                words = dropped && (!last || /\s$/.test(last.words || '')) ? piece.words.replace(/^\s/, '') : piece.words;
                if (words.length < piece.words.length) { cut(1); }
                if (words) { out.push({ words: words }); }
                dropped = false;
            }
            written += length;
        });
        return { text: capped(out), values: values.slice(0, n - 1).concat(values.slice(n)),
            at: caret === null ? null : caret - gone };
    }

    /** What may come right before a value's token without a blank: a blank, an opening bracket or quote. */
    var HUGS_AFTER = /[\s(\[{"'\u00ab\u201c\u201e\u2018\/-]$/;
    /** And right after it: a blank, a closing bracket or quote, a stop, a unit sign. */
    var HUGS_BEFORE = /^[\s)\]}"'\u00bb\u201d\u2019.,;:!?%\/-]/;

    /**
     * A text and its values with one more value: last among the values, its token where the caret
     * was (at: a count of the text's characters, as writtenBefore counts them; null for the end),
     * moved to the end of a token or a doubled brace it falls in. A blank goes between the token
     * and the words beside it where they would otherwise run into it ('Price{1}' reads
     * 'Price {1}', '({1})' stays), and the blanks go first where the text has no room for them. A
     * token past the values names none, and goes.
     * @param {string} text The text (plugin-value-slots.js textOf). @param {Array<?Object>} values Its values.
     * @param {Object} value The value to add (plugin-value-slots.js SlotValue).
     * @param {?number} at Where its token goes.
     * @returns {?{text: string, values: Array<?Object>, at: number}} The text, the values, and the
     *   count of characters before the end of the new token (where the next goes); null where the
     *   slot holds MAX_VALUES already, or the text has no room for a token (TEXT_MAX).
     */
    function addValue(text, values, value, at) {
        var n = values.length + 1;
        var atoms = [];
        var written = 0;
        var cut = null;
        var token = '{' + n + '}';
        var before;
        var after;
        var gapBefore;
        var gapAfter;
        /**
         * @param {Object} atom A token, or one character of the words.
         * @param {number} length The characters it writes.
         * @returns {void}
         */
        function push(atom, length) {
            if (cut === null && at !== null && written >= at) { cut = atoms.length; }
            atoms.push(atom);
            written += length;
        }
        if (n > slots.MAX_VALUES) { return null; }
        // The text in atoms (the field draws no chip for a token past the values), and where the
        // new token goes among them: before the first that starts at or after the caret.
        slots.piecesOf(text).forEach(function (piece) {
            if (piece.token) {
                if (piece.token <= values.length) { push({ token: piece.token }, ('{' + piece.token + '}').length); }
                return;
            }
            charsOf(piece.words).forEach(function (c) { push({ words: c }, slots.asText(c).length); });
        });
        if (cut === null) { cut = atoms.length; }
        before = capped(atoms.slice(0, cut));
        after = capped(atoms.slice(cut));
        if (before.length + token.length + after.length > slots.TEXT_MAX) { return null; }
        gapBefore = before !== '' && !HUGS_AFTER.test(before) ? ' ' : '';
        gapAfter = after !== '' && !HUGS_BEFORE.test(after) ? ' ' : '';
        if (before.length + gapBefore.length + token.length + gapAfter.length + after.length > slots.TEXT_MAX) {
            gapBefore = gapAfter = '';
        }
        return { text: before + gapBefore + token + gapAfter + after, values: values.concat([value]),
            at: before.length + gapBefore.length + token.length };
    }

    /**
     * @param {Object} el A node. @param {Object} node Another.
     * @returns {boolean} Whether node is el or one of its nodes.
     */
    function holds(el, node) {
        var nodes = el.childNodes || [];
        if (el === node) { return true; }
        for (var i = 0; i < nodes.length; i++) {
            if (holds(nodes[i], node)) { return true; }
        }
        return false;
    }

    /**
     * Where a spot in a field falls in the text it writes (textOfNodes): how many of the text's
     * characters come before it. A spot in a chip is after it.
     * @param {Object} field The field (data-vf).
     * @param {Object} node The spot's node: a text node, or an element.
     * @param {number} offset Its offset in it: characters in a text node, its nodes in an element.
     * @returns {?number} The count; null for a spot outside the field.
     */
    function writtenBefore(field, node, offset) {
        var count = 0;
        /** @param {Object} one A node. @returns {number} The characters it writes. */
        function lengthOf(one) {
            return textOfNodes({ childNodes: [one] }).length;
        }
        /** @param {Object} el An element of the field. @returns {boolean} Whether the spot is in it. */
        function walk(el) {
            var nodes = el.childNodes || [];
            var i;
            if (el === node) {
                for (i = 0; i < offset && i < nodes.length; i++) { count += lengthOf(nodes[i]); }
                return true;
            }
            for (i = 0; i < nodes.length; i++) {
                if (nodes[i] === node && nodes[i].nodeType === 3) {
                    count += lengthOf({ nodeType: 3, nodeValue: String(nodes[i].nodeValue).slice(0, offset) });
                    return true;
                }
                if (nodes[i].nodeType === 1 && !nodes[i].getAttribute('data-vt') && nodes[i].tagName !== 'BR') {
                    if (walk(nodes[i])) { return true; }
                } else {
                    count += lengthOf(nodes[i]);
                    if (holds(nodes[i], node)) { return true; }
                }
            }
            return false;
        }
        return walk(field) ? count : null;
    }

    /**
     * @param {?Object} node A node.
     * @returns {?Object} The field it is in (data-vf), or null.
     */
    function fieldAround(node) {
        for (var at = node; at; at = at.parentNode) {
            if (at.nodeType === 1 && at.getAttribute && at.getAttribute('data-vf')) { return at; }
        }
        return null;
    }

    // Where each field's caret is while the user is in it (wireFields), by the field's id, as a
    // count of the text's characters before it (writtenBefore); a press anywhere else forgets
    // it. And where it was as each field's Add value was pressed, which the value picked next
    // takes (takeCaret).
    var carets = {};
    var taken = {};

    /**
     * Where a field's caret was as its Add value was pressed, once: the value picked takes it.
     * @param {string} id The field's id.
     * @returns {?number} The count of the text's characters before it (addValue's at); null where
     *   the caret was not in the field.
     */
    function takeCaret(id) {
        var at = Object.prototype.hasOwnProperty.call(taken, id) ? taken[id] : null;
        delete taken[id];
        return at;
    }

    /**
     * @param {string} id A field's id.
     * @returns {boolean} Whether its Add value was pressed since the caret was last taken
     *   (takeCaret): a holder whose Add value opens a dialog at once starts it anew then.
     */
    function caretTaken(id) {
        return Object.prototype.hasOwnProperty.call(taken, id);
    }

    /**
     * Put a field's caret after a value just added (addValue's at), for the next one: the field is
     * drawn anew without it.
     * @param {string} id The field's id. @param {number} at The count of the text's characters
     *   before it.
     * @returns {void}
     */
    function placeCaret(id, at) {
        carets[id] = at;
    }

    /**
     * Listen to every card's field on the page, once: a change of its text goes to onEdit as it is
     * typed (input; keyup too, for an old WebView without input on a contenteditable box), with
     * where the caret is and whether the phone's keyboard is still writing a word (a composition,
     * which a field drawn anew would break: its end hands the text on once more). The field takes
     * no line break (Enter), and a paste as plain text.
     * @param {Object} doc The document.
     * @param {function(string, string, ?number, boolean): void} onEdit Handed the field's id, its
     *   text, its caret (a count of the text's characters before it; null where it is not known)
     *   and whether a composition goes on.
     * @returns {void}
     */
    function wireFields(doc, onEdit) {
        /** @param {Object} e An event. @returns {?Object} The field it happened in, or null. */
        function fieldOf(e) {
            return e.target && e.target.closest ? e.target.closest('[data-vf]') : null;
        }
        /**
         * Where the caret is, kept where it is in a field (carets).
         * @returns {?{id: string, at: number}} The field's id and the caret in its text; null
         *   where the caret is in none.
         */
        function noteCaret() {
            var sel = doc.getSelection ? doc.getSelection() : null;
            var range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
            var field = range ? fieldAround(range.endContainer) : null;
            var at = field ? writtenBefore(field, range.endContainer, range.endOffset) : null;
            if (at === null) { return null; }
            carets[field.getAttribute('data-vf')] = at;
            return { id: field.getAttribute('data-vf'), at: at };
        }
        /** @param {Object} e An input, a keyup or a composition's end. @returns {void} */
        function edited(e) {
            var field = fieldOf(e);
            var id = field ? field.getAttribute('data-vf') : null;
            var caret;
            if (field) {
                caret = noteCaret();
                onEdit(id, textOfNodes(field), caret && caret.id === id ? caret.at : null,
                    e.type !== 'compositionend' && Boolean(e.isComposing));
            }
        }
        // A press: in a field it moves the caret; on an Add value it takes the caret of its
        // field before the focus leaves it, once for the touch, the mouse press and the click a
        // tap makes (pressed: the tap's touch or mouse press took it); anywhere else the carets
        // are forgotten.
        var pressed = false;
        /** @param {Object} e A press, or a click. @returns {void} */
        function press(e) {
            var add = e.target && e.target.closest ? e.target.closest('[data-vadd]') : null;
            var id = add ? add.getAttribute('data-vadd') : null;
            var again = pressed && Boolean(add);
            pressed = Boolean(add) && e.type !== 'click';
            if (fieldOf(e)) { return; }
            if (add && !again) {
                taken[id] = Object.prototype.hasOwnProperty.call(carets, id) ? carets[id] : null;
            }
            carets = {};
        }
        doc.addEventListener('selectionchange', noteCaret);
        doc.addEventListener('mouseup', noteCaret, true);
        doc.addEventListener('touchstart', press, true);
        doc.addEventListener('mousedown', press, true);
        doc.addEventListener('click', function (e) {
            if (fieldOf(e)) { noteCaret(); } else { press(e); }
        }, true);
        doc.addEventListener('input', edited, true);
        doc.addEventListener('keyup', edited, true);
        doc.addEventListener('compositionend', edited, true);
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
     * Where a count of a field's text's characters falls among its nodes: the first spot that
     * many characters are written before (writtenBefore).
     * @param {Object} field The field (data-vf). @param {number} at The count.
     * @returns {{node: Object, offset: number}} The spot; the field's end where its text is shorter.
     */
    function spotOf(field, at) {
        var found = null;
        /** @param {Object} el An element of the field. @returns {void} */
        function walk(el) {
            var nodes = el.childNodes || [];
            for (var i = 0; i < nodes.length && !found; i++) {
                if (nodes[i].nodeType === 3) {
                    for (var j = 0; j <= String(nodes[i].nodeValue).length && !found; j++) {
                        if (writtenBefore(field, nodes[i], j) >= at) { found = { node: nodes[i], offset: j }; }
                    }
                } else if (nodes[i].nodeType === 1 && !nodes[i].getAttribute('data-vt')) {
                    walk(nodes[i]);
                }
            }
        }
        walk(field);
        return found || { node: field, offset: (field.childNodes || []).length };
    }

    /**
     * Draw a card's field anew with the text the settings keep, where the field held more than it
     * may (fitTyped), and put its caret back where the edit left it.
     * @param {Object} host The element the card is in (the dialog).
     * @param {CardModel} model The card.
     * @param {?number} at Where the caret goes, a count of the text's characters before it; null
     *   for nowhere.
     * @returns {void}
     */
    function writeField(host, model, at) {
        var field = model.pieces ? host.querySelector('[data-vf="' + model.id + '"]') : null;
        var doc = field ? field.ownerDocument : null;
        var sel = doc && doc.getSelection && doc.createRange ? doc.getSelection() : null;
        var spot;
        var range;
        if (!field) { return; }
        field.innerHTML = fieldInner(model);
        if (at === null || !sel) { return; }
        spot = spotOf(field, at);
        range = doc.createRange();
        range.setStart(spot.node, spot.offset);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        carets[model.id] = at;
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

    /**
     * A value's screen, as the holder says it (the canvas's AltValue). Each of its taps runs one
     * of the holder's actions (act), its argument the value's (arg), '/' and what it picks.
     * @typedef {Object} ScreenModel
     * @property {string} arg The value's argument: its card's id, '/' and its number.
     * @property {{pickBy: string, read: string, place: string, format: string, decimals: string}} act
     *   The actions: Select by's ('list' or 'item'), Refresh's (no pick), a place row's, a
     *   Format chip's and a Decimals chip's (each its own pick).
     * @property {?{exact: boolean, off: boolean}} pickBy The Select by row: whether the value picks
     *   an exact item, and whether Exact item is greyed out; null for none.
     * @property {?{text: string, again: boolean}} read The line about the plugin's read, and
     *   whether it offers Refresh; null for none.
     * @property {Array<{name: string, now: string, shown: string, on: boolean, pick: string,
     *   off: (boolean|undefined)}>} places A row for each place: its name ('1st', an entry's),
     *   what it holds now ('' for none), what the value shows there ('' for nothing yet), whether
     *   the value takes it, its pick, and whether it is greyed out (the slot has no room for it).
     * @property {?{hint: string, chips: Array<{label: string, on: boolean, pick: string}>}} format
     *   The Format chips, each the value written that way, and the hint over them; null for none.
     * @property {?{hint: string, chips: Array<{label: string, on: boolean, pick: string}>}} decimals
     *   The Decimals chips, likewise; null for none.
     * @property {string} foot The line under it all, HTML ('' for none).
     */

    /**
     * @param {string} act An action. @param {string} arg Its argument.
     * @param {Object} [more] More attributes.
     * @returns {string} The attributes of a tap that runs it.
     */
    function actAttrs(act, arg, more) {
        return kit.attrs(Object.assign({ 'data-action': act, 'data-action-arg': arg }, more || {}));
    }

    /**
     * @param {string} label The chips' name. @param {Object} part The part (ScreenModel format or decimals).
     * @param {string} act The action a chip runs. @param {string} arg The value's argument.
     * @returns {string} The part: its label, its hint and its chips, the picked one tinted.
     */
    function chipsHtml(label, part, act, arg) {
        return '<div class="lbl">' + label + '</div>' + (part.hint ? '<div class="hint">' + html.esc(part.hint) + '</div>' : '')
            + '<div class="ui-chips" role="group" aria-label="' + label + '">' + part.chips.map(function (c) {
                return kit.chip(c.label, { 'data-action': act, 'data-action-arg': arg + '/' + c.pick,
                    'aria-pressed': c.on ? 'true' : 'false' }, { on: c.on });
            }).join('') + '</div>';
    }

    /**
     * @param {string} act Its action. @param {string} arg Its argument.
     * @param {{exact: boolean, off: boolean}} pickBy Whether an exact item is picked, and whether
     *   Exact item is greyed out.
     * @returns {string} The Select by row: List position or Exact item, each a tap of the action
     *   ('list', 'item').
     */
    function pickByHtml(act, arg, pickBy) {
        return '<div class="row"><div class="lft"><div class="lbl">Select by</div></div><div class="rgt"><div class="seg" role="group" aria-label="Select by">'
            + '<button type="button" class="' + (pickBy.exact ? '' : 'on') + '"'
            + actAttrs(act, arg + '/list', { 'aria-pressed': pickBy.exact ? 'false' : 'true' })
            + '>List position</button><button type="button" class="' + (pickBy.exact ? 'on' : '') + '"'
            + actAttrs(act, arg + '/item', { 'aria-pressed': pickBy.exact ? 'true' : 'false', disabled: pickBy.off && !pickBy.exact }) + '>Exact item</button>'
            + '</div></div></div>';
    }

    /**
     * @param {string} act Refresh's action. @param {string} arg Its argument.
     * @param {{text: string, again: boolean, wait: boolean}} read The line, whether it offers Read
     *   again, and whether the read is on its way (a spinner before the line).
     * @param {boolean} joined Whether the row under it joins it (no line between).
     * @returns {string} The line about a plugin's read.
     */
    function readHtml(act, arg, read, joined) {
        return '<div class="row vread' + (joined ? ' nbl' : '') + '"><span class="hint">'
            + (read.wait ? kit.spinner() : '') + html.esc(read.text) + '</span>'
            + (read.again ? '<button type="button" class="txt-link"' + actAttrs(act, arg) + '>Refresh</button>' : '')
            + '</div>';
    }

    /**
     * @param {Object} part Format or Decimals chips (ScreenModel format, decimals), or null.
     * @param {?Object} other The other, or null.
     * @param {Object} act The actions (format, decimals). @param {string} arg The value's argument.
     * @param {string} [more] A class more on the row ('' for none).
     * @returns {string} The row of a value's Format and Decimals chips ('' for neither).
     */
    function formatHtml(part, other, act, arg, more) {
        return part || other ? '<div class="row stack vfmt' + (more || '') + '">'
            + (part ? chipsHtml('Format', part, act.format, arg) : '')
            + (other ? chipsHtml('Decimals', other, act.decimals, arg) : '') + '</div>' : '';
    }

    /**
     * @param {string} act A place's action. @param {string} arg Its argument.
     * @param {Array<Object>} places The places (ScreenModel places).
     * @returns {string} The places to pick from, each a radio button with the entry there now and
     *   what it shows ('' for none).
     */
    function placesHtml(act, arg, places) {
        return places.length ? '<div class="row stack"><div class="radio vplaces" role="radiogroup" '
            + 'aria-label="Item to show">' + places.map(function (place) {
                return '<button type="button" class="' + (place.on ? 'on' : '') + '" role="radio" aria-checked="'
                    + (place.on ? 'true' : 'false') + '"' + actAttrs(act, arg + '/' + place.pick,
                        { disabled: Boolean(place.off) }) + '>'
                    + '<span class="vpl">' + html.esc(place.name)
                    + (place.now ? '<span class="vnow">' + html.esc(place.now) + '</span>' : '') + '</span>'
                    + (place.shown ? '<span class="vpv">' + html.esc(place.shown) + '</span>' : '')
                    + '<span class="dot"></span></button>';
            }).join('') + '</div></div>' : '';
    }

    /**
     * @param {ScreenModel} model The screen.
     * @returns {string} Its card's rows, HTML.
     */
    function screenHtml(model) {
        var act = model.act;
        var arg = model.arg;
        var out = '';
        if (model.pickBy) { out += pickByHtml(act.pickBy, arg, model.pickBy); }
        if (model.read) { out += readHtml(act.read, arg, model.read, model.places.length > 0); }
        out += placesHtml(act.place, arg, model.places);
        out += formatHtml(model.format, model.decimals, act, arg);
        return out + (model.foot ? '<div class="static hinted">' + model.foot + '</div>' : '');
    }

    /**
     * Add values' presets or values to tick (the canvas's ValuesCard), as the holder says them.
     * Each of its taps runs one of the holder's actions (act), its argument the dialog's (arg), '/'
     * and what it picks.
     * @typedef {Object} TicksModel
     * @property {string} arg The dialog's argument (a slot's settings key).
     * @property {{tick: string, fold: string, pickBy: string, read: string, format: string,
     *   decimals: string}} act The actions: a tick's, a place's fold, Select by's ('list' or 'item'),
     *   Refresh's, and a new value's Format and Decimals chips (each its own pick).
     * @property {Array<Object>} rows Its rows in order, each of a kind:
     *   - {kind: 'pickBy', exact, off}: Select by (pickByHtml);
     *   - {kind: 'title', text}: the name of the item the rows after it are of;
     *   - {kind: 'read', text, again, pick}: the line about the item's read (readHtml);
     *   - {kind: 'head', name, now}: a place in the item's list, over the presets of it, with the
     *     entry there now ('' for none);
     *   - {kind: 'place', name, now, open, pick}: a place that folds open over the values of it;
     *   - {kind: 'tick', name, shown, on, note, off, under, pick, format, decimals}: a preset or a
     *     value, what it shows now, whether it is ticked, a line under its name ('Already shown in
     *     this slot', or why it is greyed out; '' for none), whether it is greyed out, whether it
     *     is of the place above it, and a new value's Format and Decimals chips (ScreenModel
     *     format, decimals; null for none).
     * @property {string} foot The line under them, HTML ('' for none).
     * @property {string} [radio] For rows of which one alone is ticked, the group's name: each
     *   tick a radio button, round, in a radio group of that name.
     */

    /**
     * @param {TicksModel} model The rows.
     * @returns {string} HTML.
     */
    function ticksHtml(model) {
        var act = model.act;
        var arg = model.arg;
        var radio = Boolean(model.radio);
        var out = model.rows.map(function (row, i) {
            var next = model.rows[i + 1];
            var place = '<span class="vpl">' + html.esc(row.name) + '</span><span class="vnow">'
                + (row.now ? 'now <b>' + html.esc(row.now) + '</b>' : '') + '</span>';
            if (row.kind === 'pickBy') { return pickByHtml(act.pickBy, arg, row); }
            if (row.kind === 'title') { return '<div class="vgroup">' + html.esc(row.text) + '</div>'; }
            if (row.kind === 'read') {
                return readHtml(act.read, arg + '/' + row.pick, row, Boolean(next) && next.kind !== 'title');
            }
            if (row.kind === 'head') { return '<div class="vplace">' + place + '</div>'; }
            if (row.kind === 'place') {
                return '<button type="button" class="vplace vfold" aria-expanded="' + (row.open ? 'true' : 'false') + '"'
                    + actAttrs(act.fold, arg + '/' + row.pick) + '>' + place + kit.foldChev(row.open) + '</button>';
            }
            return '<button type="button" class="vtick' + (radio ? ' rad' : '') + (row.on ? ' on' : '')
                + (row.under ? ' in' : '') + '" role="' + (radio ? 'radio' : 'checkbox') + '" aria-checked="'
                + (row.on ? 'true' : 'false') + '"'
                + actAttrs(act.tick, arg + '/' + row.pick, { disabled: row.off }) + '><span class="chk-box"></span>'
                + '<span class="vtn">' + html.esc(row.name) + (row.note ? '<span class="vts">' + html.esc(row.note) + '</span>' : '')
                + '</span>' + (row.shown ? '<span class="vtv">' + html.esc(row.shown) + '</span>' : '') + '</button>'
                + formatHtml(row.format, row.decimals, act, arg + '/' + row.pick, row.under ? ' in' : '');
        }).join('');
        return (radio ? '<div role="radiogroup" aria-label="' + html.esc(model.radio) + '">' + out + '</div>' : out)
            + (model.foot ? '<div class="static hinted">' + model.foot + '</div>' : '');
    }

    var api = { fieldPieces: fieldPieces, cardHtml: cardHtml, watchLine: watchLine, textOfNodes: textOfNodes,
        afterEdit: afterEdit, fitTyped: fitTyped, renumberChips: renumberChips, takeOut: takeOut, addValue: addValue,
        writtenBefore: writtenBefore, takeCaret: takeCaret, caretTaken: caretTaken, placeCaret: placeCaret,
        wireFields: wireFields,
        spotOf: spotOf, writeField: writeField, refresh: refresh, screenHtml: screenHtml, ticksHtml: ticksHtml,
        chipsHtml: chipsHtml, pickByHtml: pickByHtml, readHtml: readHtml, placesHtml: placesHtml };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') { window.ValueCards = api; }
})();
