// src/pkjs/page/settings/saved-presets-window.js — config UI (phone webview) + Node-testable. ES5.
//
// The presets' All presets window (the dialog 'presetsAll', block 'presetsWindow', which
// saved-presets-page.js registers; All presets opens it): New preset, Import preset (a pasted text)
// and how many there are, then a row per preset, the one on first and marked On, or with none on a
// row of Your settings that offers only New preset; the rest in the list's order. Each row shows the
// screens the preset makes (up to 3, as the screen editor draws them, drawn over the page's
// settings), its name and where it was saved, Apply (a tap on its pictures too), Copy (its text to
// the clipboard and in a box to select), a pencil and a × with an Undo. Apply closes the window. Its
// × closes it keeping what it changed, as Done does elsewhere (schema.js closeKeeps). What the taps
// do is saved-presets-page.js's, which preset is on saved-presets-on.js's.
//
// The pictures are drawn only while the window is open: those of the first ROWS_NOW rows as it
// opens, the others a row a frame after it, once the row comes near the view (fillLater: a scroll
// brings more), each kept in the on check's entry for the settings it was drawn over
// (saved-presets-on.js entryOf), so the window opens at once and opens again at once. A render puts
// in the pictures kept for the rows near the view and the first rows (ROWS_AT_ONCE) alone, the rest
// a frame after as they come near: a hundred rows of three screens each would be megabytes of
// markup on every tap.
//
// The presets' one stylesheet is here too: the switcher's, the forms' and the window's (ensureStyle).
(function () {
    var node = typeof require !== 'undefined';
    var PConf = (typeof global !== 'undefined' && global.PConf) ? global.PConf
        : (typeof window !== 'undefined' && window.PConf) ? window.PConf
        : null;
    var presets = node ? require('../../settings/domain/saved-presets.js') : window.SavedPresets;
    var VC = node ? require('../../layout/domain/view-cycle.js') : window.VIEW_CYCLE;
    var M = node ? require('../../layout/domain/screens.js') : window.Screens;
    var SF = node ? require('../layout/screen-frame.js') : window.ScreenFrame;
    var SP = node ? require('../layout/screens-page.js') : window.ScreensPage;
    var kit = node ? require('../../config-ui/lib/ui.js') : PConf.ui;
    var html = node ? require('../../config-ui/lib/html.js') : PConf.html;
    var esc = html.esc;

    /** The watches' names, as a preset's row says where it was saved. */
    var WATCH_NAMES = { aplite: 'Pebble Classic', basalt: 'Pebble Time', chalk: 'Pebble Time Round',
        diorite: 'Pebble 2', emery: 'Pebble Time 2', flint: 'Pebble 2 Duo' };
    /** How many screens a row of the window shows: every screen a watch can have (screens.js). */
    var ROW_SCREENS = 3;
    /**
     * The window's rows whose pictures draw as it opens (ROWS_NOW; the others draw a row a frame
     * after, near the view), and those whose kept pictures every render puts in (ROWS_AT_ONCE: as
     * many as a view shows).
     */
    var ROWS_NOW = 2, ROWS_AT_ONCE = 6, FILL_GAP = 16;
    var COPY_NOTE = 'The preset is copied. To share it, paste it where you want it. If it didn\'t copy, '
        + 'select the text in the box and copy it.';
    var IMPORT_HINT = 'Paste the text of a preset that you copied, and then tap Add.';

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

    // The presets' one stylesheet: the switcher's (.prs), then the window's and the forms' (.pr).
    var CSS = '.prs{text-align:center}'
        // A sideways swipe on the pinned watch or on the switcher is the page's (saved-presets-page.js
        // swipeEnd); an up or down one scrolls it.
        + '.wpv-room,.wpv,[data-sec="presets"]{touch-action:pan-y}'
        // Flex boxes are spaced with margins: gap in a flex box is lost on WebViews before Chrome 84
        // and iOS 14.5 (test/repo/config-css-compat.test.js).
        + '.prs-top{display:flex;align-items:center}'
        + '.prs-arrow{flex:none;display:flex;align-items:center;justify-content:center;width:44px;height:44px;'
        + 'margin:0;padding:0;border:none;border-radius:12px;background:none;color:var(--link);cursor:pointer;'
        + '-webkit-appearance:none;appearance:none}'
        + '.prs-arrow .ui-ic{width:26px;height:26px;stroke-width:2.6}'
        + '.prs-arrow[disabled]{color:var(--faint);cursor:default}'
        + '.prs-mid{flex:1 1 auto;min-width:0;padding:0 4px}'
        // The stop shown and every other one, hidden, in one cell, which keeps the tallest's height
        // (saved-presets-page.js switcher): the shown one at its top.
        + '.prs-head{display:grid;grid-template-columns:minmax(0,1fr)}'
        + '.prs-head>*{grid-row:1;grid-column:1}'
        + '.prs-ghost{visibility:hidden}'
        + '.prs-name,.prs-gn{font:800 17px/1.25 Inter,-apple-system,system-ui,sans-serif;color:var(--lbl);word-wrap:break-word;'
        + 'overflow-wrap:anywhere}'
        + '.prs-sub,.prs-gs{margin-top:2px;font:700 12.5px/1.35 Inter,-apple-system,system-ui,sans-serif;color:var(--link)}'
        + '.prs-dots{margin-top:9px;line-height:7px}'
        + '.prs-dot{display:inline-block;box-sizing:border-box;width:7px;height:7px;margin:0 3px;border:1.5px solid var(--hint);'
        + 'border-radius:50%;vertical-align:top}'
        + '.prs-dot.yours{border-radius:1px;-webkit-transform:rotate(45deg);transform:rotate(45deg)}'
        + '.prs-dot.on{border-color:var(--link);background:var(--link)}'
        // Where the switcher is in words, past its dots' count: as high as the dots.
        + '.prs-at{display:inline-block;font:700 11px/7px Inter,-apple-system,system-ui,sans-serif;color:var(--hint);'
        + 'vertical-align:top}'
        + '.prs-acts{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;margin:8px -4px -4px}'
        + '.prs-acts>*{margin:4px}'
        + '.prs-acts .ui-chip{padding:8px 14px;font-size:13.5px}'
        + '.prs-acts .ui-chip .chev{margin-left:2px;font-size:19px;line-height:14px}'
        + '.prs-note{flex:1 1 100%;font-size:12.5px;line-height:1.45;color:var(--hint)}'
        + '.prs-acts .pr-form{flex:1 1 100%;text-align:left}'
        + '.pr-row{padding:12px 16px}'
        + '.pr-head{display:flex;align-items:center;min-height:24px}'
        + '.pr-head .ui-n{flex:1 1 auto;min-width:0}'
        + '.pr-on{flex:none;margin-left:8px;padding:2px 8px;border-radius:999px;background:rgba(250,74,53,.14);'
        + 'color:var(--link);font:800 11px/1.4 Inter,-apple-system,system-ui,sans-serif}'
        + '.pr-pics{display:flex;align-items:flex-start;margin-top:10px;cursor:pointer}'
        + '.pr-pic{flex:0 0 auto;width:30%;text-align:center}'
        + '.pr-pic+.pr-pic{margin-left:5%}'
        + '.pr-card{display:block;border-radius:8px;overflow:hidden;box-shadow:0 0 0 1px var(--card-line)}'
        + '.pr-card svg{display:block;width:100%;height:auto}'
        + '.pr-cap{display:block;margin-top:5px;font:700 10.5px/1.3 Inter,-apple-system,system-ui,sans-serif;color:var(--muted)}'
        + '.pr-line{margin-top:8px}'
        + '.pr-acts{display:flex;align-items:center;margin-top:6px}'
        // Buttons side by side are 8px apart, as everywhere on the page (the switcher's above, the
        // forms' below): the chips 4px round each, a wrapped one 8px under the one above, the box
        // taking those 4px back at its edges, and keeping 8px before what follows it.
        + '.pr-chips{display:flex;flex-wrap:wrap;align-items:center;flex:1 1 auto;min-width:0;margin:-4px 4px -4px -4px}'
        + '.pr-chips>*{margin:4px}'
        // The pencil and the × are lines with no box to see: their drawings 8px apart, the ×'s at the
        // row's edge, where the count's text ends; each one's tap area on its outer side.
        + '.pr-acts .ui-pen{margin-left:0;justify-content:flex-end}'
        + '.pr-acts .ui-x{width:32px;margin-right:-15px;padding:0 0 0 1px;justify-content:flex-start}'
        // New preset and Import preset keep to one line, with 2px of room over and under them: the count
        // goes under them where they leave no room.
        + '.pr-adds{display:flex;flex-wrap:wrap;align-items:center;padding:12px 16px}'
        + '.pr-adds .pr-chips{flex:0 1 auto;margin-top:-2px;margin-bottom:-2px}'
        + '.pr-count{flex:none;margin-left:auto;padding-left:10px}'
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
        + '.pr-note{padding:12px 16px 0}'
        + '.pr-note .pr-err{margin-top:0}'
        + '.pr-row .txt-act-btn,.prs .txt-act-btn{padding:6px 14px;font-size:13px}';
    /** Put the styles on the page once (ui.js style). @returns {void} */
    function ensureStyle() {
        kit.style('pr-style', CSS);
    }

    /**
     * The window of one page, over its state (saved-presets-page.js).
     * @param {Object} page What the window reads of the page: its state (ui: saved-presets-page.js
     *   UI), its on check (onCheck: saved-presets-on.js create's) and the state of the settings now
     *   (stateOf), the list (listOf), the parts the switcher and the window share (errorHtml,
     *   nameForm, newPreset) and the words they share (YOURS, NOT_SAVED, FULL_FOOT, ROOM_FOOT).
     * @returns {{windowHtml: function(Object, Object, Object): string}}
     */
    function create(page) {
        var UI = page.ui, onCheck = page.onCheck;
        var errorHtml = page.errorHtml, nameForm = page.nameForm, newPreset = page.newPreset;
        var YOURS = page.YOURS, NOT_SAVED = page.NOT_SAVED, FULL_FOOT = page.FULL_FOOT, ROOM_FOOT = page.ROOM_FOOT;
        // The window's pictures: a new tag for each row's entry that has none (serial); the rows left
        // to draw or put in, of the window's last render (jobs); the next step's timer (timer); the
        // scrolling box a scroll of which asks for a step (view).
        var PICS = { serial: 0, jobs: [], timer: null, view: null };

        /**
         * A row's pictures: each screen of the settings a preset's Apply leaves (Your settings': the
         * page's), as the screen editor draws it (screens-page.js screenPicture), up to ROW_SCREENS,
         * over its place's name (screens.js nameOf).
         * @param {{tag: string, ground: string}} entry The row's entry (saved-presets-on.js entryOf): its
         *   pictures' ids start with its tag.
         * @param {?Object} preset The preset, null for Your settings.
         * @param {Object} st The on check's state (saved-presets-on.js onState).
         * @param {Object} env This watch's env.
         * @param {Object} userData The page's userData (the palette).
         * @returns {string} HTML
         */
        function drawPictures(entry, preset, st, env, userData) {
            var out = '', i, pic;
            var next = preset ? onCheck().appliedOf(st, preset) : st.base;
            var cycle = VC.screensCycle(next, env);
            for (i = 0; i < cycle.length && i < ROW_SCREENS; i++) {
                pic = SP.screenPicture(next, i, env, userData || {}, entry.tag + 's' + i + '-', cycle);
                if (!entry.ground) { entry.ground = SF.ground(pic.svg); }
                out += '<span class="pr-pic"><span class="pr-card">' + pic.svg + '</span><span class="pr-cap">'
                    + esc(M.nameOf(i)) + '</span></span>';
            }
            return out;
        }

        /**
         * @returns {?Object} The window's markup on the page (#modal), null where there is none (Node).
         */
        function modalEl() {
            return typeof document !== 'undefined' && document.getElementById ? document.getElementById('modal') : null;
        }

        /**
         * @param {?Object} modal The window's markup (#modal).
         * @param {string} tag A row's pictures' tag.
         * @returns {?Object} Their place on the page (data-pr-pics), null for none.
         */
        function picsEl(modal, tag) {
            return modal && modal.querySelector ? modal.querySelector('[data-pr-pics="' + tag + '"]') : null;
        }

        /**
         * Whether a row's pictures are near the view: in the window's scrolling box, or within one
         * box's height of it. Where the page can't tell (no box, no layout), they are.
         * @param {Object} el Their place on the page.
         * @param {?{top: number, bottom: number, height: number}} box The scrolling box's, on screen.
         * @returns {boolean}
         */
        function isNear(el, box) {
            var r;
            if (!box || !el.getBoundingClientRect) { return true; }
            r = el.getBoundingClientRect();
            return r.bottom >= box.top - box.height && r.top <= box.bottom + box.height;
        }

        /** Ask for a step of fillLater, a frame from now, unless one is asked for. @returns {void} */
        function later() {
            if (!PICS.timer && PICS.jobs.length) { PICS.timer = setTimeout(step, FILL_GAP); }
        }

        /**
         * @returns {?{top: number, bottom: number, height: number}} The window's scrolling box on
         *   screen (the dialog's list, a new one at every render), a scroll of which asks for a step
         *   (later); null where the page has none.
         */
        function viewBox() {
            var modal = modalEl(), view = modal && modal.querySelector ? modal.querySelector('.ssel-list') : null;
            if (!view || !view.getBoundingClientRect) { return null; }
            if (PICS.view !== view && view.addEventListener) {
                PICS.view = view;
                view.addEventListener('scroll', function () { if (view === PICS.view) { later(); } });
            }
            return view.getBoundingClientRect();
        }

        /**
         * One step: every row near the view whose pictures are kept gets them, and the first near
         * one that has none gets them drawn, into its place on the page and into its entry; then,
         * while a row was drawn, the next step a frame after. Rows far from the view wait for a
         * scroll (viewBox). A window closed since does nothing.
         * @returns {void}
         */
        function step() {
            var modal = modalEl(), box, drawn = false, i = 0, job, el;
            PICS.timer = null;
            if (!UI.open) { return; }
            box = viewBox();
            while (i < PICS.jobs.length) {
                job = PICS.jobs[i];
                el = picsEl(modal, job.entry.tag);
                if (!el) {
                    PICS.jobs.splice(i, 1);
                } else if (!isNear(el, box) || (job.entry.html === null && drawn)) {
                    i += 1;
                } else {
                    if (job.entry.html === null) {
                        job.entry.html = job.draw();
                        drawn = true;
                    }
                    el.innerHTML = job.entry.html;
                    PICS.jobs.splice(i, 1);
                }
            }
            if (drawn) { later(); }
        }

        /**
         * Draw the pictures left to draw, and put in those kept, as their rows come near the view
         * (step), a row a frame: those of the window's render now, in their order.
         * @param {Array<{entry: Object, draw: function(): string}>} jobs Each row's entry and what
         *   draws it.
         * @returns {void}
         */
        function fillLater(jobs) {
            PICS.jobs = jobs;
            later();
        }

        /**
         * Whether a row's pictures, kept, go in with the render: one of the first ROWS_AT_ONCE rows,
         * or a row near the view now (the window open: the render that follows keeps its scroll).
         * @param {Object} entry The row's entry. @param {number} d The row's place in the window.
         * @param {Object} cx The render's.
         * @returns {boolean}
         */
        function putNow(entry, d, cx) {
            var el;
            if (d < ROWS_AT_ONCE) { return true; }
            if (cx.box === undefined) { cx.box = UI.open ? viewBox() : null; }
            el = picsEl(modalEl(), entry.tag);
            return Boolean(el) && isNear(el, cx.box);
        }

        /**
         * A row's pictures for the window's render: drawn now for one of its first ROWS_NOW rows (or
         * until one gave the ground), kept ones where they go in now (putNow), else the ground of a
         * picture drawn already in their place until fillLater draws them or puts them in.
         * @param {?Object} preset The preset, null for Your settings.
         * @param {number} d The row's place in the window.
         * @param {Object} cx {st, env, userData, later, ground, box}: the render's.
         * @returns {{tag: string, html: string}}
         */
        function rowPictures(preset, d, cx) {
            var entry = onCheck().entryOf(cx.st, preset), draw;
            if (!entry.tag) {
                PICS.serial += 1;
                entry.tag = 'pr' + PICS.serial;
            }
            draw = function () { return drawPictures(entry, preset, cx.st, cx.env, cx.userData); };
            if (entry.html === null && (d < ROWS_NOW || !cx.ground)) { entry.html = draw(); }
            if (entry.ground && !cx.ground) { cx.ground = entry.ground; }
            if (entry.html !== null && putNow(entry, d, cx)) { return { tag: entry.tag, html: entry.html }; }
            cx.later.push({ entry: entry, draw: draw });
            return { tag: entry.tag, html: '<span class="pr-pic"><span class="pr-card">' + cx.ground
                + '</span><span class="pr-cap">&#160;</span></span>' };
        }

        /**
         * One preset's row: its name (or its name field while renamed) and On when it is on, the
         * screens it makes (a tap applies it), the line under them, Apply and Copy, its pencil and ×,
         * and its text while Copy shows it.
         * @param {Object} preset The preset. @param {number} i Its place in the list.
         * @param {boolean} on Whether it is on. @param {{tag: string, html: string}} pics Its pictures.
         * @returns {string} HTML
         */
        function rowHtml(preset, i, on, pics) {
            var line = lineOf(preset);
            var head = UI.mode === 'rename' && UI.at === i ? nameForm('Rename ' + preset.name, preset.name)
                : '<div class="pr-head"><span class="ui-n">' + esc(preset.name) + '</span>'
                    + (on ? '<span class="pr-on">On</span>' : '') + '</div>';
            var box = UI.copyAt === i
                ? '<div class="pr-copy"><textarea class="pr-box" readonly rows="6" aria-label="Text of ' + esc(preset.name)
                    + '">' + esc(presets.toText(preset)) + '</textarea><div class="ui-d">' + esc(COPY_NOTE) + '</div>'
                    + '<button type="button" class="txt-act-btn" data-action="presetCopyClose">Close</button></div>'
                : '';
            // The pictures are a shortcut for Apply, which says the same to a screen reader.
            return '<div class="ui-row pr-row' + (on ? ' on' : '') + '" role="listitem">' + head
                + '<div class="pr-pics" data-action="presetApply" data-action-arg="' + i + '" data-pr-pics="' + pics.tag
                + '" aria-hidden="true">' + pics.html + '</div>'
                + (line ? '<div class="ui-d pr-line">' + esc(line) + '</div>' : '')
                + '<div class="pr-acts"><span class="pr-chips">'
                + kit.chip('Apply', { 'data-action': 'presetApply', 'data-action-arg': i,
                    'aria-label': 'Apply ' + preset.name })
                + kit.chip('Copy', { 'data-action': 'presetCopy', 'data-action-arg': i,
                    'aria-label': 'Copy ' + preset.name })
                + '</span>' + kit.penButton(preset.name, { 'data-action': 'presetRename', 'data-action-arg': i })
                + kit.xButton({ 'data-action': 'presetDelete', 'data-action-arg': i, 'aria-label': 'Delete ' + preset.name })
                + '</div>' + box + '</div>';
        }

        /**
         * The row of Your settings, with no preset on: its pictures, that they aren't saved as a
         * preset, and New preset (its name field while it is named).
         * @param {{tag: string, html: string}} pics Its pictures.
         * @param {string} why roomNow's answer.
         * @param {Array<Object>} list The presets.
         * @returns {string} HTML
         */
        function yoursHtml(pics, why, list) {
            var add = newPreset('yours', why, list);
            return '<div class="ui-row pr-row" role="listitem"><div class="pr-head"><span class="ui-n">' + YOURS
                + '</span></div><div class="pr-pics" data-pr-pics="' + pics.tag + '" aria-hidden="true">' + pics.html
                + '</div>'
                + '<div class="ui-d pr-line">' + NOT_SAVED + '</div>' + (add ? '<div class="pr-acts">' + add + '</div>' : '')
                + '</div>';
        }

        /**
         * The window's top: New preset and Import preset with how many there are, or the name field or
         * the import box in their place, or why the list takes no more.
         * @param {string} why roomNow's answer.
         * @param {Array<Object>} list The presets.
         * @returns {string} HTML
         */
        function addsHtml(why, list) {
            if (UI.mode === 'save' && UI.from === 'window') {
                return '<div class="ui-row pr-row">' + nameForm('Preset name', presets.nextName(list)) + '</div>';
            }
            if (UI.mode === 'import') {
                return '<div class="ui-row pr-row"><label class="ui-n" for="pr-import">Preset text</label>'
                    + '<div class="ui-d">' + esc(IMPORT_HINT) + '</div>'
                    + '<textarea id="pr-import" class="pr-box" rows="6" data-preset-field="text" autocomplete="off" '
                    + 'spellcheck="false" placeholder="WarnWeather preset, format ' + presets.FORMAT + ' …">'
                    + esc(UI.text) + '</textarea>' + errorHtml(UI.error)
                    + '<div class="pr-btns"><button type="button" class="txt-act-btn pr-add" '
                    + 'data-action="presetImportAdd">Add</button><button type="button" class="txt-act-btn" '
                    + 'data-action="presetCancel">Cancel</button></div></div>';
            }
            if (why === 'full') { return '<div class="ui-row ui-foot">' + esc(FULL_FOOT) + '</div>'; }
            return '<div class="ui-row pr-adds"><span class="pr-chips">' + (why ? '' : newPreset('window', '', list))
                + kit.chip('Import preset', { 'data-action': 'presetImport' }, { icon: 'plus' }) + '</span>'
                + '<span class="ui-d pr-count">' + list.length + ' of ' + presets.MAX_PRESETS + ' presets</span></div>'
                + (why ? '<div class="ui-row ui-foot">' + esc(ROOM_FOOT) + '</div>' : '');
        }

        /**
         * The window (block 'presetsWindow'): what Restore couldn't put back, its top (addsHtml), then
         * a row for the preset on, or for Your settings with none on, and one for each other preset, in
         * the list's order; the Undo of the last Delete where its row was, of the last Restore at the
         * top.
         * @param {Object} S Settings.
         * @param {Object} ENV The watch's env.
         * @param {Object} USERDATA The page's userData (the palette).
         * @returns {string} HTML
         */
        function windowHtml(S, ENV, USERDATA) {
            if (!S) { return ''; }
            ensureStyle();
            var list = page.listOf(S), st = page.stateOf(S, ENV), cur = onCheck().currentOf(st, list);
            var why = onCheck().roomNow(st, list);
            var cx = { st: st, env: ENV, userData: USERDATA, later: [], ground: '', box: undefined };
            var order = [cur], rows = [], h = '', i;
            for (i = 0; i < list.length; i++) { if (i !== cur) { order.push(i); } }
            order.forEach(function (at, d) {
                var pics = rowPictures(at === -1 ? null : list[at], d, cx);
                rows.push(at === -1 ? yoursHtml(pics, why, list) : rowHtml(list[at], at, at === cur, pics));
            });
            // What Restore couldn't put back, at the top, in line with the rows.
            if (!UI.mode && UI.error) { h += '<div class="pr-note">' + errorHtml(UI.error, list) + '</div>'; }
            h += addsHtml(why, list);
            if (UI.toast.v && UI.toast.v.at === -1) { h += kit.undoToast(UI.toast.v.text, { 'data-action': 'presetUndo' }); }
            if (UI.toast.v && UI.toast.v.at >= 0) {
                rows.splice(Math.min(UI.toast.v.at, rows.length), 0,
                    kit.undoToast(UI.toast.v.text, { 'data-action': 'presetUndo' }));
            }
            fillLater(cx.later);
            return '<div class="ui-list pr-list">' + h + '<div role="list" aria-label="Presets">' + rows.join('')
                + '</div></div>';
        }

        return { windowHtml: windowHtml };
    }

    var api = {
        ensureStyle: ensureStyle,
        create: create
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresetsWindow = api;
    }
})();
