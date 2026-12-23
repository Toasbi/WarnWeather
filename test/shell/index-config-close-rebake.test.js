// test/shell/index-config-close-rebake.test.js
//
// The status category (slot text, STATUS_LEVELS_UINT8, the weather alerts'
// ALERT_ENTRIES_UINT8) is baked phone-side, so an alert's tick, a level or a Look
// used to reach the watch only through the save's forced fetch. When that fetch
// failed (offline, a provider error, an auth backoff) an unticked alert kept
// its icon on the watch, and a Clay-only save (the 'Alert highlighting' switch)
// forced no fetch at all. Every config close now re-bakes the status category
// from the last payload against the settings just saved, chained between the
// Clay send and the forced fetch on the half-duplex channel.
//
// Boots the REAL index.js (helpers/index-harness.js): one healthy fetch bakes a
// UV of 9 (danger on the 6/8 seed pair), then the network goes down or hangs and
// the settings page closes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { HARNESS_NOW, bootIndex, healthyNetwork, isWeatherMessage } = require('../helpers/index-harness.js');
const KEYS = require('../../src/pkjs/settings/domain/storage-keys.js');

const HOUR = 3600;
const FETCHING = /^Fetching from /;
const FETCHED = /Successfully fetched weather/;
// The UV kind's wire id (its index in status-thresholds' KINDS) and a danger
// entry's header byte: the header bit | kind | the danger bit, today's, no value text.
const TH = require('../../src/pkjs/alerts/domain/status-thresholds.js');
const WIRE = require('../../src/pkjs/alerts/domain/status-wire.js');
const UV_KIND = 7;
const UV_DANGER_ENTRY = WIRE.ALERT_HEADER | UV_KIND | WIRE.ALERT_DANGER;

/**
 * Open-Meteo's GFS UV answer: `uv` every hour around now.
 *
 * @param {number|function(number): number} uv UV index, or the index for a
 *     bucket's stamp (epoch seconds).
 * @returns {Object} Response body.
 */
function uvBody(uv) {
  const base = Math.floor(Date.now() / 1000 / HOUR) * HOUR - HOUR;
  const time = [];
  const uvIndex = [];
  for (let i = 0; i < 96; i += 1) {
    time.push(base + i * HOUR);
    uvIndex.push(typeof uv === 'function' ? uv(base + i * HOUR) : uv);
  }
  return { hourly: { time: time, uv_index: uvIndex } };
}

/**
 * A UV of 2 for the rest of today and 9 all tomorrow, on the phone's local
 * calendar. GFS UV is read one bucket ahead (openmeteo.js mapUv), so tomorrow's
 * first hour reads the bucket stamped an hour after local midnight; the 9 starts
 * one bucket later still, so no hour of today can read it.
 *
 * @param {number} stamp A bucket's stamp, epoch seconds.
 * @returns {number} Its UV.
 */
function lowTodayHighTomorrow(stamp) {
  const now = new Date(Date.now());
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() / 1000;
  return stamp >= tomorrow + 2 * HOUR ? 9 : 2;
}

/**
 * A network whose health the test switches: 'up' (the harness's healthy
 * network plus a UV of 9, or `uv`), 'down' (every request fails) or 'hang' (no
 * request ever answers).
 *
 * @param {number|function(number): number} [uv] The UV answer (uvBody); 9 when absent.
 * @returns {{mode: string, network: Function}} Switch + network function.
 */
function switchableNetwork(uv) {
  const net = { mode: 'up' };
  net.network = function (url) {
    if (net.mode === 'down') { return { status: 503, body: '' }; }
    if (net.mode === 'hang') { return 'hang'; }
    if (url.indexOf('hourly=uv_index') !== -1) {
      return { status: 200, body: uvBody(uv === undefined ? 9 : uv) };
    }
    return healthyNetwork(url);
  };
  return net;
}

/**
 * Boot with a stale success, so the first tick fetches, and let that fetch
 * land and bake.
 *
 * @param {Object} t node:test context.
 * @param {Object} settings Settings merged over the harness base.
 * @param {Object} [opts] Extra bootIndex options (onSend).
 * @param {number|function(number): number} [uv] The UV the network answers (uvBody).
 * @returns {{h: Object, net: Object}} The harness and the network switch.
 */
