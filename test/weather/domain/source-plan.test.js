// test/weather/domain/source-plan.test.js — what a fetch asks for, in order: the forecast,
// which the fetch requires, from the Provider; then each other provider a
// reading's row picks, for the readings it brings (the parts); then Open-Meteo for each reading
// the provider it came from lacks while the watch draws it: its UV-only request, and one request
// for the rest. Last, the calls a day the plan comes to.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const sourcePlan = require('../../../src/pkjs/weather/domain/source-plan.js');
const providerReadings = require('../../../src/pkjs/weather/domain/provider-readings.js');
const providerFactory = require('../../../src/pkjs/weather/adapter/provider-factory.js');

const UV_FILL = { provider: sourcePlan.FILL_PROVIDER, ask: 'uv', readings: ['uv'] };
const GAP_FILL = (readings) => ({ provider: sourcePlan.FILL_PROVIDER, ask: 'readings', readings: readings });
const ALL_DRAWN = ['humidity', 'dew', 'windDir', 'uv', 'cloud', 'pressure'];
const BERLIN = { lat: 52.52, lon: 13.405 };
// Every reading from one provider: what a forecast from it alone brings.
const allFrom = (provider) => Object.fromEntries(providerReadings.READING_IDS.map((id) => [id, provider]));
// The parts of an input's feeds.
const partsOf = (input, drawn) => sourcePlan.partSteps(sourcePlan.feedsOf(input, drawn), input.provider);
const PARIS = { lat: 48.857, lon: 2.352 };

// --- the fills ------------------------------------------------------------------------------

providerFactory.PROVIDER_IDS.forEach((id) => {
  test(id + ': the UV from Open-Meteo only when it sends none and the watch draws it', () => {
    assert.deepEqual(sourcePlan.fillSteps(allFrom(id), []), []);
    assert.deepEqual(sourcePlan.fillSteps(allFrom(id), ['uv']), providerReadings.serves(id, 'uv') ? [] : [UV_FILL]);
  });
});

test('DWD is the provider that sends no UV, so its UV is filled', () => {
  assert.deepEqual(sourcePlan.fillSteps(allFrom('dwd'), ALL_DRAWN), [UV_FILL]);
});

test('a provider the table does not know sends nothing it names, so its drawn UV is filled too', () => {
  assert.deepEqual(sourcePlan.fillSteps(allFrom('interface'), ['uv']), [UV_FILL]);
});

test('every reading a provider lacks is drawn-only, and Open-Meteo\'s request for them brings each but UV', () => {
  providerFactory.PROVIDER_IDS.forEach((id) => {
    const lacks = providerReadings.READING_IDS.filter((r) => !providerReadings.serves(id, r));
    assert.deepEqual(lacks.filter((r) => providerReadings.DRAWN_ONLY.indexOf(r) === -1), [], id);
  });
  const openmeteo = require('../../../src/pkjs/weather/adapter/providers/openmeteo.js');
  assert.deepEqual(Object.keys(openmeteo.FILL_FIELDS), providerReadings.DRAWN_ONLY.filter((r) => r !== 'uv'),
    'UV has its own request (fetchUvInto)');
});

test('Yandex\'s drawn readings come from one Open-Meteo request; those not drawn are not asked', () => {
  assert.deepEqual(sourcePlan.fillSteps(allFrom('yandex'), ALL_DRAWN),
    [GAP_FILL(['humidity', 'dew', 'windDir', 'cloud', 'pressure'])]);
  assert.deepEqual(sourcePlan.fillSteps(allFrom('yandex'), ['pressure', 'cloud']), [GAP_FILL(['cloud', 'pressure'])],
    'in the table\'s order');
  assert.deepEqual(sourcePlan.fillSteps(allFrom('yandex'), ['uv']), [], 'Yandex sends its own UV');
  assert.deepEqual(sourcePlan.fillSteps(allFrom('yandex'), []), [], 'nothing drawn');
});

test('a provider that sends a reading is never filled for it, drawn or not', () => {
  providerFactory.PROVIDER_IDS.forEach((id) => {
    const filled = sourcePlan.fillsOf(allFrom(id), ALL_DRAWN);
    assert.deepEqual(filled.filter((r) => providerReadings.serves(id, r)), [], id);
    assert.deepEqual(filled, providerReadings.READING_IDS.filter((r) => ALL_DRAWN.indexOf(r) !== -1
      && !providerReadings.serves(id, r)), id + ': every drawn reading it lacks');
  });
});

