// src/pkjs/page/settings/saved-presets-window.js — config UI (phone webview) + Node-testable. ES5.
//
// The presets' two windows, which saved-presets-page.js registers and the Presets card opens:
//
// MY PRESETS (the dialog 'myPresets', block 'myPresets'): New preset (with how many there are) and
// Import preset (a pasted text) at the top, then a row per preset of the user's, the one on first
// and marked On, the rest in the list's order. Each row shows its name with the pencil that renames
// it, the screens the preset makes (up to 3, as the screen editor draws them, drawn over the page's
// settings), where it was saved, Apply (a tap on its pictures too) and Copy (its text to the
// clipboard and in a box to select), and the × that deletes it, with an Undo where its row was.
//
// DISCOVER PRESETS (the dialog 'discoverPresets', block 'discoverPresets'): presets to try, in
// sections of their own, each under its heading (saved-presets-page.js sections: From WarnWeather,
// the app's presets, now; others may join it). Each row shows the preset as My presets' rows do,
// with Apply, which tries it on the page, and Add to My presets, which adds a copy to the list;
// once it is there, the chip says so.
//
// Apply closes either window, and its × closes it keeping what it changed, as Done does elsewhere
// (schema.js closeKeeps). What the taps do is saved-presets-page.js's, which preset is on
// saved-presets-on.js's.
//
// Each part follows the page's own: a row's name with the pencil after it as a dialog's title
// (ui.js header, penButton), the × at the end of the row's buttons as the screen editor's rows
// (kit xButton, 44 px square), Apply, Copy and Add to My presets as a row of chips (.ui-chips, as
// the screen editor's Add row), New preset and Import preset as a list's New row (ui.js newRow,
// as Your status bars), a section's heading as a card's sub-header (.subhdr), and the name field
// as a dialog's while it is renamed (ui.js renameField).
//
// The pictures are drawn only while a window is open: those of the first ROWS_NOW rows as it
// opens, the others a row a frame after it, once the row comes near the view (fillLater: a scroll
// brings more), each kept in the on check's entry for the settings it was drawn over
// (saved-presets-on.js entryOf), so a window opens at once and opens again at once. A render puts
// in the pictures kept for the rows near the view and the first rows (ROWS_AT_ONCE) alone, the rest
// a frame after as they come near: a hundred rows of three screens each would be megabytes of
// markup on every tap.
//
// The presets' one stylesheet is here too: the switcher's, the forms' and the windows' (ensureStyle).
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
        diorite: 'Pebble 2', emery: 'Pebble Time 2', flint: 'Pebble 2 Duo', gabbro: 'Pebble Round 2' };
    /** How many screens a row of a window shows: every screen a watch can have (screens.js). */
    var ROW_SCREENS = 3;
    /**
     * A window's rows whose pictures draw as it opens (ROWS_NOW; the others draw a row a frame
     * after, near the view), and those whose kept pictures every render puts in (ROWS_AT_ONCE: as
     * many as a view shows).
     */
    var ROWS_NOW = 2, ROWS_AT_ONCE = 6, FILL_GAP = 16;
    var COPY_NOTE = 'The preset is copied. To share it, paste it where you want it. If it didn\'t copy, '
        + 'select the text in the box and copy it.';
    var IMPORT_HINT = 'Paste the text of a preset that you copied, and then tap Add.';
    /** Discover presets' chip on a preset the list holds a copy of. */
    var IN_MINE = 'In My presets';

    /**
     * The line under a preset's pictures: the watch it was saved on, and its screens where it holds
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

    // The presets' one stylesheet: the switcher's (.prs), then the windows', the Presets card's and
    // the forms' (.pr). Flex boxes are spaced with margins: gap in a flex box is lost on WebViews
    // before Chrome 84 and iOS 14.5 (test/repo/config-css-compat.test.js); the chips' row is the
    // page's own (.ui-chips).
    var CSS = ''
        // The switcher over the pinned watch (saved-presets-page.js switcher; the owner's pick, 13 Dec):
        // the name on one line and where it is under it, between two grey arrows; no frame.
        + '.prs{display:flex;align-items:center;margin:2px -10px 6px}'
        + '.prs-arrow{flex:none;display:flex;align-items:center;justify-content:center;width:40px;height:40px;'
        + 'margin:0;padding:0;border:none;background:none;color:var(--muted);cursor:pointer;'
        + '-webkit-appearance:none;appearance:none}'
        + '.prs-arrow .ui-ic{width:20px;height:20px}'
        + '.prs-arrow[disabled]{color:var(--faint);cursor:default}'
        + '.prs-mid{flex:1 1 auto;min-width:0;text-align:center}'
        // One line each, whatever the name: the arrows beside them never move.
        + '.prs-name{font:700 15px/1.3 Inter,-apple-system,system-ui,sans-serif;color:var(--lbl);white-space:nowrap;'
        + 'overflow:hidden;text-overflow:ellipsis}'
        + '.prs-sub{font:500 11.5px/1.35 Inter,-apple-system,system-ui,sans-serif;color:var(--hint);white-space:nowrap;'
        + 'overflow:hidden;text-overflow:ellipsis}'
        // A sideways swipe on the pinned watch or on the switcher is the page's (saved-presets-page.js
        // swipeEnd); an up or down one scrolls it.
        + '.wpv,.prs{touch-action:pan-y}'
        // A row of a window: its name with the pencil after it (as a dialog's title, .dlg-ttlline), On
        // at the right; its pictures; the line under them; its chips, and the × at the end.
        + '.pr-row{padding:12px 16px}'
        // The list's line over its first row, under the window's top, and over each row that follows
        // something (a Delete's Undo too), as the kit's list draws them (.ui-list > * + .ui-row).
        + '.pr-list>.ui-row+[role="list"]:not(:empty),.pr-list [role="list"]>*+.ui-row{border-top:1px solid var(--row-line)}'
        + '.pr-head{display:flex;align-items:center;min-height:32px}'
        + '.pr-ttl{flex:1 1 auto;display:flex;align-items:center;min-width:0}'
        + '.pr-ttl .ui-n{min-width:0}'
        + '.pr-on{flex:none;margin-left:8px;padding:2px 8px;border-radius:999px;background:rgba(250,74,53,.14);'
        + 'color:var(--link);font:800 11px/1.4 Inter,-apple-system,system-ui,sans-serif}'
        + '.pr-pics{display:flex;align-items:flex-start;margin-top:10px;cursor:pointer}'
        + '.pr-pic{flex:0 0 auto;width:30%;text-align:center}'
        + '.pr-pic+.pr-pic{margin-left:5%}'
        + '.pr-card{display:block;border-radius:8px;overflow:hidden;box-shadow:0 0 0 1px var(--card-line)}'
        + '.pr-card svg{display:block;width:100%;height:auto}'
        // A round watch's screens (engine.js body.round).
        + 'body.round .pr-card{border-radius:50%}'
        + '.pr-cap{display:block;margin-top:5px;font:700 10.5px/1.3 Inter,-apple-system,system-ui,sans-serif;color:var(--muted)}'
        + '.pr-line{margin-top:8px}'
        + '.pr-acts{display:flex;align-items:center;margin-top:6px}'
        + '.pr-acts .ui-chips{flex:1 1 auto;min-width:0}'
        // The ×: its 44 px square out to the row's edge, so its drawing ends where the row's text does.
        + '.pr-acts .ui-x{margin:0 -16px 0 8px}'
        // A form in a row (a name being typed, a pasted text), and the Presets card's.
        + '.pr-form-row{padding:12px 16px 14px}'
        + '.pr-copy{margin-top:10px;display:grid;gap:8px}'
        + '.pr-box{box-sizing:border-box;width:100%;min-height:96px;padding:8px 10px;border:1px solid var(--line-strong);'
        + 'border-radius:10px;background:var(--bg);color:var(--lbl);font:500 12px/1.4 ui-monospace,Menlo,monospace;resize:vertical}'
        + '.pr-row .pr-box,.pr-form-row .pr-box{margin-top:8px}'
        + '.pr-form{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}'
        + '.pr-name{display:flex;align-items:center}'
        + '.pr-name>*+*{margin-left:8px}'
        + '.pr-cancel{justify-self:start}'
        + '.pr-btns{display:flex;margin-top:10px}'
        + '.pr-btns>*+*{margin-left:8px}'
        + '.pr-err{margin-top:8px;border-left:3px solid var(--link);padding:6px 10px;font-size:12.5px;line-height:1.45;color:var(--lbl)}'
        + '.pr-row .txt-act-btn,.pr-form-row .txt-act-btn{padding:6px 14px;font-size:13px}';
    /** Put the styles on the page once (ui.js style). @returns {void} */
    function ensureStyle() {
        kit.style('pr-style', CSS);
    }

    /**
     * The order of My presets' rows: the preset on first, then every other in the list's order.
     * @param {number} n How many presets the list holds.
     * @param {number} cur The place of the preset on (saved-presets-on.js currentOf), -1 for none.
     * @returns {number[]} The presets' places in the list, in the window's order.
     */
    function rowOrder(n, cur) {
        var order = cur === -1 ? [] : [cur], i;
        for (i = 0; i < n; i++) {
            if (i !== cur) { order.push(i); }
        }
        return order;
    }

    /**
     * The windows of one page, over its state (saved-presets-page.js).
     * @param {Object} page What the windows read of the page: its state (ui: saved-presets-page.js
     *   UI), its on check (onCheck: saved-presets-on.js create's) and the state of the settings now
     *   (stateOf), the list (listOf), Discover presets' sections (sections), whether New preset has
     *   room (roomNow), a preset's text as Copy gave it (textOf), the parts the Presets card and the
     *   windows share (errorHtml, nameForm) and the words they share (FULL_FOOT, ROOM_FOOT).
     * @returns {{myHtml: function(Object, Object, Object): string,
     *   discoverHtml: function(Object, Object, Object): string}}
     */
    function create(page) {
        var UI = page.ui, onCheck = page.onCheck;
        var errorHtml = page.errorHtml, nameForm = page.nameForm;
        var FULL_FOOT = page.FULL_FOOT, ROOM_FOOT = page.ROOM_FOOT;
        // The windows' pictures: a new tag for each row's entry that has none (serial); the rows left
        // to draw or put in, of the open window's last render (jobs); the next step's timer (timer);
        // the scrolling box a scroll of which asks for a step (view).
        var PICS = { serial: 0, jobs: [], timer: null, view: null };

        /**
         * A row's pictures: each screen of the settings the preset's Apply leaves, as the screen
         * editor draws it (screens-page.js screenPicture), up to ROW_SCREENS, over its place's name
         * (screens.js nameOf).
         * @param {{tag: string, ground: string}} entry The row's entry (saved-presets-on.js entryOf): its
         *   pictures' ids start with its tag.
         * @param {Object} preset The preset.
         * @param {Object} st The on check's state (saved-presets-on.js onState).
         * @param {Object} env This watch's env.
         * @param {Object} userData The page's userData (the palette).
         * @returns {string} HTML
         */
        function drawPictures(entry, preset, st, env, userData) {
            var out = '', i, pic;
            var next = onCheck().appliedOf(st, preset);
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
         * @returns {?Object} The open window's markup on the page (#modal), null where there is none
         *   (Node).
         */
        function modalEl() {
            return typeof document !== 'undefined' && document.getElementById ? document.getElementById('modal') : null;
        }

        /**
         * Every row's pictures' place on the page (data-pr-pics), found at once: one look through the
         * window's markup, not one a row.
         * @param {?Object} modal The window's markup (#modal).
         * @returns {Object<string, Object>} Each place by its tag (the first, for a tag two rows share);
         *   none where there is no window (Node).
         */
        function picsEls(modal) {
            var out = {}, all = modal && modal.querySelectorAll ? modal.querySelectorAll('[data-pr-pics]') : [], i, tag;
            for (i = 0; i < all.length; i++) {
                tag = all[i].getAttribute('data-pr-pics');
                if (!out[tag]) { out[tag] = all[i]; }
            }
            return out;
        }

        /**
         * Where a row's pictures are from the view: in the window's scrolling box or within one box's
         * height of it (near), above that, or under it. Where the page can't tell (no box, no layout),
         * they are near.
         * @param {Object} el Their place on the page.
         * @param {?{top: number, bottom: number, height: number}} box The scrolling box's, on screen.
         * @returns {number} 0 near, -1 above, 1 under.
         */
        function placeOf(el, box) {
            var r;
            if (!box || !el.getBoundingClientRect) { return 0; }
            r = el.getBoundingClientRect();
            return r.top > box.bottom + box.height ? 1 : r.bottom < box.top - box.height ? -1 : 0;
        }

        /** Ask for a step of fillLater, a frame from now, unless one is asked for. @returns {void} */
        function later() {
            if (!PICS.timer && PICS.jobs.length) { PICS.timer = setTimeout(step, FILL_GAP); }
        }

        /**
         * @returns {?{top: number, bottom: number, height: number}} The open window's scrolling box on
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
         * scroll (viewBox). Every place is read before any is written (a write lays the page out
         * anew for the next read), and the rows, in the window's order, only up to the first under
         * the view: those after it are further under. A window closed since does nothing.
         * @returns {void}
         */
        function step() {
            var box, els, put = [], left = [], draw = null, i, job, el, at;
            PICS.timer = null;
            if (!UI.open) { return; }
            box = viewBox();
            els = picsEls(modalEl());
            for (i = 0; i < PICS.jobs.length; i++) {
                job = PICS.jobs[i];
                el = els[job.entry.tag];
                // A row gone since: its job goes too.
                if (!el) { continue; }
                // One drawing a step.
                if (job.entry.html === null && draw) {
                    left.push(job);
                    continue;
                }
                at = placeOf(el, box);
                if (at > 0) {
                    left = left.concat(PICS.jobs.slice(i));
                    break;
                }
                if (at < 0) {
                    left.push(job);
                    continue;
                }
                if (job.entry.html === null) { draw = job; }
                put.push({ job: job, el: el });
            }
            if (draw) { draw.entry.html = draw.draw(); }
            for (i = 0; i < put.length; i++) { put[i].el.innerHTML = put[i].job.entry.html; }
            PICS.jobs = left;
            if (draw) { later(); }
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
            if (!cx.els) {
                cx.box = UI.open ? viewBox() : null;
                cx.els = picsEls(modalEl());
            }
            el = cx.els[entry.tag];
            return Boolean(el) && placeOf(el, cx.box) === 0;
        }

        /**
         * A row's pictures for the window's render: drawn now for one of its first ROWS_NOW rows (or
         * until one gave the ground), kept ones where they go in now (putNow), else the ground of a
         * picture drawn already in their place until fillLater draws them or puts them in.
         * @param {Object} preset The preset.
         * @param {number} d The row's place in the window.
         * @param {Object} cx {st, env, userData, later, ground, box, els}: the render's.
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
         * @param {Object} S Settings. @param {Object} ENV The watch's env.
         * @param {Object} USERDATA The page's userData (the palette).
         * @returns {Object} A render's {st, env, userData, later, ground, box, els} (rowPictures; box
         *   and els, the rows' places on the page before it, read at the first row that asks: putNow).
         */
        function renderOf(S, ENV, USERDATA) {
            return { st: page.stateOf(S, ENV), env: ENV, userData: USERDATA, later: [], ground: '', box: null, els: null };
        }

        /**
         * What a row shows of its preset under its head: the screens it makes (a tap tries or applies
         * it, as the row's Apply: `at` names it), and the line under them.
         * @param {Object} preset The preset.
         * @param {Object} at The pictures' action (data-action, data-action-arg).
         * @param {{tag: string, html: string}} pics Its pictures.
         * @returns {string} HTML
         */
        function bodyHtml(preset, at, pics) {
            var line = lineOf(preset);
            // The pictures are a shortcut for Apply, which says the same to a screen reader.
            return '<div class="pr-pics"' + kit.attrs({ 'data-action': at['data-action'],
                'data-action-arg': at['data-action-arg'], 'data-pr-pics': pics.tag, 'aria-hidden': 'true' }) + '>'
                + pics.html + '</div>' + (line ? '<div class="ui-d pr-line">' + esc(line) + '</div>' : '');
        }

        /**
         * A row's head: the preset's name with the pencil that renames it after it (none in Discover
         * presets), and On when it is on.
         * @param {Object} preset The preset. @param {?Object} pen The pencil's attributes, null for none.
         * @param {boolean} on Whether it is on.
         * @returns {string} HTML
         */
        function headHtml(preset, pen, on) {
            return '<div class="pr-head"><span class="pr-ttl"><span class="ui-n">' + esc(preset.name) + '</span>'
                + (pen ? kit.penButton(preset.name, pen) : '') + '</span>'
                + (on ? '<span class="pr-on">On</span>' : '') + '</div>';
        }

        // ── My presets ─────────────────────────────────────────────────────

        /**
         * One of My presets' rows: its head (or its name field while renamed), the screens it makes
         * and the line under them, Apply and Copy and the × that deletes it, and its text while Copy
         * shows it.
         * @param {Object} preset The preset. @param {number} i Its place in the list.
         * @param {boolean} on Whether it is on. @param {{tag: string, html: string}} pics Its pictures.
         * @returns {string} HTML
         */
        function myRowHtml(preset, i, on, pics) {
            var head = UI.mode === 'rename' && UI.at === i ? nameForm('Rename ' + preset.name, preset.name)
                : headHtml(preset, { 'data-action': 'presetRename', 'data-action-arg': i }, on);
            var box = UI.copyAt === i
                ? '<div class="pr-copy"><textarea class="pr-box" readonly rows="6" aria-label="Text of ' + esc(preset.name)
                    + '">' + esc(page.textOf(preset)) + '</textarea><div class="ui-d">' + esc(COPY_NOTE) + '</div>'
                    + '<button type="button" class="txt-act-btn" data-action="presetCopyClose">Close</button></div>'
                : '';
            return '<div class="ui-row pr-row" role="listitem">' + head
                + bodyHtml(preset, { 'data-action': 'presetApply', 'data-action-arg': i }, pics)
                + '<div class="pr-acts"><div class="ui-chips">'
                + kit.chip('Apply', { 'data-action': 'presetApply', 'data-action-arg': i, 'aria-label': 'Apply ' + preset.name })
                + kit.chip('Copy', { 'data-action': 'presetCopy', 'data-action-arg': i, 'aria-label': 'Copy ' + preset.name })
                + '</div>' + kit.xButton({ 'data-action': 'presetDelete', 'data-action-arg': i,
                    'aria-label': 'Delete ' + preset.name })
                + '</div>' + box + '</div>';
        }

        /**
         * My presets' top: New preset with how many there are and Import preset, or the name field or
         * the import box in their place, or why the list takes no more.
         * @param {string} why roomNow's answer.
         * @param {Array<Object>} list The presets.
         * @returns {string} HTML
         */
        function topHtml(why, list) {
            var count = list.length + ' of ' + presets.MAX_PRESETS + ' presets';
            var importRow = kit.newRow('Import preset', why ? count : '', { 'data-action': 'presetImport' });
            if (UI.mode === 'save' && UI.from === 'window') {
                return '<div class="ui-row pr-form-row">' + nameForm('Preset name', presets.nextName(list)) + '</div>';
            }
            if (UI.mode === 'import') {
                return '<div class="ui-row pr-form-row"><label class="ui-n" for="pr-import">Preset text</label>'
                    + '<div class="ui-d">' + esc(IMPORT_HINT) + '</div>'
                    + '<textarea id="pr-import" class="pr-box" rows="6" data-preset-field="text" autocomplete="off" '
                    + 'spellcheck="false" placeholder="WarnWeather preset, format ' + presets.FORMAT + ' …">'
                    + esc(UI.text) + '</textarea>' + errorHtml(UI.error)
                    + '<div class="pr-btns"><button type="button" class="txt-act-btn" '
                    + 'data-action="presetImportAdd">Add</button><button type="button" class="txt-act-btn" '
                    + 'data-action="presetCancel">Cancel</button></div></div>';
            }
            if (why === 'full') { return '<div class="ui-row ui-foot">' + esc(FULL_FOOT) + '</div>'; }
            if (why) { return '<div class="ui-row ui-foot">' + esc(ROOM_FOOT) + '</div>' + importRow; }
            return kit.newRow('New preset', count, { 'data-action': 'presetSave', 'data-action-arg': 'window' }) + importRow;
        }

        /**
         * My presets (block 'myPresets'): its top (topHtml), then a row for the preset on and one for
         * each other preset, in the list's order; the Undo of the last Delete where its row was.
         * @param {Object} S Settings.
         * @param {Object} ENV The watch's env.
         * @param {Object} USERDATA The page's userData (the palette).
         * @returns {string} HTML
         */
        function myHtml(S, ENV, USERDATA) {
            if (!S) { return ''; }
            ensureStyle();
            var list = page.listOf(S), cx = renderOf(S, ENV, USERDATA), cur = onCheck().currentOf(cx.st, list);
            var rows = rowOrder(list.length, cur).map(function (at, d) {
                return myRowHtml(list[at], at, at === cur, rowPictures(list[at], d, cx));
            });
            if (UI.toast.v) {
                rows.splice(Math.min(UI.toast.v.at, rows.length), 0, kit.undoToast(UI.toast.v.text, { 'data-action': 'presetUndo' }));
            }
            fillLater(cx.later);
            return '<div class="ui-list pr-list">' + topHtml(page.roomNow(cx.st, list), list)
                + '<div role="list" aria-label="My presets">' + rows.join('') + '</div></div>';
        }

        // ── Discover presets ───────────────────────────────────────────────

        /**
         * One of Discover presets' rows: its head, the screens it makes and the line under them, Apply
         * and Add to My presets (In My presets once the list holds a copy), and why it couldn't add it.
         * @param {Object} preset The preset. @param {string} arg Its place (section id/place).
         * @param {boolean} on Whether it is on. @param {boolean} mine Whether the list holds a copy.
         * @param {{tag: string, html: string}} pics Its pictures.
         * @returns {string} HTML
         */
        function discoverRowHtml(preset, arg, on, mine, pics) {
            var add = mine ? kit.chip(IN_MINE, { 'aria-disabled': 'true', 'data-pr-in': arg }, { icon: 'check', on: true })
                : kit.chip('Add to My presets', { 'data-action': 'presetAdd', 'data-action-arg': arg,
                    'aria-label': 'Add ' + preset.name + ' to My presets' }, { icon: 'plus' });
            return '<div class="ui-row pr-row" role="listitem">' + headHtml(preset, null, on)
                + bodyHtml(preset, { 'data-action': 'presetTry', 'data-action-arg': arg }, pics)
                + '<div class="pr-acts"><div class="ui-chips">'
                + kit.chip('Apply', { 'data-action': 'presetTry', 'data-action-arg': arg, 'aria-label': 'Apply ' + preset.name })
                + add + '</div></div>' + errorHtml(UI.mode === 'add' && UI.at === arg ? UI.error : '') + '</div>';
        }

        /**
         * Discover presets (block 'discoverPresets'): each section's heading, then a row for each of
         * its presets, in their order.
         * @param {Object} S Settings.
         * @param {Object} ENV The watch's env.
         * @param {Object} USERDATA The page's userData (the palette).
         * @returns {string} HTML
         */
        function discoverHtml(S, ENV, USERDATA) {
            if (!S) { return ''; }
            ensureStyle();
            var list = page.listOf(S), cx = renderOf(S, ENV, USERDATA), d = 0;
            var out = page.sections().map(function (sec) {
                var rows = sec.presets.map(function (preset, i) {
                    var arg = sec.id + '/' + i;
                    var row = discoverRowHtml(preset, arg, onCheck().onFlag(cx.st, preset),
                        presets.holdsCopy(list, preset), rowPictures(preset, d, cx));
                    d += 1;
                    return row;
                });
                return '<div class="subhdr" id="pr-sec-' + esc(sec.id) + '">' + esc(sec.heading) + '</div>'
                    + '<div role="list" aria-labelledby="pr-sec-' + esc(sec.id) + '">' + rows.join('') + '</div>';
            }).join('');
            fillLater(cx.later);
            return '<div class="ui-list pr-list">' + out + '</div>';
        }

        return { myHtml: myHtml, discoverHtml: discoverHtml };
    }

    var api = {
        ensureStyle: ensureStyle,
        rowOrder: rowOrder,
        create: create
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.SavedPresetsWindow = api;
    }
})();
