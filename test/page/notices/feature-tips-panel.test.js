'use strict';
// The card of new features to try on the settings page (page/notices/feature-tips-panel.js):
// what it draws from the tips the phone hands over, what its buttons do, and when it is gone;
// and a Show me on the real generated page (page-harness.js), with the tab it opens in front.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
const panel = require('../../../src/pkjs/page/notices/feature-tips-panel.js');
const featureTips = require('../../../src/pkjs/notices/domain/feature-tips.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const { esc } = require('../../../src/pkjs/config-ui/lib/html.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { activeTab } = require('../../helpers/page-rows.js');

const TIPS = [
  { id: 'one', title: 'Days <b>left</b> & more', html: 'Set the <a href=\'https://example.com\'>thing</a>.', sheet: 'bar-top', tab: null,
    section: null },
  { id: 'two', title: 'A black page', html: 'On the Setup tab.', sheet: null, tab: 'setup', section: null },
  { id: 'three', title: 'Presets', html: 'Under Presets.', sheet: null, tab: 'watchface', section: 'presets' }
];

test('no tips, no card', () => {
  assert.equal(panel.renderFeatureTipsHtml([]), '');
  assert.equal(panel.renderFeatureTipsHtml(null), '');
  assert.equal(panel.buildFeatureTips({}, {}), '');
  assert.equal(panel.buildFeatureTips({}, { featureTips: null }), '');
  assert.equal(panel.buildFeatureTips({}, { featureTips: 'not a list' }), '');
  assert.equal(panel.buildFeatureTips({}, null), '');
});

test('the card names each tip, says how, and ends on Got it', () => {
  const html = panel.renderFeatureTipsHtml(TIPS);
  // Its title is the card's own (the section's), in the note's colour.
  assert.match(html, /^<div class="tips"><div class="tips-list">/);
  assert.equal(html.indexOf('New in this update'), -1);
  assert.equal((html.match(/<div class="tip">/g) || []).length, 3);
  // A title is text: its markup is escaped. The how-to is the phone's own markup, as written.
  assert.ok(html.indexOf('<div class="tip-ttl">Days &lt;b&gt;left&lt;/b&gt; &amp; more</div>') !== -1);
  // Show me sits beside its tip's title, the how-to under both.
  assert.ok(html.indexOf('<div class="tip-head"><div class="tip-ttl">A black page</div>'
    + '<button type="button" class="txt-act-btn" data-goto-tab="setup">Show me</button></div>'
    + '<div class="tip-body">On the Setup tab.</div>') !== -1);
  assert.ok(html.indexOf('<div class="tip-body">Set the <a href=\'https://example.com\'>thing</a>.</div>') !== -1);
  assert.ok(html.indexOf('one') < html.indexOf('A black page'), 'in the order handed over');
  assert.match(html, /<button type="button" class="txt-act-btn tips-ack" data-k="featureTipsAck" data-toggle="1">Got it<\/button><\/div>$/);
});

test('Show me opens the tip\'s dialog or brings its tab to the front, and its card into view, through the engine\'s '
  + 'own paths', () => {
  const html = panel.renderFeatureTipsHtml(TIPS);
  assert.ok(html.indexOf('<button type="button" class="txt-act-btn" data-edit-sheet="bar-top">Show me</button>') !== -1);
  assert.ok(html.indexOf('<button type="button" class="txt-act-btn" data-goto-tab="setup">Show me</button>') !== -1);
  assert.ok(html.indexOf('<button type="button" class="txt-act-btn" data-goto-tab="watchface" data-goto-section="presets">'
    + 'Show me</button>') !== -1, 'a link to the tab\'s card');
  // A tip that names no place has no button, and a name is an attribute value, never markup.
  const bare = panel.renderFeatureTipsHtml([{ id: 'x', title: 'T', html: 'H', sheet: null, tab: null }]);
  assert.equal(bare.indexOf('Show me'), -1);
  const odd = panel.renderFeatureTipsHtml([{ id: 'x', title: 'T', html: 'H', sheet: 'a"><i>', tab: null },
    { id: 'y', title: 'T', html: 'H', sheet: null, tab: 'setup', section: 'b"><i>' }]);
  assert.ok(odd.indexOf('data-edit-sheet="a&quot;&gt;&lt;i&gt;"') !== -1);
  assert.ok(odd.indexOf('data-goto-section="b&quot;&gt;&lt;i&gt;"') !== -1);
});

test('Got it hides the card for the session; the flag is one of the page\'s own keys', () => {
  assert.notEqual(panel.buildFeatureTips({}, { featureTips: TIPS }), '');
  assert.notEqual(panel.buildFeatureTips({ featureTipsAck: false }, { featureTips: TIPS }), '');
  assert.equal(panel.buildFeatureTips({ featureTipsAck: true }, { featureTips: TIPS }), '');
  // The card's block and its flag are the Watchface tab's first card, above the pinned watch.
  const wf = schema.tabs.find((tab) => tab.id === 'watchface');
  const section = wf.sections[1];
  assert.equal(section.block, 'featureTips');
  assert.equal(section.style, 'info', 'the card is an info note (shell.html .card.info)');
  assert.equal(section.title, 'New in this update', 'under a title of its own, in the note\'s colour');
  assert.equal(section.beforePin, true);
  assert.deepEqual(section.items, [{ type: 'hidden', messageKey: 'featureTipsAck', defaultValue: false }]);
  assert.equal(wf.sections.filter((one) => !one.sheetOnly)[0], section, 'the tab\'s first card');
});

test('the card is drawn, title and all, only while it has tips', () => {
  const E = global.PConf.engine;
  const SCH = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    schema.tabs.find((tab) => tab.id === 'watchface').sections[1]] }] };
  const S = E.hydrate(SCH, {});
  const render = (userData) => E.renderBody(SCH, 't', { S: S, ENV: { platform: 'basalt' }, USERDATA: userData,
    collapsed: {}, evalCtx: Object.assign({}, S, { env: { platform: 'basalt' } }) });
  const html = render({ featureTips: TIPS });
  assert.ok(html.indexOf('<div class="card info" data-sec="featureTips"><div class="cardHdr"><span class="ttlwrap">'
    + '<span class="ttl">New in this update</span>') !== -1, 'an info note under its title');
  assert.ok(html.indexOf('<div class="tips">') > html.indexOf('New in this update'), 'the tips in it');
  assert.equal(render({}).indexOf('New in this update'), -1, 'no tips: no card, no title');
});

