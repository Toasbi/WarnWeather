// test/page/status-bars/app-slots-page.test.js — the app slots' dialogs on the settings page
// (app-slots-schema.js, app-slots-page.js): the Stock slot's, a Plugin value slot with Stocks fixed.
// Its Look and Icon first, then its card (Select by, the read, the places, Show and Decimals as the
// watch writes them), Bold under More options, then Updates; the card that says where to get Stocks
// where the phone lists its plugins without it; the start a slot takes as it holds the app; the
// taps that write the slot's text and values; and the slot in the bars' pictures.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../../../src/pkjs/lib/color.js');
require('../../../src/pkjs/config-ui/lib/show-when.js');
require('../../../src/pkjs/config-ui/lib/engine.js');
require('../../../src/pkjs/page/settings/blocks.js');
require('../../../src/pkjs/page/status-bars/status-slot-icons.js');
const pvPage = require('../../../src/pkjs/page/status-bars/plugin-value-page.js');
const page = require('../../../src/pkjs/page/status-bars/app-slots-page.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const appSlots = require('../../../src/pkjs/status-bars/domain/app-slots.js');
const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
const { sample } = require('../../../src/pkjs/page/status-bars/preview-status-bars.js');
const { reading } = require('../../helpers/plugin-host.js');
const { inOrder } = require('../../helpers/page-rows.js');

const PConf = global.PConf;
const MIN = 60 * 1000;
const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const BASALT = Object.assign(platform.computeEnv({ platform: 'basalt' }), { plugins: true });
const STOCKS = appSlots.STOCKS;
const PHONE = '00000000-0000-0000-0001-000000000001';
/** The Watch bar's middle slot, whose 19 characters hold a ticker and its change. */
const SLOT = 'statusTopMid';
const KEYS = catalog.pluginValueKeys(SLOT);
const ITEM = STOCKS + '/finance/stock';
/** What the phone lists: Stocks, and the Phone plugin. */
const LISTED = [{ uuid: STOCKS, name: 'Stocks', items: [{ category: 'finance', item: 'stock', multiple: true,
  properties: ['ticker', 'name', 'price', 'day_change', 'day_change_percent'] }] },
{ uuid: PHONE, name: 'Phone', items: [{ category: 'phone', item: 'phone_state', multiple: false,
  properties: ['battery_level'] }] }];
/** The stocks the page's read of Stocks brings: each one's ticker, name, price and day change. */
const QUOTES = [['AAPL', 'Apple Inc.', '$189.84', '+1.23%'], ['MSFT', 'Microsoft', '$402.10', '-2.87%'],
  ['GOOGL', 'Alphabet', '$171.05', '+0.42%']];
/** The phone side's answer to the page's read of Stocks (plugin-value-page-read.js answerOf). */
const QUOTES_READ = { at: NOW, instances: QUOTES.map(([ticker, name, price, change]) => ({ id: ticker, name,
  values: { ticker: reading({ short: ticker }), name: reading({ short: name }), price: reading({ short: price }),
    day_change_percent: reading({ short: change }) } })) };

/**
 * The phone's userData for one test, the way the page reads it (INJECTED_USERDATA).
 * @param {Object} t The test context. @param {Object} data userData.
 * @returns {void}
 */
function userData(t, data) {
  global.INJECTED_USERDATA = data;
  t.after(() => { delete global.INJECTED_USERDATA; });
}

/**
 * The page's line to the phone side, for one test: a ping is answered, and each pluginRead with
 * what answer gives for it.
 * @param {Object} t The test context. @param {function(Object): Object} answer The answer.
 * @returns {Object[]} The pluginRead messages the page sends.
 */
function phoneLine(t, answer) {
  const asked = [];
  global.window = { Pebble: { sendMessage: (target, message) => {
    if (message.type === 'ping') { return Promise.resolve({}); }
    asked.push(message);
    return Promise.resolve(answer(message));
  } } };
  t.after(() => { delete global.window; });
  return asked;
}

/** @returns {Promise<void>} Once the line's answers so far are in. */
const answered = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Settings with the Stock slot in SLOT, hydrated and settled as the page holds them at a render.
 * @param {Object} [over] Settings over the slot's.
 * @returns {Object} The settings.
 */
function stockSettings(over) {
  const S = PConf.engine.hydrate(schema, Object.assign({ [SLOT]: 'stock' }, over), BASALT);
  page.settle({ S });
  return S;
}

/**
 * The Stock slot's dialog as the engine draws it open over these settings.
 * @param {Object} S Settings. @param {string} [slotKey] The slot (SLOT).
 * @returns {string} The dialog's HTML.
 */
function dialogHtml(S, slotKey = SLOT) {
  return PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: catalog.editSheet('stock', slotKey), selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: BASALT }) });
}

