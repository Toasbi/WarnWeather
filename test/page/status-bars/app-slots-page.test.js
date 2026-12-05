// test/page/status-bars/app-slots-page.test.js — the app slots' dialogs on the settings page
// (app-slots-schema.js, app-slots-page.js): the Stock slot's, a Plugin value slot with Stocks fixed.
// Its Look and Icon first, then its card (Select by, the read, the places, Show and Decimals as the
// watch writes them), then Updates; the card that says where to get Stocks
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
    'data-select="' + SLOT + 'AppSlotUpdates"', 'Every 15 minutes',
    'How often WarnWeather reads Stocks on your phone. A price shows as of the last read.']);
  assert.ok(html.indexOf('aria-checked="true" data-action="appSlotPlace" data-action-arg="' + SLOT + '/p1"') !== -1,
    'the 1st, where the slot is');
  assert.equal(html.indexOf('More options'), -1, 'nothing to fold: Bold is one setting, Bold all values');
  assert.equal(html.indexOf('data-k="threshPluginValueBoldMode"'), -1, 'no Bold row');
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

// --- the Next event slot (next-event.js): the Calendar, built into the Pebble app ------------------

const CALENDAR = require('../../../src/pkjs/status-bars/domain/next-event.js').CALENDAR;
/** Midday on the phone's calendar: the Next event's times are the phone's. */
const NOON = new Date(2026, 11, 5, 12, 0).getTime();
/**
 * One of the Calendar's events as the page's read brings it (plugin-value-page-read.js answerOf).
 * @param {string} name Its name. @param {number} start When it starts. @param {number} end When it ends.
 * @param {string} calendar Its calendar's name.
 * @returns {Object} The instance.
 */
const calendarEvent = (name, start, end, calendar) => ({ id: name, name: '', values: { name: reading({ short: name }),
  starts_at: reading({ short: 'x', time: start }), ends_at: reading({ short: 'y', time: end }),
  all_day: reading({ state: false }), calendar: reading({ short: calendar }) } });
/** The page's read of the Calendar: the dentist in 30 minutes, a review tomorrow. */
const EVENTS_READ = { at: NOON, instances: [calendarEvent('Dentist', NOON + 30 * MIN, NOON + 90 * MIN, 'Home'),
  calendarEvent('Review', NOON + 26 * 60 * MIN, NOON + 27 * 60 * MIN, 'Work')] };

/**
 * Settings with the Next event slot in SLOT, hydrated and settled as the page holds them.
 * @param {Object} [over] Settings over the slot's.
 * @returns {Object} The settings.
 */
function eventSettings(over) {
  const S = PConf.engine.hydrate(schema, Object.assign({ [SLOT]: 'nextEvent' }, over), BASALT);
  page.settle({ S });
  return S;
}

/**
 * The Next event slot's dialog as the engine draws it open.
 * @param {Object} S Settings. @param {string} [slotKey] The slot.
 * @returns {string} The dialog's HTML.
 */
function eventDialog(S, slotKey = SLOT) {
  return PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: catalog.editSheet('nextEvent', slotKey), selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: BASALT }) });
}

test('the Next event slot\'s dialog: each choice with the coming event, then Time window, While it\'s on, Calendars and All-day events', async (t) => {
  t.mock.method(Date, 'now', () => NOON);
  userData(t, { plugins: LISTED });
  const asked = phoneLine(t, () => EVENTS_READ);
  const S = eventSettings();
  assert.deepEqual([S[KEYS.text], S[KEYS.look], S[KEYS.icon]], ['{1} {2}', 'both', 'calendar'],
    'its start: the name and the time until it starts, with the Calendar icon');
  assert.equal(page.missingWhen(S, BASALT, { slotKey: SLOT }), false,
    'the Calendar is built into the Pebble app: never missing, though the phone does not list it');
  inOrder(eventDialog(S), ['<div class="lbl">Show</div>', 'Each choice as your watch shows it, once Calendar is read.',
    '>Name and time left<', 'Your phone reads Calendar, usually within a few seconds.']);
  await answered();
  assert.deepEqual(asked, [{ type: 'pluginRead', plugin: CALENDAR, category: 'calendar', item: 'event' }],
    'the Calendar\'s events read as the card first drew');
  const html = eventDialog(S);
  inOrder(html, ['data-k="' + KEYS.look + '" data-v="both">Icon + text<', 'data-select="' + KEYS.icon + '"',
    '<span>Calendar</span>', '<span class="ttl">Next event</span>',
    '<div class="lbl">Show</div><div class="hint">Each choice as your watch shows it. A long name is cut, so the time '
      + 'stays whole as it counts down.</div>',
    'aria-pressed="true">Dentist 30&#39;<', 'aria-pressed="false">Dentist 12:30<', 'aria-pressed="false">30&#39;<',
    'aria-pressed="false">Dentist<',
    '<div class="lbl">Time window</div>', '<span>Today</span>',
    'Events that start later than this don\'t show, and the slot stays empty until one does.',
    '<div class="lbl">While it&#39;s on</div>', '<span>Time left</span>',
    'Time left shows <b>Dentist 12\' left</b>. Next event skips to the one after it.',
    '<div class="lbl">Calendars</div>', 'To show only one calendar\'s events, select it.', '<span>All</span>',
    '<div class="lbl">All-day events</div>', 'class="on" data-k="' + SLOT + 'NextEventAllDay" data-v="skip">Skip<',
    'data-v="show">Show<', 'Select Show to fill the slot with an all-day event\'s name on its day']);
  assert.equal(html.indexOf('More options'), -1, 'nothing to fold: Bold is one setting, Bold all values');
  assert.equal(html.indexOf('AppSlotUpdates'), -1, 'no Updates: the Pebble app pushes its events');
  assert.equal(html.indexOf('appSlotPickBy'), -1, 'no Select by: the event is the slot\'s pick');
  assert.equal(html.indexOf('data-action="appSlotRead"'), -1, 'no read line while the read went well');
  assert.equal(html.indexOf('Review'), -1, 'the chips show the coming event');
});

