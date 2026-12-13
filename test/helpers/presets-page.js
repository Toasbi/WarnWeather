// test/helpers/presets-page.js
//
// The real settings page (test/helpers/page-harness.js) for the tests of the Watchface tab's presets
// (page/settings/saved-presets-page.js, saved-presets-window.js and saved-presets-on.js): the page on
// a watch with the presets the phone hands over (page, on emery and two saved presets unless asked),
// what is typed in their fields (type), the switcher as it shows (switcher), the All presets window
// opened (openWindow) and its rows (rows, namesIn), the Restore link in its header (RESTORE), and the
// list a Save hands the phone (savedList).
'use strict';
const assert = require('node:assert/strict');
const presets = require('../../src/pkjs/settings/domain/saved-presets.js');
const { bootGeneratedPage, unescHtml } = require('./page-harness.js');
const { handOver } = require('./app-presets.js');

// What index.js adds to a watch's env on a phone with plugins and a readable battery, on a dev build.
const PHONE = { plugins: true, phoneBattery: true, buildProfile: 'dev' };

/** The presets the phone hands the page unless a test asks for others: the stored list. */
const SAVED = [
  { name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev', values: { layoutPreset: 'custom',
    viewCount: '2', viewBody1: 'radar', radarColor: 'white', statusTopLeft: 'uv' } },
  { name: 'Daylight', watch: 'basalt', version: '3.6.0', build: 'dev', values: { theme: 'light', timeFont: 'bitham' } }
];

/** The tests whose timers page() put on a clock of their own: once a test. */
const MOCKED = new WeakSet();

/**
 * The real page, on emery unless asked, on a dev build, with the presets the phone handed over. Its
 * timers run on the test's clock, so the Undo toast's 8 s never hold the test, and the window's
 * pictures after its first rows wait for fill(); Save moves the clock past the page's own wait.
 * @param {Object} t The test. @param {Object} [opts] {cfg, userData (presets: the stored list, or the
 *   packed text a Save handed back, which the phone stores so; null for none), env, platform, apps:
 *   the app's presets (none unless given), beforeBoot}.
 * @returns {Object} The harness, with `html()` (#scroll's markup), `win()` (the window's) and
 *   `fill()` (the clock moved on until every picture of the window is drawn).
 */
function page(t, opts) {
  opts = opts || {};
  if (!MOCKED.has(t)) {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    MOCKED.add(t);
  }
  // The presets as the phone hands them over (saved-presets-store.js forPage): the stored list
  // cleaned, or with none stored the app's presets, packed together with the app's presets.
  const given = Object.assign({ appVersion: '3.6.0', presets: SAVED }, opts.userData || {});
  const stored = typeof given.presets === 'string' ? presets.unpackList(given.presets) : given.presets;
  const userData = Object.assign({}, given, handOver(opts.apps || [], stored));
  const h = bootGeneratedPage(opts.cfg || { provider: 'dwd' }, opts.platform || 'emery',
    { env: Object.assign({}, PHONE, opts.env || {}), userData: userData, beforeBoot: opts.beforeBoot });
  const save = h.save;
  h.save = () => {
    const saved = save();
    t.mock.timers.tick(350);
    return saved;
  };
  h.html = () => h.scroll.innerHTML;
  h.win = () => h.modal.innerHTML;
  h.fill = () => { for (let i = 0; i < 2 * presets.MAX_PRESETS; i += 1) { t.mock.timers.tick(16); } };
  landPictures(h.modal);
  return h;
}

/**
 * Let the pictures the window draws after it opened land in its markup, as the page puts them in
 * their row's place (saved-presets-window.js fillLater): #modal answers a row's pictures, while its
 * markup holds them, with an element whose innerHTML is theirs.
 * @param {Object} modal The harness's #modal.
 * @returns {void}
 */