test('a reading is filled only while the watch draws it', () => {
  assert.deepEqual(sourcePlan.fillsOf(allFrom('dwd'), []), []);
  assert.deepEqual(sourcePlan.fillsOf(allFrom('dwd'), ['uv']), ['uv']);
});

// --- the reading picks -----------------------------------------------------------------------

const PICKS = { provider: 'metno', keyed: [], lat: BERLIN.lat, lon: BERLIN.lon };

test('each reading has its setting, and the stored picks name only the readings set to a provider', () => {
  assert.deepEqual(providerReadings.READING_IDS.map(sourcePlan.choiceKey), ['weatherSourceCurrentTemp',
    'weatherSourceCurrentFeels', 'weatherSourceCondition', 'weatherSourceHumidity', 'weatherSourceTemperature',
    'weatherSourceFeels',
    'weatherSourceDew', 'weatherSourceRainChance', 'weatherSourceRainAmount', 'weatherSourceWind', 'weatherSourceGust',
    'weatherSourceWindDir', 'weatherSourceUv', 'weatherSourceCloud', 'weatherSourcePressure']);
  assert.deepEqual(sourcePlan.choicesOf({ weatherSourceWind: 'dwd', weatherSourceUv: '', weatherSourceDew: 7 }),
    { wind: 'dwd' });
  assert.deepEqual(sourcePlan.choicesOf(null), {});
  assert.deepEqual(sourcePlan.keyedOf({ owmApiKey: 'k', tomorrowioApiKey: '', yandexApiKey: 'y' }),
    ['openweathermap', 'yandex']);
  assert.deepEqual(sourcePlan.keyedOf({ owmApiKey: '  ', yandexApiKey: ' y ' }), ['yandex'],
    'a key of blanks is none: the providers trim theirs');
});

test('the settings say where the weather comes from: the picks and the stored keys', () => {
  assert.deepEqual(sourcePlan.sourcesOf({ weatherSourceWind: 'dwd', owmApiKey: 'k' }),
    { choices: { wind: 'dwd' }, keyed: ['openweathermap'] });
  assert.deepEqual(sourcePlan.sourcesOf(null), { choices: {}, keyed: [] });
  assert.deepEqual(sourcePlan.inputOf({ provider: 'dwd', weatherSourceRainAmount: 'metno' }),
    { provider: 'dwd', model: 'ecmwf_ifs025', choices: { rainAmount: 'metno' }, keyed: [] },
    'the page\'s input: no place');
  assert.equal(sourcePlan.inputOf({ provider: 'openmeteo', openMeteoModel: 'chmi_aladin_seamless' }).model,
    'chmi_aladin_seamless', 'Open-Meteo\'s weather model while it is the Provider');
});

test('a precipitation amount the Provider\'s weather model leaves out comes from its pick, or from nowhere', () => {
  const aladin = { provider: 'openmeteo', model: 'chmi_aladin_seamless', keyed: [], choices: {} };
  assert.equal(sourcePlan.feedsOf(aladin, ALL_DRAWN).rainAmount, 'openmeteo', 'no pick: the Provider\'s, empty');
  assert.deepEqual(sourcePlan.fillSteps(sourcePlan.feedsOf(aladin, ALL_DRAWN), ALL_DRAWN), [],
    'no fill brings it');
  const picked = Object.assign({}, aladin, BERLIN, { choices: { rainAmount: 'dwd' } });
  assert.equal(sourcePlan.feedsOf(picked, []).rainAmount, 'dwd');
  assert.deepEqual(partsOf(picked, []), [{ provider: 'dwd', readings: ['rainAmount'] }]);
  const dwdProvider = { provider: 'dwd', model: 'ecmwf_ifs025', keyed: [], choices: { rainAmount: 'openmeteo' } };
  assert.equal(sourcePlan.feedsOf(dwdProvider, []).rainAmount, 'openmeteo',
    'Open-Meteo as a pick answers with the default, which brings one');
});

