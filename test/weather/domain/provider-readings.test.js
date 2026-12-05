// test/weather/domain/provider-readings.test.js — the table of what each provider serves
// (provider-readings.js) against the code it describes: the mapped-key vocabulary, the provider
// factory, and each adapter's own mapping and requests. Every provider fetches from
// test/helpers/provider-world.js, where only its own hosts answer (DWD's UV from Open-Meteo is
// refused, so DWD shows what it sends itself), with UV and the feels-like asked for.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const world = require('../../helpers/provider-world.js');
const readings = require('../../../src/pkjs/weather/domain/provider-readings.js');
const forecastModel = require('../../../src/pkjs/weather/domain/forecast-model.js');
const providerFactory = require('../../../src/pkjs/weather/adapter/provider-factory.js');
const openMeteoModels = require('../../../src/pkjs/weather/domain/open-meteo-models.js');

// The hosts each provider asks.
const HOSTS = {
  dwd: ['api.brightsky.dev'],
  openmeteo: ['api.open-meteo.com'],
  metno: ['api.met.no'],
  openweathermap: ['api.openweathermap.org'],
  tomorrowio: ['api.tomorrow.io'],
  wunderground: ['api.weather.com', 'www.wunderground.com'],
  yandex: ['api.weather.yandex.ru']
};

/**
 * One fetch of a provider's own data (withProviderData) in the world.
 * @param {string} id A provider id.
 * @param {boolean} withUv Whether the fetch asks for UV.
 * @param {string} [model] The Open-Meteo weather model; the default when absent.
 * @returns {{provider: Object, outcome: string, requests: string[]}} The instance after it.
 */
function fetchOwn(id, withUv, model) {
  const own = (url) => HOSTS[id].indexOf(new URL(url).host) !== -1;
  return world.inWorld({ platform: 'basalt' }, ({ mod, requests }) => {
    // A key Weather Underground fetched before, so it asks only for the weather.
    localStorage.setItem(mod('settings/domain/storage-keys.js').WU_API_KEY, 'stored-key');
    const provider = mod('weather/adapter/provider-factory.js').createProvider(id, world.KEYS);
    provider.options = mod('weather/domain/fetch-options.js').defaults({ fetchUv: withUv, fetchFeels: true, dayPeakCodes: [],
      openMeteoModel: model || openMeteoModels.DEFAULT });
    let outcome = 'pending';
    provider.withProviderData(world.PLACE.lat, world.PLACE.lon, false,
      () => { outcome = 'ok'; }, (f) => { outcome = 'failed ' + JSON.stringify(f); });
    return { provider: provider, outcome: outcome, requests: requests.filter((r) => own(r.split(' ')[1])) };
  }, { answers: own });
}

/**
 * @param {*} value A field of a provider after its fetch.
 * @returns {boolean} Whether it holds a reading: a series with a non-zero number, or a value.
 */
function holdsReading(value) {
  if (Array.isArray(value)) { return value.some((x) => typeof x === 'number' && isFinite(x) && x !== 0); }
  return value !== null && value !== undefined;
}

/**
 * @param {Object} provider A provider after its fetch.
 * @returns {string[]} The readings it sent, in the table's order: each whose fields the instance
 *   keeps all hold a reading.
 */
function sentReadings(provider) {
  return readings.READING_IDS.filter((reading) => readings.keysOf(reading)
    .filter((k) => forecastModel.ADOPTED_KEYS.indexOf(k) !== -1)   // the fields the instance keeps
    .every((k) => holdsReading(provider[k])));
}

/**
 * Check that a provider's fetch makes the requests its row counts, without UV and with it.
 * @param {string} id A provider id.
 * @param {string} [model] The Open-Meteo weather model.
 * @param {Object} [withUv] fetchOwn(id, true, model), where it is made already.
 * @returns {void}
 */
function assertRequests(id, model, withUv) {
  [false, true].forEach((uv) => {
    const { outcome, requests } = uv && withUv ? withUv : fetchOwn(id, uv, model);
    assert.equal(outcome, 'ok');
    assert.equal(requests.length, readings.requests(id, uv, model), 'UV ' + (uv ? 'on' : 'off') + ':\n'
      + requests.join('\n'));
  });
}

test('every key a forecast keeps belongs to exactly one reading; startTime and the sun times to none', () => {
  const keys = [].concat(...readings.READINGS.map((r) => readings.keysOf(r.id)));
  assert.equal(new Set(keys).size, keys.length, 'no key in two readings');
  assert.deepEqual(keys.slice().sort(),
    forecastModel.ADOPTED_KEYS.filter((k) => k !== 'startTime' && k !== 'sunTimes').sort(),
    'the feels-like inputs, which no forecast keeps, belong to none');
  assert.deepEqual(readings.READING_IDS, readings.READINGS.map((r) => r.id));
});

test('the values of the moment are the readings whose key holds no hours', () => {
  assert.deepEqual(readings.NOW, ['currentTemp', 'currentFeels', 'condition', 'humidity']);
  readings.READINGS.forEach((r) => {
    assert.equal(Boolean(r.now), forecastModel.HOURLY_KEYS.indexOf(r.key) === -1, r.id);
  });
});

