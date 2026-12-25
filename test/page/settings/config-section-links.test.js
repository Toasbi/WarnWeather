'use strict';
// A link to a section of the settings page. Every tab section can be a link's target: it has an id
// of its own, unique on the page. A link in the page's copy (schema-gates.js sectionLink) names the
// card its words name, one that shows on every watch the copy shows on; tapped on the real generated
// page (page-harness.js, with a layout that places the card), it brings that card into view. Where a
// link leads (sectionOf) and how its card comes into view (revealSection) are
// src/pkjs/config-ui/test/section-links.test.js's; the engine following a link (the tab, the pane,
// the fold), engine.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const showWhen = require('../../../src/pkjs/config-ui/lib/show-when.js');
const { sectionOf } = require('../../../src/pkjs/config-ui/lib/section-links.js');
const { computeEnv } = require('../../../src/pkjs/config-ui/lib/platform.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { activeTab } = require('../../helpers/page-rows.js');

/**
 * Every link in the page's copy (schema-gates.js sectionLink, in a note, an intro or a hint's args,
 * on a tab or in a dialog), with what shows the copy it sits in: the gates of its tab, its section's
 * pane, its section and its row (show-when.js itemPredicate).
 * @returns {Array<{label: string, section: string, gates: Object[]}>} The links, as often as the copy
 *   holds them.
 */
function copyLinks() {
  const LINK = /<button type="button" class="txt-link" data-goto-section="([^"]*)">([^<]*)<\/button>/g;
  const found = [];
  const walk = (value, gates) => {
    if (typeof value === 'string') {
      let m;
      while ((m = LINK.exec(value))) { found.push({ label: m[2], section: m[1], gates }); }
    } else if (Array.isArray(value)) {
      value.forEach((one) => walk(one, gates));
    } else if (value && typeof value === 'object') {
      const own = showWhen.itemPredicate(value);
      Object.keys(value).forEach((key) => walk(value[key], own ? gates.concat([own]) : gates));
    }
  };
  schema.tabs.forEach((tab) => tab.sections.forEach((sec) => {
    const pane = sec.pane ? tab.panes.find((p) => p.id === sec.pane) : null;
    walk(sec, [tab, pane].filter(Boolean).map(showWhen.itemPredicate).filter(Boolean));
  }));
  return found;
}

/**
 * Whether copy behind some gates can show on a watch: none of them fails on the watch's env. A
 * setting's gate (key) and a rule's (when) can hold on any watch, so they never rule it out.
 * @param {Object[]} gates The gates.
 * @param {Object} ctx {env}.
 * @returns {boolean}
 */
function mayShow(gates, ctx) {
  const envOnly = (leaf) => (Object.prototype.hasOwnProperty.call(leaf, 'env') ? showWhen.evaluate(leaf, ctx) : null);
  return gates.every((gate) => showWhen.decide(gate, envOnly, ctx) !== false);
}

/**
 * A link in some markup, found by its words: its attributes, as a tap hands them to the page.
 * @param {string} html The markup.
 * @param {string} label The link's words.
 * @returns {Object<string, string>} Its data attributes, by name.
 */
function linkTo(html, label) {
  const m = new RegExp('<button type="button" class="txt-link" ([^>]*)>'
    + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</button>').exec(html);
  assert.ok(m, 'a link that reads ' + label);
  const attrs = {};
  m[1].replace(/(data-[\w-]+)="([^"]*)"/g, (all, name, value) => { attrs[name] = value; });
  return attrs;
}

test('every tab section can be a link\'s target: an id of its own, a plain name', () => {
  const ids = [];
  schema.tabs.forEach((tab) => tab.sections.filter((sec) => !sec.sheetOnly).forEach((sec) => {
    assert.match(String(sec.id), /^[a-z][A-Za-z0-9]*$/, tab.id + ': ' + (sec.title || sec.block || sec.groupCard));
    ids.push(sec.id);
  }));
  assert.equal(new Set(ids).size, ids.length, 'one each on the page: a link names its card by it alone');
});

test('a link in the page\'s copy names the card its words name, and the card shows wherever the copy can', () => {
  const links = copyLinks();
  const cards = {};
  links.forEach((link) => {
    const list = cards[link.label] = cards[link.label] || [];
    if (list.indexOf(link.section) === -1) { list.push(link.section); }
  });
  assert.deepEqual(cards, {
    'Setup › Data sources': ['dataSources'],
    'Watchface › Screens': ['screens'],
    'Watchface › Style': ['night'],
    'Watchface › Graphs': ['graphStyle']
  }, 'each link, wherever it shows, leads to one card: the Data sources card, the Screens card (to add something '
    + 'to a screen), the night settings, and the list of graphs');
  let checked = 0;
  ['aplite', 'basalt', 'chalk', 'diorite', 'emery', 'flint', ''].forEach((platform) => {
    [true, false, undefined].forEach((plugins) => {
      // The page's env, as its gates read it.
      const ctx = { env: Object.assign(computeEnv({ platform }), { plugins }) };
      links.filter((link) => mayShow(link.gates, ctx)).forEach((link) => {
        const at = sectionOf(schema, link.section, ctx);
        const where = link.label + ' on ' + (platform || 'a watch the page cannot name') + ', plugins ' + plugins;
        assert.ok(at, where + ': its ' + link.section + ' card shows');
        // Its words name the tab, and the pane, the card is on.
        const pane = at.section.pane ? at.tab.panes.find((p) => p.id === at.section.pane) : null;
        assert.ok(link.label.indexOf([at.tab.label, pane && pane.label].filter(Boolean).join(' › ')) === 0, where);
        checked += 1;
      });
    });
  });
  assert.ok(checked > 0);
});

test('Setup › Data sources, in the note of a dialog on either tab, brings the Data sources card into view', () => {
  const CARD = [1100, 500];
  const page = bootGeneratedPage({ radarEnabled: false }, 'basalt',
    { layout: { at: { '[data-sec~="dataSources"]': CARD } } });
  // The rain radar's dialog, while the radar is off: its note says where it goes back on.
  page.clickTab('watchface:graphs');
  page.openEditSheet('radarGraph');
  const inRadar = linkTo(page.modal.innerHTML, 'Setup › Data sources');
  assert.deepEqual(inRadar, { 'data-goto-section': 'dataSources' });
  page.tapLink(inRadar, 'modal');
  assert.equal(page.modal.innerHTML, '', 'the dialog closes');
  assert.equal(activeTab(page), 'setup');
  assert.equal(page.scroll.scrollTop, CARD[0], 'the card at the top of the tab: the Setup tab pins nothing');
  assert.deepEqual(page.focused(), { sec: 'dataSources', part: 'title', text: 'Data sources', tabindex: '-1' });
  page.scroll.scrollTop = 0;
  // The rain alert's dialog says the same: the dialog closes, and the card comes into view again.
  page.clickTab('alerts');
  page.openEditSheet('alertRain');
  const inDialog = linkTo(page.modal.innerHTML, 'Setup › Data sources');
  assert.deepEqual(inDialog, inRadar, 'the same link');
  page.tapLink(inDialog, 'modal');
  assert.equal(activeTab(page), 'setup');
  assert.equal(page.scroll.scrollTop, CARD[0], 'from the top of the tab, where it was left');
  assert.deepEqual(page.focused(), { sec: 'dataSources', part: 'title', text: 'Data sources', tabindex: '-1' });
  assert.deepEqual(page.rings().map((r) => r.sec), ['dataSources', 'dataSources']);
});
