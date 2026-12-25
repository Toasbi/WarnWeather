// src/pkjs/page/notices/warnings-panel.js — config UI (phone webview) + Node-testable.
//
// The warnings: what keeps the watch from showing what the user set up, as the phone hands them
// over as the page opens (USERDATA.warnings: notices/domain/warnings.js, newest first), each said
// by notices/domain/warning-texts.js under the settings the page has now, so one the user fixes
// here leaves the list at once.
//
// Their icon sits in the header after the bell and the mug: a circle with "!" (the Alerts tab
// keeps its triangle), amber with a count while a warning is new, grey once every one is seen,
// gone while nothing needs fixing. A tap opens the list below the header: whole cards, the new
// ones first and then those seen, each with when it came, what's wrong, what it means on the
// watch, and its fix: a button to its dialog or to the card it is set in, or Allow now where the
// Pebble app can ask for a permission while the page is open (CountdownPage.allowNow, as a
// countdown's dialog has it ask). OK files a warning under Seen; Don't show again, which only a
// kind it is fair to live with offers, hides it; the footer counts the hidden ones, and its Show
// brings them back.
//
// OK, Don't show again and Show write warningsAck (warning-texts.js formatAck), a hidden setting
// that rides the Save return to the phone (notices/adapter/warnings-store.js acknowledge), as the
// new-features card's Got it does: they stick once the page is saved, and leaving without Save, or
// Revert, takes them back with every other change. Where the Pebble app gives the page its line
// to the phone (from 2.0.0: page/settings/phone-messages.js), each one goes there at once instead
// ('warningsAck', warnings-store.js pageAckHandler), and shows as done while it is on its way.
// Once the phone takes it, it is no change to save: leaving with Back keeps it, and Revert leaves
// on the page what the phone has. Only a word the phone didn't take is written to warningsAck, and
// one still on its way as the page is left: Save carries it (a word the phone has counts nothing
// again), and Back asks first, as a message still waiting for the line goes nowhere then.
//
// A warning also shows at the top of the dialog its fix opens (PConf.hooks.onDialogTop: "This
// slot shows -- on your watch…" in a slot's), until it no longer holds, and the tab that holds
// what it is about keeps a dot (PConf.hooks.onTabDots), as a tab does for a missing API key.
//
// Dual-context: a CommonJS module in the tests (the pure parts below), a plain concatenated
// <script> in the settings page (scripts/build-config-page.js APP_FILES, after support.js, whose
// mug it sits beside, and warning-texts.js); in the page it binds window.WarningTexts as it
// loads, and reads window.KeySources, window.CountdownPage, window.PhoneMessages and
// PConf.keyStatus as it draws.
/* global INJECTED_USERDATA */
(function () {
    var NODE = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var texts = NODE ? require('../../notices/domain/warning-texts.js') : window.WarningTexts;
    var esc = NODE ? require('../../config-ui/lib/html.js').esc : PConf.html.esc;
    // The page's shared parts (config-ui/lib/ui.js): the icon's styles go on the page through it.
    var kit = NODE ? require('../../config-ui/lib/ui.js') : PConf.ui;

    /** The Pebble app's shield, drawn where a text says to tap it (warning-texts.js SHIELD). */
    var SHIELD_HTML = '<span class="warn-shield" role="img" aria-label="Permissions">'
        + '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
        + '<path d="M12 3l7.5 3v5.5c0 4.6-3.1 8.4-7.5 9.9-4.4-1.5-7.5-5.3-7.5-9.9V6z"/></svg></span>';
    /** The icon: a circle with "!". */
    var ICON_SVG = '<svg class="warn-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
        + '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.6v.1"/></svg>';
    /** The footer's lead. */
    var FOOT = 'Newest first. A warning leaves the list once it’s fixed. OK stops it counting on the icon.';

    /**
     * A warning as the page shows it.
     * @typedef {Object} WarningItem
     * @property {Object} w The warning as the phone handed it over.
     * @property {Object} text What it says (warning-texts.js present).
     * @property {boolean} seen OK'd, now or before. @property {boolean} hidden Don't show again.
     */

    /**
     * The warnings the page shows now: those the phone handed over that still hold under the
     * settings the page has, each with what the user did on it (warning-texts.js stateOf).
     * @param {*} list userData.warnings.
     * @param {Object} S Settings now.
     * @param {Object} ctx warning-texts.js present's context.
     * @param {Object<string, string>} acks What the user did at this visit (parseAck).
     * @returns {Array<WarningItem>} In the list's order: newest first.
     */
    function itemsOf(list, S, ctx, acks) {
        var out = [];
        (Object.prototype.toString.call(list) === '[object Array]' ? list : []).forEach(function (w) {
            var text = w && typeof w === 'object' && typeof w.id === 'string' ? texts.present(w, S, ctx) : null;
            var state;
            if (!text) { return; }
            state = texts.stateOf(w, acks);
            out.push({ w: w, text: text, seen: state.seen, hidden: state.hidden });
        });
        return out;
    }

    /**
     * @param {Array<WarningItem>} items itemsOf's.
     * @returns {{state: ?string, count: number}} The icon: 'new' with how many are new, 'seen'
     *   once every one shown is seen, null while none shows (none, or each hidden).
     */
    function iconOf(items) {
        var shown = items.filter(function (it) { return !it.hidden; });
        var count = shown.filter(function (it) { return !it.seen; }).length;
        return { state: count ? 'new' : (shown.length ? 'seen' : null), count: count };
    }

    /**
     * @param {{state: ?string, count: number}} icon iconOf's.
     * @returns {string} The header button's contents: its name for a screen reader, the icon and
     *   the count of new ones.
     */
    function iconHtml(icon) {
        var label = icon.count ? 'Warnings, ' + icon.count + ' new' : 'Warnings';
        return '<span class="sr-only">' + esc(label) + '</span>' + ICON_SVG
            + (icon.count ? '<span class="warn-cnt" aria-hidden="true">' + icon.count + '</span>' : '');
    }

    /**
     * @param {string} label Its words (HTML). @param {string} cls Its look: 'pri', 'flat' or ''.
     * @param {string} attrs What it does, as data attributes.
     * @returns {string} A card's button.
     */
    function button(label, cls, attrs) {
        return '<button type="button" class="warn-btn' + (cls ? ' ' + cls : '') + '" ' + attrs + '>' + label + '</button>';
    }

    /**
     * One warning's card: when it came, what's wrong, what it means on the watch (the shield drawn
     * in where the text says to tap it), and its buttons. A new one's fix, or Allow now, is the
     * card's first button, then OK; a seen one keeps its fix and says Seen. Don't show again where
     * the kind offers it.
     * @param {WarningItem} item The warning.
     * @param {number} nowMs Now. @param {Object} S Settings: the clock format.
     * @returns {string} HTML.
     */
    function cardHtml(item, nowMs, S) {
        var w = item.w;
        var t = item.text;
        var fresh = !item.seen;
        var acts = [];
        var ack = 'data-warn-ack="' + esc(w.id) + '"';
        if (t.allow) {
            acts.push(button('Allow now', fresh ? 'pri' : '', 'data-warn-allow="' + esc(w.countdown) + '"'));
        } else if (t.fix) {
            acts.push(button(t.fix.label, fresh ? 'pri' : '', t.fix.sheet ? 'data-warn-sheet="' + esc(t.fix.sheet) + '"'
                : 'data-warn-section="' + esc(t.fix.section) + '"'));
        }
        if (fresh) { acts.push(button('OK', '', ack + ' data-warn-do="s"')); }
        if (t.hide) { acts.push(button('Don’t show again', 'flat', ack + ' data-warn-do="h"')); }
        return '<div class="warn-card ' + t.tone + (fresh ? '' : ' seen') + '" data-warning="' + esc(w.id) + '">'
            + '<div class="warn-head"><div class="warn-ttl">' + t.title + '</div>'
            + '<span class="warn-time">' + esc(texts.whenText(w.since, nowMs, S)) + '</span></div>'
            + '<div class="warn-body">' + t.body.split(texts.SHIELD).join(SHIELD_HTML) + '</div>'
            + (acts.length || !fresh ? '<div class="warn-acts">' + acts.join('')
                + (fresh ? '' : '<span class="warn-seen">Seen</span>') + '</div>' : '')
            + '</div>';
    }

    /**
     * The list: its title and close button, the new warnings, those seen under Seen, and the
     * footer, which counts the hidden ones and offers Show.
     * @param {Array<WarningItem>} items itemsOf's.
     * @param {number} nowMs Now. @param {Object} S Settings.
     * @returns {string} HTML.
     */
    function listHtml(items, nowMs, S) {
        var shown = items.filter(function (it) { return !it.hidden; });
        var fresh = shown.filter(function (it) { return !it.seen; });
        var seen = shown.filter(function (it) { return it.seen; });
        var hidden = items.length - shown.length;
        /**
         * @param {WarningItem} it A warning. @returns {string} Its card.
         */
        function card(it) { return cardHtml(it, nowMs, S); }
        return '<div class="warn-lh"><h2 id="warnTitle">Warnings</h2>'
            + '<button type="button" class="warn-x" data-warn-close="1" aria-label="Close">&#10005;</button></div>'
            + (shown.length ? '' : '<div class="warn-none">Nothing needs fixing.</div>')
            + fresh.map(card).join('')
            + (seen.length ? '<div class="warn-sec">Seen</div>' + seen.map(card).join('') : '')
            + '<div class="warn-foot">' + FOOT + (hidden ? ' Hidden for good: ' + hidden
                + '. <button type="button" class="warn-show" data-warn-show="1">Show</button>' : '') + '</div>';
    }

    /**
     * What the user did at this visit, with one more word.
     * @param {Object<string, string>} acks parseAck's. @param {string} id A warning's id.
     * @param {string} what 's' OK, 'h' Don't show again, 'u' Show.
     * @returns {Object<string, string>} A new map.
     */
    function withAck(acks, id, what) {
        var out = Object.assign({}, acks);
        out[id] = what;
        return out;
    }

    /**
     * Show: every hidden warning back under Seen ('u'), the phone's hidden ones and those hidden
     * at this visit alike: the line to the phone may have hidden those there already.
     * @param {Array<WarningItem>} items itemsOf's. @param {Object<string, string>} acks parseAck's.
     * @returns {Object<string, string>} The acks with it.
     */
    function showAll(items, acks) {
        var out = Object.assign({}, acks);
        items.forEach(function (it) {
            if (it.hidden) { out[it.w.id] = 'u'; }
        });
        return out;
    }

    /**
     * The warnings at the top of a dialog: those its fix opens the dialog for, hidden ones aside,
     * each a card in its tone with its title and what it means, as the dialog says it (present:
     * here). Seen ones too: OK only stops a warning counting on the icon.
     * @param {Array<WarningItem>} items itemsOf's. @param {?string} dialog The open dialog's id.
     * @returns {string} HTML; '' for none.
     */
    function dialogHtml(items, dialog) {
        return items.filter(function (it) {
            return !it.hidden && Boolean(dialog) && Boolean(it.text.fix) && it.text.fix.sheet === dialog;
        }).map(function (it) {
            return '<div class="warn-card warn-in' + (it.text.tone === 'amber' ? ' amber' : '') + '" data-warning="'
                + esc(it.w.id) + '"><div class="warn-ttl">' + it.text.title + '</div>'
                + '<div class="warn-body">' + it.text.here.split(texts.SHIELD).join(SHIELD_HTML) + '</div></div>';
        }).join('');
    }

    /**
     * The tabs that hold what the warnings are about (present: at), hidden ones aside, each with
     * its note for a screen reader.
     * @param {Array<WarningItem>} items itemsOf's.
     * @param {function(Object): ?string} tabOf The tab a place is on: a dialog's ({sheet}) or a
     *   card's ({section}).
     * @returns {Object<string, string>} {<tab id>: '1 warning'}.
     */
    function tabDots(items, tabOf) {
        var counts = {};
        var out = {};
        items.forEach(function (it) {
            var at = it.hidden ? null : it.text.at;
            var tab = at ? tabOf(at) : null;
            if (tab) { counts[tab] = (counts[tab] || 0) + 1; }
        });
        Object.keys(counts).forEach(function (tab) {
            out[tab] = counts[tab] + (counts[tab] === 1 ? ' warning' : ' warnings');
        });
        return out;
    }

    // Scoped styles, injected once: the header icon beside the bell and the mug (news.js #newsHint,
    // support.js #bmcHint), and the list below the header, its cards in the page's note colours
    // (shell.html --err-*, --info-*) for every theme.
    var WARN_CSS = ''
        + '#warnHint{position:relative;box-sizing:border-box;width:24px;height:24px;margin:0 0 0 10px;padding:2px;'
        + 'border:none;background:none;color:var(--fg);line-height:1;cursor:pointer;opacity:.65}'
        + '#warnHint .warn-ico{display:block;width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;'
        + 'stroke-linecap:round;stroke-linejoin:round}'
        + '#warnHint.new{color:var(--info-rule);opacity:1}'
        + '#warnHint.open{background:var(--info-tint);border-radius:8px;opacity:1}'
        + '#warnHint .warn-cnt{position:absolute;top:-6px;right:-6px;box-sizing:border-box;min-width:16px;height:16px;'
        + 'padding:0 4px;border-radius:8px;background:var(--info-rule);color:var(--bg);font:800 10.5px/16px \'Inter\','
        + 'sans-serif;text-align:center;box-shadow:0 0 0 2px var(--bg)}'
        // What the count reaches past the icon, with its ring, is the room shell.html's .hdr-acts
        // leaves before Revert: 8 px, and 6 px below 350 px.
        + '@media (max-width:349px){#warnHint .warn-cnt{right:-4px}}'
        + '.warn-pop{position:fixed;left:0;right:0;bottom:0;z-index:55;display:none;background:rgba(0,0,0,0.55)}'
        + '.warn-panel{box-sizing:border-box;max-height:100%;overflow-y:auto;padding:0 16px 2px;background:var(--bg);'
        + 'box-shadow:0 14px 28px rgba(0,0,0,0.35)}'
        + '.warn-lh{display:flex;align-items:center;justify-content:space-between;padding:6px 2px 10px}'
        + '.warn-lh h2{margin:0;font-size:17px;color:var(--fg)}'
        + '.warn-x{border:none;background:none;color:var(--muted);font-size:20px;cursor:pointer;margin:-8px -10px -8px 0;padding:8px 10px}'
        + '.warn-card{margin:0 0 12px;border-radius:16px;border:1px solid var(--err-line);padding:13px 16px 14px;'
        + 'background:linear-gradient(var(--err-tint),var(--err-tint)),var(--card);box-shadow:0 1px 2px rgba(0,0,0,0.25)}'
        + '.warn-card.amber{border-color:var(--info-line);background:linear-gradient(var(--info-tint),var(--info-tint)),'
        + 'var(--card)}'
        + '.warn-card.seen{border-color:var(--card-line);background:var(--card)}'
        // At a dialog's top (dialogHtml): spaced as the dialog's cards are (shell.html .card).
        + '.warn-card.warn-in{margin-bottom:14px}'
        // Margins, not flex gap, which old Android WebViews don't lay out (shell.html's tab bar).
        + '.warn-head{display:flex;align-items:baseline;justify-content:space-between}'
        + '.warn-ttl{min-width:0;word-wrap:break-word;overflow-wrap:anywhere;font:700 14px/1.35 \'Inter\',sans-serif;'
        + 'color:var(--err-rule)}'
        + '.warn-card.amber .warn-ttl{color:var(--info-rule)}'
        + '.warn-card.seen .warn-ttl{color:var(--lbl)}'
        + '.warn-time{flex:none;margin-left:10px;color:var(--muted);font:600 11.5px \'Inter\',sans-serif}'
        + '.warn-body{margin-top:4px;font-size:12.5px;line-height:1.5;color:var(--static)}'
        + '.warn-body b{color:var(--lbl)}'
        + '.warn-shield svg{width:15px;height:15px;vertical-align:-3px;margin:0 1px;fill:none;stroke:currentColor;'
        + 'stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
        + '.warn-acts{display:flex;align-items:center;flex-wrap:wrap;margin-top:2px}'
        + '.warn-acts>*{margin:8px 8px 0 0}'
        + '.warn-btn{border:1px solid var(--ctl-line);background:var(--ctl);color:var(--lbl);border-radius:10px;'
        + 'padding:7px 13px;font:700 12.5px \'Inter\',sans-serif;cursor:pointer}'
        + '.warn-btn.pri{border-color:transparent;background:var(--accent-fill);color:#FFFFFF}'
        + '.warn-btn.flat{background:transparent;border-color:transparent;color:var(--muted);padding-left:6px;'
        + 'padding-right:6px}'
        + '.warn-acts>.warn-seen{margin:8px 0 0 auto;color:var(--hint);font:600 12px \'Inter\',sans-serif}'
        + '.warn-sec{padding:4px 2px 10px;font-size:11.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;'
        + 'color:var(--ttl)}'
        + '.warn-none{padding:0 2px 14px;color:var(--static);font-size:13.5px}'
        + '.warn-foot{padding:0 2px 16px;color:var(--hint);font-size:12.5px;line-height:1.5}'
        + '.warn-show{border:none;background:none;padding:0;color:var(--link);font:600 12.5px \'Inter\',sans-serif;'
        + 'cursor:pointer}';

    if (PConf && PConf.hooks && typeof document !== 'undefined') {
        var backSteps = PConf.backSteps;
        var ready = null;
        var opened = null;
        // What the phone took over the page's line at this visit, each warning's last word, from
        // its answers up to the newest message it answered (tookAt): the list shows it under what
        // the settings hold (acksNow), which Revert empties.
        var taken = {};
        var tookAt = 0;
        // The newest words on their way to the phone ({at, acks}), shown as done until it answers;
        // null for none. asks numbers the messages.
        var asking = null;
        var asks = 0;
        var items = [];
        var icon = null;
        var pop = null;
        var panel = null;

        /**
         * @returns {Object} The page's userData (INJECTED_USERDATA), or none.
         */
        var userData = function () {
            return (typeof INJECTED_USERDATA !== 'undefined' && INJECTED_USERDATA) || {};
        };

        /**
         * What present() reads beside the settings: the settings as the page opened, the keyed
         * sources and their keys' state as the page knows it (Test answers too), the Calendar's
         * permission as the page knows it now, and whether Allow now can have the Pebble app ask.
         * @returns {Object} warning-texts.js present's context.
         */
        var contextOf = function () {
            var line = window.PhoneMessages ? window.PhoneMessages.shared() : null;
            return {
                opened: opened,
                keySources: window.KeySources || null,
                keyResults: userData().keyResults,
                keyState: PConf.keyStatus ? function (source, id, S) {
                    return PConf.keyStatus.statusOf(source, id, S).state;
                } : null,
                calendar: window.CountdownPage && window.CountdownPage.permissionNow
                    ? window.CountdownPage.permissionNow : null,
                canAsk: Boolean(line && line.available())
            };
        };

        /**
         * @param {Object} S Settings.
         * @returns {Object<string, string>} What the user did at this visit: what the phone took over
         *   the line, under what the settings hold (warningsAck), under the words on their way.
         */
        var acksNow = function (S) {
            return Object.assign({}, taken, texts.parseAck(S.warningsAck), asking ? asking.acks : {});
        };

        /**
         * @param {Object} S Settings.
         * @returns {Array<WarningItem>} The warnings the page shows now (itemsOf).
         */
        var itemsNow = function (S) {
            return itemsOf(userData().warnings, S, contextOf(), acksNow(S));
        };

        /**
         * @returns {boolean} Whether the list is open.
         */
        var isOpen = function () { return Boolean(pop) && pop.style.display === 'block'; };

        /**
         * Draw the icon and, while it is open, the list, from the settings now.
         * @param {Object} S Settings.
         * @returns {void}
         */
        var paint = function (S) {
            var state;
            items = itemsNow(S);
            state = iconOf(items);
            if (icon) {
                icon.style.display = state.state || isOpen() ? '' : 'none';
                icon.className = (state.state === 'new' ? 'new' : 'seen') + (isOpen() ? ' open' : '');
                icon.innerHTML = iconHtml(state);
                icon.setAttribute('aria-expanded', isOpen() ? 'true' : 'false');
            }
            if (isOpen()) { panel.innerHTML = listHtml(items, Date.now(), S); }
        };

        /**
         * Close the list (its ×, a tap on the dimmed page, the phone's Back, a fix).
         * @param {boolean} [refocus] Give the icon the focus back.
         * @returns {void}
         */
        var close = function (refocus) {
            if (!isOpen()) { return; }
            pop.style.display = 'none';
            paint(ready.S);
            backSteps.sync();
            if (refocus && icon && icon.focus) { icon.focus(); }
        };

        /**
         * What the user did, and the page drawn again. Where the page has its line to the phone, the
         * phone takes it at once, shown as done meanwhile, and the page draws again at each answer
         * (each message has every word of this visit, so one lost is made good by the next, and the
         * phone does each once). Written to warningsAck, which lights Save, where the page has no
         * line, or the phone didn't take the newest message.
         * @param {Object<string, string>} acks The acks.
         * @returns {void}
         */
        var writeAcks = function (acks) {
            var text = texts.formatAck(acks);
            var line = window.PhoneMessages ? window.PhoneMessages.shared() : null;
            var at;
            if (!line || !line.available()) {
                ready.set('warningsAck', text);
                ready.render();
                return;
            }
            at = ++asks;
            asking = { at: at, acks: texts.parseAck(text) };
            ready.render();
            line.ask({ type: 'warningsAck', ack: text }, function (reply) {
                var took = Boolean(reply) && reply.ok === true;
                if (took && at > tookAt) {
                    tookAt = at;
                    taken = Object.assign({}, taken, texts.parseAck(text));
                }
                // Only the newest message's answer settles what is left to save: an older one's words
                // are in the newest too, and since Revert none is waiting.
                if (asking && asking.at === at) {
                    asking = null;
                    ready.set('warningsAck', took ? '' : text);
                }
                ready.render();
            });
        };

        /**
         * The words still on their way as the page is left go into warningsAck: Save carries them,
         * and Back asks first.
         * @param {function(string, *): void} set Writes a setting.
         * @returns {boolean} Whether any were on their way.
         */
        var keepAsking = function (set) {
            if (!asking || !ready) { return false; }
            set('warningsAck', texts.formatAck(acksNow(ready.S)));
            return true;
        };

        /**
         * A tap in the list.
         * @param {Event} e The tap.
         * @returns {void}
         */
        var onTap = function (e) {
            var t = e.target;
            var S = ready.S;
            var hit;
            if (t === pop || t.closest('[data-warn-close]')) { close(true); return; }
            if ((hit = t.closest('[data-warn-ack]'))) {
                writeAcks(withAck(acksNow(S), hit.getAttribute('data-warn-ack'), hit.getAttribute('data-warn-do')));
                return;
            }
            if (t.closest('[data-warn-show]')) { writeAcks(showAll(items, acksNow(S))); return; }
            if ((hit = t.closest('[data-warn-sheet]'))) {
                close(false);
                ready.openDialog(hit.getAttribute('data-warn-sheet'), { kicker: 'Warnings', focusBack: '#warnHint' });
                return;
            }
            if ((hit = t.closest('[data-warn-section]'))) {
                close(false);
                ready.gotoSection(hit.getAttribute('data-warn-section'));
                return;
            }
            if ((hit = t.closest('[data-warn-allow]')) && window.CountdownPage) {
                window.CountdownPage.allowNow(S, hit.getAttribute('data-warn-allow'));
                ready.render();
            }
        };

        /**
         * Open the list below the header.
         * @returns {void}
         */
        var open = function () {
            var bar = document.querySelector('.topbar');
            var x;
            if (!pop) {
                pop = document.createElement('div');
                pop.id = 'warnList';
                pop.className = 'warn-pop';
                pop.setAttribute('role', 'dialog');
                pop.setAttribute('aria-labelledby', 'warnTitle');
                panel = document.createElement('div');
                panel.className = 'warn-panel';
                pop.appendChild(panel);
                pop.addEventListener('click', onTap);
                document.body.appendChild(pop);
                // Back closes it as its × does.
                backSteps.add({
                    /** @returns {number} 1 while the list shows, else 0. */
                    depth: function () { return isOpen() ? 1 : 0; },
                    close: function () { close(true); }
                });
            }
            pop.style.top = (bar ? bar.getBoundingClientRect().bottom : 0) + 'px';
            pop.style.display = 'block';
            paint(ready.S);
            backSteps.sync();
            x = panel.querySelector('.warn-x');
            if (x && x.focus) { x.focus(); }
        };

        /**
         * Put the icon in the header, after the bell and the mug: in the group news.js or support.js
         * built beside the title, or one of its own.
         * @returns {void}
         */
        var injectIcon = function () {
            var hdr = document.querySelector('.hdr');
            var left = hdr ? hdr.querySelector('.news-hdr-left') || hdr.querySelector('.bmc-hdr-left') : null;
            var title = hdr ? hdr.querySelector('h1') : null;
            if (!hdr) { return; }
            kit.style('warn-style', WARN_CSS);
            icon = document.createElement('button');
            icon.id = 'warnHint';
            icon.type = 'button';
            icon.title = 'Warnings';
            icon.setAttribute('aria-haspopup', 'dialog');
            icon.onclick = function () { if (isOpen()) { close(true); } else { open(); } };
            if (!left && title) {
                left = document.createElement('div');
                left.className = 'bmc-hdr-left';
                hdr.insertBefore(left, title);
                left.appendChild(title);
            }
            if (left) { left.appendChild(icon); } else { hdr.insertBefore(icon, hdr.firstChild); }
        };

        PConf.hooks.onReady(function (ctx) {
            ready = ctx;
            opened = opened || Object.assign({}, ctx.S);
            injectIcon();
            paint(ctx.S);
        });
        // Every change on the page draws again: a warning fixed leaves the list and the count. The
        // first render is the page as it opened, which the tab dots below already read.
        PConf.hooks.onRender(function (ctx) {
            if (!opened) { opened = Object.assign({}, ctx.S); }
            if (ready) { paint(ctx.S); }
        });
        // Words on their way to the phone as the page is left: the Save return carries them (the
        // phone counts a word it has nothing again), and Back asks first, as they are a change
        // not saved now (a message still waiting for the line goes nowhere once the page is gone).
        PConf.hooks.onSubmit(function (ctx) { keepAsking(ctx.set); });
        PConf.hooks.onBack(function () {
            if (ready && keepAsking(ready.set)) { ready.render(); }
            return false;
        });
        // Revert (or a preset's Apply) takes back what the phone hasn't taken: its answer still says
        // what it took.
        PConf.hooks.onReplaced(function () { asking = null; });
        // A warning at the top of the dialog its fix opens, and a dot on the tab holding what it is
        // about, each from the settings now: one fixed leaves at once.
        PConf.hooks.onDialogTop(function (ctx) {
            return dialogHtml(itemsNow(ctx.S), ctx.dialog);
        });
        PConf.hooks.onTabDots(function (ctx) {
            return tabDots(itemsNow(ctx.S), ctx.tabOf);
        });
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            itemsOf: itemsOf,
            iconOf: iconOf,
            iconHtml: iconHtml,
            cardHtml: cardHtml,
            listHtml: listHtml,
            withAck: withAck,
            showAll: showAll,
            dialogHtml: dialogHtml,
            tabDots: tabDots,
            SHIELD_HTML: SHIELD_HTML,
            WARN_CSS: WARN_CSS
        };
    }
}());
