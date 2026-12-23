'use strict';
// The new features the settings page offers to try (notices/domain/feature-tips.js): which
// tips an install is shown, and that every tip is one the page can show and open.
const test = require('node:test');
const assert = require('node:assert/strict');
const featureTips = require('../../../src/pkjs/notices/domain/feature-tips.js');
const { compareSemver } = require('../../../src/pkjs/notices/domain/release-notifications.js');
const batteryDays = require('../../../src/pkjs/status-bars/domain/battery-days.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const { sectionOf } = require('../../../src/pkjs/config-ui/lib/section-links.js');
const { computeEnv } = require('../../../src/pkjs/config-ui/lib/platform.js');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const { TEST_APP_PRESET, handOver } = require('../../helpers/app-presets.js');

const BASALT = { platform: 'basalt', plugins: true };
// A watch and phone every tip is for: a Pebble Time 2 whose Pebble app reads plugins.
const EVERY = { platform: 'emery', plugins: true };
const ids = (tips) => tips.map((tip) => tip.id);

/**
 * The schema's nodes a test picks, depth first.
 * @param {function(Object): boolean} pick Whether a node is one the test wants.
 * @param {*} [root] Where to look: the whole schema where none is given.
 * @returns {Object[]}
 */
function nodes(pick, root) {
  const found = [];
  (function walk(node) {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== 'object') { return; }
    if (pick(node)) { found.push(node); }
    Object.keys(node).forEach((k) => walk(node[k]));
  })(root === undefined ? schema : root);
  return found;
}

/**
 * The page's env as its gates read it, from the tips' env (index.js offerEnv: the platform and the
 * plugins).
 * @param {string} platform The watch's platform, '' for one the page cannot name.
 * @param {(boolean|undefined)} plugins Whether the Pebble app reads plugins.
 * @returns {{env: Object}} What sectionOf reads.
 */
const pageCtx = (platform, plugins) => ({ env: Object.assign(computeEnv({ platform }), { plugins }) });

test('every tip has what the card prints, and a place the page can open', () => {
  const sheets = nodes((node) => typeof node.sheetId === 'string').map((node) => node.sheetId);
  assert.ok(featureTips.TIPS.length > 0);
  assert.equal(new Set(featureTips.allIds()).size, featureTips.TIPS.length, 'ids are unique');
  featureTips.TIPS.forEach((tip) => {
    assert.match(tip.id, /^[a-z][A-Za-z0-9]*$/, tip.id);
    assert.match(tip.since, /^\d+\.\d+\.\d+$/, tip.id + ': the release that brought it');
    assert.ok(tip.title && tip.title.length <= 40, tip.id + ': a title that fits one line');
    assert.ok(tip.html && tip.html.replace(/<[^>]+>/g, '').length <= 260, tip.id + ': a how-to short enough to read at a glance');
    assert.equal(/<script|onerror=|javascript:/i.test(tip.html), false, tip.id);
    // Show me opens a dialog the page has, or brings a tab's card into view (the next test: on
    // every watch and phone the tip is for).
    const open = tip.open;
    assert.deepEqual(Object.keys(open), [open.sheet ? 'sheet' : 'section'], tip.id + ': a dialog or a card, one of them');
    if (open.sheet) { assert.ok(sheets.indexOf(open.sheet) !== -1, tip.id + ': no dialog ' + open.sheet); }
  });
});

test('Show me lands where its tip shows: the card it names shows, on its tab and pane, on every watch and phone the '
  + 'tip is for', () => {
  let checked = 0;
  featureTips.TIPS.filter((tip) => tip.open.section).forEach((tip) => {
    ['aplite', 'basalt', 'chalk', 'diorite', 'emery', 'flint', 'gabbro', ''].forEach((platform) => {
      [true, false, undefined].forEach((plugins) => {
        if (tip.when && !tip.when({ platform, plugins })) { return; }
        assert.ok(sectionOf(schema, tip.open.section, pageCtx(platform, plugins)), tip.id + ' on '
          + (platform || 'a watch the page cannot name') + ', plugins ' + plugins + ': its ' + tip.open.section + ' card');
        checked += 1;
      });
    });
  });
  assert.ok(checked > 0);
  // Each tip whose feature sits in one card names that card: on its tab, as a Pebble Time 2 whose
  // Pebble app reads plugins shows it.
  const cards = {};
  featureTips.TIPS.filter((tip) => tip.open.section).forEach((tip) => {
    const at = sectionOf(schema, tip.open.section, pageCtx('emery', true));
    cards[tip.id] = at.tab.id + ' › ' + at.section.id;
  });
  assert.deepEqual(cards, {
    presets: 'watchface › presets',
    dailySummary: 'watchface › screens',
    countdowns: 'alerts › countdowns',
    skySlots: 'watch › yourBars',
    pluginValueSlots: 'watch › yourBars',
    blackTheme: 'setup › advanced'
  });
});