test('the block is registered, and draws the phone\'s tips as they come', () => {
  const block = global.PConf.blocks.get('featureTips');
  assert.equal(typeof block, 'function');
  const forPage = featureTips.forPage(featureTips.pending([], { platform: 'basalt', plugins: true }));
  const html = block({}, { platform: 'basalt' }, { featureTips: forPage });
  forPage.forEach((tip) => {
    assert.ok(html.indexOf(tip.html) !== -1, tip.id + ': its how-to');
    assert.ok(html.indexOf(tip.sheet ? 'data-edit-sheet="' + tip.sheet + '"' : 'data-goto-tab="' + tip.tab + '"'
      + (tip.section ? ' data-goto-section="' + tip.section + '"' : '') + '>') !== -1, tip.id + ': its Show me');
  });
  assert.equal(block({ featureTipsAck: true }, { platform: 'basalt' }, { featureTips: forPage }), '');
});

test('the card\'s styles follow the page\'s theme, and its buttons are the page\'s own', () => {
  // The card is the note: the tips have no box of their own, and the lines between them are
  // the note's (shell.html .card.info sets --note-line-soft).
  assert.equal(panel.TIPS_CSS.indexOf('var(--info-tint)'), -1, 'no box inside the card');
  assert.equal(panel.TIPS_CSS.indexOf('--info-'), -1, 'no look of its own: the card\'s');
  assert.ok(panel.TIPS_CSS.indexOf('border-top:1px solid var(--note-line-soft)') !== -1);
  assert.equal(/#[0-9a-f]{3,6}\b/i.test(panel.TIPS_CSS), false, 'no colour of its own');
  // The buttons take the page's neutral button (shell.html .txt-act-btn), which the shell
  // always carries; the card's sheet only sizes them.
  const shell = require('node:fs').readFileSync(
    require('node:path').join(__dirname, '..', '..', '..', 'src/pkjs/config-ui/lib/shell.html'), 'utf8');
  assert.match(shell, /\.txt-act-btn \{[^}]*background: var\(--ctl\)/);
  assert.equal(panel.TIPS_CSS.indexOf('var(--ctl)'), -1, 'the look is not copied here');
});

/**
 * The attributes of a tip's Show me button on the page, found beside the tip's title.
 * @param {Object} page A bootGeneratedPage handle.
 * @param {string} title The tip's title.
 * @returns {Object<string, string>} Its data attributes, by name.
 */
function showMeOf(page, title) {
  const at = page.scroll.innerHTML.indexOf('<div class="tip-ttl">' + esc(title) + '</div><button type="button" class="txt-act-btn" ');
  assert.ok(at !== -1, title + ': its Show me');
  const tag = page.scroll.innerHTML.slice(at, page.scroll.innerHTML.indexOf('>Show me</button>', at));
  const attrs = {};
  tag.replace(/(data-[\w-]+)="([^"]*)"/g, (m, name, value) => { attrs[name] = value; });
  return attrs;
}

test('Show me on the presets tip, with the Watchface tab in front, brings the Presets card into view and puts focus '
  + 'on its title', () => {
  const tips = featureTips.forPage(featureTips.pending([], { platform: 'basalt', plugins: true }));
  // The Watchface tab: the tips' card, then the pinned watch over the Screens card, the Presets card far below.
  const PIN = [212, 432], PRESETS = [1650, 280];
  const page = bootGeneratedPage(null, 'basalt', { header: true, userData: { featureTips: tips },
    layout: { at: { '.pin': PIN, '[data-sec~="presets"]': PRESETS } } });
  assert.equal(activeTab(page), 'watchface', 'the page opens on the Watchface tab');
  assert.equal(page.scroll.scrollTop, 0, 'at its top, where the tips are');
  const tip = featureTips.TIPS.find((x) => x.id === 'presets');
  const showMe = showMeOf(page, tip.title);
  assert.deepEqual(showMe, { 'data-goto-tab': 'watchface', 'data-goto-section': 'presets' });
  page.tapLink(showMe);
  assert.equal(activeTab(page), 'watchface');
  assert.equal(page.scroll.scrollTop, PRESETS[0] - PIN[1], 'the card\'s top right under the pinned watch');
  assert.deepEqual(page.focused(), { sec: 'presets', part: 'title', text: 'Presets', tabindex: '-1' },
    'focus on its title, for a screen reader');
  assert.deepEqual(page.rings(), [{ sec: 'presets', cls: 'sec-hit' }], 'the card lights up once');
});