test('a Next event slot moved from a Plugin value slot keeps the mark of its own words through a save, until its dialog '
  + 'writes others', () => {
  const S = eventSettings({ [KEYS.text]: '{1}', [KEYS.values]: CALENDAR + '!calendar/event/name!1', [KEYS.own]: true });
  const saved = (state) => PConf.engine.serialize(schema, state, BASALT);
  assert.equal(saved(S)[KEYS.own], true, 'a save keeps it');
  assert.deepEqual([appSlots.slotOf(S, SLOT).own, appSlots.choiceOf(appSlots.APPS.nextEvent, appSlots.slotOf(S, SLOT))
    .show], [true, 'name'], 'its words read as the Name choice');
  assert.equal(page.showPicked(SLOT + '/name', S), true);
  assert.equal(KEYS.own in saved(S), false, 'Name picked: the dialog\'s words now');
  assert.equal(appSlots.slotOf(S, SLOT).own, undefined);
  const elsewhere = eventSettings({ [KEYS.values]: STOCKS + '!finance/stock/price!1', [KEYS.own]: true });
  assert.deepEqual([elsewhere[KEYS.text], KEYS.own in saved(elsewhere)], ['{1} {2}', false],
    'values of another app: the slot takes the Next event\'s start, which is no slot\'s own words');
  assert.equal(KEYS.own in saved(eventSettings()), false, 'a slot that never moved has none');
});

test('the Next event\'s rows: one setting for every Next event slot, which each slot\'s rows show', () => {
  const S = eventSettings({ statusTopLeft: 'nextEvent' });
  const row = (part) => ({ slotKey: SLOT, part });
  assert.deepEqual([S[SLOT + 'NextEventWindow'], S[SLOT + 'NextEventWhileOn'], S[SLOT + 'NextEventCalendars'],
    S[SLOT + 'NextEventAllDay']], ['today', 'left', '', 'skip'], 'where none is set: Today, Time left, All, Skip');
  page.eventPicked(S, 'today', '60', BASALT, SLOT + 'NextEventWindow', row('window'));
  page.eventPicked(S, 'skip', 'show', BASALT, SLOT + 'NextEventAllDay', row('allDay'));
  page.eventPicked(S, '', 'Work', BASALT, SLOT + 'NextEventCalendars', row('calendars'));
  page.eventPicked(S, 'left', 'next', BASALT, SLOT + 'NextEventWhileOn', row('whileOn'));
  assert.deepEqual([S.nextEventWindow, S.nextEventAllDay, S.nextEventCalendars, S.nextEventWhileOn],
    ['60', 'show', 'Work', 'next']);
  page.eventPicked(S, 'x', 'y', BASALT, SLOT + 'Nope', row('nope'));
  assert.equal(S.nope, undefined, 'a row it does not know sets nothing');
  page.settle({ S });
  assert.deepEqual([S.statusTopLeftNextEventWindow, S.statusTopLeftNextEventAllDay, S.statusTopLeftNextEventCalendars,
    S.statusTopLeftNextEventWhileOn], ['60', 'show', 'Work', 'next'], 'the other slot\'s rows show it too');
  const blob = PConf.engine.serialize(schema, S, BASALT);
  assert.deepEqual([blob.nextEventWindow, blob.nextEventAllDay, blob.nextEventCalendars, blob.nextEventWhileOn],
    ['60', 'show', 'Work', 'next'], 'the settings keep it');
  assert.equal(Object.keys(blob).filter((key) => /NextEvent/.test(key)).length, 0, 'no slot keeps a row of its own');
  assert.equal('nextEventWindow' in PConf.engine.serialize(schema, eventSettings(), BASALT), false,
    'none stored at its start');
  assert.deepEqual(page.eventOptions(S, BASALT, row('window')).map((o) => o[0]), ['30 minutes', '1 hour', '2 hours',
    '3 hours', '6 hours', '12 hours', 'Today', '24 hours', '2 days', '1 week', 'Any time']);
  assert.deepEqual(page.eventOptions(S, BASALT, row('window')).map((o) => o[1]), require(
    '../../../src/pkjs/status-bars/domain/next-event.js').WINDOWS, 'each a choice the slot reads');
  assert.deepEqual(page.eventOptions(S, BASALT, row('whileOn')), [['Time left', 'left'], ['End time', 'end'],
    ['Next event', 'next']]);
  assert.deepEqual(page.eventOptions(S, BASALT, row('allDay')), [['Skip', 'skip'], ['Show', 'show']]);
  assert.deepEqual(page.eventOptions(S, BASALT, row('nope')), []);
  assert.equal(page.eventHint(S, BASALT, row('nope')), null);
});

