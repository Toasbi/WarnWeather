'use strict';
// A link to a section of the settings page (engine.js gotoTab, the tab link's data-goto-section):
// its tab comes to the front, also when it is in front already, on the section's pane; a folded
// card opens; the card scrolls up to the top of the tab body, under what stays pinned over it,
// takes focus on its title and lights up once. A section this watch doesn't show leaves the link a
// link to its tab. Every tab section can be a link's target: it has an id of its own, and a link in
// the page's copy (schema-gates.js tabLink) names the card its words name. Driven on the real
// generated page (page-harness.js) with a layout that places the tab body's parts; which card a
// link finds is src/pkjs/config-ui/test/section-links.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { activeTab } = require('../../helpers/page-rows.js');

// Where the tab body's parts sit, in px from the top of the scrolled content: a tab's pinned header,
// and the cards the links below bring into view.
const PIN = [180, 420];
const AT = {
  '.pin': PIN,
  '[data-sec~="presets"]': [1600, 300],
  '[data-sec~="themeNight"]': [2000, 500],
  '[data-sec~="advanced"]': [2300, 60],
  '[data-sec~="radar"]': [700, 900],
  '[data-sec~="dataSources"]': [1100, 500]
};

/**
 * The page on a Pebble Time Steel (basalt): no Layout card (the Pebble Classic's), no Countdowns
 * card and no Health pane (the Pebble Time 2's and the watches with a heart rate sensor's).
 * @returns {Object} The page harness's handle.
 */
function boot() {
  return bootGeneratedPage(null, 'basalt', { layout: { at: AT } });
}

/**
 * Tap a link to a tab's section in the tab body, as a Show me or a link in copy is tapped.
 * @param {Object} page The page handle.
 * @param {string} tab The tab's id.
 * @param {string} section The section's id.
 * @returns {void}
 */
function follow(page, tab, section) {
  page.tapLink({ 'data-goto-tab': tab, 'data-goto-section': section });
}

/**
 * Every tab link in the page's copy (schema-gates.js tabLink, in a note, an intro or a hint's
 * args, on a tab or in a dialog), by its words: where each leads, every place once.
 * @returns {Object<string, Array<{tab: string, pane: ?string, section: ?string}>>} The places.
 */
function copyLinks() {
  const LINK = /<button type="button" class="txt-link" data-goto-tab="([^"]*)"(?: data-goto-pane="([^"]*)")?(?: data-goto-section="([^"]*)")?>([^<]*)<\/button>/g;
  const found = {};
  const walk = (value) => {
    if (typeof value === 'string') {
      let m;
      while ((m = LINK.exec(value))) {
        const to = { tab: m[1], pane: m[2] || null, section: m[3] || null };
        const seen = found[m[4]] = found[m[4]] || [];
        if (!seen.some((one) => JSON.stringify(one) === JSON.stringify(to))) { seen.push(to); }
      }
    } else if (value && typeof value === 'object') {
      Object.keys(value).forEach((key) => walk(value[key]));
    }
  };
  walk(schema);
  return found;
}

/**
 * A tab link in some markup, found by its words: its attributes, as a tap hands them to the page.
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

/**
 * A folding card's header as the tab body draws it.
 * @param {Object} page The page handle.
 * @param {string} id The section's id.
 * @returns {?string} 'true' while it is open, 'false' while folded, null when it isn't drawn.
 */
function expanded(page, id) {
  const m = new RegExp('data-coll="' + id + '" aria-expanded="(true|false)"').exec(page.scroll.innerHTML);
  return m ? m[1] : null;
}

test('every tab section can be a link\'s target: an id of its own, a plain name', () => {
  const ids = [];
  schema.tabs.forEach((tab) => tab.sections.filter((sec) => !sec.sheetOnly).forEach((sec) => {
    assert.match(String(sec.id), /^[a-z][A-Za-z0-9]*$/, tab.id + ': ' + (sec.title || sec.block || sec.groupCard));
    ids.push(sec.id);
  }));
  assert.equal(new Set(ids).size, ids.length, 'one each on the page: a folding card is kept open or shut by it');
});