test('the cloud cover carries its cover now beside its hours; every other reading is one key', () => {
  assert.deepEqual(readings.keysOf('cloud'), ['cloudTrend', 'currentCloud']);
  assert.equal(readings.keyOf('cloud'), 'cloudTrend', 'its hours, which a fill is held to');
  assert.deepEqual(readings.keysOf(['dew', 'cloud', 'pressure']), ['dewTrend', 'cloudTrend', 'currentCloud',
    'pressureTrend']);
  assert.equal(forecastModel.HOURLY_KEYS.indexOf('currentCloud'), -1, 'a value of the moment');
  readings.READINGS.filter((r) => r.id !== 'cloud').forEach((r) => {
    assert.deepEqual(readings.keysOf(r.id), [r.key], r.id);
  });
});

test('the table has a row for every provider the factory builds, and no other', () => {
  assert.deepEqual(Object.keys(readings.PROVIDERS).sort(), providerFactory.PROVIDER_IDS.slice().sort());
});

providerFactory.PROVIDER_IDS.forEach((id) => {
  test(id + ' sends exactly the readings its row lists', () => {
    const { provider, outcome } = fetchOwn(id, true);
    assert.equal(outcome, 'ok');
    const sent = sentReadings(provider);
    assert.deepEqual(sent, readings.PROVIDERS[id].readings);
    readings.READING_IDS.forEach((r) => { assert.equal(readings.serves(id, r), sent.indexOf(r) !== -1, r); });
  });

  test(id + ' makes the requests its row counts, with and without UV', () => {
    assertRequests(id);
  });

  test(id + ' takes its API key from the setting its row names', () => {
    const key = readings.keySetting(id);
    const settings = {};
    if (key) { settings[key] = 'the-key'; }
    assert.equal(providerFactory.createProvider(id, settings).apiKey, key ? 'the-key' : undefined);
  });
});

openMeteoModels.IDS.forEach((model) => {
  test('openmeteo with ' + model + ' sends the readings and makes the requests the table says', () => {
    const fetched = fetchOwn('openmeteo', true, model);
    assert.equal(fetched.outcome, 'ok');
    assert.deepEqual(sentReadings(fetched.provider), readings.readingsOf('openmeteo', model));
    assert.equal(readings.serves('openmeteo', 'rainAmount', model), openMeteoModels.bringsAmount(model));
    assertRequests('openmeteo', model, fetched);
  });
});

test('a weather model changes only what Open-Meteo sends', () => {
  assert.deepEqual(readings.readingsOf('dwd', 'chmi_aladin_seamless'), readings.PROVIDERS.dwd.readings);
  assert.equal(readings.requests('metno', false, 'jma_seamless'), 1);
  assert.deepEqual(readings.readingsOf('openmeteo'), readings.PROVIDERS.openmeteo.readings, 'the default\'s');
  assert.deepEqual(readings.readingsOf('nope', 'jma_seamless'), []);
});

test('the settings page\'s key rows name the same key settings as the table, for the same providers', () => {
  const pageRows = require('../../../src/pkjs/page/weather/keys/key-sources.js').provider.sources;
  const keyed = providerFactory.PROVIDER_IDS.filter((id) => readings.keySetting(id));
  assert.deepEqual(Object.keys(pageRows).sort(), keyed.sort());
  keyed.forEach((id) => { assert.equal(pageRows[id].keyField, readings.keySetting(id), id); });
});

test('DWD covers Germany and its neighbours only; the others cover everywhere', () => {
  assert.equal(readings.covers('dwd', 52.52, 13.405), true, 'Berlin');
  assert.equal(readings.covers('dwd', 47.37, 8.54), true, 'Zurich');
  assert.equal(readings.covers('dwd', 55.68, 12.57), true, 'Copenhagen');
  assert.equal(readings.covers('dwd', 59.91, 10.75), false, 'Oslo, north of the box');
  assert.equal(readings.covers('dwd', 44.49, 11.34), false, 'Bologna, south of it');
  assert.equal(readings.covers('dwd', 48.86, 2.35), false, 'Paris, west of it');
  assert.equal(readings.covers('dwd', 47.50, 19.04), false, 'Budapest, east of it');
  providerFactory.PROVIDER_IDS.filter((id) => !readings.PROVIDERS[id].area).forEach((id) => {
    assert.equal(readings.covers(id, -33.87, 151.21), true, id + ' in Sydney');
  });
});

test('a provider the table does not know serves nothing and covers nothing', () => {
  ['', 'constructor', 'toString', undefined, null].forEach((id) => {
    assert.equal(readings.serves(id, 'temperature'), false);
    assert.equal(readings.keySetting(id), null);
    assert.equal(readings.covers(id, 52.52, 13.405), false);
    assert.equal(readings.requests(id, true), 0);
  });
  assert.deepEqual(readings.keysOf('visibility'), []);
  assert.equal(readings.keyOf('visibility'), null);
  assert.equal(readings.keyOf('condition'), 'currentCondition');
});

test('the humidity now comes from every provider but Yandex, whose query asks for none', () => {
  assert.equal(readings.keyOf('humidity'), 'currentHumidity');
  providerFactory.PROVIDER_IDS.forEach((id) => {
    assert.equal(readings.serves(id, 'humidity'), id !== 'yandex', id);
  });
  openMeteoModels.IDS.forEach((model) => {
    assert.equal(readings.serves('openmeteo', 'humidity', model), true, model);
  });
});