test('Calendars lists All, then the calendars the events come from, and the one picked where they don\'t name it', async (t) => {
  t.mock.method(Date, 'now', () => NOON);
  userData(t, {});
  phoneLine(t, () => EVENTS_READ);
  const S = eventSettings();
  const calendars = () => page.eventOptions(S, BASALT, { slotKey: SLOT, part: 'calendars' });
  assert.deepEqual(calendars(), [['All', '']], 'before the read');
  eventDialog(S);
  await answered();
  assert.deepEqual(calendars(), [['All', ''], ['Home', 'Home'], ['Work', 'Work']]);
  S.nextEventCalendars = 'Gym';
  assert.deepEqual(calendars(), [['All', ''], ['Home', 'Home'], ['Work', 'Work'], ['Gym', 'Gym']]);
  page.settle({ S });
  assert.ok(eventDialog(S).indexOf('aria-label="Show"') !== -1);
  assert.equal(page.eventOptions(S, BASALT, { slotKey: SLOT, part: 'calendars' }).length, 4);
});

test('the page reads the Calendar\'s first 30 events, as the slot does: a calendar whose event comes after 20 others shows', async (t) => {
  t.mock.method(Date, 'now', () => NOON);
  userData(t, {});
  const shifts = Array.from({ length: 20 }, (_, i) => calendarEvent('Shift ' + i, NOON + (i + 1) * 10 * MIN,
    NOON + (i + 2) * 10 * MIN, 'Work'));
  const asked = phoneLine(t, () => ({ at: NOON, instances: shifts.concat([calendarEvent('Gym', NOON + 5 * 60 * MIN,
    NOON + 6 * 60 * MIN, 'Home')]) }));
  const S = eventSettings({ nextEventCalendars: 'Home' });
  eventDialog(S);
  await answered();
  assert.equal(asked.length, 1);
  assert.deepEqual(page.eventOptions(S, BASALT, { slotKey: SLOT, part: 'calendars' }),
    [['All', ''], ['Work', 'Work'], ['Home', 'Home']], 'Home\'s event, the 21st, names it');
  assert.ok(eventDialog(S).indexOf('Gym') !== -1, 'the chips show Home\'s next event');
  const value = require('../../../src/pkjs/status-bars/domain/plugin-values.js').sourceOf({ plugin: CALENDAR,
    id: 'calendar/event/name' });
  assert.equal(pvPage.entriesOf(value).length, 16, 'a Plugin value slot of the same item: its 16 places still');
});

test('the Next event\'s card when the Calendar can\'t be read, and when no event is coming up', async (t) => {
  t.mock.method(Date, 'now', () => NOON);
  userData(t, { plugins: LISTED });
  let answer = { error: 'PERMISSION_DENIED' };
  phoneLine(t, () => answer);
  const S = eventSettings();
  eventDialog(S);
  await answered();
  inOrder(eventDialog(S), ['<span class="ttl">Next event</span>',
    'WarnWeather doesn&#39;t have permission to read Calendar. If your phone asks for permission, allow it, and then '
      + 'tap Refresh.', 'data-action="appSlotRead" data-action-arg="' + SLOT + '">Refresh',
    'Each choice as your watch shows it, once Calendar is read.', '>Name and time left<']);
  answer = { at: NOON, instances: [] };
  assert.equal(page.readAgain(SLOT, S), true, 'Refresh reads the Calendar again');
  await answered();
  const html = eventDialog(S);
  inOrder(html, ['<div class="lbl">Show</div>', 'Each choice as your watch shows it, once an event is coming up.',
    '>Name and time left<', '>Name and start time<', '>Time left<', '>Name<']);
  assert.equal(html.indexOf('data-action="appSlotRead"'), -1);
});

test('the bars\' pictures print the Next event slot as the watch does, from the events the phone read last', (t) => {
  t.mock.method(Date, 'now', () => NOON);
  const LIST = CALENDAR + '*/calendar/event/name';
  const kept = { [LIST]: { source: LIST, reading: Object.assign(reading({}), { list: EVENTS_READ.instances.map((one) =>
    ({ id: one.id, values: one.values })) }), at: NOON - 5 * MIN, validUntil: null } };
  userData(t, { pluginValues: kept });
  const edge = (state) => sample('nextEvent', state, { cap: catalog.CAPS.MID_TEXT_MAX, env: BASALT, slotKey: SLOT });
  assert.equal(edge(eventSettings()), 'Dentist 30\'');
  assert.equal(edge(eventSettings({ nextEventWindow: '30' })), 'Dentist 30\'', 'in its 30 minutes');
  assert.equal(edge(eventSettings({ nextEventCalendars: 'Work' })), '', 'Today: tomorrow\'s review is not in it');
  assert.equal(edge(eventSettings({ nextEventCalendars: 'Work', nextEventWindow: '1440' })), '',
    '26 hours off: not in 24 hours');
  assert.equal(edge(eventSettings({ nextEventCalendars: 'Work', nextEventWindow: '2880' })), 'Review 1d', 'in 2 days');
  global.INJECTED_USERDATA = {};
  assert.equal(edge(eventSettings()), '--', 'none read: what the watch shows without one');
});

// --- the Tide slot (tide.js): Next, then Show ----------------------------------------------------

const TIDE = require('../../../src/pkjs/status-bars/domain/tide.js').TIDE;
/** Half past two on the phone's calendar: high water at 16:42, low water at 22:50. */
const HALF_TWO = new Date(2026, 11, 5, 14, 30).getTime();
/** What the phone lists: Tide, one spot at a time. */
const WITH_TIDE = LISTED.concat([{ uuid: TIDE, name: 'Tide', items: [{ category: 'tide', item: 'spot', multiple: false,
  properties: ['name', 'level', 'state', 'next_high', 'next_low'] }] }]);