test('a newer release\'s tips are above an older one\'s', () => {
  featureTips.TIPS.slice(1).forEach((tip, i) => {
    assert.ok(compareSemver(tip.since, featureTips.TIPS[i].since) <= 0, tip.id + ' (' + tip.since + ') is below a tip of '
      + featureTips.TIPS[i].since);
  });
});

test('an install from before the tips is shown them; one that has seen them is shown none', () => {
  assert.deepEqual(ids(featureTips.pending([], EVERY)), featureTips.allIds().slice(0, featureTips.MAX_SHOWN));
  assert.deepEqual(ids(featureTips.pending(null, EVERY)), ids(featureTips.pending([], EVERY)), 'no list reads as none seen');
  assert.deepEqual(featureTips.pending(featureTips.allIds(), EVERY), []);
  const first = featureTips.allIds()[0];
  assert.equal(ids(featureTips.pending([first], EVERY)).indexOf(first), -1, 'a seen tip is not shown again');
  // An id it no longer knows (a tip dropped since) changes nothing.
  assert.deepEqual(ids(featureTips.pending(['goneSince'], EVERY)), ids(featureTips.pending([], EVERY)));
});

/**
 * @param {string} id A tip's id.
 * @param {?Object} env The page's env.
 * @returns {boolean} Whether an install that has seen every other tip is shown it: the card
 *   shows MAX_SHOWN at once, so the others are kept out of its way.
 */
function shows(id, env) {
  return ids(featureTips.pending(featureTips.allIds().filter((other) => other !== id), env)).indexOf(id) !== -1;
}

test('a tip shows only where its feature can be used', () => {
  const days = (env) => shows('batteryDays', env);
  assert.equal(days({ platform: 'basalt', plugins: true }), true);
  assert.equal(days({ platform: 'emery', plugins: true }), true);
  assert.equal(days({ platform: 'basalt', plugins: false }), false, 'a Pebble app without plugins has no days');
  assert.equal(days({ platform: 'aplite', plugins: true }), false, 'aplite\'s battery slot has no text look');
  assert.equal(days({ platform: 'basalt' }), false, 'plugins unknown: fail closed');
  assert.equal(days(null), false);
  // The watch battery's Icon + text look: every watch with the Look, plugins or not (the
  // percentage is the watch's own reading).
  const iconText = (env) => shows('batteryIconText', env);
  assert.equal(iconText({ platform: 'basalt', plugins: true }), true);
  assert.equal(iconText({ platform: 'basalt', plugins: false }), true, 'no plugin needed');
  assert.equal(iconText({ platform: 'emery', plugins: false }), true);
  assert.equal(iconText({ platform: 'basalt' }), true, 'plugins unknown');
  assert.equal(iconText({}), true, 'a watch the page cannot name shows the Look, so the tip too');
  assert.equal(iconText({ platform: 'aplite', plugins: true }), false, 'aplite\'s battery slot has no Look');
  assert.equal(iconText({ platform: 'aplite', plugins: false }), false);
  assert.equal(iconText(null), false);
  // The Plugin value slot: a Pebble app that reads plugins, and a watch that is not aplite.
  const pluginValue = (env) => shows('pluginValueSlots', env);
  assert.equal(pluginValue({ platform: 'basalt', plugins: true }), true);
  assert.equal(pluginValue({ platform: 'emery', plugins: true }), true);
  assert.equal(pluginValue({ platform: 'basalt', plugins: false }), false, 'a Pebble app without plugins');
  assert.equal(pluginValue({ platform: 'basalt' }), false, 'plugins unknown: fail closed');
  assert.equal(pluginValue({ platform: 'aplite', plugins: true }), false, 'aplite has no such slot');
  assert.equal(pluginValue(null), false);
  // The weather, sun and moon slots and the On demand Moon phase item: every watch but aplite,
  // plugins or not (the phone bakes them), as the slot lists offer the slots and the page shows its
  // Alerts tab (platform.js isOnDemandPlatform: a watch the page cannot name reads as capable). With
  // them, the slots' Icon rows, where the watch draws a pick (isSlotIconPlatform): the tip shows where
  // both are, every watch the app is built for but aplite.
  const sky = (env) => shows('skySlots', env);
  const { isOnDemandPlatform, isSlotIconPlatform } = require('../../../src/pkjs/config-ui/lib/platform.js');
  const SLOTS = ['humidity', 'rainAmount', 'dayLength', 'moon'];
  [{ platform: 'basalt', plugins: false }, { platform: 'diorite' }, { platform: 'emery', plugins: true },
    { platform: 'flint' }].forEach((env) => {
    assert.equal(sky(env), true, JSON.stringify(env));
    SLOTS.forEach((code) => assert.equal(catalog.itemAvailable(catalog.byCode(code), null, env), true,
      code + ': ' + JSON.stringify(env)));
    assert.equal(isOnDemandPlatform(env.platform), true, 'the Alerts tab: ' + JSON.stringify(env));
    assert.equal(isSlotIconPlatform(env.platform), true, 'the Icon rows: ' + JSON.stringify(env));
  });
  // A watch the page cannot name, and the round one the app isn't built for: the slots, no Icon rows.
  [{ platform: 'chalk' }, {}].forEach((env) => {
    assert.equal(sky(env), false, JSON.stringify(env));
    SLOTS.forEach((code) => assert.equal(catalog.itemAvailable(catalog.byCode(code), null, env), true,
      code + ': ' + JSON.stringify(env)));
    assert.equal(isSlotIconPlatform(env.platform), false, 'no Icon rows: ' + JSON.stringify(env));
  });
  assert.equal(sky({ platform: 'aplite', plugins: true }), false, 'aplite has none of the slots and no Alerts tab');
  SLOTS.forEach((code) => assert.equal(catalog.itemAvailable(catalog.byCode(code), null, { platform: 'aplite' }),
    false, code + ': not on aplite'));
  assert.equal(sky(null), false);
  // The countdowns: where the Alerts tab has its Countdowns card, a watch that shows them (emery for
  // now) with a Pebble app that reads plugins, as the page reads its env (schema-gates.js
  // COUNTDOWNS_WHEN on platform.js computeEnv, plus the plugins).
  const countdowns = (env) => shows('countdowns', env);
  const showWhen = require('../../../src/pkjs/config-ui/lib/show-when.js');
  const { COUNTDOWNS_WHEN } = require('../../../src/pkjs/page/settings/schema-gates.js');
  const { computeEnv } = require('../../../src/pkjs/config-ui/lib/platform.js');
  ['aplite', 'basalt', 'chalk', 'diorite', 'emery', 'flint', 'gabbro', ''].forEach((platform) => {
    [true, false, undefined].forEach((plugins) => {
      const card = showWhen.evaluate(COUNTDOWNS_WHEN, { env: Object.assign(computeEnv({ platform }), { plugins }) });
      assert.equal(countdowns({ platform, plugins }), card, platform + ', plugins ' + plugins);
    });
  });
  assert.equal(countdowns({ platform: 'emery', plugins: true }), true);
  assert.equal(countdowns({ platform: 'emery', plugins: false }), false, 'a Pebble app without plugins');
  assert.equal(countdowns({ platform: 'basalt', plugins: true }), false, 'basalt shows no countdowns');
  assert.equal(countdowns({}), false, 'a watch the page cannot name shows none');
  assert.equal(countdowns(null), false);
  // A tip without a rule is for every watch.
  [{ platform: 'aplite', plugins: false }, null, {}].forEach((env) =>
    assert.ok(shows('blackTheme', env), JSON.stringify(env)));
});

