// test/helpers/presets-page.js
//
// The real settings page (test/helpers/page-harness.js) for the tests of the Watchface tab's presets
// (page/settings/saved-presets-page.js, saved-presets-window.js and saved-presets-on.js): the page on
// a watch with the presets the phone hands over (page, on emery and two saved presets unless asked),
// what is typed in their fields (type), the switcher as it shows (switcher), the Presets card
// (presetsCard), the My presets and Discover presets windows opened (openMine, openDiscover) and their
// rows (rows, namesIn), and the list a Save hands the phone (savedList). Also a watch's env as the
// phone hands it to the page (envOf).
'use strict';
const assert = require('node:assert/strict');
const presets = require('../../src/pkjs/settings/domain/saved-presets.js');
const { bootGeneratedPage, unescHtml } = require('./page-harness.js');
const { handOver } = require('./app-presets.js');
const store = require('../../src/pkjs/settings/adapter/saved-presets-store.js');
const platform = require('../../src/pkjs/config-ui/lib/platform.js');

// What index.js adds to a watch's env on a phone with plugins and a readable battery, on a dev build.
const PHONE = { plugins: true, phoneBattery: true, buildProfile: 'dev' };

/**
 * A watch's env as the phone hands it to the page: its platform's facts (platform.js computeEnv)
 * and the phone's (PHONE).
 * @param {string} watch The watch's platform.
 * @returns {Object}
 */
const envOf = (watch) => Object.assign(platform.computeEnv({ platform: watch }), PHONE);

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
 *   the app's presets (none unless given), phone: true for the app's presets the phone hands the
 *   watch (saved-presets-store.js pageData) in their place, beforeBoot}.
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
  // cleaned (none with none stored) and packed, and apart from it the app's presets, packed.
  const given = Object.assign({ appVersion: '3.6.0', presets: SAVED }, opts.userData || {});
  const stored = typeof given.presets === 'string' ? presets.unpackList(given.presets) : given.presets;
  const userData = Object.assign({}, given, opts.phone ? store.pageData(stored, opts.platform || 'emery')
    : handOver(opts.apps || [], stored));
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
  h.tick = (ms) => t.mock.timers.tick(ms);
  landPictures(h.modal);
  return h;
}

/**
 * Let the pictures the window draws after it opened land in its markup, as the page puts them in
 * their row's place (saved-presets-window.js fillLater): #modal answers its rows' pictures' places,
 * in the markup's order, each an element whose innerHTML, written, is theirs.
 * @param {Object} modal The harness's #modal.
 * @returns {void}
 */
function landPictures(modal) {
  const own = modal.querySelectorAll;
  modal.querySelectorAll = (sel) => {
    if (sel !== '[data-pr-pics]') { return own.call(modal, sel); }
    const tags = [];
    const re = /data-pr-pics="([^"]+)"/g;
    let m;
    while ((m = re.exec(modal.innerHTML))) { tags.push(m[1]); }
    return tags.map((tag) => ({
      getAttribute: (n) => (n === 'data-pr-pics' ? tag : null),
      set innerHTML(v) {
        const html = modal.innerHTML;
        const at = html.indexOf('data-pr-pics="' + tag + '"');
        if (at === -1) { return; }
        const from = html.indexOf('>', at) + 1;
        modal.innerHTML = html.slice(0, from) + v + html.slice(html.indexOf('</div>', from));
      }
    }));
  };
}

/** @param {Object} h The harness. @param {string} field data-preset-field. @param {string} value What's typed. */
function type(h, field, value) {
  h.docDispatch('input', { target: { getAttribute: (n) => (n === 'data-preset-field' ? field : null), value: value } });
}

/**
 * The switcher as it shows over the watch: the name, the line under it, whether its arrows go
 * anywhere, and what a screen reader was told last. null for no switcher.
 * @param {Object} h The harness.
 * @returns {?{name: string, sub: string, live: boolean, said: string}}
 */