/** @param {Object} S Settings. @returns {string} SLOT's values, as stored. */
const stored = (S) => S[KEYS.values];

test('a slot that holds Stock takes its start as the page draws: the ticker and today\'s change of the 1st stock', () => {
  const S = stockSettings();
  assert.equal(S[KEYS.text], '{1} {2}');
  assert.equal(stored(S), STOCKS + '!finance/stock/ticker!1~' + STOCKS + '!finance/stock/day_change_percent!1!!1');
  assert.deepEqual([S[KEYS.look], S[KEYS.icon]], ['text', 'switch'], 'the text alone, as the canvas starts it');
  assert.equal(S[SLOT + page.UPDATES_PART], '15', 'its Updates row: every 15 minutes');
  S[KEYS.text] = '{2}';
  S[KEYS.values] = STOCKS + '!finance/stock/price!2';
  S[KEYS.look] = 'both';
  page.settle({ S });
  assert.deepEqual([S[KEYS.text], stored(S), S[KEYS.look]], ['{2}', STOCKS + '!finance/stock/price!2', 'both'],
    'values all of Stocks: kept, with the text and the Look');
  const pv = PConf.engine.hydrate(schema, { [SLOT]: 'pluginValue', [KEYS.values]: PHONE + '!phone/phone_state/battery_level!1' },
    BASALT);
  page.settle({ S: pv });
  assert.equal(pv[KEYS.values], PHONE + '!phone/phone_state/battery_level!1', 'a Plugin value slot as it is');
  const moved = stockSettings({ [KEYS.values]: PHONE + '!phone/phone_state/battery_level!1', [KEYS.look]: 'icon' });
  assert.deepEqual([moved[KEYS.text], moved[KEYS.look]], ['{1} {2}', 'text'],
    'another plugin\'s values left in the slot: the start in their place');
});

test('the Stock slot\'s dialog while Stocks is read: the stocks and each choice wait for it', (t) => {
  userData(t, { plugins: LISTED });
  const asked = phoneLine(t, () => QUOTES_READ);
  const html = dialogHtml(stockSettings());
  inOrder(html, ['data-k="' + KEYS.look + '"', '>Text<', '<span class="ttl">Stock</span>',
    'data-action="appSlotPickBy" data-action-arg="' + SLOT + '/list">List position', 'Reading Stocks on your phone…',
    '<div class="lbl">Show</div>', 'Each choice as your watch shows it, once Stocks is read.',
    'aria-pressed="true">Ticker and today&#39;s change<', '>Ticker and share price<', '>Share price<', '>Today&#39;s change<',
    'Your phone reads Stocks, usually within a few seconds. If it asks you to allow Stocks, answer there.']);
  assert.equal(html.indexOf('role="radio"'), -1, 'no places while it reads');
  assert.equal(html.indexOf('<div class="lbl">Decimals</div>'), -1, 'no Decimals: no number to write');
  assert.equal(html.indexOf('data-select="' + KEYS.icon + '"'), -1, 'no Icon row in the Text look');
  assert.deepEqual(asked, [], 'the read waits for the line\'s ping');
});

test('the Stock slot\'s dialog once Stocks is read: the places and each choice as the watch writes them', async (t) => {
  t.mock.method(Date, 'now', () => NOW);
  userData(t, { plugins: LISTED });
  const asked = phoneLine(t, () => QUOTES_READ);
  const S = stockSettings();
  dialogHtml(S);
  await answered();
  assert.deepEqual(asked, [{ type: 'pluginRead', plugin: STOCKS, category: 'finance', item: 'stock' }],
    'Stocks\' item read once, as the card first drew');
  const html = dialogHtml(S);
  inOrder(html, ['data-k="' + KEYS.look + '"', '<span class="ttl">Stock</span>',
    'class="on" data-action="appSlotPickBy" data-action-arg="' + SLOT + '/list">List position',
    '3 stocks, read on your phone just now', 'data-action="appSlotRead" data-action-arg="' + SLOT + '">Refresh',
    '<span class="vpl">1st<span class="vnow">now Apple Inc.</span></span><span class="vpv">AAPL +1.2%</span>',
    '<span class="vpl">2nd<span class="vnow">now Microsoft</span></span><span class="vpv">MSFT -2.9%</span>',
    '<span class="vpl">3rd<span class="vnow">now Alphabet</span></span><span class="vpv">GOOGL +0.4%</span>',
    '<div class="lbl">Show</div><div class="hint">Each choice as your watch shows it.</div>',
    'data-action-arg="' + SLOT + '/change" aria-pressed="true">AAPL +1.2%<',
    'data-action-arg="' + SLOT + '/price" aria-pressed="false">AAPL $190<', 'aria-pressed="false">$190<',
    'aria-pressed="false">+1.2%<',
    '<div class="lbl">Decimals</div><div class="hint">Digits after the point. Stocks sends today&#39;s change as +1.23%.',
    'data-action-arg="' + SLOT + '/0" aria-pressed="false">+1%<', 'aria-pressed="true">+1.2%<',
    'aria-pressed="false">+1.23%<',
    '1st shows whichever stock is first in your list in Stocks. To keep one stock wherever it moves in the list, '
      + 'select Exact item.',
    'More options', 'data-select="' + SLOT + 'AppSlotUpdates"', 'Every 15 minutes',
    'How often WarnWeather reads Stocks on your phone. A price shows as of the last read.']);
  assert.ok(html.indexOf('aria-checked="true" data-action="appSlotPlace" data-action-arg="' + SLOT + '/p1"') !== -1,
    'the 1st, where the slot is');
  assert.equal(html.indexOf('data-k="threshPluginValueBoldMode"'), -1, 'Bold waits under More options');
  dialogHtml(S);
  await answered();
  assert.equal(asked.length, 1, 'a draw after the read asks nothing more');
});