test('the card shows a few at once, the rest once those are seen', () => {
  assert.ok(featureTips.MAX_SHOWN >= 1);
  const shown = featureTips.pending([], EVERY);
  assert.ok(shown.length <= featureTips.MAX_SHOWN);
  // Seeing the shown ones brings the next ones, until none are left.
  let seen = [];
  const all = [];
  for (let round = 0; round < featureTips.TIPS.length + 1; round += 1) {
    const next = ids(featureTips.pending(seen, EVERY));
    if (!next.length) { break; }
    assert.ok(next.length <= featureTips.MAX_SHOWN);
    all.push(...next);
    seen = seen.concat(next);
  }
  assert.deepEqual(all, featureTips.allIds(), 'every tip is shown once, in the list\'s order');
});

test('the page gets plain data, and nothing when there is nothing to show', () => {
  assert.equal(featureTips.forPage([]), null);
  assert.equal(featureTips.forPage(null), null);
  const forPage = featureTips.forPage(featureTips.TIPS);
  assert.deepEqual(JSON.parse(JSON.stringify(forPage)), forPage, 'no functions: it rides the page\'s URL as it is');
  forPage.forEach((tip) => {
    assert.deepEqual(Object.keys(tip), ['id', 'title', 'html', 'open']);
    assert.equal(tip.open, featureTips.TIPS.find((x) => x.id === tip.id).open, tip.id + ': its place, as the tip names it');
  });
  const open = (id) => forPage.find((tip) => tip.id === id).open;
  assert.deepEqual(open('batteryDays'), { sheet: 'bar-top' }, 'the Watch bar\'s dialog, where its right slot is set');
  assert.ok(forPage.find((tip) => tip.id === 'batteryDays').html.indexOf('<a href=\'' + batteryDays.MUNINN_URL
    + '\'>Muninn app</a>') !== -1);
  assert.deepEqual(open('batteryIconText'), { sheet: 'bar-top' }, 'the same dialog');
  assert.deepEqual(open('blackTheme'), { section: 'advanced' }, 'the Setup tab\'s Advanced card');
  assert.deepEqual(open('weatherFrom'), { sheet: 'weatherSources' }, 'the Weather dialog');
  assert.deepEqual(open('pluginValueSlots'), { section: 'yourBars' }, 'the Status bars tab\'s card: any bar');
  assert.deepEqual(open('skySlots'), { section: 'yourBars' }, 'the same card');
  assert.deepEqual(open('pollenAndModels'), { sheet: 'weatherSources' }, 'the Weather dialog');
  assert.deepEqual(open('countdowns'), { section: 'countdowns' }, 'the Alerts tab\'s Countdowns card');
});

