'use strict';
// The Setup tab (page/settings/setup-schema.js, page/weather/data-sources-schema.js): what is set
// once, card by card. A setting that depends on another stands right under it, and what few people
// need is folded at the end (docs/adr/0019).
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { inOrder } = require('../../helpers/page-rows.js');

/**
 * The Setup tab of a page booted on stored settings.
 * @param {Object} [stored] The settings.
 * @param {string} [platform] The watch.
 * @returns {{page: Object, cards: Object<string, string>, titles: string[]}} The page, and the
 *   tab's cards by title, in their order.
 */
function setupTab(stored, platform) {
  const page = bootGeneratedPage(Object.assign({ provider: 'dwd' }, stored), platform || 'basalt');
  page.clickTab('setup');
  const cards = {}, titles = [];
  page.scroll.innerHTML.split('<div class="card').slice(1).forEach((html) => {
    const title = (/<span class="ttl">([^<]*)<\/span>/.exec(html) || [])[1];
    if (title) { cards[title] = html; titles.push(title); }
  });
  return { page, cards, titles };
}

/** @param {string} html A card's markup. @returns {string[]} Its rows' labels, in order. */
function labels(html) {
  return Array.from(html.matchAll(/<div class="lbl">([^<]+)/g), (m) => m[1].trim());
}

test('the Setup tab: where the data comes from, the units, this page, help, then what few people need', () => {
  ['aplite', 'basalt', 'emery'].forEach((platform) => {
    const { titles } = setupTab({}, platform);
    assert.deepEqual(titles, ['Location', 'Data sources', 'Units', 'Settings page', 'Help &amp; support',
      'Privacy &amp; credits', 'Advanced'], platform);
  });
  const { cards } = setupTab();
  ['Privacy &amp; credits', 'Advanced'].forEach((title) => {
    assert.match(cards[title], /aria-expanded="false"/, title + ' is folded');
    assert.deepEqual(labels(cards[title]), [], title);
  });
  assert.deepEqual(labels(cards.Units), ['Temperature', 'Wind speed', 'Distance'], 'units, and nothing else');
  assert.deepEqual(labels(cards['Settings page']), ['Theme', 'Start on the Weather tab', 'Hide info text']);
});

test('Location: the GPS interval while the phone finds the place, the field while you enter it', () => {
  assert.deepEqual(labels(setupTab({ locationMode: 'gps' }).cards.Location), ['Source', 'GPS interval']);
  const manual = setupTab({ locationMode: 'manual', location: 'Oslo' }).cards.Location;
  assert.deepEqual(labels(manual), ['Source', 'City or address']);
  assert.match(manual, /data-k="location" value="Oslo"/);
});

test('the Air quality scale stands right under its source, only while the source is Open-Meteo', () => {
  const rows = (aqiSource) => labels(setupTab({ aqiSource }).cards['Data sources']);
  assert.deepEqual(rows('openmeteo'), ['Weather', 'Rain radar', 'Air quality', 'Air quality scale', 'Update interval']);
  ['waqi', 'auto'].forEach((source) => assert.deepEqual(rows(source),
    ['Weather', 'Rain radar', 'Air quality', 'Update interval'], source + ': the US scale, always'));
});

test('the Feels-like formula is in the Weather dialog, and the Weather row says when it is Steadman', async () => {
  const { page, cards } = setupTab();
  assert.doesNotMatch(cards['Data sources'], /Steadman/, 'the provider\'s own value goes without saying');
  const body = page.openTabSheet('setup', 'weatherSources');
  inOrder(body, ['data-select="provider"', 'data-k="feelsFormula"', 'Other sources'], 'the formula, then the exceptions');
  page.tapSegment('feelsFormula', 'steadman', 'modal');
  page.doneDialog();
  assert.match(page.scroll.innerHTML, /DWD · Steadman feels-like/);
  assert.equal((await page.save()).feelsFormula, 'steadman');
});

test('help opens as whole lines, not as a word at a line\'s end', () => {
  const help = setupTab().cards['Help &amp; support'];
  [['https://github.com/Toasbi/WarnWeather/issues', 'Get help or report a problem'],
    ['https://buymeacoffee.com/toaster2', 'Support me']].forEach(([href, label]) => {
    const link = new RegExp('<a href="' + href.replace(/[.]/g, '\\.') + '"[^>]*>([\\s\\S]*?)</a>').exec(help);
    assert.ok(link, href);
    assert.ok(link[1].indexOf(label) !== -1, 'the label is part of the link: ' + link[1].slice(0, 120));
  });
  assert.ok(help.indexOf('data-action="startWizard"') !== -1);
});

test('Advanced: the one-time weather update, the connection stats and the reset, each saying what it does', () => {
  const { page } = setupTab();
  page.tapLink({ 'data-coll': 'advanced' });
  const html = page.scroll.innerHTML;
  inOrder(html, ['data-k="fetch"', 'Last update:', 'data-k="devStatsEnabled"', 'data-k="reset"'], 'Advanced');
  assert.match(html, /Your API keys and saved presets stay\. You can't undo this\./);
});
