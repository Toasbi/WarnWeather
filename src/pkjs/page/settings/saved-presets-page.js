// src/pkjs/page/settings/saved-presets-page.js — config UI (phone webview) + Node-testable. ES5.
//
// Presets (CONTEXT.md, Saved preset): the Watchface tab's Presets card, under the Screens card
// while the watch stays pinned above it. Save as preset keeps how the watch looks under a name;
// each preset's Apply puts that look back on the page, its Copy hands its text to the clipboard
// (settings/domain/saved-presets.js toText) and shows it in a box to select; Import preset adds one
// from a text. Nothing reaches the watch until Save, and Back discards it all, as any change.
// What a preset holds, and what Save as preset, Apply and Import make of the settings, is
// saved-presets-look.js's; this is the card.
//
// The list rides the hidden setting presets (private-settings.js PRESETS_KEY): '' while
// untouched, the list as the page edited it after (copy on write, so Revert puts it back); the
// phone takes it out of the settings on Save and stores it (settings/adapter/saved-presets-store.js),
// and hands it back as userData.presets, cleaned as it read it (saved-presets-store.js forPage: the
// stored list is untrusted), so the page takes it as it comes. On the page the list is that
// setting's, or else userData's, or with none stored (userData.presets null: a new install, or one
// that never saved its list) the app's presets (settings/domain/app-presets.js startList), which
// are presets like any other from then on, shown with no label of their own.
//
// RESTORE, the link at the card's top (the section's labelAction), puts back each of the app's
// presets the list lacks by id (app-presets.js restore): one renamed is still there. It shows
// while one is missing (the when resolver presetsToRestore). Where the list has no room for one
// (MAX_PRESETS, or ROOM), it stays missing and the card says so, naming it: Restore puts back
// the ones that fit, in the app's order. Like every change on the card, it reaches the phone
// with Save, and Back discards it.
//
// The card shows on every build and every watch.
/* global INJECTED_USERDATA, INJECTED_SCHEMA, INJECTED_ENV */
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var presets = node ? require('../../settings/domain/saved-presets.js') : window.SavedPresets;
    var appPresets = node ? require('../../settings/domain/app-presets.js') : window.AppPresets;
    var privateSettings = node ? require('../../settings/domain/private-settings.js') : window.PrivateSettings;
    var look = node ? require('./saved-presets-look.js') : window.SavedPresetsLook;
    var walk = node ? require('../../config-ui/lib/schema-walk.js') : PConf.schemaWalk;
    var kit = node ? require('../../config-ui/lib/ui.js') : PConf.ui;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var esc = html.esc;

    var PRESETS_KEY = privateSettings.PRESETS_KEY;
    /** The watches' names, as a preset's row says where it was saved. */
    var WATCH_NAMES = { aplite: 'Pebble Classic', basalt: 'Pebble Time', chalk: 'Pebble Time Round',
        diorite: 'Pebble 2', emery: 'Pebble Time 2', flint: 'Pebble 2 Duo' };

    var LEAD = 'A preset saves how the watch looks: its screens, graphs, status bars, and colors. '
        + 'It leaves out how the watch behaves and your own settings, such as your location, API keys, '
        + 'and goals.';
    var ERRORS = {
        empty: 'There\'s no text to add. Paste the text of a preset, and then tap Add.',
        unreadable: 'WarnWeather couldn\'t read this preset. Copy the whole text of the preset, '
            + 'including its first line, and paste it again.',
        newer: 'This preset is from a newer version of WarnWeather. To add it, update WarnWeather, '
            + 'and then try again.',
        full: 'You have ' + presets.MAX_PRESETS + ' presets, the most there can be. To add another, '
            + 'delete one first.',
        room: 'There\'s no room for this preset. To make room, delete a preset first.'
    };
    /**
     * What the card says when Restore found no room for some of the app's presets.
     * @param {string[]} names Their names.
     * @returns {string}
     */
    function restoreError(names) {
        return 'There\'s no room to restore ' + html.andList(names) + '. To make room, delete a preset, and then tap '
            + 'Restore.';
    }
    var FULL_FOOT = 'You have ' + presets.MAX_PRESETS + ' presets, the most there can be. To save or add '
        + 'another, delete one first.';
    var ROOM_FOOT = 'There\'s no room to save how the watch looks as a preset. To make room, delete a preset.';
    var COPY_NOTE = 'The preset is copied. To share it, paste it where you want it. If it didn\'t copy, '
        + 'select the text in the box and copy it.';
    var IMPORT_HINT = 'Paste the text of a preset that you copied, and then tap Add.';

    /**
     * What the card shows beside the list: mode '' (just the list), 'save' (a new preset's name
     * being typed), 'rename' (preset `at`'s), 'import' (a text being pasted); the preset whose text
     * shows (copyAt, -1 for none); what's typed (name, text); the last error's code ('restore':
     * Restore found no room for some of the app's presets, those the list still lacks); the Undo
     * of the last Apply, Delete or Restore (toast); the engine's ready context (ctx); the list the
     * page opened on, worked out once (initial).
     */
    var UI = { ctx: null, mode: '', at: -1, copyAt: -1, name: '', text: '', error: '',
        toast: { v: null, t: null }, initial: null, listening: false };

    /** @returns {Object} The engine's functions (PConf.engine), read when needed. */
    function engine() {
        return PConf.engine;
    }

    /**
     * @returns {?Object} The screens' page module (window.ScreensPage), read when needed: it
     *   loads before this one on the page.
     */
    function screensPage() {
        if (node) { return require('../layout/screens-page.js'); }
        return typeof window !== 'undefined' ? window.ScreensPage || null : null;
    }

    // ── The list ───────────────────────────────────────────────────────────

    /**
     * @returns {?Object} The page's userData (INJECTED_USERDATA, a page global set before the
     *   scripts run), read when the list is first asked for.
     */
    function pageUserData() {
        return (typeof INJECTED_USERDATA !== 'undefined' && INJECTED_USERDATA) || null;
    }

    /** @returns {?Object} The page's schema (INJECTED_SCHEMA, the engine's), from the first render on. */
    function pageSchema() {
        return (typeof INJECTED_SCHEMA !== 'undefined' && INJECTED_SCHEMA) || null;
    }

    /**
     * The list the page opened on, as the page holds presets (saved-presets-look.js holdList).
     * @param {Array<Object>} list The presets.
     * @returns {Array<Object>}
     */
    function heldList(list) {
        var env = (typeof INJECTED_ENV !== 'undefined' && INJECTED_ENV) || null;
        return pageSchema() && env ? look.holdList(pageSchema(), list, env) : list;
    }

    /**
     * The presets the page shows: the list as edited (the presets setting), else the list the
     * page opened on: userData's (the stored list as the phone cleaned it, [] for an emptied one), or
     * with none stored the app's presets (app-presets.js startList).
     * @param {Object} S Settings.
     * @returns {Array<Object>}
     */
    function listOf(S) {
        var stored;
        if (S && Array.isArray(S[PRESETS_KEY])) { return S[PRESETS_KEY]; }
        if (!UI.initial) {
            stored = (pageUserData() || {}).presets;
            UI.initial = heldList(Array.isArray(stored) ? stored : appPresets.startList());
        }
        return UI.initial;
    }

    /**
     * Whether the card's Restore has something to put back: one of the app's presets the list
     * lacks (the when resolver presetsToRestore, the section's labelAction gate).
     * @param {Object} S The settings (the showWhen context).
     * @returns {boolean}
     */
    function toRestore(S) {
        return appPresets.missing(listOf(S)).length > 0;
    }

    /**
     * The line under a preset's name: the watch it was saved on, and its screens where it holds
     * the screens' own layout (custom; a built-in layout's flicks follow other settings).
     * @param {Object} preset The preset.
     * @returns {string}
     */
    function lineOf(preset) {
        var watch = WATCH_NAMES[preset.watch] || preset.watch || '';
        var n = parseInt(preset.values.viewCount, 10) || 1;
        var screens = preset.values.layoutPreset === 'custom' && preset.watch !== 'aplite'
            ? n + (n === 1 ? ' screen' : ' screens') : '';
        return [watch, screens].filter(Boolean).join(' · ');
    }

    // ── The card ───────────────────────────────────────────────────────────

    /**
     * @param {Array<Object>} list Presets.
     * @returns {string[]} Their names.
     */
    function namesOf(list) {
        return list.map(function (p) { return p.name; });
    }

    /**
     * An error under what it is about.
     * @param {string} code The error's code (ERRORS, or 'restore': only ever with no form open,
     *   closeForms), '' for none.
     * @param {Array<Object>} [list] The presets on the card: 'restore' names the app's presets it
     *   lacks.
     * @returns {string} HTML, '' for none.
     * @throws {Error} For a code the card has no words for: an error it would say nothing about.
     */
    function errorHtml(code, list) {
        var text;
        if (!code) { return ''; }
        text = code === 'restore' ? restoreError(namesOf(appPresets.missing(list))) : ERRORS[code];
        if (!text) { throw new Error('The Presets card has no words for the error ' + code); }
        return '<div class="pr-err" role="alert">' + esc(text) + '</div>';
    }

    /**
     * The name field of a new preset or of one being renamed: the field, OK and Cancel.
     * @param {string} label What the field is for (said to a screen reader).
     * @param {string} placeholder What it says empty.
     * @returns {string} HTML
     */
    function nameForm(label, placeholder) {
        return '<div class="pr-form"><div class="pr-name">' + kit.renameField({
            at: { 'data-preset-field': 'name' },
            okAt: { 'data-action': 'presetNameOk' },
            label: label, maxlength: presets.NAME_MAX, placeholder: placeholder, value: UI.name
        }) + '</div><button type="button" class="txt-act-btn pr-cancel" data-action="presetCancel">Cancel</button>'
            + errorHtml(UI.mode === 'save' ? UI.error : '') + '</div>';
    }

    /**
     * One preset's row: its name (or its name field while renamed) and the line under it, its
     * pencil and ×, then Apply and Copy, and its text while Copy shows it.
     * @param {Object} preset The preset. @param {number} i Its place.
     * @returns {string} HTML
     */
    function rowHtml(preset, i) {
        var head = UI.mode === 'rename' && UI.at === i
            ? nameForm('Rename ' + preset.name, preset.name)
            : '<div class="pr-head"><span class="pr-txt"><span class="ui-n">' + esc(preset.name) + '</span>'
                + '<span class="ui-d">' + esc(lineOf(preset)) + '</span></span>'
                + kit.penButton(preset.name, { 'data-action': 'presetRename', 'data-action-arg': i })
                + kit.xButton({ 'data-action': 'presetDelete', 'data-action-arg': i, 'aria-label': 'Delete ' + preset.name })
                + '</div>';
        var box = UI.copyAt === i
            ? '<div class="pr-copy"><textarea class="pr-box" readonly rows="6" aria-label="Text of ' + esc(preset.name)
                + '">' + esc(presets.toText(preset)) + '</textarea><div class="ui-d">' + esc(COPY_NOTE) + '</div>'
                + '<button type="button" class="txt-act-btn" data-action="presetCopyClose">Close</button></div>'
            : '';
        return '<div class="ui-row pr-row" role="listitem">' + head
            + '<div class="ui-chips pr-acts">'
            + kit.chip('Apply', { 'data-action': 'presetApply', 'data-action-arg': i, 'aria-label': 'Apply ' + preset.name })
            + kit.chip('Copy', { 'data-action': 'presetCopy', 'data-action-arg': i, 'aria-label': 'Copy ' + preset.name })
            + '</div>' + box + '</div>';
    }

    /**
     * The Presets card (block 'presetsCard'): what a preset saves, a row per preset, Save as preset
     * with how many there are (its name field while it is named), Import preset (its box while a
     * text is pasted), or why neither can add one, and the Undo of the last Apply or Delete.
     * @param {Object} S Settings.
     * @param {Object} ENV The watch's env.
     * @returns {string} HTML
     */
    function card(S, ENV) {
        if (!S) { return ''; }
        ensureStyle();
        var list = listOf(S);
        var h = '<div class="pr-lead">' + esc(LEAD) + '</div>';
        // What Restore (the card's head) couldn't put back, under the lead and in line with it.
        if (!UI.mode && UI.error) { h += '<div class="pr-note">' + errorHtml(UI.error, list) + '</div>'; }
        if (list.length) {
            h += '<div role="list" aria-label="Presets">' + list.map(rowHtml).join('') + '</div>';
        }
        if (UI.toast.v) { h += kit.undoToast(UI.toast.v.text, { 'data-action': 'presetUndo' }); }
        if (list.length >= presets.MAX_PRESETS) {
            h += '<div class="ui-row ui-foot">' + esc(FULL_FOOT) + '</div>';
        } else if (UI.mode === 'save') {
            h += '<div class="ui-row pr-row">' + nameForm('Preset name', presets.nextName(list)) + '</div>';
        } else if (pageSchema() && ENV
            && look.roomToSave(pageSchema(), PConf.hooks.runNormalize(S, ENV), ENV, list) === 'room') {
            // Said before the tap: the count alone would promise a place the presets' room hasn't.
            h += '<div class="ui-row ui-foot">' + esc(ROOM_FOOT) + '</div>';
        } else {
            h += kit.newRow('Save as preset', list.length + ' of ' + presets.MAX_PRESETS + ' presets',
                { 'data-action': 'presetSave' });
        }
        if (UI.mode === 'import') {
            h += '<div class="ui-row pr-row"><label class="ui-n" for="pr-import">Preset text</label>'
                + '<div class="ui-d">' + esc(IMPORT_HINT) + '</div>'
                + '<textarea id="pr-import" class="pr-box" rows="6" data-preset-field="text" autocomplete="off" '
                + 'spellcheck="false" placeholder="WarnWeather preset, format ' + presets.FORMAT + ' …">' + esc(UI.text)
                + '</textarea>' + errorHtml(UI.error)
                + '<div class="pr-btns"><button type="button" class="txt-act-btn pr-add" data-action="presetImportAdd">Add'
                + '</button><button type="button" class="txt-act-btn" data-action="presetCancel">Cancel</button></div></div>';
        } else if (list.length < presets.MAX_PRESETS) {
            h += kit.newRow('Import preset', '', { 'data-action': 'presetImport' });
        }
        return '<div class="ui-list pr-list">' + h + '</div>';
    }

    var CSS = '.pr-lead{padding:2px 16px 12px;font-size:12.5px;line-height:1.45;color:var(--hint)}'
        + '.pr-row{padding:12px 16px}'
        // Flex boxes are spaced with margins: gap in a flex box is lost on WebViews before Chrome 84
        // and iOS 14.5 (test/repo/config-css-compat.test.js).
        + '.pr-head{display:flex;align-items:center}'
        + '.pr-head>*+*{margin-left:4px}'
        + '.pr-txt{flex:1 1 auto;min-width:0;display:grid;gap:3px}'
        + '.pr-head .ui-x{margin-right:-10px}'
        + '.pr-acts{margin-top:8px}'
        + '.pr-copy{margin-top:10px;display:grid;gap:8px}'
        + '.pr-box{box-sizing:border-box;width:100%;min-height:96px;padding:8px 10px;border:1px solid var(--line-strong);'
        + 'border-radius:10px;background:var(--bg);color:var(--lbl);font:500 12px/1.4 ui-monospace,Menlo,monospace;resize:vertical}'
        + '.pr-row .pr-box{margin-top:8px}'
        + '.pr-form{display:grid;gap:8px}'
        + '.pr-name{display:flex;align-items:center}'
        + '.pr-name>*+*{margin-left:8px}'
        + '.pr-cancel{justify-self:start}'
        + '.pr-btns{display:flex;margin-top:10px}'
        + '.pr-btns>*+*{margin-left:8px}'
        + '.pr-err{margin-top:8px;border-left:3px solid var(--link);padding:6px 10px;font-size:12.5px;line-height:1.45;color:var(--lbl)}'
        + '.pr-note{padding:0 16px 12px}'
        + '.pr-note .pr-err{margin-top:0}'
        + '.pr-row .txt-act-btn{padding:6px 14px;font-size:13px}';
    /** Inject the card's styles once (the webview). @returns {void} */
    function ensureStyle() {
        if (typeof document === 'undefined' || !document.getElementById || document.getElementById('pr-style')) { return; }
        var el = document.createElement('style');
        el.id = 'pr-style';
        el.textContent = CSS;
        document.head.appendChild(el);
    }

    // ── The card's taps ────────────────────────────────────────────────────

    /** @returns {void} Draw the page again, after a timer's change. */
    function repaint() {
        if (UI.ctx) { UI.ctx.render(); }
    }

    /**
     * Show what a tap did, with an Undo for as long as it shows.
     * @param {string} text What happened. @param {function(): void} undo Puts it back.
     * @returns {void}
     */
    function toast(text, undo) {
        kit.flash(UI.toast, { text: text, undo: undo }, 8000, repaint);
    }

    /** Close the name field and the import box, and forget the last error. @returns {void} */
    function closeForms() {
        UI.mode = '';
        UI.at = -1;
        UI.error = '';
    }

    /**
     * Store an edited list (copy on write: the setting takes a new array each time).
     * @param {Object} S Settings. @param {Array<Object>} list The list.
     * @returns {void}
     */
    function writeList(S, list) {
        S[PRESETS_KEY] = list.slice();
    }

    /**
     * Apply a preset to the page's settings (saved-presets-look.js applyPlan), with what the page keeps beside them
     * worked out on the settings to come: the page-only rows read off the settings (engine
     * hydrate's initFrom) and the modes the screens need (screens-page.js applyModes). The page's
     * settings are written once, last, so a throw on the way leaves them as they were. Then what
     * page modules hold for a later tap goes (the onRevert hooks: the Undo of a deleted screen
     * would write the screens back over it).
     * @param {Object} S Settings (changed in place).
     * @param {Object} preset The preset.
     * @param {Object} env This watch's env.
     * @param {Object} schema The schema.
     * @returns {{set: string[], skipped: string[]}} As saved-presets-look.js applyPlan.
     */
    function applyToPage(S, preset, env, schema) {
        var stored = PConf.hooks.runNormalize(S, env);
        var plan = look.applyPlan(schema, stored, preset, env);
        var fresh = engine().hydrate(schema, plan.next, env);
        var sp = screensPage();
        walk.eachItem(schema, function (it) {
            if (it.uiOnly && it.initFrom && it.messageKey) { plan.next[it.messageKey] = fresh[it.messageKey]; }
        });
        if (sp) { sp.applyModes(plan.next, env); }
        engine().restoreState(S, plan.next);
        PConf.hooks.runRevert({ S: S, env: env });
        return { set: plan.set, skipped: plan.skipped };
    }

    /**
     * @param {*} arg A row's action argument.
     * @param {Array<Object>} list The presets.
     * @returns {number} The preset's place, -1 for none.
     */
    function indexOf(arg, list) {
        var i = parseInt(arg, 10);
        return i >= 0 && i < list.length ? i : -1;
    }

    var ACTIONS = {
        /** Save as preset: its name field, on the next free "Preset <n>". */
        presetSave: function (arg, S) {
            closeForms();
            UI.mode = 'save';
            UI.name = presets.nextName(listOf(S));
            return { focus: ['[data-preset-field="name"]'] };
        },
        /** OK in the name field: save the new preset, or rename one. */
        presetNameOk: function (arg, S, env) {
            var list = listOf(S), name = presets.cleanName(UI.name), preset, why, next;
            if (UI.mode === 'rename' && UI.at >= 0 && UI.at < list.length) {
                next = list.slice();
                next[UI.at] = Object.assign({}, list[UI.at],
                    { name: presets.freeName(list, name || list[UI.at].name, UI.at) });
                writeList(S, next);
                closeForms();
                return true;
            }
            if (UI.mode !== 'save' || !UI.ctx) { closeForms(); return true; }
            preset = look.makePreset(UI.ctx.schema, PConf.hooks.runNormalize(S, env), env,
                presets.freeName(list, name || presets.nextName(list)), UI.ctx.USERDATA && UI.ctx.USERDATA.appVersion);
            why = presets.roomFor(list, preset);
            if (why) { UI.error = why; return true; }
            writeList(S, list.concat([preset]));
            closeForms();
            return true;
        },
        /** Cancel: close the name field or the import box. */
        presetCancel: function () {
            closeForms();
            return true;
        },
        /** A row's pencil: its name field. */
        presetRename: function (arg, S) {
            var list = listOf(S), i = indexOf(arg, list);
            closeForms();
            if (i < 0) { return true; }
            UI.mode = 'rename';
            UI.at = i;
            UI.name = list[i].name;
            return { focus: ['[data-preset-field="name"]'] };
        },
        /** A row's ×: the preset goes, with an Undo. */
        presetDelete: function (arg, S) {
            var list = listOf(S), i = indexOf(arg, list), before = S[PRESETS_KEY];
            if (i < 0) { return true; }
            closeForms();
            UI.copyAt = -1;
            writeList(S, list.slice(0, i).concat(list.slice(i + 1)));
            toast(list[i].name + ' deleted.', function () { S[PRESETS_KEY] = before; });
            return true;
        },
        /** A row's Apply: the preset's look on the page, with an Undo. */
        presetApply: function (arg, S, env) {
            var list = listOf(S), i = indexOf(arg, list), before;
            if (i < 0 || !UI.ctx) { return true; }
            before = Object.assign({}, S);
            closeForms();
            applyToPage(S, list[i], env, UI.ctx.schema);
            toast('Applied ' + list[i].name + '. To keep it, tap Save.', function () {
                engine().restoreState(S, before);
                PConf.hooks.runRevert({ S: S, env: env });
            });
            return true;
        },
        /** A row's Copy: its text to the clipboard, and in a box to select. */
        presetCopy: function (arg, S) {
            var list = listOf(S), i = indexOf(arg, list);
            if (i < 0) { return true; }
            closeForms();
            UI.copyAt = i;
            if (typeof PConf.copyText === 'function') { PConf.copyText(presets.toText(list[i])); }
            return true;
        },
        /** Close under a preset's text. */
        presetCopyClose: function () {
            UI.copyAt = -1;
            return true;
        },
        /** Import preset: its box. */
        presetImport: function () {
            closeForms();
            UI.mode = 'import';
            UI.text = '';
            return { focus: ['[data-preset-field="text"]'] };
        },
        /** Add in the import box: the text's preset joins the list, or the box says why not. */
        presetImportAdd: function (arg, S, env) {
            var list = listOf(S), read, preset, why;
            if (!UI.ctx) { return true; }
            read = look.fromText(UI.ctx.schema, UI.text, env);
            if (read.error) { UI.error = read.error; return true; }
            preset = read.preset;
            preset.name = presets.freeName(list, preset.name || presets.nextName(list));
            why = presets.roomFor(list, preset);
            if (why) { UI.error = why; return true; }
            writeList(S, list.concat([preset]));
            closeForms();
            UI.text = '';
            return true;
        },
        /**
         * Restore (the card's head): the app's presets the list lacks back in it, those that fit,
         * with an Undo; the card names any that found no room.
         */
        presetRestore: function (arg, S) {
            var list = listOf(S), before = S[PRESETS_KEY], r = appPresets.restore(list);
            closeForms();
            UI.copyAt = -1;
            if (r.restored.length) {
                writeList(S, r.list);
                toast(html.andList(namesOf(r.restored)) + ' restored.', function () { S[PRESETS_KEY] = before; });
            }
            // The card names those the list still lacks (errorHtml): r.left.
            if (r.left.length) { UI.error = 'restore'; }
            return true;
        },
        /** The toast's Undo. */
        presetUndo: function () {
            var v = UI.toast.v;
            kit.unflash(UI.toast);
            if (!UI.mode) { UI.error = ''; }
            if (v && v.undo) { v.undo(); }
            return true;
        }
    };

    /**
     * Keep what's typed in the card's fields (the engine's own inputs carry a setting, these
     * don't), and take Enter in the name field as OK.
     * @returns {void}
     */
    function listen() {
        if (UI.listening || typeof document === 'undefined' || !document.addEventListener) { return; }
        UI.listening = true;
        document.addEventListener('input', function (e) {
            var f = e.target && e.target.getAttribute ? e.target.getAttribute('data-preset-field') : null;
            if (f === 'name') { UI.name = e.target.value; }
            if (f === 'text') { UI.text = e.target.value; }
        }, true);
        document.addEventListener('keydown', function (e) {
            var f = e.target && e.target.getAttribute ? e.target.getAttribute('data-preset-field') : null;
            if (f !== 'name' || !(e.key === 'Enter' || e.keyCode === 13) || !UI.ctx) { return; }
            e.preventDefault();
            ACTIONS.presetNameOk(null, UI.ctx.S, UI.ctx.ENV);
            UI.ctx.render();
        }, true);
    }

    if (PConf && PConf.whenResolvers) {
        PConf.whenResolvers.register('presetsToRestore', toRestore);
    }
    if (PConf && PConf.blocks && typeof PConf.blocks.register === 'function') {
        PConf.blocks.register('presetsCard', card);
        PConf.actions = PConf.actions || {};
        Object.keys(ACTIONS).forEach(function (id) { PConf.actions[id] = ACTIONS[id]; });
        if (PConf.hooks) {
            // The list as the phone handed it over: the setting starts untouched each visit.
            PConf.hooks.onLoad(function (ctx) { ctx.set(PRESETS_KEY, ''); });
            PConf.hooks.onReady(function (ctx) { UI.ctx = ctx; listen(); });
            // Revert put every setting back (and so does an Apply, applyToPage): an Undo would
            // write back what came before it, and the forms speak of a list no longer there.
            PConf.hooks.onRevert(function () {
                kit.unflash(UI.toast);
                closeForms();
                UI.copyAt = -1;
            });
        }
    }

    var api = {
        ERRORS: ERRORS,
        applyToPage: applyToPage
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresetsPage = api;
    }
})();