test('a link to a folded card opens it and brings it into view, focus on its header; a second leaves it open', () => {
  const page = boot();
  page.clickTab('setup');
  assert.equal(expanded(page, 'advanced'), 'false', 'Advanced starts folded');
  assert.equal(page.scroll.innerHTML.indexOf('data-select="configTheme"'), -1, 'its rows wait in it');
  page.clickTab('watchface');
  follow(page, 'setup', 'advanced');
  assert.equal(activeTab(page), 'setup');
  assert.equal(expanded(page, 'advanced'), 'true', 'it opens');
  assert.ok(page.scroll.innerHTML.indexOf('data-select="configTheme"') !== -1, 'its rows show: Settings Theme first');
  assert.equal(page.scroll.scrollTop, AT['[data-sec~="advanced"]'][0], 'its top at the page\'s: the Setup tab pins nothing');
  assert.deepEqual(page.focused(), { sec: 'advanced', part: 'header', text: 'Advanced', tabindex: null },
    'focus on its header, a button of its own');
  page.scroll.scrollTop = 0;
  follow(page, 'setup', 'advanced');
  assert.equal(expanded(page, 'advanced'), 'true', 'a link never folds it');
  assert.equal(page.scroll.scrollTop, AT['[data-sec~="advanced"]'][0], 'the tab in front: the card comes into view again');
  assert.deepEqual(page.rings().map((r) => r.sec + ' ' + r.cls), ['advanced sec-hit', 'advanced sec-hit']);
});

test('a link to a section this watch doesn\'t show is a link to its tab', () => {
  const page = boot();
  page.scroll.scrollTop = 300;
  // On the tab in front: Layout is the Pebble Classic's alone.
  follow(page, 'watchface', 'layout');
  assert.equal(activeTab(page), 'watchface');
  assert.equal(page.scroll.scrollTop, 300, 'the page stays where it was');
  assert.deepEqual(page.focused(), { tab: 'watchface' }, 'focus on the tab, as a tab link puts it');
  // On another tab: Countdowns is the Pebble Time 2's alone.
  follow(page, 'alerts', 'countdowns');
  assert.equal(activeTab(page), 'alerts');
  assert.equal(page.scroll.innerHTML.indexOf('data-sec="countdowns"'), -1, 'no Countdowns card here');
  assert.equal(page.scroll.scrollTop, 0, 'the tab where it was left: at its top');
  assert.deepEqual(page.focused(), { tab: 'alerts' });
  // On a pane the watch doesn't show: Graphs › Health needs a heart rate sensor.
  page.clickTab('graphs');
  page.scroll.scrollTop = 250;
  page.clickTab('alerts');
  follow(page, 'graphs', 'healthGraph');
  assert.equal(activeTab(page), 'graphs');
  assert.equal(page.scroll.innerHTML.indexOf('data-pane="graphs:health"'), -1, 'no Health pane here');
  assert.ok(page.scroll.innerHTML.indexOf('class="on" aria-selected="true" data-pane="graphs:forecast"') !== -1,
    'the tab on the pane it showed');
  assert.equal(page.scroll.scrollTop, 250, 'where it was left');
  assert.deepEqual(page.focused(), { tab: 'graphs' });
  // And a name no section has.
  follow(page, 'setup', 'nothing');
  assert.equal(activeTab(page), 'setup');
  assert.deepEqual(page.focused(), { tab: 'setup' });
  assert.deepEqual(page.rings(), [], 'no card lit up');
});