test('Yandex\'s humidity now comes from Open-Meteo while a Humidity slot shows it, as DWD\'s UV does', () => {
  const yandex = { provider: 'yandex', keyed: ['yandex'], choices: {} };
  assert.equal(sourcePlan.feedsOf(yandex, ['humidity']).humidity, 'yandex', 'no pick: the Provider\'s, filled');
  assert.deepEqual(sourcePlan.fillSteps(sourcePlan.feedsOf(yandex, ['humidity']), ['humidity']),
    [GAP_FILL(['humidity'])]);
  assert.deepEqual(sourcePlan.fillSteps(sourcePlan.feedsOf(yandex, []), []), [], 'no Humidity slot: nothing asked');
  // A pick is asked for it only while a slot shows it too.
  const picked = Object.assign({}, yandex, BERLIN, { choices: { humidity: 'metno' } });
  assert.equal(sourcePlan.feedsOf(picked, ['humidity']).humidity, 'metno');
  assert.deepEqual(partsOf(picked, ['humidity']), [{ provider: 'metno', readings: ['humidity'] }]);
  assert.equal(sourcePlan.feedsOf(picked, []).humidity, 'yandex', 'no Humidity slot: its pick is not asked');
  assert.deepEqual(partsOf(picked, []), []);
});

test('the settings the sources are read from are every key a read touches', () => {
  const read = new Set();
  const spy = new Proxy({}, { get: (target, k) => { if (typeof k === 'string') { read.add(k); } return undefined; } });
  sourcePlan.sourcesOf(spy);
  assert.deepEqual([...read].sort(), sourcePlan.SETTINGS_KEYS.slice().sort());
});

test('a reading\'s pick where it can bring it, else the Provider\'s', () => {
  const by = sourcePlan.feedsOf(Object.assign({}, PICKS, { keyed: ['tomorrowio'],
    choices: { temperature: 'dwd', wind: 'tomorrowio', uv: 'openweathermap', cloud: 'yandex', dew: 'nowhere' } }),
  ALL_DRAWN);
  assert.equal(by.temperature, 'dwd');
  assert.equal(by.wind, 'tomorrowio', 'a keyed provider with its key');
  assert.equal(by.uv, 'metno', 'OpenWeatherMap without its key');
  assert.equal(by.cloud, 'metno', 'Yandex sends no cloud cover');
  assert.equal(by.dew, 'metno', 'a provider the table does not know');
  assert.equal(by.rainChance, 'metno', 'no pick: the Provider\'s');
  assert.equal(by.gust, 'metno', 'the gusts are a reading of their own');
  const paris = sourcePlan.feedsOf(Object.assign({}, PICKS, PARIS, { choices: { wind: 'dwd' } }), []);
  assert.equal(paris.wind, 'metno', 'DWD outside its area');
  const page = sourcePlan.feedsOf({ provider: 'metno', keyed: [], choices: { wind: 'dwd' } }, []);
  assert.equal(page.wind, 'dwd', 'the settings page knows no place: no area check');
});

test('the parts: each other provider once, with the readings in use it brings', () => {
  const input = Object.assign({}, PICKS, { choices: { wind: 'dwd', uv: 'openmeteo', pressure: 'dwd', dew: 'openmeteo' } });
  const part = (provider, readings) => ({ provider: provider, readings: readings });
  assert.deepEqual(partsOf(input, ALL_DRAWN), [part('openmeteo', ['dew', 'uv']),
    part('dwd', ['wind', 'pressure'])]);
  assert.deepEqual(partsOf(input, ['windDir', 'cloud', 'pressure']),
    [part('dwd', ['wind', 'pressure'])], 'a reading the watch does not draw asks nobody');
  assert.deepEqual(partsOf(Object.assign({}, PICKS, { choices: { temperature: 'metno' } }), ALL_DRAWN), [],
    'a pick of the Provider itself is no part');
  assert.deepEqual(partsOf(Object.assign({}, PICKS, { choices: {} }), ALL_DRAWN), []);
});