function switcher(h) {
  const m = /<div class="prs" role="group" aria-label="Presets">([\s\S]*?)<div class="pin/.exec(h.html());
  if (!m) { return null; }
  const live = (part) => new RegExp('data-action="' + part + '" aria-label="[^"]*">').test(m[1]);
  const name = /<div class="prs-name">([^<]*)<\/div>/.exec(m[1]);
  const sub = /<div class="prs-sub">([^<]*)<\/div>/.exec(m[1]);
  assert.equal(live('presetPrev'), live('presetNext'), 'both arrows on, or both off');
  return { name: unescHtml(name[1]), sub: unescHtml(sub[1]), live: live('presetNext'), said: said(h) };
}

/**
 * What a screen reader was told last of where the switcher went ('' for nothing yet): the page's live
 * region, once it spoke (ui.js announce: after the render, and a moment after it was put in place).
 * @param {Object} h The harness.
 * @returns {string}
 */
function said(h) {
  h.tick(0);
  h.tick(h.window.PConf.ui.LIVE_GAP);
  return h.window.document.getElementById('ui-live').textContent;
}

/**
 * The Presets card as the page draws it: its markup, My presets' count, whether it offers New preset,
 * and what it says in New preset's place ('' for nothing).
 * @param {Object} h The harness.
 * @returns {{html: string, count: string, add: boolean, foot: string}}
 */
function presetsCard(h) {
  const html = h.html();
  const from = html.indexOf('<div class="card" data-sec="presets">');
  assert.ok(from !== -1, 'the Presets card is on the page');
  const end = html.indexOf('<div class="card"', from + 1);
  const card = html.slice(from, end === -1 ? html.length : end);
  const count = /data-edit-sheet="myPresets"[\s\S]*?<span class="nav-note">([^<]*)<\/span>/.exec(card);
  const foot = /<div class="ui-row ui-foot">([^<]*)<\/div>/.exec(card);
  return { html: card, count: count ? count[1] : '', add: card.indexOf('data-action="presetSave" data-action-arg="card"') !== -1,
    foot: foot ? unescHtml(foot[1]) : '' };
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

/**
 * Open a presets window, as its row of the Presets card does.
 * @param {Object} h The harness. @param {string} id The window: 'myPresets' or 'discoverPresets'.
 * @returns {void}
 */
function openWindow(h, id) {
  assert.ok(h.html().indexOf('data-edit-sheet="' + id + '"') !== -1, id + ': its row is on the page');
  h.tapLink({ 'data-edit-sheet': id });
  assert.ok(h.win().indexOf('id="esheet-ttl-' + id + '"') !== -1, id + ': the window is open');
}

/** @param {Object} h The harness. Opens the My presets window (openWindow). */
const openMine = (h) => openWindow(h, 'myPresets');

/** @param {Object} h The harness. Opens the Discover presets window (openWindow). */
const openDiscover = (h) => openWindow(h, 'discoverPresets');

/**
 * The open window's rows, in its order: each one's name (null while renamed), whether it is marked
 * On, the line under its pictures, its pictures' captions, whether it offers Apply, and, in Discover
 * presets, whether it says the list holds it (mine).
 * @param {Object} h The harness.
 * @returns {Array<{name: ?string, on: boolean, line: string, caps: string[], apply: boolean, mine: boolean}>}
 */
function rows(h) {
  return h.win().split('role="listitem"').slice(1).map((r) => {
    const name = /<div class="pr-head"><span class="pr-ttl"><span class="ui-n">([^<]*)<\/span>(?:<button[^>]*class="ui-pen"[\s\S]*?<\/button>)?<\/span>(<span class="pr-on">On<\/span>)?/.exec(r);
    const line = /<div class="ui-d pr-line">([^<]*)<\/div>/.exec(r);
    return { name: name ? unescHtml(name[1]) : null, on: Boolean(name && name[2]), line: line ? unescHtml(line[1]) : '',
      caps: Array.from(r.matchAll(/<span class="pr-cap">([^<]*)<\/span>/g), (m) => m[1]),
      apply: r.indexOf('aria-label="Apply ') !== -1, mine: r.indexOf('>In My presets</button>') !== -1 };
  });
}

/** @param {Object} h The harness. @returns {string[]} The window's rows' names, in its order. */
const namesIn = (h) => rows(h).map((r) => r.name);

module.exports = { PHONE, SAVED, envOf, page, type, switcher, said, presetsCard, openWindow, openMine, openDiscover,
  rows, namesIn, savedList };