/** The page's read of Tide. */
const TIDES_READ = { at: HALF_TWO, instances: [{ id: '0', name: 'Brighton', values: { name: reading({ short: 'Brighton' }),
  next_high: reading({ short: '16:42', time: HALF_TWO + 132 * MIN }),
  next_low: reading({ short: '22:50', time: HALF_TWO + 500 * MIN }) } }] };

/**
 * Settings with the Tide slot in SLOT, hydrated and settled as the page holds them.
 * @param {Object} [over] Settings over the slot's.
 * @returns {Object} The settings.
 */
function tideSettings(over) {
  const S = PConf.engine.hydrate(schema, Object.assign({ [SLOT]: 'tide' }, over), BASALT);
  page.settle({ S });
  return S;
}

/** @param {Object} S Settings. @returns {string} The Tide slot's dialog as the engine draws it open. */
function tideDialog(S) {
  return PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: catalog.editSheet('tide', SLOT), selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: BASALT }) });
}

test('the Tide slot\'s dialog: Look and Icon, then Next and Show in its card, its line under them, and no Updates', async (t) => {
  t.mock.method(Date, 'now', () => HALF_TWO);
  userData(t, { plugins: WITH_TIDE });
  const asked = phoneLine(t, () => TIDES_READ);
  const S = tideSettings();
  assert.deepEqual([S[KEYS.text], S[KEYS.look], S[KEYS.icon], S[SLOT + page.LEAD_PART]],
    ['High {1} Low {2}', 'both', 'tide', 'either'], 'its start: the next of either tide, with the Tide icon');
  inOrder(tideDialog(S), ['<div class="lbl">Show</div>', 'Each choice as your watch shows it, once Tide is read.',
    '>Tide and time left<', '>Tide and time<', '>Time left<', '>Time<', 'Your phone reads Tide']);
  await answered();
  assert.deepEqual(asked, [{ type: 'pluginRead', plugin: TIDE, category: 'tide', item: 'spot' }]);
  const html = tideDialog(S);
  inOrder(html, ['data-k="' + KEYS.look + '" data-v="both">Icon + text<', '<span>Tide</span>', '<span class="ttl">Tide</span>',
    '<div class="lbl">Next</div>', 'aria-label="Next: High or low tide"', '<div class="lbl">Show</div>',
    'aria-pressed="true">High 2h12&#39;<', 'aria-pressed="false">High 16:42<', 'aria-pressed="false">2h12&#39;<',
    'aria-pressed="false">16:42<',
    '<div class="static hinted">Time until counts down on your watch each minute: <b>2h12\'</b>, <b>25\'</b>, '
      + '<b>now</b>, then the next tide. Tide works its times out from your spot and the date, so they\'re estimates.']);
  assert.equal(html.indexOf('More options'), -1, 'nothing to fold: Bold is one setting, Bold all values');
  assert.equal(html.indexOf('AppSlotUpdates'), -1, 'no Updates card');
  assert.equal(html.indexOf('appSlotPickBy'), -1, 'no Select by: Tide has one spot');
  assert.deepEqual(page.leadOptions(S, BASALT, { slotKey: SLOT }), [['High or low tide', 'either'], ['High tide', 'high'],
    ['Low tide', 'low']]);
  assert.equal(page.leadHint(S, BASALT, { slotKey: SLOT }), null, 'no hint: its choices say it');
});

test('Next writes the slot\'s values, keeping how it shows them; Show then offers that tide\'s choices', async (t) => {
  t.mock.method(Date, 'now', () => HALF_TWO);
  userData(t, { plugins: WITH_TIDE });
  phoneLine(t, () => TIDES_READ);
  const S = tideSettings();
  const T = TIDE + '!tide/spot/';
  tideDialog(S);
  await answered();
  assert.equal(page.showPicked(SLOT + '/wordTime', S), true);
  page.leadPicked(S, 'either', 'low', BASALT, SLOT + page.LEAD_PART, { slotKey: SLOT });
  assert.deepEqual([S[KEYS.text], stored(S)], ['Low {1}', T + 'next_low!1!hm'], 'the low water, with its time');
  page.settle({ S });
  assert.equal(S[SLOT + page.LEAD_PART], 'low');
  inOrder(tideDialog(S), ['aria-label="Next: Low tide"', 'data-action-arg="' + SLOT + '/lowWordLeft" aria-pressed="false">'
    + 'Low 8h20&#39;<', 'data-action-arg="' + SLOT + '/lowWordTime" aria-pressed="true">Low 22:50<',
  'aria-pressed="false">8h20&#39;<', 'aria-pressed="false">22:50<']);
  page.leadPicked(S, 'low', 'high', BASALT, SLOT + page.LEAD_PART, { slotKey: SLOT });
  assert.deepEqual([S[KEYS.text], stored(S)], ['High {1}', T + 'next_high!1!hm']);
  page.leadPicked(S, 'high', 'nope', BASALT, SLOT + page.LEAD_PART, { slotKey: SLOT });
  assert.equal(stored(S), T + 'next_high!1!hm', 'a Next it does not have: nothing written');
  const stock = stockSettings();
  page.leadPicked(stock, '', 'low', BASALT, SLOT + page.LEAD_PART, { slotKey: SLOT });
  assert.equal(stock[KEYS.text], '{1} {2}', 'an app without Next: nothing written');
  assert.deepEqual(page.leadOptions(stock, BASALT, { slotKey: SLOT }), []);
});