test('3.5.0\'s tips, in the card\'s order: few, each a group of features', () => {
  // 3.5.0 brings what was built for 3.5.0, 3.6.0 and 3.7.0 as one release (the store has 3.4.1),
  // so its tips are grouped (the owner, 5 Dec: "less is more"): a Pebble Time 2 sees the first
  // three at once, the last one on the next open.
  assert.deepEqual(featureTips.TIPS.filter((x) => x.since === '3.5.0').map((x) => x.id),
    ['countdowns', 'skySlots', 'pluginValueSlots', 'pollenAndModels']);
});

test('a retired tip\'s id never comes back: the installs that saw it keep it in their list', () => {
  assert.deepEqual(featureTips.RETIRED_IDS, ['pluginValue'], '3.4.0\'s Plugin value tip, folded into 3.5.0\'s');
  featureTips.RETIRED_IDS.forEach((id) => assert.equal(featureTips.allIds().indexOf(id), -1, id));
});

test('the apps tip names the page\'s own words: each app slot and no other, the Plugin value, the Edit button, and '
  + 'Add value', () => {
  const tip = featureTips.TIPS.find((x) => x.id === 'pluginValueSlots');
  const { APPS } = require('../../../src/pkjs/status-bars/domain/app-slots.js');
  Object.keys(APPS).forEach((code) => {
    assert.ok(tip.html.indexOf(catalog.byCode(code).label) !== -1, code + ' by its name in the slot lists: ' + tip.html);
  });
  assert.deepEqual(/for your apps: ([^.]+)\./.exec(tip.html)[1].split(/, (?:and )?/).sort(),
    Object.keys(APPS).map((code) => catalog.byCode(code).label).sort(),
    'the slots it lists are the app slots, every one and no other (the Next event went before 3.5.0)');
  assert.ok(tip.html.indexOf('For any other app, set a slot to ' + catalog.byCode('pluginValue').label
    + ', tap Edit, and then tap ' + addLabel() + '.') !== -1, tip.html);
  assert.deepEqual(tip.open, { section: 'yourBars' }, 'Show me brings the Your status bars card into view');
  assert.equal(tip.since, '3.5.0');
});

test('the countdowns tip names the Alerts tab, its Countdowns card, Show in and Add a plugin countdown, as the page shows them', () => {
  const tip = featureTips.TIPS.find((x) => x.id === 'countdowns');
  const { alertsTab, openDialog } = require('../../helpers/countdown-page.js');
  const alerts = schema.tabs.find((tab) => tab.id === 'alerts');
  const card = alerts.sections.find((section) => section.id === 'countdowns');
  const [showIn, add] = ['Show in', 'Add a plugin countdown'];
  // The Calendar countdown starts on, also on an update (a list never set reads startingIds), in
  // the bar its Show in starts with: the tip's first sentence says so.
  const plugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
  const onDemand = require('../../../src/pkjs/status-bars/domain/on-demand.js');
  const calendar = plugins.kindOf('calendar');
  assert.ok(plugins.startingIds().includes('calendar'), 'the Calendar countdown starts on');
  const bar = onDemand.BARS.find((b) => b.bar === calendar.showIn[0].bar);
  assert.ok(tip.html.startsWith('Your next calendar event already counts down in the ' + bar.name + '.'), tip.html);
  assert.ok(/To add a countdown for [^.]+, on the /.test(tip.html)
    && tip.html.indexOf(', on the ' + alerts.label + ' tab, tap ' + add + '.') !== -1, tip.html);
  assert.ok(tip.html.indexOf('To choose its slots, tap it under ' + card.title + ' and select them under ' + showIn + '.')
    !== -1, tip.html);
  const p = alertsTab();
  assert.ok(p.scroll.innerHTML.includes('<span class="ttl">' + card.title + '</span>'), 'the card');
  assert.ok(p.scroll.innerHTML.includes('<span class="ui-n">' + add + '</span>'), 'its last row');
  const dialog = openDialog(p, 'calendar');
  assert.ok(dialog.includes('<span class="ttl">' + showIn + '</span>'), 'a countdown\'s dialog');
  assert.ok(dialog.includes('Select the slots in the order'), 'Show in\'s own verb for its slots');
  assert.deepEqual(tip.open, { section: card.id }, 'Show me brings the Countdowns card into view');
  assert.equal(featureTips.TIPS.filter((x) => x.since === '3.5.0')[0].id, 'countdowns', 'on top of 3.5.0\'s');
  assert.equal(tip.since, '3.5.0');
});