test('the Stock slot\'s dialog without Stocks on the phone: where to get it, and nothing else', (t) => {
  userData(t, { plugins: LISTED.slice(1) });
  const asked = phoneLine(t, () => QUOTES_READ);
  const html = dialogHtml(stockSettings());
  assert.ok(html.indexOf('Stocks isn&#39;t on your phone. To show share prices here, install Stocks from the appstore '
    + 'in the Pebble app, then open these settings again.') !== -1, html);
  ['data-k="' + KEYS.look + '"', 'More options', 'AppSlotUpdates', '<div class="lbl">Show</div>', 'Select by']
    .forEach((part) => assert.equal(html.indexOf(part), -1, part + ': gone'));
  assert.equal(page.missingWhen(stockSettings(), BASALT, { slotKey: SLOT }), true);
  assert.deepEqual(asked, [], 'nothing read');
  global.INJECTED_USERDATA = {};
  assert.equal(page.missingWhen(stockSettings(), BASALT, { slotKey: SLOT }), false,
    'while the phone has listed no plugins, the card as it is');
});

test('Show, the places, Select by and Decimals write the slot\'s text and values', async (t) => {
  t.mock.method(Date, 'now', () => NOW);
  userData(t, { plugins: LISTED });
  phoneLine(t, () => QUOTES_READ);
  const S = stockSettings();
  const T = STOCKS + '!finance/stock/';
  dialogHtml(S);
  await answered();
  assert.equal(page.showPicked(SLOT + '/price', S), true);
  assert.deepEqual([S[KEYS.text], stored(S)], ['{1} {2}', T + 'ticker!1~' + T + 'price!1!!0'], 'the share price whole');
  assert.equal(page.placePicked(SLOT + '/p2', S), true);
  assert.equal(stored(S), T + 'ticker!2~' + T + 'price!2!!0', 'every value of the slot at the 2nd stock');
  assert.equal(page.pickByPicked(SLOT + '/item', S), true);
  assert.equal(stored(S), T + 'ticker!=MSFT=Microsoft~' + T + 'price!=MSFT=Microsoft!!0',
    'Exact item: the stock at its place, by its id and name');
  inOrder(dialogHtml(S), ['class="on" data-action="appSlotPickBy" data-action-arg="' + SLOT + '/item">Exact item',
    '<span class="vpl">Apple Inc.</span>', '<span class="vpl">Microsoft</span><span class="vpv">MSFT $402</span>',
    'The slot shows Microsoft wherever it moves in your list in Stocks.']);
  assert.equal(page.placePicked(SLOT + '/iGOOGL', S), true);
  assert.equal(stored(S), T + 'ticker!=GOOGL=Alphabet~' + T + 'price!=GOOGL=Alphabet!!0');
  assert.equal(page.pickByPicked(SLOT + '/list', S), true);
  assert.equal(stored(S), T + 'ticker!3~' + T + 'price!3!!0', 'List position: where the stock is now');
  assert.equal(page.showPicked(SLOT + '/changeAlone', S), true);
  assert.deepEqual([S[KEYS.text], stored(S)], ['{1}', T + 'day_change_percent!3!!1'], 'at its place, one digit');
  assert.equal(page.decimalsPicked(SLOT + '/2', S), true);
  assert.equal(stored(S), T + 'day_change_percent!3!!2');
  assert.equal(page.showPicked(SLOT + '/change', S), true);
  assert.equal(stored(S), T + 'ticker!3~' + T + 'day_change_percent!3!!2', 'the digits picked kept');
  [['showPicked', SLOT + '/nope'], ['decimalsPicked', SLOT + '/5'], ['placePicked', SLOT + '/p17'],
    ['placePicked', SLOT + '/iNOPE'], ['pickByPicked', SLOT + '/list'], ['showPicked', 'statusNope/price']]
    .forEach(([act, arg]) => assert.equal(page[act](arg, S), false, act + ' ' + arg));
  assert.equal(page.readAgain(SLOT, S), true, 'Refresh reads Stocks again');
  const other = PConf.engine.hydrate(schema, { [SLOT]: 'pluginValue' }, BASALT);
  assert.equal(page.showPicked(SLOT + '/price', other), false, 'a slot that holds no app');
});