test('the Tide slot\'s dialog without Tide on the phone: where to get it', (t) => {
  userData(t, { plugins: LISTED });
  phoneLine(t, () => TIDES_READ);
  const html = tideDialog(tideSettings());
  assert.ok(html.indexOf('Tide isn&#39;t on your phone. To show the next tide here, install Tide from the appstore in '
    + 'the Pebble app, then open these settings again.') !== -1);
  ['<div class="lbl">Next</div>', '<div class="lbl">Show</div>', 'More options']
    .forEach((part) => assert.equal(html.indexOf(part), -1, part + ': gone'));
});

// --- the Weather station slot (station.js): Reading, then Show and Decimals -----------------------

const NETATMO = require('../../../src/pkjs/status-bars/domain/station.js').NETATMO;
/** What the phone lists: Netatmo Weather, one instance for each module, the outdoor one first. */
const WITH_STATION = LISTED.concat([{ uuid: NETATMO, name: 'Netatmo Weather', items: [{ category: 'weather',
  item: 'netatmo', multiple: true, properties: ['temperature', 'humidity', 'co2', 'pressure', 'rain_1h', 'rain_today',
    'high', 'low'] }] }]);
/** The page's read of Netatmo Weather: the outdoor module, which measures no CO₂, then the indoor one. */
const STATION_READ = { at: NOW, instances: [{ id: 'garden', name: 'Garden', values: {
  temperature: reading({ short: '8.4°C', number: 8.4, unit: '°C' }) } },
{ id: 'living', name: 'Living room', values: { temperature: reading({ short: '21.3°C', number: 21.3, unit: '°C' }),
  co2: reading({ short: '1240 ppm', number: 1240, unit: 'ppm' }),
  pressure: reading({ short: '1013.2 hPa', number: 1013.2, unit: 'hPa' }) } }] };

/**
 * Settings with the Weather station slot in SLOT, hydrated and settled as the page holds them.
 * @returns {Object} The settings.
 */
function stationSettings() {
  const S = PConf.engine.hydrate(schema, { [SLOT]: 'station' }, BASALT);
  page.settle({ S });
  return S;
}

/** @param {Object} S Settings. @returns {string} The Weather station slot's dialog as the engine draws it open. */
function stationDialog(S) {
  return PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: catalog.editSheet('station', SLOT), selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: BASALT }) });
}

test('the Weather station slot\'s dialog: Look, then Reading, Show and Decimals in its card, its line, then Updates', async (t) => {
  t.mock.method(Date, 'now', () => NOW);
  userData(t, { plugins: WITH_STATION });
  const asked = phoneLine(t, () => STATION_READ);
  const S = stationSettings();
  assert.deepEqual([S[KEYS.text], S[KEYS.look], S[SLOT + page.LEAD_PART], S[SLOT + page.UPDATES_PART]],
    ['CO2 {1}', 'text', 'co2', '15'], 'its start: CO₂ shown short, as text, read every 15 minutes');
  inOrder(stationDialog(S), ['<div class="lbl">Show</div>', 'Each choice as your watch shows it, once Netatmo Weather is read.',
    '>With its unit<', '>Without its unit<', 'aria-pressed="true">Short<']);
  await answered();
  assert.deepEqual(asked, [{ type: 'pluginRead', plugin: NETATMO, category: 'weather', item: 'netatmo' }]);
  const html = stationDialog(S);
  inOrder(html, ['data-k="' + KEYS.look + '" data-v="text">Text<', '<span class="ttl">Weather station</span>',
    '<div class="lbl">Reading</div>', 'From your station\'s indoor module.', 'aria-label="Reading: CO₂"',
    '<div class="lbl">Show</div><div class="hint">Each choice as your watch shows it.</div>',
    'data-action-arg="' + SLOT + '/co2Unit" aria-pressed="false">CO2 1240 ppm<',
    'data-action-arg="' + SLOT + '/co2Bare" aria-pressed="false">CO2 1240<',
    'data-action-arg="' + SLOT + '/co2Short" aria-pressed="true">CO2 1.2k<',
    '<div class="lbl">Decimals</div><div class="hint">Digits after the point, for the short form.</div>',
    'aria-pressed="false">1k<', 'aria-pressed="true">1.2k<', 'aria-pressed="false">1.24k<',
    '<div class="static hinted">From 1,000 up a number can show short, the way the Steps slot writes 7.2k: <b>1.2k</b>, '
      + '<b>12.3k</b>, <b>5k</b>. Air pressure reads better whole, like 1013 hPa, so it starts whole.',
    'How often WarnWeather reads Netatmo Weather on your phone.',
    'data-select="' + SLOT + 'AppSlotUpdates"', 'Every 15 minutes']);
  assert.equal(html.indexOf('More options'), -1, 'nothing to fold: Bold is one setting, Bold all values');
  assert.equal(html.indexOf('appSlotPickBy'), -1, 'no Select by: each reading comes from the first module that has it');
  assert.equal(html.indexOf('data-select="' + KEYS.icon + '"'), -1, 'no Icon row in the Text look');
  assert.deepEqual(page.leadOptions(S, BASALT, { slotKey: SLOT }).map((option) => option[1]),
    ['temperature', 'humidity', 'co2', 'pressure', 'rain_1h', 'rain_today', 'high', 'low']);
});