function bootBaked(t, settings, opts, uv) {
  const net = switchableNetwork(uv);
  const h = bootIndex(t, Object.assign({
    settings: settings,
    network: net.network,
    store: {
      lastFetchSuccess: JSON.stringify({ time: new Date(HARNESS_NOW - 2 * HOUR * 1000).toISOString() }),
      // An install already on the 2.0.1 alert defaults: that migration moves a stored
      // Icon Look to Icon + value, and UV_ONLY's Icon is a pick made since.
      [KEYS.ALERT_DEFAULTS_MIGRATION_KEY]: '1',
    },
  }, opts || {}));
  h.ready();
  h.advance(5 * 1000);
  assert.equal(h.count(FETCHED), 1, 'the boot fetch baked');
  return { h: h, net: net };
}

// Only the UV alert placed (the Watch Status Bar's right side): the default ticks would
// place gust, AQI and wind too, whose entries these tests do not follow. Its Look is
// Icon (the default is Icon + value), so an entry is the one header byte.
const { placedOnly } = require('../helpers/on-demand.js');
const UV_ONLY = placedOnly(['uv'], { alertUvDisplay: 'icon' });

/** @returns {Object[]} The status-carrying weather sends, oldest first. */
function statusSends(h) {
  return h.weatherSends().filter((d) => 'ALERT_ENTRIES_UINT8' in d);
}

/** @returns {number} The UV cell (bits 8-9) of a STATUS_LEVELS_UINT8 word. */
function uvLevel(levels) {
  return levels[1] & 3;
}

test('an alert unticked reaches the watch even when the forced fetch fails', (t) => {
  const { h, net } = bootBaked(t, UV_ONLY);
  const baked = statusSends(h);
  assert.deepEqual(Array.from(baked[baked.length - 1].ALERT_ENTRIES_UINT8), [UV_DANGER_ENTRY],
    'the UV alert is on the watch');

  net.mode = 'down';
  const before = h.sends.length;
  h.saveSettings({ statusTopOnDemandRightItems: '' });
  h.advance(5 * 1000);

  assert.equal(h.count(FETCHING), 2, 'the save forced a fetch...');
  assert.equal(h.count(FETCHED), 1, '...and it failed');
  const after = statusSends(h).filter((d) => h.sends.indexOf(d) >= before);
  assert.equal(after.length, 1, 'one status send, from the re-bake');
  assert.deepEqual(Array.from(after[0].ALERT_ENTRIES_UINT8), [], 'no UV entry left');
  assert.equal(h.uncaught.length, 0);
});

test('a level moved across the current value re-bakes levels and entries without the network', (t) => {
  const { h, net } = bootBaked(t, UV_ONLY);
  const baked = statusSends(h);
  assert.equal(uvLevel(baked[baked.length - 1].STATUS_LEVELS_UINT8), 2, 'UV 9 is danger on 6/8');

  net.mode = 'hang';
  const before = h.sends.length;
  const requestsBefore = h.requests.length;
  h.saveSettings({ threshUvWarn: '10', threshUvDanger: '11' });
  h.advance(5 * 1000);

  const after = statusSends(h).filter((d) => h.sends.indexOf(d) >= before);
  assert.equal(after.length, 1, 'the re-bake sent the status category');
  assert.equal(uvLevel(after[0].STATUS_LEVELS_UINT8), 0, 'UV 9 is below the new warn');
  assert.deepEqual(Array.from(after[0].ALERT_ENTRIES_UINT8), [], 'and no longer alerts');
  assert.ok(h.requests.length > requestsBefore, 'the forced fetch is out on the network...');
  assert.equal(h.count(FETCHED), 1, '...and has not answered: the re-bake did not wait for it');
});

