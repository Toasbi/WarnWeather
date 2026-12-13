// test/settings/adapter/settings-url-budget.test.js
// On a real phone the settings page opens as ONE data: URL (config-ui/index.js
// generateUrl), and Android's WebView refuses to navigate to a URL longer than
// Chromium's 2 MiB url::kMaxURLChars -- the page just stays blank. The bare page is
// ~1.26M characters once URI-encoded (build-page.js minifies its script, ~1.09M of it, which
// PCONF_MINIFY=0 leaves at ~1.42M, and compacts its style sheet), the schema ~0.26M (index.js
// inlineScriptShared writes it with each text it repeats once, and inlineScriptLiteral the
// stored values and userData, as JavaScript literals; as JSON the schema alone would be
// ~0.41M), and everything index.js adds as userData shares the rest: ~1.69M in all for the
// worst case below. The raw 7-day dev-stats log used to ride
// along as JSON-in-JSON (~240 URL characters per event): at a 5-10 min update
// interval it crossed the cap within days, and the toggle that stops recording lived
// on the page that no longer opened.
//
// This drives the REAL showConfiguration handler (so it catches index.js injecting
// something unbounded, not just a helper's output) on the device branch with the
// heaviest userData the phone side can hold, and fails CI when the page, or anything
// added to userData, eats the remaining headroom.
const test = require('node:test');
const assert = require('node:assert/strict');
const { preferencesPlugin } = require('../../helpers/plugin-host.js');
const { userDataOf } = require('../../helpers/settings-url.js');
const { standIn, heaviestList } = require('../../helpers/app-presets.js');
const { heavyEntries } = require('../../helpers/heavy-look.js');

const URL_CAP = 2 * 1024 * 1024;  // Chromium url::kMaxURLChars
// Margin for what the worst case below can't foresee (longer news bodies, a host
// that wraps the URL). A failure here means: trim the page or bound the new userData.
const HEADROOM = 64 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