test('Reading writes the slot\'s values, each reading on its own way; Decimals only for the short form', async (t) => {
  t.mock.method(Date, 'now', () => NOW);
  userData(t, { plugins: WITH_STATION });
  phoneLine(t, () => STATION_READ);
  const S = stationSettings();
  const N = NETATMO + '!weather/netatmo/';
  stationDialog(S);
  await answered();
  page.leadPicked(S, 'co2', 'pressure', BASALT, SLOT + page.LEAD_PART, { slotKey: SLOT });
  assert.deepEqual([S[KEYS.text], stored(S)], ['{1}', N + 'pressure!1'], 'air pressure with its unit');
  page.settle({ S });
  let html = stationDialog(S);
  inOrder(html, ['aria-label="Reading: Air pressure"', 'aria-pressed="true">1013.2 hPa<', 'aria-pressed="false">1013.2<',
    'aria-pressed="false">1.0k<']);
  assert.equal(html.indexOf('<div class="lbl">Decimals</div>'), -1, 'with its unit: as Netatmo Weather sends it');
  assert.equal(page.showPicked(SLOT + '/pressureShort', S), true);
  assert.equal(stored(S), N + 'pressure!1!short!1', 'short, with the digits the slot had');
  html = stationDialog(S);
  assert.ok(html.indexOf('<div class="lbl">Decimals</div>') !== -1, 'short: Decimals');
  assert.equal(page.decimalsPicked(SLOT + '/0', S), true);
  assert.equal(stored(S), N + 'pressure!1!short!0');
  page.leadPicked(S, 'pressure', 'temperature', BASALT, SLOT + page.LEAD_PART, { slotKey: SLOT });
  assert.deepEqual([S[KEYS.text], stored(S)], ['{1}', N + 'temperature!1']);
  page.settle({ S });
  html = stationDialog(S);
  inOrder(html, ['From your station\'s outdoor module, where it has one.', 'aria-pressed="true">8.4°C<',
    'aria-pressed="false">8.4<']);
  assert.equal(html.indexOf('>Short<'), -1, 'no short form for a reading under 1,000');
});

test('the Weather station slot\'s dialog without Netatmo Weather on the phone: where to get it', (t) => {
  userData(t, { plugins: LISTED });
  phoneLine(t, () => STATION_READ);
  const html = stationDialog(stationSettings());
  assert.ok(html.indexOf('Netatmo Weather isn&#39;t on your phone. To show your weather station&#39;s readings here, '
    + 'install Netatmo Weather from the appstore in the Pebble app, then open these settings again.') !== -1, html);
  ['<div class="lbl">Reading</div>', '<div class="lbl">Show</div>', 'More options', 'AppSlotUpdates']
    .forEach((part) => assert.equal(html.indexOf(part), -1, part + ': gone'));
});

// --- the Smart home slot (smart-home.js): Show, then which room, light or device -------------------

const { HUE, GOOGLE_HOME } = require('../../../src/pkjs/status-bars/domain/smart-home.js');
/** What the phone lists of Hue: its rooms and lights, several each, and the whole home, one. */
const HUE_LISTED = { uuid: HUE, name: 'Hue', items: [
  { category: 'home', item: 'room_lights', multiple: true, properties: ['on', 'name', 'brightness'], onOff: 1 },
  { category: 'home', item: 'light', multiple: true, properties: ['on', 'name', 'brightness'], onOff: 1 },
  { category: 'home', item: 'home_lights', multiple: false, properties: ['on', 'name', 'brightness'], onOff: 1 }] };
/** What the phone lists of Google Home: its devices, several. */
const GOOGLE_HOME_LISTED = { uuid: GOOGLE_HOME, name: 'Google Home', items: [{ category: 'home', item: 'device',
  multiple: true, properties: ['on', 'name', 'room', 'locked', 'setpoint', 'ambient_temperature'], onOff: 9 }] };
/** The page's reads of each item: two rooms, and three devices, the first a lock. */
const HOME_READS = {
  home_lights: { at: NOW, instances: [{ id: 'home', name: 'Home', values: { on: reading({ short: 'On', state: true }) } }] },
  room_lights: { at: NOW, instances: [{ id: 'r1', name: 'Living room', values: { on: reading({ short: 'On', state: true }) } },
    { id: 'r2', name: 'Kitchen', values: { on: reading({ short: 'Off', state: false }) } }] },
  device: { at: NOW, instances: [{ id: 'd1', name: 'Front door', values: { locked: reading({ short: 'Locked', state: true }) } },
    { id: 'd2', name: 'Thermostat', values: { ambient_temperature: reading({ short: '21.5°C', number: 21.5, unit: '°C' }) } },
    { id: 'd3', name: 'Lamp', values: { on: reading({ short: 'On', state: true }) } }] }
};

/**
 * Settings with the Smart home slot in SLOT, hydrated and settled as the page holds them.
 * @returns {Object} The settings.
 */
function homeSettings() {
  const S = PConf.engine.hydrate(schema, { [SLOT]: 'smartHome' }, BASALT);
  page.settle({ S });
  return S;
}

/** @param {Object} S Settings. @returns {string} The Smart home slot's dialog as the engine draws it open. */
function homeDialog(S) {
  return PConf.engine.renderEditModal(schema, { S, ENV: BASALT, USERDATA: {}, openColor: null, openSelect: null,
    openEdit: catalog.editSheet('smartHome', SLOT), selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: BASALT }) });
}

/**
 * The Smart home's Show row picked, the page settled after it.
 * @param {Object} S Settings. @param {string} to The choice.
 * @returns {void}
 */
function showHome(S, to) {
  page.leadPicked(S, S[SLOT + page.LEAD_PART], to, BASALT, SLOT + page.LEAD_PART, { slotKey: SLOT });
  page.settle({ S });
}