/**
 * The Add value button of a slot that holds one Plugin value, as its dialog's text card draws it
 * (plugin-value-page.js textCard), with no plugin on the phone.
 * @returns {string} Its label.
 */
function addLabel() {
  const page = require('../../../src/pkjs/page/status-bars/plugin-value-page.js');
  const S = { statusTopLeft: 'pluginValue',
    statusTopLeftPluginValueValues: 'aaaaaaaa-0000-0000-0000-000000000001!home/room_lights/on!1' };
  const before = global.INJECTED_USERDATA;
  global.INJECTED_USERDATA = { plugins: [] };
  let card;
  try {
    card = page.textCard(S, BASALT, {}, { slotKey: 'statusTopLeft' });
  } finally {
    global.INJECTED_USERDATA = before;
  }
  const found = /<button type="button" class="thr-btn"[^>]*><span>([^<]+)<\/span>/.exec(card);
  assert.ok(found, 'the card has its Add value');
  return found[1];
}

/**
 * The one schema row that writes a key.
 * @param {string} key Its messageKey.
 * @returns {Object}
 */
function row(key) {
  const found = nodes((node) => node.messageKey === key);
  assert.equal(found.length, 1, 'one row for ' + key);
  return found[0];
}

test('the two watch battery tips name the page\'s own labels, and say the way to the slot once', () => {
  const html = {};
  featureTips.TIPS.forEach((tip) => { html[tip.id] = tip.html.replace(/<[^>]+>/g, ''); });
  const look = row('batterySlotLook');
  const display = row('batterySlotDisplay');
  const option = (item, value) => item.options.find((o) => o[1] === value)[0];
  // Icon + text: where the slot is and what to pick, in the dialog's words.
  assert.ok(html.batteryIconText.indexOf('Set ' + look.label + ' to ' + option(look, 'both') + '.') !== -1,
    html.batteryIconText);
  // Days left: in either look that prints text, then the Value selection that shows them.
  assert.ok(html.batteryDays.indexOf('set ' + look.label + ' to ' + option(look, 'both') + ' or ' + option(look, 'text') + ',')
    !== -1, html.batteryDays);
  assert.ok(html.batteryDays.indexOf('set ' + display.label + ' to ' + option(display, 'days') + ' or '
    + option(display, 'both') + '.') !== -1, html.batteryDays);
  // The way to the slot is said once, in the tip the card shows first.
  const way = 'In the Watch bar, set the right slot to ' + catalog.byCode('battery').label + ' and tap Edit.';
  assert.ok(html.batteryIconText.indexOf(way) !== -1, html.batteryIconText);
  assert.equal(html.batteryDays.indexOf('set the right slot'), -1, html.batteryDays);
  assert.ok(featureTips.allIds().indexOf('batteryIconText') < featureTips.allIds().indexOf('batteryDays'));
});

test('the Weather from tip names the page\'s own section and row, on every watch', () => {
  const tip = featureTips.TIPS.find((t) => t.id === 'weatherFrom');
  const setup = schema.tabs.find((tab) => tab.id === 'setup');
  const section = setup.sections.find((s) => s.id === 'dataSources');
  const weatherRow = section.items[0];
  assert.equal(weatherRow.sheetId, tip.open.sheet, 'Show me opens the dialog the card\'s first row opens');
  assert.ok(tip.html.indexOf('On the ' + setup.label + ' tab, open ' + weatherRow.label + ' under ' + section.title)
    !== -1, tip.html);
  assert.ok(tip.html.indexOf('tap ' + require('../../../src/pkjs/page/weather/weather-sources-page.js').USE_ANOTHER)
    !== -1, 'the Other sources list\'s last row');
  // Every watch gets it, once the newer tips above it are seen.
  const others = featureTips.allIds().filter((id) => id !== 'weatherFrom');
  [{ platform: 'aplite', plugins: false }, { platform: 'emery', plugins: true }, null].forEach((env) =>
    assert.ok(ids(featureTips.pending(others, env)).indexOf('weatherFrom') !== -1, JSON.stringify(env)));
});

