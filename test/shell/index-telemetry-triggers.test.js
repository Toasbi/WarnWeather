// test/shell/index-telemetry-triggers.test.js
// The settings-page telemetry triggers (telemetry.js onSettingsSaved and
// onSettingsOpened) count for nothing unless index.js calls them: the Save from
// webviewclosed, the open from showConfiguration. test/telemetry/adapter/telemetry.test.js covers the
// client's rules; this boots the REAL index.js and reads the batches off the network.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { HARNESS_NOW, bootIndex, healthyNetwork } = require('../helpers/index-harness.js');
const { TELEMETRY_REPORTED_KEY } = require('../../src/pkjs/settings/domain/storage-keys.js');

const HOUR_MS = 60 * 60 * 1000;
const INGEST = 'https://ingest.test/functions/v1/telemetry-ingest';

/**
 * Boot with telemetry on (a local package.json carries no endpoint) and let the
 * boot fetch queue its event.
 *
 * @param {Object} t node:test context.
 * @param {Object} [store] Extra localStorage entries.
 * @param {Object} [pebble] What the Pebble app offers besides the harness's (its permissions).
 * @returns {Object} Harness handles.
 */
function boot(t, store, pebble) {
  const pkg = require(path.resolve(__dirname, '..', '..', 'package.json'));
  const prev = pkg.telemetry;
  pkg.telemetry = { enabled: true, endpoint: INGEST };
  t.after(() => { pkg.telemetry = prev; });
  const h = bootIndex(t, {
    store: Object.assign({
      lastFetchSuccess: JSON.stringify({ time: new Date(HARNESS_NOW - 2 * HOUR_MS).toISOString() }),
    }, store || {}),
    network: (url) => (url === INGEST ? { status: 202, body: '{"ok":true}' } : healthyNetwork(url)),
  });
  Object.assign(global.Pebble, pebble || {});
  h.ready();
  h.advance(5 * 1000);
  assert.equal(h.count(/Successfully fetched weather/), 1, 'the boot fetch completed');
  return h;
}

/**
 * The telemetry batches posted so far.
 *
 * @param {Object} h Harness handles.
 * @returns {Object[]} Parsed batch bodies.
 */
function batches(h) {
  return h.requests.filter((r) => r.url === INGEST).map((r) => JSON.parse(r.body));
}

test('a new install is counted on its first Save, not on opening the settings', (t) => {
  const h = boot(t);
  assert.equal(batches(h).length, 0, 'one queued fetch is below both batch triggers');
  h.listeners.showConfiguration({});
  assert.equal(batches(h).length, 0, 'the open sends nothing before the first report');
  h.saveSettings({ startOnWeatherTab: true });
  const sent = batches(h);
  assert.equal(sent.length, 1, 'the Save sent the queue');
  assert.equal(sent[0].events.length, 1);
  assert.equal(sent[0].settings.startOnWeatherTab, true, 'headed by the saved settings');
  assert.equal(sent[0].watchInfo.platform, 'basalt');
  h.advance(1000);   // the ingest's 202
  assert.equal(h.store[TELEMETRY_REPORTED_KEY], '1');
  assert.equal(h.uncaught.length, 0);
});

// The Save's header counts the warnings as the Save leaves them (index.js: the header after the
// warnings list's OK, Don't show again and Show are kept): one hidden on that Save isn't counted,
// as the page lists it no more.
const NOTIFICATIONS_OFF = { permissions: { query: () => ({ then: (ok) => { ok('denied'); } }) } };

/**
 * The warnings field of the first Save's header, the page opened first with notifications off.
 * @param {Object} t node:test context. @param {Object} over What the page's Save brings.
 * @returns {string} The field.
 */
function savedWarnings(t, over) {
  const h = boot(t, {}, NOTIFICATIONS_OFF);
  h.listeners.showConfiguration({});
  h.saveSettings(over);
  const sent = batches(h);
  assert.equal(sent.length, 1, 'the Save sent the queue');
  return sent[0].settings.warnings;
}

test('the Save\'s header counts the warnings the page lists', (t) => {
  assert.equal(savedWarnings(t, {}), 's', 'notifications off');
});

test('the Save\'s header leaves out a warning that Save hid', (t) => {
  assert.equal(savedWarnings(t, { warningsAck: 'notifications=h' }), '', 'Don\'t show again on notifications off');
});

// ... and against the provider the Save leaves (index.js: the header after refreshProvider): a
// provider's notice is listed only for that provider (warnings.js), so one from the provider the
// Save switched away from isn't counted.
const notices = require('../../src/pkjs/notices/adapter/notices.js');
const { NOTICES_KEY } = require('../../src/pkjs/settings/domain/storage-keys.js');

/**
 * The warnings field of the first Save's header, Open-Meteo (the harness's provider) having
 * rate-limited the phone since the boot fetch.
 * @param {Object} t node:test context. @param {Object} over What the page's Save brings.
 * @returns {string} The field.
 */
function warningsAfterRateLimit(t, over) {
  const h = boot(t);
  const limit = notices.noticeForFailure({ stage: 'provider_data', code: 'status_429' }, 'Open-Meteo', HARNESS_NOW);
  assert.equal(limit.key, 'ratelimit');
  h.store[NOTICES_KEY] = JSON.stringify([limit]);
  h.saveSettings(over);
  const sent = batches(h);
  assert.equal(sent.length, 1, 'the Save sent the queue');
  return sent[0].settings.warnings;
}

test('the Save\'s header counts the notice of the provider it keeps', (t) => {
  assert.equal(warningsAfterRateLimit(t, {}), 'r', 'Open-Meteo\'s rate limit');
});

test('the Save\'s header leaves out the notice of the provider that Save switched away from', (t) => {
  assert.equal(warningsAfterRateLimit(t, { provider: 'metno' }), '', 'Met.no picked: Open-Meteo\'s rate limit isn\'t its');
});

test('turning telemetry off on that Save sends nothing', (t) => {
  const h = boot(t);
  h.saveSettings({ telemetryEnabled: false });
  assert.equal(batches(h).length, 0);
});

test('once reported, the first settings open of a UTC day sends the queue', (t) => {
  const h = boot(t, { [TELEMETRY_REPORTED_KEY]: '1' });
  h.listeners.showConfiguration({});
  const sent = batches(h);
  assert.equal(sent.length, 1, 'the open sent the queued fetch');
  assert.equal(sent[0].settings.fetchIntervalMin, 60, 'headed by the stored settings');
  h.advance(1000);
  h.minutes(61);   // the next hourly fetch queues another event
  assert.equal(h.count(/Successfully fetched weather/), 2);
  h.listeners.showConfiguration({});
  assert.equal(batches(h).length, 1, 'the second open that day sends nothing');
  assert.equal(h.uncaught.length, 0);
});