test('the Smart home slot\'s dialog: Look and Icon, then Show; Any light on, one for the whole home, has no places', async (t) => {
  t.mock.method(Date, 'now', () => NOW);
  userData(t, { plugins: LISTED.concat([HUE_LISTED, GOOGLE_HOME_LISTED]) });
  const asked = phoneLine(t, (message) => HOME_READS[message.item]);
  const S = homeSettings();
  assert.deepEqual([S[KEYS.text], stored(S), S[KEYS.look], S[KEYS.icon], S[SLOT + page.LEAD_PART]],
    ['{1}', HUE + '!home/home_lights/on!1', 'icon', 'switch', 'anyLight'],
    'its start: Any light on, on the Icon look with the Switch');
  homeDialog(S);
  await answered();
  assert.deepEqual(asked, [{ type: 'pluginRead', plugin: HUE, category: 'home', item: 'home_lights' }]);
  const html = homeDialog(S);
  inOrder(html, ['data-k="' + KEYS.look + '" data-v="icon">Icon<', 'data-select="' + KEYS.icon + '"',
    '<span class="ttl">Smart home</span>', '<div class="lbl">Show</div>', 'From Hue.', 'aria-label="Show: Any light on"',
    'How often WarnWeather reads Hue on your phone.', 'Every 15 minutes']);
  ['appSlotPickBy', 'role="radio"', 'data-action="appSlotShow"', 'class="static hinted"']
    .forEach((part) => assert.equal(html.indexOf(part), -1, part + ': none for the whole home'));
  assert.deepEqual(page.leadOptions(S, BASALT, { slotKey: SLOT }).map((option) => option[0]), ['Any light on',
    'Room lights on', 'Light on', 'Device on', 'Device locked', 'Room temperature', 'Thermostat setting']);
});

test('Show picks a room\'s lights: Select by and the places, each as text; the Look stays', async (t) => {
  t.mock.method(Date, 'now', () => NOW);
  userData(t, { plugins: LISTED.concat([HUE_LISTED, GOOGLE_HOME_LISTED]) });
  phoneLine(t, (message) => HOME_READS[message.item]);
  const S = homeSettings();
  S[KEYS.look] = 'both';
  showHome(S, 'roomLights');
  assert.deepEqual([stored(S), S[KEYS.look], S[KEYS.icon]], [HUE + '!home/room_lights/on!1', 'both', 'switch'],
    'an on or off value as before: the Look the user picked stays');
  homeDialog(S);
  await answered();
  inOrder(homeDialog(S), ['aria-label="Show: Room lights on"', 'data-action="appSlotPickBy"', '>List position<',
    '2 rooms, read on your phone just now',
    '<span class="vpl">1st<span class="vnow">now Living room</span></span><span class="vpv">On</span>',
    '<span class="vpl">2nd<span class="vnow">now Kitchen</span></span><span class="vpv">Off</span>',
    '1st shows whichever room is first in your list in Hue. To keep one room wherever it moves in the list, select '
      + 'Exact item.']);
});

test('Show picked after a room starts at the first: the whole home, a light or a device, never the room\'s place', async (t) => {
  t.mock.method(Date, 'now', () => NOW);
  userData(t, { plugins: LISTED.concat([HUE_LISTED, GOOGLE_HOME_LISTED]) });
  phoneLine(t, (message) => HOME_READS[message.item]);
  const S = homeSettings();
  showHome(S, 'roomLights');
  assert.equal(page.placePicked(SLOT + '/p2', S), true);
  assert.equal(stored(S), HUE + '!home/room_lights/on!2', 'the 2nd room');
  showHome(S, 'anyLight');
  assert.equal(stored(S), HUE + '!home/home_lights/on!1', 'the whole home, which has one entry');
  showHome(S, 'roomLights');
  homeDialog(S);
  await answered();
  assert.equal(page.placePicked(SLOT + '/ir2', S), true);
  assert.equal(stored(S), HUE + '!home/room_lights/on!=r2=Kitchen', 'Exact item: the Kitchen');
  showHome(S, 'light');
  assert.equal(stored(S), HUE + '!home/light/on!1', 'a light: the Kitchen\'s id is no light\'s');
  showHome(S, 'deviceOn');
  assert.equal(page.placePicked(SLOT + '/p3', S), true);
  showHome(S, 'locked');
  assert.equal(stored(S), GOOGLE_HOME + '!home/device/locked!3', 'the same device, another of its values');
});

test('a slot whose values no Show reads shows Custom, which can\'t be picked, until you select a choice', (t) => {
  userData(t, { plugins: LISTED.concat([HUE_LISTED, GOOGLE_HOME_LISTED]) });
  phoneLine(t, (message) => HOME_READS[message.item]);
  const own = HUE + '!home/light/on!2~' + HUE + '!home/light/brightness!2';
  const S = PConf.engine.hydrate(schema, { [SLOT]: 'smartHome', [KEYS.text]: 'Lamp {1} {2}', [KEYS.values]: own },
    BASALT);
  page.settle({ S });
  assert.equal(S[SLOT + page.LEAD_PART], '', 'none of the choices: moved from a Plugin value slot, its own');
  assert.deepEqual(page.leadOptions(S, BASALT, { slotKey: SLOT }).slice(0, 2),
    [['Custom', '', { disabled: true }], ['Any light on', 'anyLight']]);
  assert.equal(page.leadHint(S, BASALT, { slotKey: SLOT }), 'The slot keeps its own text until you select one.');
  const html = homeDialog(S);
  assert.ok(html.indexOf('aria-label="Show: Custom"') !== -1, 'the row shows none of the choices');
  assert.deepEqual([S[SLOT + page.LEAD_PART], S[KEYS.text], stored(S)], ['', 'Lamp {1} {2}', own],
    'drawn, the slot keeps its own');
  showHome(S, 'light');
  assert.deepEqual([S[KEYS.text], stored(S), S[SLOT + page.LEAD_PART]], ['{1}', HUE + '!home/light/on!2', 'light'],
    'a choice picked: its value, of the same light');
  assert.equal(page.leadOptions(S, BASALT, { slotKey: SLOT })[0][0], 'Any light on', 'no Custom once a choice shows');
});