test('the pollen and model tip names the page\'s own words for the slot, the section and the rows, on every watch', () => {
  const tip = featureTips.TIPS.find((t) => t.id === 'pollenAndModels');
  const label = catalog.byCode('pollen').label;
  const [pollen, model] = tip.html.split('. With ');
  assert.equal(pollen, 'To show pollen with any weather provider, set a status bar slot to ' + label, tip.html);
  // It shows under every Provider: the slot's dialog names the pollen source in use and its area.
  assert.doesNotMatch(pollen, /DWD|CAMS|Open-Meteo|Europe|German/, 'no source or area');
  const setup = schema.tabs.find((tab) => tab.id === 'setup');
  const section = setup.sections.find((s) => s.id === 'dataSources');
  const weatherRow = section.items[0];
  const dialog = setup.sections.find((s) => s.sheetId === 'weatherSources');
  const modelRow = dialog.items.find((i) => i.messageKey === 'openMeteoModel');
  const provider = dialog.items.find((i) => i.messageKey === 'provider');
  // The Model row shows while the Provider is Open-Meteo, as the provider list names it.
  const { PROVIDER } = require('../../../src/pkjs/weather/domain/open-meteo-models.js');
  assert.deepEqual(modelRow.showWhen, { key: provider.messageKey, eq: PROVIDER });
  const openMeteo = provider.options.find((o) => o[1] === PROVIDER)[0];
  assert.ok(model.indexOf(openMeteo + ' as the ' + provider.label + ', you can also select its weather model') === 0, model);
  assert.equal(tip.open.sheet, weatherRow.sheetId, 'Show me opens the Weather dialog');
  assert.ok(model.indexOf('On the ' + setup.label + ' tab, open ' + weatherRow.label + ' under ' + section.title
    + ' and select one under ' + modelRow.label + '.') !== -1, tip.html);
  assert.equal(tip.when, undefined, 'every watch: the phone fetches');
  assert.equal(tip.since, '3.5.0');
});