test('a reading follows its own provider while nothing fails, sent or not; a part asks only for what it sends', () => {
  const dwdPicker = Object.assign({}, PICKS, { provider: 'dwd', choices: { temperature: 'metno', rainChance: 'metno',
    wind: 'metno', condition: 'metno' } });
  const feeds = sourcePlan.feedsOf(dwdPicker, ['uv']);
  assert.equal(feeds.uv, 'dwd', 'UV follows the Provider\'s DWD, which sends none: it is filled');
  assert.equal(feeds.temperature, 'metno');
  assert.equal(feeds.cloud, 'dwd', 'a reading the watch does not draw stays the Provider\'s');
  assert.deepEqual(partsOf(dwdPicker, ['uv']), [{ provider: 'metno',
    readings: ['condition', 'temperature', 'rainChance', 'wind'] }], 'no part asks DWD for UV it lacks');
  assert.deepEqual(sourcePlan.fillSteps(feeds, ['uv']), [UV_FILL]);
});

test('a fill from a provider whose forecast the refresh holds asks nothing', () => {
  const yandex = page({ provider: 'yandex', keyed: ['yandex'], choices: { rainAmount: 'openmeteo' } });
  assert.deepEqual(sourcePlan.refreshRequests(yandex, ['uv', 'cloud']), { yandex: 1, openmeteo: 3 },
    'the rain part\'s forecast brings the cloud cover');
  const dwd = page({ provider: 'dwd', choices: { rainChance: 'openmeteo' } });
  assert.deepEqual(sourcePlan.callsPerDay(dwd, ['uv'], 15, 0), { dwd: 192, openmeteo: 288 },
    'and DWD\'s UV: no UV-only fill');
});

test('the fills follow each reading\'s own provider', () => {
  const feeds = Object.assign(allFrom('yandex'), { cloud: 'dwd', uv: 'dwd' });
  assert.deepEqual(sourcePlan.fillSteps(feeds, ALL_DRAWN), [UV_FILL, GAP_FILL(['humidity', 'dew', 'windDir',
    'pressure'])], 'DWD\'s cloud cover is its own, its UV is filled, and Yandex\'s other gaps');
});

// --- the calls a day ------------------------------------------------------------------------
// test/weather/application/fetch-sources.test.js runs a day of updates through the engine
// against these counts.

const drawnReadings = require('../../../src/pkjs/weather/domain/drawn-readings.js');
// The settings page's input: no place, and what the settings hold.
const ON_PAGE = { provider: 'openmeteo', keyed: [] };
const page = (over) => Object.assign({}, ON_PAGE, over);

test('a fetch uses a drawn-only reading while the watch draws it, the others always', () => {
  const always = ['currentTemp', 'currentFeels', 'condition', 'temperature', 'feels', 'rainChance',
    'rainAmount', 'wind', 'gust'];
  // Every reading picked from Met.no under DWD: a reading in use follows its pick.
  const everyPick = page({ provider: 'dwd', choices: allFrom('metno') });
  const used = (drawn) => {
    const feeds = sourcePlan.feedsOf(everyPick, drawn);
    return Object.keys(feeds).filter((id) => feeds[id] === 'metno');
  };
  assert.deepEqual(used([]), always);
  assert.deepEqual(used(['cloud', 'uv']), always.concat(['uv', 'cloud']));
  assert.deepEqual(used(['humidity']), ['currentTemp', 'currentFeels', 'condition', 'humidity'].concat(always.slice(3)),
    'the humidity now while a Humidity slot shows it');
  assert.deepEqual(providerReadings.DRAWN_ONLY, drawnReadings.READING_IDS,
    'the drawn-only readings are the ones drawn-readings.js has a rule for');
});

test('a refresh asks the Provider, each part\'s provider and the fill request; the UV-only fill is counted apart', () => {
  assert.deepEqual(sourcePlan.refreshRequests(page({}), ['uv']), { openmeteo: 3 }, 'its own UV request');
  assert.deepEqual(sourcePlan.refreshRequests(page({}), []), { openmeteo: 2 });
  assert.deepEqual(sourcePlan.refreshRequests(page({ provider: 'dwd' }), ['uv']), { dwd: 2 });
  assert.deepEqual(sourcePlan.refreshRequests(page({ provider: 'yandex', keyed: ['yandex'] }), ['cloud', 'dew']),
    { yandex: 1, openmeteo: 1 }, 'one request for every reading it lacks');
  assert.deepEqual(sourcePlan.refreshRequests(page({ provider: 'metno',
    choices: { temperature: 'dwd', wind: 'dwd', rainAmount: 'openmeteo' } }), []),
  { metno: 1, dwd: 2, openmeteo: 2 }, 'one fetch for each provider a reading in use comes from');
  assert.deepEqual(sourcePlan.refreshRequests(page({ provider: 'metno', choices: {} }), ALL_DRAWN),
    sourcePlan.refreshRequests(page({ provider: 'metno' }), ALL_DRAWN), 'no pick anywhere: the provider alone');
});