test('Show picks a value of Google Home\'s: its Look, its device read as the phone reads it, its Updates', async (t) => {
  t.mock.method(Date, 'now', () => NOW);
  userData(t, { plugins: LISTED.concat([HUE_LISTED, GOOGLE_HOME_LISTED]) });
  const asked = phoneLine(t, (message) => HOME_READS[message.item]);
  const S = homeSettings();
  showHome(S, 'roomTemperature');
  assert.deepEqual([stored(S), S[KEYS.look]], [GOOGLE_HOME + '!home/device/ambient_temperature!1', 'text'],
    'a temperature, on Text');
  homeDialog(S);
  await answered();
  assert.deepEqual(asked.map((message) => message.item), ['device']);
  const html = homeDialog(S);
  inOrder(html, ['From Google Home.', 'aria-label="Show: Room temperature"', '3 devices, read on your phone just now',
    '<span class="vpl">1st<span class="vnow">now Thermostat</span></span><span class="vpv">21.5°C</span>',
    'How often WarnWeather reads Google Home on your phone.']);
  assert.ok(html.indexOf('<span class="sbp-v sbp-mid">21.5°C</span>') !== -1,
    'the bars show the first device that measures it, as the watch does');
  page.updatesPicked(S, '15', '60', BASALT, SLOT + page.UPDATES_PART, { slotKey: SLOT });
  assert.equal(S[pluginSlots.EVERY_KEY], GOOGLE_HOME + '=60', 'Google Home\'s Updates');
  showHome(S, 'locked');
  assert.deepEqual([stored(S), S[KEYS.look], S[KEYS.icon]], [GOOGLE_HOME + '!home/device/locked!1', 'icon', 'switch'],
    'an on or off value again: the Icon look with the Switch');
});

test('a slot that took its start before the phone listed its plugins takes it again once they come, untouched', (t) => {
  const ud = {};
  userData(t, ud);
  let S = homeSettings();
  assert.equal(stored(S), HUE + '!home/home_lights/on!1', 'no list yet: the app\'s own start, Any light on');
  page.settle({ S });
  assert.equal(stored(S), HUE + '!home/home_lights/on!1', 'still no list: as it was');
  ud.plugins = LISTED.concat([GOOGLE_HOME_LISTED]);
  page.settle({ S });
  assert.deepEqual([S[KEYS.text], stored(S), S[SLOT + page.LEAD_PART], S[KEYS.look], S[KEYS.icon]],
    ['{1}', GOOGLE_HOME + '!home/device/on!1', 'deviceOn', 'icon', 'switch'], 'Google Home alone: Device on');
  ud.plugins = LISTED.concat([HUE_LISTED, GOOGLE_HOME_LISTED]);
  page.settle({ S });
  assert.equal(stored(S), GOOGLE_HOME + '!home/device/on!1', 'once: a later list changes nothing');

  const picked = {};
  userData(t, picked);
  S = homeSettings();
  showHome(S, 'roomLights');
  picked.plugins = LISTED.concat([GOOGLE_HOME_LISTED]);
  page.settle({ S });
  assert.equal(stored(S), HUE + '!home/room_lights/on!1', 'a Show you picked meanwhile stays');

  const look = {};
  userData(t, look);
  S = homeSettings();
  S[KEYS.look] = 'both';
  look.plugins = LISTED.concat([GOOGLE_HOME_LISTED]);
  page.settle({ S });
  assert.deepEqual([stored(S), S[KEYS.look]], [GOOGLE_HOME + '!home/device/on!1', 'both'],
    'a Look you picked stays, with the start the phone serves');
});

test('the Smart home slot offers what the phone\'s plugins serve, and says where to get them where it has neither', (t) => {
  userData(t, { plugins: LISTED.concat([GOOGLE_HOME_LISTED]) });
  phoneLine(t, (message) => HOME_READS[message.item]);
  let S = homeSettings();
  assert.equal(stored(S), GOOGLE_HOME + '!home/device/on!1', 'Google Home alone: its start is Device on');
  assert.deepEqual(page.leadOptions(S, BASALT, { slotKey: SLOT }).map((option) => option[1]),
    ['deviceOn', 'locked', 'roomTemperature', 'setpoint']);
  userData(t, { plugins: LISTED });
  S = homeSettings();
  const html = homeDialog(S);
  assert.ok(html.indexOf('Hue and Google Home aren&#39;t on your phone. To show your lights and devices here, install '
    + 'Hue or Google Home from the appstore in the Pebble app, then open these settings again.') !== -1, html);
  ['<div class="lbl">Show</div>', 'More options', 'AppSlotUpdates']
    .forEach((part) => assert.equal(html.indexOf(part), -1, part + ': gone'));
});