test('the device settings URL stays under the WebView URL cap with worst-case userData', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const now = Date.now();
  const store = {};
  global.localStorage = {
    getItem: (k) => Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  const KEYS = require('../../../src/pkjs/settings/domain/storage-keys.js');
  const pkg = require('../../../package.json');
  // Same seeding as index-boot.test.js: no fetch and no update check on the first tick.
  store.lastFetchSuccess = JSON.stringify({ time: new Date(now + 60 * 60 * 1000).toISOString(), name: 'Berlin' });
  store.last_update_check = String(now);

  // A full 7-day diagnostics window at the shortest (5 min) update interval, every
  // send carrying all six weather categories, plus a settings send per hour.
  const events = [];
  for (let at = now - 7 * DAY_MS + 60000; at <= now; at += 5 * 60000) {
    events.push({ k: 'weather', t: at, c: { forecast: 1, status: 1, sun: 0, radar: 1, sleep: 0, notice: 0 }, ok: 1 });
    if (at % (60 * 60000) < 5 * 60000) { events.push({ k: 'setting', t: at, sent: 1, ok: 1 }); }
  }
  store[KEYS.DEV_STATS_KEY] = JSON.stringify(events);
  // The notice list at its cap (notices.js MAX_NOTICES = 20), with every notice that is a
  // warning on the page (notices/domain/warnings.js), each naming its provider, the one picked
  // (the longest name: another provider's notices wait, unlisted), and its line on the watch:
  // they come first in the warnings list, MAX_SHOWN of which ride the URL (the Plugin value slots
  // below fill the rest: their plugins aren't on the phone).
  const WARNING_NOTICES = ['location', 'coverage', 'server', 'unavailable', 'ratelimit', 'auth'];
  const notices = [];
  for (let i = 0; i < 20; i += 1) {
    notices.push({ key: i < WARNING_NOTICES.length ? WARNING_NOTICES[i] : 'n' + i, type: 'error', since: now,
      watch: 'OpenWeatherMap rejected the request (401)', provider: 'Brightsky (Deutscher Wetterdienst)',
      reason: 'refused', html: '<b>OpenWeatherMap</b> rejected the request (HTTP 401). Check the API key in the '
        + 'Weather tab and that the One Call by Call subscription is enabled for it.' });
  }
  store[KEYS.NOTICES_KEY] = JSON.stringify(notices);
  // An install from before the new-feature tips: none seen, so the card's tips ride along
  // (feature-tips.js shows MAX_SHOWN at most, which bounds them).
  store[KEYS.FEATURE_TIPS_SEEN_KEY] = '[]';
  // The news list at the edge function's MAX_ITEMS (50), each a ~400-char changelog.
  let body = '';
  while (body.length < 400) { body += '**Graph colors**\n- The forecast graph now has one color row per metric.\n'; }
  const items = [];
  for (let i = 0; i < 50; i += 1) {
    items.push({ id: 200 - i, created_at: '2026-09-22T23:30:00.123456+00:00', title: "What's new in 1." + i + '.0',
      body_md: body.slice(0, 400), choices: null, myChoice: null });
  }
  store[KEYS.NEWS_CACHE_KEY] = JSON.stringify({ at: now, version: pkg.version,
    body: JSON.stringify({ items: items, lastSeenId: 150 }) });

  // The Weather tab's stored copy at its heaviest: DWD's derived humidity prints as
  // 17-digit floats, so every hourly series here does, over a full 7-day window.
  const f17 = (h) => 12.345678901234567 + h / 1000;
  const hourly = { time: [], temp: [], rain: [], prob: [], wind: [], gust: [], dir: [], rh: [], dew: [],
    pressure: [], icon: [], sunshineMin: [], measured: [], measuredAll: [] };
  for (let h = 0; h < 7 * 24; h += 1) {
    hourly.time.push(now - DAY_MS + h * 3600000);
    ['temp', 'rain', 'prob', 'wind', 'gust', 'dir', 'rh', 'dew', 'pressure', 'sunshineMin']
      .forEach((k) => hourly[k].push(f17(h)));
    hourly.icon.push('partly-cloudy-night');
    hourly.measured.push(h < 24);
    hourly.measuredAll.push(h < 24);
  }
  const daily = [];
  for (let d = 0; d < 6; d += 1) {
    daily.push({ date: now + d * DAY_MS, tmin: f17(d), tmax: f17(d), icon: 'partly-cloudy-night',
      rainMm: f17(d), probMax: 80, sunshineH: f17(d) });
  }
  store[KEYS.WEATHER_TAB_CACHE_KEY] = JSON.stringify({ v: 1, failed: null, data: {
    hourly: hourly, daily: daily, utcOffsetSec: 7200,
    meta: { provider: 'dwd', fetchedAt: now, lat: 52.52, lon: 13.405 } } });
  store.gpsCache = JSON.stringify({ lat: 52.52, lon: 13.405, time: now });
  // Daily summary's days as the watch last took them, at their most (5 days, three-character
  // numbers): the screen editor's pictures draw them (daily-summary-wire.js forPage).
  store[KEYS.LAST_SENT_DAILY_KEY] = JSON.stringify({ DAILY_SUMMARY_UINT8: [5, 128, 142, 28, 107]
    .concat([13, 156, 156, 13, 156, 156, 13, 156, 156, 13, 156, 156, 13, 156, 156]) });

  // What the phone holds for the Plugin value slots at its heaviest, none of which rides the URL:
  // the page asks for the plugins, the values read last and the entries over its line as it opens
  // (status-bars/adapter/plugin-value-page-list.js). Plugins with long names and more values
  // than the list takes, and a value kept for each of the 21 slots, every slot of the seven bars
  // the three screens show (a slot's own pick of a source of its own), each with texts longer
  // than a value keeps. The Preferences plugin comes first, with every place of the user's
  // complications held, each name longer than the list takes, and each read by a plugin that asks
  // for a permission this app never declares, named as long.
  const pluginValueList = require('../../../src/pkjs/status-bars/domain/plugin-value-list.js');
  const complications = require('../../../src/pkjs/status-bars/domain/complications.js');
  const pluginReads = require('../../../src/pkjs/status-bars/domain/plugin-reads.js');
  const slotCatalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
  const props = {};
  for (let v = 0; v < 30; v += 1) {
    props['a_property_with_a_long_name_' + v] = ['shortText', 'numericValue'];
  }
  const places = [];
  const plugins = [preferencesPlugin()];
  for (let c = 0; c < complications.MAX_COMPLICATIONS; c += 1) {
    places.push({ position: c, category: 'a_category_with_a_long_name_' + c + 'x'.repeat(30), item: 'item',
      index: 99, property: 'a_property_with_a_long_name_' + c + 'x'.repeat(30) });
    plugins.push({ uuid: '6c7e0e4a-1b2c-4d5e-8f90-a1b2c3d4f0' + String(c).padStart(2, '0'), name: 'Asks ' + c,
      sources: [{ category: places[c].category, items: ['item'],
        callerPermissions: [{ name: 'A_permission_with_a_long_name_' + c + 'x'.repeat(30) }] }], actions: [] });
  }
  store[KEYS.COMPLICATIONS] = JSON.stringify(places);
  for (let p = 0; p < 15; p += 1) {
    plugins.push({ uuid: '6c7e0e4a-1b2c-4d5e-8f90-a1b2c3d4e5' + String(p).padStart(2, '0'),
      name: 'A plugin with a very long name that the list cuts ' + p, sources: [{ category: 'cat',
        items: ['item'], properties: props, supportsMultiple: true }], actions: [] });
  }
  // The three screens show all seven bars (bars 4 to 6 made), and each slot picks a source of
  // its own, a value of an item of its own (the page would get a value only while a slot shows
  // its source, plugin-value-source.js forPage), and the instances of each item a slot picks, each
  // item's as many as an item's may cost (plugin-value-list.js instancesKept: sixteen instances,
  // each with the longest id and name kept, in characters that cost the most).
  const settings = { provider: 'dwd', layoutPreset: 'custom', radarMode: 'graph', viewCount: '3',
    viewTop0: 'cal', viewBody0: 'forecast', viewTop1: 'none', viewBody1: 'forecast', viewTop2: 'none',
    viewBody2: 'forecast', viewUpper0: 'weather', viewLower0: 'radar', viewUpper1: 'health', viewLower1: 'bar4',
    viewUpper2: 'bar5', viewLower2: 'bar6', statusBar4Made: true, statusBar5Made: true, statusBar6Made: true };
  const pluginReader = require('../../../src/pkjs/status-bars/adapter/plugin-reader.js');
  const pluginValues = require('../../../src/pkjs/status-bars/domain/plugin-values.js');
  const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
  const values = {};
  const reads = {};
  const instances = {};
  const everies = {};
  const slotKeys = slotCatalog.everySlotKey();
  const dear = (n) => '\u{1F4A1}"'.repeat(n);
  // Another app's plugins, whose values the slots show: four in each slot, each value of a plugin
  // of its own.
  const uuidOf = (n) => 'aaaaaaaa-0000-0000-0000-' + String(n + 1).padStart(12, '0');
  // A character that costs the URL the most a character can (nine: its three bytes URI-encoded).
  const costly = (n) => '\u20ac'.repeat(n);
  slotKeys.forEach((slotKey, i) => {
    // Each slot's values at the most they may cost (plugin-value-slots.js VALUES_COST): the first
    // at its list position, the others each an exact item with the longest id that fits, in such
    // characters, and every name the page keeps as long, where it fits; the slot text at the most
    // it can cost, all of it such characters; and each plugin's Updates picked (EVERY_KEY).
    const keys = slotCatalog.pluginValueKeys(slotKey);
    let kept = null;
    for (let k = 1; k < pluginValues.MAX_INSTANCE_ID; k += 1) {
      const next = pluginSlots.fitValues([0, 1, 2, 3].map((v) => ({ source: uuidOf(i * 4 + v),
        path: 'cat/item' + i + '/v', position: v === 0 ? 1 : 0, id: v === 0 ? '' : costly(k) + v,
        name: v === 0 ? '' : costly(pluginSlots.NAME_MAX), format: '', decimals: '',
        pluginName: costly(pluginSlots.NAME_MAX), valueName: costly(pluginSlots.NAME_MAX) })));
      if (!next) { break; }
      kept = next;
    }
    assert.ok(pluginSlots.costOf(kept) > pluginSlots.VALUES_COST - 3 * 9, 'the slot\'s values at their most');
    Object.assign(settings, { [slotKey]: 'pluginValue', [keys.values]: pluginSlots.formatValues(kept),
      [keys.text]: costly(pluginSlots.TEXT_MAX) });
    kept.forEach((value) => { everies[value.source] = '360'; });
    const first = uuidOf(i * 4);
    const source = first + '/cat/item' + i + '/v';
    values[source] = { source, at: now, validUntil: null,
      reading: { short: 's'.repeat(5000), long: 'l'.repeat(5000), unit: 'u'.repeat(5000), number: 1 } };
    reads[source] = { source, at: now, failures: 0, validUntil: null };
    instances[first + '/cat/item' + i] = pluginValueList.instancesKept(pluginReader.instancesOf({
      instances: Array.from({ length: 20 }, (_, n) => ({ instanceId: String(n).padStart(4, '0') + dear(20),
        properties: { name: { shortText: { text: dear(40) } } } })) }));
  });
  settings[pluginSlots.EVERY_KEY] = pluginSlots.formatEveries(everies);
  assert.equal(Object.keys(everies).length, 4 * slotKeys.length, 'a plugin\'s Updates for each value');
  // Every countdown kept, each with its fields at their longest (Count down to, four time ranges)
  // and its text card at the most it may cost, as a slot's: its values of its kind's plugin
  // (countdown-plugins.js), its text all such characters.
  const countdownPlugins = require('../../../src/pkjs/alerts/domain/countdown-plugins.js');
  const countdownSettings = require('../../../src/pkjs/alerts/domain/countdown-settings.js');
  settings[countdownSettings.LIST_KEY] = countdownSettings.formatList(countdownPlugins.KINDS.map((kind) => kind.id));
  countdownPlugins.KINDS.forEach((kind) => {
    const key = countdownSettings.keyOf(kind.id);
    const keys = slotCatalog.pluginValueKeys(key);
    const countdown = countdownSettings.countdownOf({}, kind.id);
    countdown.off = true;
    countdown.to = kind.to[kind.to.length - 1];
    countdown.hours = [[0, 615], [630, 1245], [1260, 1395], [1410, 1425]];
    countdown.days = [true, false, true, false, true, false, true];
    let kept = null;
    for (let k = 1; k < pluginValues.MAX_INSTANCE_ID; k += 1) {
      const next = pluginSlots.fitValues([0, 1, 2, 3].map((v) => ({ source: kind.plugin,
        path: kind.category + '/' + kind.item + '/v' + v, position: v === 0 ? 1 : 0, id: v === 0 ? '' : costly(k) + v,
        name: v === 0 ? '' : costly(pluginSlots.NAME_MAX), format: '', decimals: '',
        pluginName: costly(pluginSlots.NAME_MAX), valueName: costly(pluginSlots.NAME_MAX) })));
      if (!next) { break; }
      kept = next;
    }
    assert.ok(pluginSlots.costOf(kept) > pluginSlots.VALUES_COST - 3 * 9, kind.id + '\'s values at their most');
    Object.assign(settings, { [key]: countdownSettings.formatFields(countdown), [keys.values]: pluginSlots.formatValues(kept),
      [keys.text]: costly(pluginSlots.TEXT_MAX), [keys.look]: 'icon', [keys.icon]: 'wifi' });
  });
  assert.equal(instances[uuidOf(0) + '/cat/item0'][0].id.length, pluginValues.MAX_INSTANCE_ID, 'the longest id kept');
  assert.ok(instances[uuidOf(0) + '/cat/item0'].length < pluginValueList.MAX_INSTANCES, 'the cost cuts the list short');
  // Each slot's values warn that their plugins aren't on the phone, since yesterday: the notices'
  // warnings are newer.
  const held = {};
  slotKeys.forEach((slotKey) => [0, 1, 2, 3].forEach((v) => {
    held['pluginGone:' + slotKey + ':' + v] = { since: now - DAY_MS, seen: false, hidden: false };
  }));
  store[KEYS.WARNINGS_KEY] = JSON.stringify(held);
  // The saved presets at their heaviest (settings/domain/saved-presets.js): MAX_PRESETS of them, as
  // little as the codec packs them (each field at its longest, their names and values random
  // characters: test/helpers/app-presets.js heaviestList), which fill ROOM, the list's text the phone
  // hands the page (saved-presets-store.js pageData), the same on every watch. Apart from it ride the
  // watch's app's presets, whole, for Discover presets: the Pebble Time 2's (those made for it, and
  // five as heavy as users' heaviest standing in for the owner's), counted at APP_ROOM below, the
  // most test/settings/domain/app-presets.test.js lets any watch's pack to.
  const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
  const appEntries = heavyEntries();
  standIn(t, appEntries);
  const app = require('../../../src/pkjs/settings/domain/app-presets.js').forWatch('emery');
  assert.ok(app.length > appEntries.length, 'those made for the Pebble Time 2 too');
  const saved = heaviestList();
  assert.ok(presets.packedSize(saved) > presets.ROOM - 8, 'the presets fill ROOM');
  assert.deepEqual(presets.cleanList(saved).map((p) => p.id), saved.map((p) => p.id),
    'the phone keeps every one, ids and all');
  store[KEYS.SETTINGS_PRESETS_KEY] = presets.packList(saved);
  store[KEYS.PLUGIN_VALUES] = JSON.stringify(values);
  store[KEYS.PLUGIN_VALUE_READS] = JSON.stringify(reads);
  store[KEYS.PLUGIN_INSTANCES] = JSON.stringify(instances);
  store['clay-settings'] = JSON.stringify(settings);

  const listeners = {};
  const opened = [];
  global.Pebble = {  // no `platform: 'pypkjs'` -> generateUrl takes the device data: branch
    subscribeToSource: () => ({ unsubscribe: () => {} }),
    enumeratePlugins: () => plugins,
    addEventListener: (name, fn) => { listeners[name] = fn; },
    getActiveWatchInfo: () => ({ platform: 'emery', model: 'qemu_platform_emery', language: 'en' }),
    getAccountToken: () => '0123456789abcdef0123456789abcdef',
    sendAppMessage: (dict, ack) => { if (ack) { ack(); } },
    showSimpleNotificationOnPebble: () => {},
    openURL: (url) => { opened.push(url); },
  };
  global.XMLHttpRequest = function () {
    this.open = () => {};
    this.setRequestHeader = () => {};
    this.send = () => {};
  };
  try {
    const devConfigPath = require.resolve('../src/pkjs/dev-config.js');
    require.cache[devConfigPath] = { id: devConfigPath, filename: devConfigPath, loaded: true, exports: {} };
  } catch (e) { /* absent */ }
  const fixturePath = require.resolve('../../../src/pkjs/weather/adapter/active-fixture.generated.js');
  require.cache[fixturePath] = { id: fixturePath, filename: fixturePath, loaded: true, exports: null };
  t.after(() => {
    delete global.localStorage;
    delete global.Pebble;
    delete global.XMLHttpRequest;
  });

  require('../../../src/pkjs/index.js');
  listeners.ready({});
  listeners.showConfiguration({});

  assert.equal(opened.length, 1);
  const url = opened[0];
  assert.equal(url.indexOf('data:text/html;charset=utf-8,'), 0, 'device branch');
  const decoded = decodeURIComponent(url);
  assert.ok(decoded.indexOf('"lastSeenId":150') !== -1 || decoded.indexOf('\\"lastSeenId\\":150') !== -1,
    'the news cache really rode along');
  assert.ok(decoded.indexOf('weatherTabCache:{') !== -1, 'the Weather tab copy really rode along');
  assert.ok(decoded.indexOf('featureTips:[{id:') !== -1, 'the new-feature tips really rode along');
  const warnings = require('../../../src/pkjs/notices/domain/warnings.js');
  const handed = userDataOf(url).warnings;
  assert.ok(Object.keys(JSON.parse(store[KEYS.WARNINGS_KEY])).length > warnings.MAX_SHOWN,
    'more warnings hold than the page is handed');
  assert.equal(handed.length, warnings.MAX_SHOWN, 'the warnings really rode along, MAX_SHOWN of them');
  assert.deepEqual(handed.slice(0, WARNING_NOTICES.length).map((w) => w.kind),
    ['location', 'coverage', 'noAnswer', 'noAnswer', 'rateLimit', 'auth'], 'the notices\' first, with their lines');
  const list = pluginValueList.listOf(plugins, pluginReads.declaredKeys(pkg.pebble.usesPermissions), pkg.pebble.uuid,
    complications.storedListOf(places));
  assert.ok(list.length > complications.MAX_COMPLICATIONS, 'the phone has plugins to list');
  // Each plugin the phone lists, by its uuid as a list entry holds it (the page's own code names
  // the apps WarnWeather supports by theirs: app-slots.js APPS).
  list.forEach((p) => assert.equal(decoded.indexOf("{uuid:'" + p.uuid), -1,
    'the plugin list stays off the URL: ' + p.uuid));
  places.forEach((c) => assert.equal(decoded.indexOf("why:'A_permission_with_a_long_name_" + c.position), -1,
    'complication ' + c.position + ' stays off the URL'));
  assert.equal(slotKeys.length, 21);
  slotKeys.forEach((slotKey, i) => assert.equal(decoded.indexOf("'" + uuidOf(i * 4) + '/cat/item' + i + "/v':{source:"),
    -1, 'the value ' + slotKey + ' shows stays off the URL'));
  slotKeys.forEach((slotKey, i) => assert.equal(decoded.indexOf("'" + uuidOf(i * 4) + '/cat/item' + i + "':[{id:"), -1,
    'the instances of the item ' + slotKey + ' picks stay off the URL'));
  assert.ok(decoded.indexOf(pluginSlots.formatValues(pluginSlots.valuesOf(settings[slotCatalog.pluginValueKeys(
    slotKeys[20]).values]))) !== -1, 'the slots\' values really rode along');
  assert.ok(decoded.indexOf(settings[slotCatalog.pluginValueKeys('countdownInpostor').values]) !== -1,
    'the countdowns\' values really rode along');
  const data = userDataOf(url);
  const mine = presets.unpackList(data.presets);
  assert.ok(data.presets.length > presets.ROOM - 8, 'the presets\' text, ROOM filled, really rode along');
  assert.equal(mine.length, presets.MAX_PRESETS, 'every preset');
  assert.deepEqual(mine.map((p) => p.id), saved.map((p) => p.id), 'with their ids');
  const apps = presets.unpackList(data.appPresets);
  assert.deepEqual(apps.map((p) => p.id + ':' + Object.keys(p.values).length),
    app.map((p) => p.id + ':' + Object.keys(p.values).length),
    'every one of the Pebble Time 2\'s app\'s presets really rode along, whole');
  assert.deepEqual(apps.slice(-appEntries.length).map((p) => p.id), appEntries.map((e) => e.id),
    'the heavy ones among them');
  // The app's presets counted at APP_ROOM: each character of their text is one of the URL's
  // (test/settings/domain/saved-presets.test.js).
  assert.ok(data.appPresets.length <= presets.APP_ROOM, 'premise: ' + data.appPresets.length + ' characters');
  const worst = url.length + presets.APP_ROOM - data.appPresets.length;
  if (process.env.URL_BUDGET_PRINT) {
    console.log('settings URL: ' + worst + ' of ' + (URL_CAP - HEADROOM) + ', ' + (URL_CAP - HEADROOM - worst)
      + ' spare (the app\'s presets at APP_ROOM; ' + url.length + ' as they are)');
  }
  assert.ok(worst <= URL_CAP - HEADROOM,
    'settings URL is ' + worst + ' chars; Android WebView refuses more than ' + URL_CAP + ' (keep ' + HEADROOM
    + ' spare)');
});