test('a weather model without a chance costs Open-Meteo one request more a refresh', () => {
  assert.deepEqual(sourcePlan.refreshRequests(page({ model: 'jma_seamless' }), ['uv']), { openmeteo: 4 });
  assert.deepEqual(sourcePlan.refreshRequests(page({ model: 'meteofrance_seamless' }), []), { openmeteo: 3 });
  assert.deepEqual(sourcePlan.refreshRequests(page({ model: 'chmi_aladin_seamless' }), []), { openmeteo: 2 });
  assert.deepEqual(sourcePlan.callsPerDay(page({ model: 'jma_seamless' }), [], 15, 0), { openmeteo: 288 });
});

test('a day is the update interval\'s refreshes outside the Battery saver\'s window', () => {
  assert.equal(sourcePlan.refreshesPerDay(15, 0), 96);
  assert.equal(sourcePlan.refreshesPerDay(5, 0), 288);
  assert.equal(sourcePlan.refreshesPerDay(60, 0), 24);
  assert.equal(sourcePlan.refreshesPerDay(15, 9), 60, '22:00 to 7:00');
  assert.deepEqual(sourcePlan.callsPerDay(page({ provider: 'metno' }), ['uv'], 15, 9), { metno: 60 });
});

test('the UV-only fill asks at the first refresh after its last answer stopped serving', () => {
  assert.equal(sourcePlan.UV_REUSE_MS, 3 * 60 * 60 * 1000, 'three hours (forecast-snapshot.js serves it as long)');
  const uvCalls = (intervalMin, pauseHours) =>
    sourcePlan.callsPerDay(page({ provider: 'dwd' }), ['uv'], intervalMin, pauseHours).openmeteo;
  assert.equal(uvCalls(15, 0), 8, 'every 13th refresh: one at exactly three hours still reuses it');
  assert.equal(uvCalls(60, 0), 6, 'every fourth hour');
  assert.equal(uvCalls(5, 0), 8);
  assert.equal(uvCalls(60, 9), 4, 'fifteen hours awake');
  assert.deepEqual(sourcePlan.callsPerDay(page({ provider: 'dwd' }), ['uv'], 15, 0), { dwd: 192, openmeteo: 8 });
  assert.deepEqual(sourcePlan.callsPerDay(page({ provider: 'dwd' }), [], 15, 0), { dwd: 192 }, 'UV not drawn');
});

// --- the days fill --------------------------------------------------------------------------

const hourlyWindow = require('../../../src/pkjs/weather/domain/hourly-window.js');
const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');
const DAYS_FILL = (readings) => ({ provider: sourcePlan.FILL_PROVIDER, ask: 'days', readings: readings });
const onDays = (over) => page(Object.assign({ days: true, keyed: ['openweathermap', 'tomorrowio', 'yandex'] }, over));

test('the days fill: one Open-Meteo request for the readings the days read, while a screen shows them', () => {
  assert.equal(sourcePlan.daysStep(false, ALL_DRAWN, true), null);
  assert.deepEqual(sourcePlan.daysStep(true, [], false),
    DAYS_FILL(['temperature', 'rainChance', 'rainAmount', 'wind', 'gust']));
  assert.deepEqual(sourcePlan.daysStep(true, ['cloud'], true),
    DAYS_FILL(['temperature', 'feels', 'rainChance', 'rainAmount', 'wind', 'gust', 'cloud']),
    'the feels-like while it is fetched, a drawn-only reading while the watch draws it');
  assert.deepEqual(sourcePlan.daysStep(true, ALL_DRAWN, true), DAYS_FILL(sourcePlan.DAYS_READINGS));
  assert.equal(sourcePlan.DAYS_REUSE_MS, sourcePlan.UV_REUSE_MS);
});