test('the card stops under what stays pinned over it, and a section on a pane brings its pane', () => {
  const page = boot();
  // The Watchface tab's watch stays pinned through Screen switching; past it, it scrolls away.
  follow(page, 'watchface', 'presets');
  assert.equal(page.scroll.scrollTop, AT['[data-sec~="presets"]'][0] - PIN[1], 'the Presets card under the watch');
  follow(page, 'watchface', 'themeNight');
  assert.equal(page.scroll.scrollTop, AT['[data-sec~="themeNight"]'][0], 'Theme & night at the top: nothing pinned there');
  assert.deepEqual(page.focused(), { sec: 'themeNight', part: 'title', text: 'Theme & night', tabindex: '-1' });
  // Graphs › Rain radar: the radar's pane comes up, the card under its pinned preview; a card with
  // no title takes focus itself.
  follow(page, 'graphs', 'radar');
  assert.equal(activeTab(page), 'graphs');
  assert.ok(page.scroll.innerHTML.indexOf('class="on" aria-selected="true" data-pane="graphs:radar"') !== -1, 'its pane');
  assert.equal(page.scroll.scrollTop, AT['[data-sec~="radar"]'][0] - PIN[1], 'under the radar\'s preview');
  assert.deepEqual(page.focused(), { sec: 'radar', part: 'card', text: null, tabindex: '-1' });
});

test('a link in the page\'s copy names the card its words name, on the tab and pane the card is on', () => {
  const links = copyLinks();
  const where = (to) => [to.tab, to.pane, to.section].filter(Boolean).join(' › ');
  assert.deepEqual(Object.keys(links).reduce((out, label) => Object.assign(out, { [label]: links[label].map(where) }), {}), {
    'Setup › Data sources': ['setup › dataSources'],
    'Watchface tab': ['watchface › screens'],
    'Graphs › Forecast › a graph': ['graphs › forecast › graphStyle']
  }, 'each link, wherever it shows, leads to one card: the Data sources card, the Screens card (to add something '
    + 'to a screen), and the list of graphs');
  Object.keys(links).forEach((label) => links[label].forEach((to) => {
    const tab = schema.tabs.find((one) => one.id === to.tab);
    assert.ok(tab, label + ': the ' + to.tab + ' tab');
    const card = tab.sections.find((sec) => sec.id === to.section && !sec.sheetOnly);
    assert.ok(card, label + ': its ' + to.section + ' card, on the tab');
    assert.equal(card.pane || null, to.pane, label + ': on the pane the link names');
  }));
});

test('Setup › Data sources, in a note on a tab or in a dialog, brings the Data sources card into view', () => {
  const page = bootGeneratedPage({ radarEnabled: false }, 'basalt', { layout: { at: AT } });
  const CARD = AT['[data-sec~="dataSources"]'][0];
  // The Graphs tab's Rain radar pane, while the radar is off: its note says where it goes back on.
  page.clickTab('graphs');
  page.clickPane('graphs', 'radar');
  const onTab = linkTo(page.scroll.innerHTML, 'Setup › Data sources');
  assert.deepEqual(onTab, { 'data-goto-tab': 'setup', 'data-goto-section': 'dataSources' });
  page.tapLink(onTab);
  assert.equal(activeTab(page), 'setup');
  assert.equal(page.scroll.scrollTop, CARD, 'the card at the top of the tab: the Setup tab pins nothing');
  assert.deepEqual(page.focused(), { sec: 'dataSources', part: 'title', text: 'Data sources', tabindex: '-1' });
  page.scroll.scrollTop = 0;
  // The rain alert's dialog says the same: the dialog closes, and the card comes into view again.
  page.clickTab('alerts');
  page.openEditSheet('alertRain');
  const inDialog = linkTo(page.modal.innerHTML, 'Setup › Data sources');
  assert.deepEqual(inDialog, onTab, 'the same link');
  page.tapLink(inDialog, 'modal');
  assert.equal(page.modal.innerHTML, '', 'the dialog closes');
  assert.equal(activeTab(page), 'setup');
  assert.equal(page.scroll.scrollTop, CARD, 'from the top of the tab, where it was left');
  assert.deepEqual(page.focused(), { sec: 'dataSources', part: 'title', text: 'Data sources', tabindex: '-1' });
  assert.deepEqual(page.rings().map((r) => r.sec), ['dataSources', 'dataSources']);
});