test('Updates: the Stocks plugin\'s choice, one for every slot, every 15 minutes where none is set', () => {
  const S = stockSettings();
  const args = { slotKey: SLOT };
  assert.equal(page.updatesHint(S, BASALT, args),
    'How often WarnWeather reads Stocks on your phone. A price shows as of the last read.');
  page.updatesPicked(S, '15', '60', BASALT, SLOT + page.UPDATES_PART, args);
  assert.equal(S[pluginSlots.EVERY_KEY], STOCKS + '=60');
  page.settle({ S });
  assert.equal(S[SLOT + page.UPDATES_PART], '60');
  page.updatesPicked(S, '60', '15', BASALT, SLOT + page.UPDATES_PART, args);
  assert.equal(S[pluginSlots.EVERY_KEY], '', 'its default kept as none');
  page.updatesPicked(S, '15', 'often', BASALT, SLOT + page.UPDATES_PART, args);
  assert.equal(S[pluginSlots.EVERY_KEY], '', 'nor a choice it does not know');
  // A Plugin value slot that reads Stocks shows the same setting, its default the app's.
  const pv = PConf.engine.hydrate(schema, { statusTopLeft: 'pluginValue',
    statusTopLeftPluginValueValues: STOCKS + '!finance/stock/price!1' }, BASALT);
  pvPage.syncUpdates({ S: pv });
  assert.equal(pv.statusTopLeftPluginValueUpdates1, '15');
  pvPage.updatesPicked(pv, '15', '15', BASALT, 'statusTopLeftPluginValueUpdates1', { slotKey: 'statusTopLeft', n: 1 });
  assert.equal(pv[pluginSlots.EVERY_KEY], '', 'and kept as none there too');
});

test('the Bold the app slots share with the Plugin value names them all', () => {
  assert.deepEqual(pvPage.BOLD_HINTS, { off: 'Applies to every slot that shows Plugin value or Stock.',
    always: 'Every slot that shows Plugin value or Stock shows its text in bold.' });
  assert.deepEqual(catalog.boldSharers('pluginValue'), ['stock']);
});

test('the Edit button opens each slot\'s own Stock dialog, and waits while the page asks for the plugins', async (t) => {
  const resolve = PConf.sheetResolvers.get('statusSlotEditSheet');
  catalog.everySlotKey().forEach((slotKey) => {
    assert.equal(resolve({ [slotKey]: 'stock' }, { thresholds: true }, { messageKey: slotKey }),
      'threshStock:' + slotKey, slotKey);
  });
  userData(t, {});
  phoneLine(t, () => ({ plugins: LISTED }));
  const S = stockSettings();
  PConf.hooks.runRender({ S, env: BASALT });
  const badge = PConf.badgeResolvers.get('thresholdPenState');
  assert.deepEqual(badge(S, { thresholds: true }, { messageKey: SLOT }), { waits: 'Edit, loading your plugins' });
  await answered();
  assert.equal(badge(S, { thresholds: true }, { messageKey: SLOT }).label, 'Edit', 'it opens once they are in');
});

test('the bars\' pictures print the Stock slot as the watch does: its values read last, else --', (t) => {
  t.mock.method(Date, 'now', () => NOW);
  const kept = (property, short) => ({ [ITEM + '/' + property]: { source: ITEM + '/' + property,
    reading: reading({ short }), at: NOW - 5 * MIN, validUntil: null } });
  userData(t, { plugins: LISTED, pluginValues: Object.assign(kept('ticker', 'AAPL'), kept('day_change_percent', '+1.23%')) });
  const S = stockSettings();
  const edge = (state, cap) => sample('stock', state, { cap, env: BASALT, slotKey: SLOT });
  assert.equal(edge(S, catalog.CAPS.MID_TEXT_MAX), 'AAPL +1.2%');
  assert.equal(edge(PConf.engine.hydrate(schema, { [SLOT]: 'stock' }, BASALT), catalog.CAPS.MID_TEXT_MAX), 'AAPL +1.2%',
    'its start before the page wrote it');
  global.INJECTED_USERDATA = {};
  assert.equal(edge(S, catalog.CAPS.MID_TEXT_MAX), '--', 'none read: what the watch shows without one');
});