test('the days read DAYS_REACH_HOURS from the hour after local midnight, one fewer each hour after', () => {
  const days = fetchOptions.defaults({ days: true });
  const at = (hour) => new Date(2026, 11, 7, hour, 10).getTime() / 1000;
  assert.equal(hourlyWindow.fetchHours(days, at(0)), sourcePlan.DAYS_REACH_HOURS);
  assert.equal(hourlyWindow.fetchHours(days, at(4)), sourcePlan.DAYS_REACH_HOURS - 4);
  assert.equal(hourlyWindow.fetchHours(days, at(23)), sourcePlan.DAYS_REACH_HOURS - 23);
});

test('the days fill asks in the hours the temperature\'s provider stops short: tomorrow.io 5, OpenWeatherMap 3', () => {
  const short = (input) => sourcePlan.daysShortHours(input, sourcePlan.feedsOf(input, []));
  assert.equal(short(onDays({ provider: 'tomorrowio' })), 5, '118 hours');
  assert.equal(short(onDays({ provider: 'openweathermap' })), 3, '120 hours');
  ['dwd', 'metno', 'openmeteo', 'wunderground', 'yandex'].forEach((id) => {
    assert.equal(short(onDays({ provider: id })), 0, id + ' reaches the days');
  });
  assert.equal(short(onDays({ provider: 'metno', choices: { temperature: 'tomorrowio' } })), 5,
    'the temperature\'s provider, picked or not');
  assert.equal(short(onDays({ provider: 'tomorrowio', choices: { temperature: 'metno' } })), 0);
  assert.equal(short(page({ provider: 'tomorrowio', keyed: ['tomorrowio'] })), 0, 'without the days');
});

test('with the days a refresh asks OpenWeatherMap\'s 3-hourly forecast and Weather Underground\'s daily one more', () => {
  assert.deepEqual(sourcePlan.refreshRequests(onDays({ provider: 'openweathermap' }), []), { openweathermap: 2 });
  assert.deepEqual(sourcePlan.refreshRequests(onDays({ provider: 'wunderground' }), []), { wunderground: 3 });
  assert.deepEqual(sourcePlan.refreshRequests(onDays({ provider: 'tomorrowio' }), []), { tomorrowio: 1 },
    'the days fill asks only in the night\'s first hours: callsPerDay counts it');
  ['dwd', 'metno', 'openmeteo', 'yandex'].forEach((id) => {
    assert.deepEqual(sourcePlan.refreshRequests(onDays({ provider: id }), ['uv']),
      sourcePlan.refreshRequests(onDays({ provider: id, days: false }), ['uv']), id);
  });
});

test('the days fill\'s calls a day: one at the first short refresh, again after its answer stopped serving', () => {
  const calls = (over, intervalMin, pauseHours) => sourcePlan.callsPerDay(onDays(over), [], intervalMin, pauseHours || 0);
  assert.deepEqual(calls({ provider: 'tomorrowio' }, 15), { tomorrowio: 96, openmeteo: 2 },
    '20 refreshes in 5 hours, one answer serving 13');
  assert.deepEqual(calls({ provider: 'tomorrowio' }, 60), { tomorrowio: 24, openmeteo: 2 });
  assert.deepEqual(calls({ provider: 'tomorrowio' }, 180), { tomorrowio: 8, openmeteo: 1 });
  assert.deepEqual(calls({ provider: 'openweathermap' }, 15), { openweathermap: 192, openmeteo: 1 });
  assert.deepEqual(calls({ provider: 'openweathermap' }, 15, 9), { openweathermap: 120, openmeteo: 1 },
    'counted as awake: the Battery saver\'s window may not hold the night\'s first hours');
  assert.deepEqual(calls({ provider: 'wunderground' }, 15), { wunderground: 288 });
  assert.deepEqual(calls({ provider: 'tomorrowio', choices: { rainAmount: 'openmeteo' } }, 15),
    { tomorrowio: 96, openmeteo: 192 }, 'laid on from the Open-Meteo forecast the refresh holds');
  assert.equal(sourcePlan.daysFilled(onDays({ provider: 'tomorrowio' }), []), true);
  assert.equal(sourcePlan.daysFilled(onDays({ provider: 'tomorrowio', choices: { rainAmount: 'openmeteo' } }), []), false);
  assert.equal(sourcePlan.daysFilled(onDays({ provider: 'tomorrowio', days: false }), []), false);
  assert.equal(sourcePlan.daysFilled(onDays({ provider: 'metno' }), []), false);
});