// An alert's Days and tomorrow mark change only the baked entry, from forecast data
// the last fetch already brought (tomorrow's peak rides UV_DAY_PEAKS in the stored
// bake inputs), so the config close's re-bake carries them to the watch with the
// network down: it is the first status send after the save, ahead of the forced
// fetch's (which, in the same refresh slot, takes the forecast snapshot and sends the
// same entry).
test('an alert\'s Days and tomorrow mark re-bake the entry without the network', (t) => {
  const { h, net } = bootBaked(t, UV_ONLY, {}, lowTodayHighTomorrow);
  const tomorrowRaquo = WIRE.ALERT_HEADER | UV_KIND | WIRE.ALERT_DANGER
    | ((TH.ALERT_NEXT_DAY_MARKS.indexOf('raquo') + 1) << WIRE.ALERT_DAY_SHIFT);
  const baked = statusSends(h);
  assert.deepEqual(Array.from(baked[baked.length - 1].ALERT_ENTRIES_UINT8), [tomorrowRaquo],
    'today peaks at 2, tomorrow at 9: the default Today + tomorrow alerts for tomorrow, marked »');

  /**
   * Save `changes` and return the status sends that followed: the re-bake's first.
   * @param {Object} changes Settings the save carries.
   * @returns {Object[]} The status-carrying sends since the save.
   */
  function saveAndBake(changes) {
    const before = h.sends.length;
    h.saveSettings(changes);
    h.advance(5 * 1000);
    const after = statusSends(h).filter((d) => h.sends.indexOf(d) >= before);
    assert.ok(after.length >= 1, 'a status send');
    assert.equal('FORECAST_START' in after[0], false, 'the first is the re-bake\'s, not the fetch\'s');
    return after;
  }

  net.mode = 'down';
  saveAndBake({ alertUvDays: 'today' }).forEach((sent) => {
    assert.deepEqual(Array.from(sent.ALERT_ENTRIES_UINT8), [], 'Today only: nothing left today warns');
  });
  saveAndBake({ alertUvDays: 'tomorrow', alertUvNextDayMark: 'star', alertUvDisplay: 'value' }).forEach((sent) => {
    assert.deepEqual(Array.from(sent.ALERT_ENTRIES_UINT8), [WIRE.ALERT_HEADER | UV_KIND | WIRE.ALERT_DANGER
      | ((TH.ALERT_NEXT_DAY_MARKS.indexOf('star') + 1) << WIRE.ALERT_DAY_SHIFT), '9'.charCodeAt(0)],
    'back to tomorrow, now marked * and printing tomorrow\'s 9');
  });
  assert.equal(h.uncaught.length, 0);
});

test('upgrade: a Clay-only highlight switch re-bakes a level word an older build packed', (t) => {
  // 1.23 packed no level for a kind whose highlight was off, so the watch holds
  // UV's cell at 0. The switch is Clay-only (it joins no render signature, so it
  // forces no fetch); without the re-bake the box stayed off until the next
  // scheduled fetch.
  const { h } = bootBaked(t, { threshUvOn: false });
  const cached = JSON.parse(h.store[KEYS.LAST_SENT_STATUS_KEY]);
  cached.STATUS_LEVELS_UINT8 = [0, 0];      // the watch's 1.23-packed word
  delete cached.ALERT_ENTRIES_UINT8;        // a tuple 1.23 never sent
  h.store[KEYS.LAST_SENT_STATUS_KEY] = JSON.stringify(cached);

  const before = h.sends.length;
  h.saveSettings({ threshUvOn: true });
  h.advance(5 * 1000);

  assert.equal(h.count(FETCHING), 1, 'a Clay-only save forces no fetch');
  const clay = h.sends.slice(before).filter((d) => !isWeatherMessage(d));
  assert.equal(clay.length, 1, 'the Clay send carries the enable bit');
  const after = statusSends(h).filter((d) => h.sends.indexOf(d) >= before);
  assert.equal(after.length, 1, 'and the re-bake follows it');
  assert.equal(uvLevel(after[0].STATUS_LEVELS_UINT8), 2, 'the watch gets UV\'s danger level at once');
});