test('a Plugin value slot\'s values cost the page\'s URL what costOf counts, whatever they hold', () => {
  const { inlineScriptLiteral } = require('../../../src/pkjs/config-ui/index.js');
  const pluginSlots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
  const uuid = 'aaaaaaaa-0000-0000-0000-000000000001';
  // What the page's script writes escaped ('<' as \u003c, a backslash doubled, a quote where
  // the literal needs one), what it writes as it is, and what the URL pays for most.
  const texts = ['<'.repeat(30), '\\'.repeat(30), '"'.repeat(30), "'".repeat(30), "a'b", '\u2028\u2029',
    '\u20ac'.repeat(30), '\u{1F4A1}'.repeat(15), 'a\tb\u007f', '50% ~!/=', '</script>'];
  texts.forEach((text) => {
    const values = [{ source: uuid, path: 'cat/item/v', position: 0, id: text, name: text, format: '', decimals: '',
      pluginName: text, valueName: text }];
    const paid = encodeURIComponent(inlineScriptLiteral(pluginSlots.formatValues(values))).length;
    // The literal's two quotes (three URL characters each where the literal takes double ones),
    // and a backslash before a lone apostrophe.
    assert.ok(paid <= pluginSlots.costOf(values) + 6 + 3, JSON.stringify(text) + ': ' + paid + ' > '
      + pluginSlots.costOf(values));
  });
});