test('the weather, sun and moon tip names the slots, dawn and dusk, and the moon at a bar\'s edge, in the page\'s words', () => {
  const tip = featureTips.TIPS.find((t) => t.id === 'skySlots');
  assert.equal(featureTips.allIds()[featureTips.allIds().indexOf('countdowns') + 1], tip.id, 'right below the countdowns: slots for every watch but the Pebble Classic and Steel');
  assert.equal(tip.title, 'New weather, sun, and moon slots');
  const label = (code) => catalog.byCode(code).label;
  const named = (code) => label(code).charAt(0).toLowerCase() + label(code).slice(1);
  // The slots of their own, as the slot lists name them; the Chance of precipitation and the Cloud
  // cover are no slots, so the tip names neither.
  assert.equal(label('rainAmount'), 'Precipitation amount');
  assert.equal(tip.html.indexOf('Status bars can show ' + named('humidity') + ', ' + named('rainAmount')
    + ', ' + named('moon') + ', and ' + named('dayLength') + '.'), 0, tip.html);
  assert.deepEqual([catalog.byCode('rainChance'), catalog.byCode('cloud')], [null, null]);
  assert.deepEqual([/chance/i.test(tip.html), /cloud/i.test(tip.html)], [false, false], tip.html);
  // Not Today's high and low: the tip shows on every watch but aplite, the slot on the Pebble Time 2
  // alone.
  assert.equal(tip.html.toLowerCase().indexOf(label('highLow').toLowerCase()), -1, tip.html);
  // The Sun dialog's Shows row names dawn and dusk, which a Sunrise/sunset slot's Edit opens.
  const [showsRow] = nodes((node) => node.messageKey === catalog.sunShowsKey('@'), schema.tabs.find((t) => t.id === 'watch'));
  const twilight = showsRow.options.find((option) => option[1] === 'twilight')[0];
  assert.ok(tip.html.indexOf('For ' + twilight.toLowerCase() + ', set a slot to ' + label('sun') + ' and tap Edit,')
    !== -1, tip.html);
  // The Alerts tab's Moon phase row opens the dialog that places the moon on a bar's edge.
  const alertsTab = schema.tabs.find((t) => t.id === 'alerts');
  assert.equal(nodes((node) => node.sheetId === 'odMoon' && !node.sheetOnly, alertsTab).length, 1,
    'the Moon phase row is on the Alerts tab');
  const [dialog] = nodes((node) => node.sheetId === 'odMoon' && node.sheetOnly, alertsTab);
  assert.ok(dialog, 'the Moon phase dialog is on the Alerts tab');
  assert.ok(tip.html.indexOf('For the moon at a bar\'s edge, open ' + dialog.title + ' on the ' + alertsTab.label
    + ' tab.') !== -1, tip.html);
  // A slot's Icon row, in the dialog its Edit button opens (schema.js slotIconRow): under its card's
  // More options in some dialogs (Temperature's), in view in others (Humidity's), so the step stops at
  // the Edit button. Many slots have one, but not every slot: not the tip's own Moon phase and
  // Sunrise/sunset, and with the app slots in the lists, fewer than half do. So the step says many
  // slots, never a slot's, or most.
  const watchTab = schema.tabs.find((t) => t.id === 'watch');
  const [icon] = nodes((node) => node.messageKey === 'tempSlotIcon', watchTab);
  const [inView] = nodes((node) => node.messageKey === 'humiditySlotIcon', watchTab);
  assert.deepEqual([icon.label, icon.more, inView.label, inView.more], ['Icon', true, 'Icon', undefined]);
  assert.ok(tip.html.indexOf(' and tap Edit, and to pick the ' + icon.label.toLowerCase()
    + ' of many slots, tap Edit too.') !== -1, tip.html);
  const slotIcons = require('../../../src/pkjs/status-bars/domain/slot-icons.js');
  assert.deepEqual(['humidity', 'rainAmount', 'dayLength', 'moon', 'sun'].map(slotIcons.takesPick),
    [true, true, true, false, false], 'the slots the tip names: an Icon row in three dialogs, none in two');
  [{ platform: 'basalt' }, { platform: 'emery', highLow: true, plugins: true }].forEach((env) => {
    const codes = catalog.slotOptions({}, env, { slotKey: 'statusTopMid', position: 'mid' })
      .filter((option) => !(option[2] && option[2].disabled) && option[1] && option[1] !== 'empty')
      .map((option) => option[1]);
    const picks = codes.filter(slotIcons.takesPick).length;
    assert.ok(picks >= 10 && picks < codes.length, env.platform + ': many slots have an Icon row, not every one ('
      + picks + ' of ' + codes.length + ')');
  });
  assert.equal(/a slot's icon|its Edit button|most slots/.test(tip.html), false, tip.html);
  assert.equal(tip.html.indexOf('More options'), -1, tip.html);
  // RELEASE.md: a tip says in two or three sentences where the setting is and what to pick.
  assert.equal(tip.html.split(/\.(?: |$)/).filter(Boolean).length, 3, 'three sentences: ' + tip.html);
  // The Icon rows are where the watch draws a pick: the tip shows there alone.
  const { isSlotIconPlatform } = require('../../../src/pkjs/config-ui/lib/platform.js');
  ['basalt', 'diorite', 'emery', 'flint', 'gabbro'].forEach((p) => assert.equal(tip.when({ platform: p }),
    isSlotIconPlatform(p), p + ': the Icon rows are where the tip shows'));
  assert.equal(tip.when({ platform: 'aplite' }), false);
  assert.equal(isSlotIconPlatform(''), false);
  assert.equal(tip.when({}), false, 'a watch the page cannot name has the slots but no Icon rows');
  assert.deepEqual(tip.open, { section: 'yourBars' }, 'Show me brings the Your status bars card into view');
  assert.equal(tip.since, '3.5.0');
});

test('3.7.0\'s tip: presets, in the owner\'s words, named as the Presets card and the switcher over the watch show '
  + 'them, on every watch Discover presets has some for', () => {
  assert.deepEqual(featureTips.TIPS.filter((x) => x.since === '3.7.0').map((x) => x.id), ['presets']);
  assert.equal(featureTips.allIds()[0], 'presets', 'on top: the newest');
  const tip = featureTips.TIPS.find((x) => x.id === 'presets');
  // The owner's words, 12 Dec.
  assert.ok(tip.html.indexOf('I added some presets so you can easily try out my favorite settings without '
    + 'losing your own.') === 0, tip.html);
  // Where and what, as the page labels them: the Presets card on the Watchface tab, its New preset and
  // Discover presets, and the switcher's arrows over the watch.
  const watchface = schema.tabs.find((tab) => tab.id === 'watchface');
  const card = watchface.sections.find((sec) => sec.id === 'presets');
  assert.ok(card, 'the Watchface tab has the Presets card');
  // The page as it draws them, with one of the app's presets in Discover presets and one of the user's
  // own in My presets (an empty one draws no switcher).
  const mine = { name: 'Mine', watch: 'basalt', values: { theme: 'light' } };
  const html = bootGeneratedPage({ provider: 'dwd' }, 'basalt',
    { userData: handOver([TEST_APP_PRESET], [mine]) }).scroll.innerHTML;
  const head = '<div class="card" data-sec="' + card.id + '">';
  const from = html.indexOf(head);
  assert.ok(from !== -1, 'the page draws the Presets card');
  const end = html.indexOf(' data-sec="', from + head.length);
  const drawn = html.slice(from, end === -1 ? html.length : end);
  [card.title, 'New preset', 'Discover presets'].forEach((label) =>
    assert.ok(new RegExp('>' + label + '<').test(drawn), 'the card shows ' + label));
  const over = html.slice(0, html.indexOf('<div class="pin">'));
  assert.ok(over.indexOf('aria-label="Previous preset"') !== -1 && over.indexOf('aria-label="Next preset"') !== -1,
    'the arrows over the watch');
  assert.ok(tip.html.indexOf('Under ' + card.title + ' on the ' + watchface.label + ' tab, tap New preset to keep your '
    + 'look, then Discover presets to try mine.') !== -1, tip.html);
  assert.ok(tip.html.indexOf('To change the preset, swipe or tap the arrows above the watch.') !== -1, tip.html);
  // The owner, 13 Dec: "the info text which says to swipe across the watch? Is weird".
  assert.ok(!/across/.test(tip.html), 'nothing of swiping across the watch');
  assert.equal(tip.html.split(/\.(?: |$)/).filter(Boolean).length, 3, 'three sentences: ' + tip.html);
  assert.ok(!/[\u2013\u2014]/.test(tip.html), 'no en or em dash');
  assert.deepEqual(tip.open, { section: card.id }, 'Show me brings the Presets card into view');
  // The tip shows where the card has Discover presets: where the phone hands the page app's presets
  // (app-presets.js offeredOn), every watch the app is built for but aplite, and a watch the page
  // cannot name, which gets those made for one.
  ['basalt', 'diorite', 'emery', 'flint', 'gabbro'].forEach((p) => assert.equal(tip.when({ platform: p }), true, p));
  assert.equal(tip.when({}), true, 'a watch the page cannot name');
  assert.equal(tip.when({ platform: 'aplite' }), false, 'aplite: no presets to try');
  assert.equal(tip.when(null), false);
  // aplite's card: New preset, and no Discover presets, the phone handing it no app's presets.
  const store = require('../../../src/pkjs/settings/adapter/saved-presets-store.js');
  const aplite = bootGeneratedPage({ provider: 'dwd' }, 'aplite',
    { userData: store.pageData([mine], 'aplite') }).scroll.innerHTML;
  const at = aplite.indexOf(head);
  assert.ok(at !== -1, 'aplite\'s page draws the Presets card');
  const apliteCard = aplite.slice(at, aplite.indexOf(' data-sec="', at + head.length));
  assert.ok(/>New preset</.test(apliteCard), 'New preset');
  assert.equal(/>Discover presets</.test(apliteCard), false, 'no Discover presets');
});

test('3.6.0\'s tip: Daily summary, 3 or 5 days and grid lines, set in one place, named as the page shows them, on a '
  + 'Pebble Time 2', () => {
  // The three are the Pebble Time 2's, each a screen's in its editor on the Watchface tab: grid lines
  // since the graph's display is each screen's (docs/adr/0017), so their tip of their own, on the
  // Graphs tab, went into this one before 3.6.0 shipped.
  assert.deepEqual(featureTips.TIPS.filter((x) => x.since === '3.6.0').map((x) => x.id), ['dailySummary']);
  assert.equal(featureTips.allIds().indexOf('gridLines'), -1);
  const tip = featureTips.TIPS.find((x) => x.id === 'dailySummary');
  assert.equal(featureTips.allIds()[1], 'dailySummary', 'right under 3.7.0\'s tip');
  const watchface = schema.tabs.find((tab) => tab.id === 'watchface');
  const screens = require('../../../src/pkjs/layout/domain/screens.js');
  // Worded as 3.6.0's changelog (the owner, 11 Dec): what is new first, then where. Add screen is the
  // Screens card's row (screens-page.js), which opens Add a screen's ready-made screens.
  assert.ok(tip.html.indexOf('On the ' + watchface.label + ' tab, Add screen has many more ready-made screens.') !== -1,
    tip.html);
  assert.ok(tip.html.indexOf('Or tap a screen, then ' + screens.KINDS.daily.name + ', ') !== -1, tip.html);
  // The days graph is the screen's Forecast length since it is each screen's (docs/adr/0016): its
  // dropdown on the forecast graph's row shows the hours, and its picker offers 3 days and 5 days.
  const spanHours = require('../../../src/pkjs/weather/domain/forecast-span-hours.js');
  assert.deepEqual(spanHours.DAYS_OPTIONS.map((o) => o[0]), ['3 days', '5 days'], 'the "3 or 5 days" the tip names');
  // Grid lines: the switch in the sheet the row's Edit opens (custom-layout-schema.js graphSection).
  const sheet = require('../../../src/pkjs/page/layout/custom-layout-schema.js').graphSection;
  const grid = sheet.items.find((it) => it.messageKey === 'screenGraphGridLines');
  assert.ok(tip.html.indexOf('the graph\'s hours for 3 or 5 days, or Edit for ' + grid.label + '.') !== -1, tip.html);
  assert.equal(/Graphs tab|Axis values/.test(tip.html), false, 'no more on the Graphs tab');
  assert.equal(tip.title, '3 and 5 days, Daily summary, grid lines');
  assert.equal(tip.html.split(/\.(?: |$)/).filter(Boolean).length, 3, 'three sentences: ' + tip.html);
  assert.ok(!/[\u2013\u2014]/.test(tip.html), 'no en or em dash');
  assert.deepEqual(tip.open, { section: 'screens' }, 'Show me brings the Screens card into view: Add screen and the screens');
  ['aplite', 'basalt', 'diorite', 'flint', 'chalk'].forEach((p) => assert.equal(tip.when({ platform: p }), false, p));
  assert.equal(tip.when({}), false, 'a watch the page cannot name');
  assert.equal(tip.when(null), false);
  assert.equal(tip.when({ platform: 'emery' }), true);
  assert.equal(tip.since, '3.6.0');
});