function landPictures(modal) {
  const own = modal.querySelector;
  modal.querySelector = (sel) => {
    const tag = /^\[data-pr-pics="([^"]+)"\]$/.exec(sel);
    if (!tag) { return own.call(modal, sel); }
    const at = modal.innerHTML.indexOf('data-pr-pics="' + tag[1] + '"');
    if (at === -1) { return null; }
    return {
      set innerHTML(v) {
        const html = modal.innerHTML;
        const from = html.indexOf('>', at) + 1;
        modal.innerHTML = html.slice(0, from) + v + html.slice(html.indexOf('</div>', from));
      }
    };
  };
}

/** @param {Object} h The harness. @param {string} field data-preset-field. @param {string} value What's typed. */
function type(h, field, value) {
  h.docDispatch('input', { target: { getAttribute: (n) => (n === 'data-preset-field' ? field : null), value: value } });
}

/**
 * The switcher as it shows: the name, the line under it ('' for none), where it is under them (its
 * dots in order, '◇' Your settings, '○' a preset, '◆' and '●' where it is; or its words in their
 * place past saved-presets-page.js DOTS_MAX stops, "7 of 22"), and what a screen reader was told last.
 * @param {Object} h The harness.
 * @returns {{name: string, sub: string, dots: string, said: string}}
 */
function switcher(h) {
  const html = h.html();
  const name = /<div class="prs-name">([^<]*)<\/div>/.exec(html);
  const sub = /<div class="prs-sub">([^<]*)<\/div>/.exec(html);
  const words = /<div class="prs-dots" aria-hidden="true"><span class="prs-at">([^<]*)<\/span><\/div>/.exec(html);
  const dots = words ? unescHtml(words[1]) : Array.from(html.matchAll(/<span class="prs-dot( yours)?( on)?"><\/span>/g),
    (m) => (m[1] ? (m[2] ? '◆' : '◇') : (m[2] ? '●' : '○'))).join('');
  return { name: name ? unescHtml(name[1]) : null, sub: sub ? unescHtml(sub[1]) : '', dots: dots,
    said: h.window.document.getElementById('pr-live').textContent };
}

/**
 * The list a Save handed the phone (the presets setting: packed, saved-presets.js packList), as the
 * phone reads it before it cleans it.
 * @param {Object} blob What the Save handed back.
 * @returns {Array<Object>} The presets.
 */
function savedList(blob) {
  assert.equal(typeof blob.presets, 'string', 'the list rides packed');
  return presets.unpackList(blob.presets);
}

/** @param {Object} h The harness. Opens the All presets window, as its button does. */
function openWindow(h) {
  assert.ok(h.html().indexOf('data-action="presetsAll"') !== -1, 'All presets is on the page');
  h.tapAction('presetsAll');
  assert.ok(h.win().indexOf('id="esheet-ttl-presetsAll"') !== -1, 'the window is open');
}

/**
 * The window's rows, in its order: each one's name (null while renamed), whether it is marked On,
 * the line under its pictures, its pictures' captions, and whether it offers Apply.
 * @param {Object} h The harness.
 * @returns {Array<{name: ?string, on: boolean, line: string, caps: string[], apply: boolean}>}
 */
function rows(h) {
  return h.win().split('role="listitem"').slice(1).map((r) => {
    const name = /<div class="pr-head"><span class="ui-n">([^<]*)<\/span>(<span class="pr-on">On<\/span>)?/.exec(r);
    const line = /<div class="ui-d pr-line">([^<]*)<\/div>/.exec(r);
    return { name: name ? unescHtml(name[1]) : null, on: Boolean(name && name[2]), line: line ? unescHtml(line[1]) : '',
      caps: Array.from(r.matchAll(/<span class="pr-cap">([^<]*)<\/span>/g), (m) => m[1]),
      apply: r.indexOf('aria-label="Apply ') !== -1 };
  });
}

/** @param {Object} h The harness. @returns {string[]} The window's rows' names, in its order. */
const namesIn = (h) => rows(h).map((r) => r.name);

/** The Restore link in the window's header, as the engine draws a dialog's labelAction. */
const RESTORE = '<button type="button" class="lbl-act" data-action="presetRestore" data-action-arg="" '
  + 'aria-label="Restore deleted presets">Restore</button>';

module.exports = { PHONE, SAVED, page, type, switcher, openWindow, rows, namesIn, RESTORE, savedList };