test('Color by temperature: a flip sends the settings once, each way, and fetches nothing', (t) => {
  // The line styling's last three bytes, one colour thrice while the switch is off (graph-wire.js).
  const { h } = bootBaked(t, { secondaryLine: 'precip_prob', secondaryLineFill: true });
  const fetches = h.count(FETCHING);
  /**
   * Save the switch and return the settings messages that followed.
   * @param {boolean} on Color by temperature.
   * @returns {Array.<number[]>} Each one's three colours.
   */
  const colorsSent = (on) => {
    const before = h.sends.length;
    h.saveSettings({ colorByTemp: on });
    h.advance(5 * 1000);
    return h.sends.slice(before).filter((d) => !isWeatherMessage(d)).map((d) => d.CLAY_LINE_STYLE_UINT8.slice(-3));
  };
  assert.deepEqual(colorsSent(true), [], 'on, the default: what the boot sent already says it');
  assert.deepEqual(colorsSent(false), [[0xF0, 0xF0, 0xF0]], 'off: one message, red throughout');
  assert.deepEqual(colorsSent(false), [], 'saved again as it is: nothing to send');
  assert.deepEqual(colorsSent(true), [[0xFF, 0xF0, 0xF2]], 'on again: one message, the three');
  assert.equal(h.count(FETCHING), fetches, 'no fetch');
  assert.equal(h.uncaught.length, 0);
});

test('Clay, re-bake and fetch never share the channel: each waits for the one before', (t) => {
  let hold = false;
  const { h } = bootBaked(t, UV_ONLY, {
    onSend: () => (hold ? 'hold' : 'ack'),
  });
  hold = true;
  const before = h.sends.length;
  const fetchesBefore = h.count(FETCHING);
  // Unticking the UV alert forces the fetch; the Bluetooth item ticked on the forecast
  // bar rides the Clay blob (the On demand cells), so the Clay send is a real one too.
  h.saveSettings({ statusTopOnDemandRightItems: '', statusForecastOnDemandLeftItems: 'bt' });
  h.advance(5 * 1000);
  assert.equal(h.sends.length - before, 1, 'only the Clay is on the channel');
  assert.equal(isWeatherMessage(h.held[0].dict), false, 'and it is the Clay');

  h.held[0].ack({});
  h.advance(5 * 1000);
  assert.equal(h.sends.length - before, 2, 'the ACK let exactly one more send out');
  assert.ok('ALERT_ENTRIES_UINT8' in h.held[1].dict, 'the status re-bake');
  assert.equal(h.count(FETCHING), fetchesBefore, 'no fetch while the re-bake is in flight');

  h.held[1].ack({});
  h.advance(5 * 1000);
  assert.equal(h.count(FETCHING), fetchesBefore + 1, 'its ACK started the forced fetch');
  assert.equal(h.held.length, 3, 'whose own send came last');
  assert.ok('FORECAST_START' in h.held[2].dict, 'the fetch\'s weather send');
  assert.equal(h.uncaught.length, 0);
});

test('a NACKed config-close Clay is re-delivered by the next minute tick', (t) => {
  // The Clay NACKs (a collision, a Bluetooth hiccup) but the forced fetch after
  // it still lands, so without a retry the watch ran the new alert entries
  // against the old thresholds blob until the next midnight or the next save.
  let nackClay = false;
  const { h } = bootBaked(t, placedOnly([]), {
    onSend: (d) => (nackClay && !isWeatherMessage(d) ? 'nack' : 'ack'),
  });
  nackClay = true;
  const before = h.sends.length;
  const clay = () => h.sends.slice(before).filter((d) => !isWeatherMessage(d));
  // Ticking the wind alert on the forecast bar changes the union (a forced fetch) and
  // the On demand cells (the Clay blob).
  h.saveSettings({ statusForecastOnDemandLeftItems: 'wind' });
  h.advance(5 * 1000);
  nackClay = false;
  assert.equal(clay().length, 1, 'the close sent Clay once, and it NACKed');
  assert.equal(h.count(FETCHED), 2, 'the forced fetch still landed');

  h.minutes(1);
  assert.equal(clay().length, 2, 'the next tick re-delivered the settings');
  assert.deepEqual(clay()[1].CLAY_THRESHOLDS_UINT8, clay()[0].CLAY_THRESHOLDS_UINT8,
    'the same blob, with the new On demand cells');
  h.minutes(2);
  assert.equal(clay().length, 2, 'its ACK ended the retries');
});
