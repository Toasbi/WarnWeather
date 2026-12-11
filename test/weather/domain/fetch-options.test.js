// test/weather/domain/fetch-options.test.js
// The per-fetch knobs as one value (src/pkjs/weather/domain/fetch-options.js): every
// default in DEFAULTS, and build() deriving the booleans from forecast-series'
// predicates on the RAW settings — null means "nothing selected", {} means "the
// default slot selection", which includes UV and AQI.
const test = require('node:test');
const { NOTHING_PLACED, placeOn } = require('../../helpers/on-demand.js');
const assert = require('node:assert/strict');
const fetchOptions = require('../../../src/pkjs/weather/domain/fetch-options.js');
const forecastSeries = require('../../../src/pkjs/weather/domain/forecast-series.js');

const KNOBS = ['fetchUv', 'fetchAqi', 'fetchPollen', 'pollenSource', 'fetchFeels', 'feelsFormula',
  'dayPeakCodes', 'windUnits', 'aqiScale', 'aqiSource', 'aqicnToken', 'forecastHours', 'drawn', 'sources',
  'openMeteoModel', 'days'];

test('DEFAULTS names every knob with its fail-safe default', () => {
  assert.deepEqual(Object.keys(fetchOptions.DEFAULTS).sort(), KNOBS.slice().sort());
  assert.deepEqual(fetchOptions.DEFAULTS, {
    fetchUv: false, fetchAqi: false, fetchPollen: false, pollenSource: 'cams', fetchFeels: true,
    feelsFormula: 'provider', dayPeakCodes: null, windUnits: 'kph',
    aqiScale: 'european', aqiSource: 'waqi', aqicnToken: '', forecastHours: 24, drawn: [],
    sources: { choices: {}, keyed: [] }, openMeteoModel: 'ecmwf_ifs025', days: false
  });
  assert.ok(Object.isFrozen(fetchOptions.DEFAULTS.drawn), 'one default list, shared by every defaults(), stays empty');
});

test('defaults() returns a fresh object with every key each call', () => {
  const a = fetchOptions.defaults();
  const b = fetchOptions.defaults();
  assert.notEqual(a, b);
  assert.notEqual(a, fetchOptions.DEFAULTS);
  assert.deepEqual(a, fetchOptions.DEFAULTS);
  a.fetchUv = true;
  assert.equal(b.fetchUv, false, 'mutating one result leaves the next untouched');
  assert.equal(fetchOptions.DEFAULTS.fetchUv, false, 'and DEFAULTS untouched');
});

test('defaults(overrides) applies the overrides\' own keys only', () => {
  const proto = { fetchAqi: true };
  const overrides = Object.create(proto);
  overrides.fetchUv = true;
  overrides.windUnits = 'mph';
  const out = fetchOptions.defaults(overrides);
  assert.equal(out.fetchUv, true);
  assert.equal(out.windUnits, 'mph');
  assert.equal(out.fetchAqi, false, 'an inherited key is not an override');
  assert.equal(out.feelsFormula, 'provider', 'untouched keys keep their default');
  assert.deepEqual(Object.keys(out).sort(), KNOBS.slice().sort());
});

test('build(null) requests nothing and keeps the string defaults', () => {
  const out = fetchOptions.build(null);
  assert.equal(out.fetchUv, false);
  assert.equal(out.fetchAqi, false);
  assert.equal(out.fetchPollen, false);
  assert.equal(out.fetchFeels, false, 'needsFeels(null) — nothing renders feels');
  assert.equal(out.feelsFormula, fetchOptions.DEFAULTS.feelsFormula);
  assert.equal(out.windUnits, fetchOptions.DEFAULTS.windUnits);
  assert.equal(out.aqiScale, fetchOptions.DEFAULTS.aqiScale);
  assert.equal(out.aqiSource, fetchOptions.DEFAULTS.aqiSource);
  assert.equal(out.aqicnToken, '');
  assert.deepEqual(out.dayPeakCodes, forecastSeries.dayPeakCodes(null));
});

test('build({}) takes UV and AQI from the default slot selection, not from DEFAULTS', () => {
  const out = fetchOptions.build(Object.assign({}, NOTHING_PLACED));
  assert.equal(out.fetchUv, true, 'the radar line\'s left slot defaults to UV');
  assert.equal(out.fetchAqi, true, 'the forecast line\'s right slot defaults to AQI');
  assert.equal(out.fetchPollen, false, 'no default slot shows pollen');
  assert.equal(out.feelsFormula, fetchOptions.DEFAULTS.feelsFormula);
  assert.equal(out.windUnits, fetchOptions.DEFAULTS.windUnits);
  assert.equal(out.aqiScale, fetchOptions.DEFAULTS.aqiScale);
  assert.equal(out.aqiSource, fetchOptions.DEFAULTS.aqiSource);
});

test('build\'s booleans are exactly forecast-series\' predicates on the raw settings', () => {
  const watch = { platform: 'basalt' };
  [
    null,
    {},
    { statusRadarLeft: 'empty' },
    { statusRadarLeft: 'empty', secondaryLine: 'uv' },
    { provider: 'dwd', statusRadarMid: 'pollen' },
    { tempSlotDisplay: 'feels' },
    { statusRadarMid: 'wind', windSlotDisplay: 'both' }
  ].forEach((s) => {
    [watch, { platform: 'aplite' }, null].forEach((wi) => {
      const out = fetchOptions.build(s, wi);
      const label = JSON.stringify([s, wi]);
      assert.equal(out.fetchUv, out.drawn.indexOf('uv') !== -1, 'fetchUv ' + label);
      assert.equal(out.fetchAqi, forecastSeries.needsAqi(s, wi), 'fetchAqi ' + label);
      assert.equal(out.fetchPollen, forecastSeries.needsPollen(s, wi), 'fetchPollen ' + label);
      assert.equal(out.fetchFeels, forecastSeries.needsFeels(s, wi), 'fetchFeels ' + label);
      assert.deepEqual(out.dayPeakCodes, forecastSeries.dayPeakCodes(s, wi), 'dayPeakCodes ' + label);
    });
  });
});

test('a UV slot flips fetchUv', () => {
  // Nothing placed: the default ticks would place the UV alert, which fetches UV too.
  const S = (extra) => Object.assign({}, NOTHING_PLACED, extra);
  assert.equal(fetchOptions.build(S({ statusRadarLeft: 'empty' })).fetchUv, false);
  assert.equal(fetchOptions.build(S({ statusRadarLeft: 'uv' })).fetchUv, true);
  assert.equal(fetchOptions.build(S({ statusRadarLeft: 'empty', statusTopLeft: 'uv' })).fetchUv, true);
});

test('pollen and the feels work follow their selections', () => {
  assert.equal(fetchOptions.build({ provider: 'dwd', statusRadarMid: 'pollen' }).fetchPollen, true);
  assert.equal(fetchOptions.build({ provider: 'openmeteo', statusRadarMid: 'pollen' }).fetchPollen, true,
    'every Provider has pollen');
  assert.equal(fetchOptions.build({ provider: 'openmeteo', statusRadarMid: 'wind', statusTopLeft: 'empty' })
    .fetchPollen, false);
  assert.equal(fetchOptions.build({ tempSlotDisplay: 'both' }).fetchFeels, true);
  assert.equal(fetchOptions.build({ tempSlotDisplay: 'actual' }).fetchFeels, false);
});

test('aqicnToken comes from env.waqiToken only', () => {
  assert.equal(fetchOptions.build({}, null, { waqiToken: 'TOKEN' }).aqicnToken, 'TOKEN');
  assert.equal(fetchOptions.build({ aqicnToken: 'FROM_SETTINGS' }).aqicnToken, '',
    'a settings key never supplies the build-injected token');
  assert.equal(fetchOptions.build({}, null, {}).aqicnToken, '');
  assert.equal(fetchOptions.build({}, null, { waqiToken: undefined }).aqicnToken, '');
  assert.equal(fetchOptions.build({}, null, null).aqicnToken, '');
});

test('the string knobs pass through when set and fall back to DEFAULTS when unset or empty', () => {
  const set = fetchOptions.build({ windUnits: 'knots', feelsFormula: 'steadman',
    aqiScale: 'us', aqiSource: 'openmeteo' });
  assert.equal(set.windUnits, 'knots');
  assert.equal(set.feelsFormula, 'steadman');
  assert.equal(set.aqiScale, 'us');
  assert.equal(set.aqiSource, 'openmeteo');
  const empty = fetchOptions.build({ windUnits: '', feelsFormula: '', aqiScale: '', aqiSource: '' });
  assert.equal(empty.windUnits, 'kph');
  assert.equal(empty.feelsFormula, 'provider');
  assert.equal(empty.aqiScale, 'european');
  assert.equal(empty.aqiSource, 'waqi');
});

test('build() returns every knob and a fresh object per call', () => {
  const a = fetchOptions.build({});
  const b = fetchOptions.build({});
  assert.deepEqual(Object.keys(a).sort(), KNOBS.slice().sort());
  assert.notEqual(a, b);
});

test('build() carries where the weather comes from, as the source plan reads the settings', () => {
  const sourcePlan = require('../../../src/pkjs/weather/domain/source-plan.js');
  [{ owmApiKey: 'k' }, { weatherSourceWind: 'dwd' }, null]
    .forEach((settings) => {
      assert.deepEqual(fetchOptions.build(settings).sources, sourcePlan.sourcesOf(settings), JSON.stringify(settings));
    });
  assert.ok(Object.isFrozen(fetchOptions.DEFAULTS.sources.choices) && Object.isFrozen(fetchOptions.DEFAULTS.sources.keyed));
});

test('build() carries the Open-Meteo weather model while Open-Meteo is the Provider, else the default', () => {
  const aladin = { provider: 'openmeteo', openMeteoModel: 'chmi_aladin_seamless' };
  assert.equal(fetchOptions.build(aladin).openMeteoModel, 'chmi_aladin_seamless');
  assert.equal(fetchOptions.build(Object.assign({}, aladin, { provider: 'dwd' })).openMeteoModel, 'ecmwf_ifs025',
    'Open-Meteo as a source of single readings answers with the default');
  assert.equal(fetchOptions.build({ provider: 'openmeteo', openMeteoModel: 'ncep_hrrr_conus' }).openMeteoModel,
    'ecmwf_ifs025', 'a model the table does not hold (one Open-Meteo retired) is the default');
  assert.equal(fetchOptions.build({ provider: 'openmeteo' }).openMeteoModel, 'ecmwf_ifs025', 'none stored');
  assert.equal(fetchOptions.build(null).openMeteoModel, 'ecmwf_ifs025', 'no settings');
});

test('build() asks the pollen source the Provider reads: the DWD\'s index with DWD, else the CAMS forecast', () => {
  assert.equal(fetchOptions.build({ provider: 'dwd' }).pollenSource, 'dwd');
  ['openmeteo', 'metno', 'yandex'].forEach((provider) => {
    assert.equal(fetchOptions.build({ provider: provider }).pollenSource, 'cams', provider);
  });
  assert.equal(fetchOptions.build(null).pollenSource, 'cams', 'no settings');
});

test('build() names the drawn readings (drawn-readings.js), and asks for UV exactly when it is one', () => {
  const drawnReadings = require('../../../src/pkjs/weather/domain/drawn-readings.js');
  const platform = require('../../../src/pkjs/config-ui/lib/platform.js');
  [{ secondaryLine: 'cloud', statusForecastMid: 'dew' }, { thirdLine: 'uv' }, {}].forEach((settings) => {
    const out = fetchOptions.build(settings, { platform: 'basalt' });
    assert.deepEqual(out.drawn, drawnReadings.drawn(settings, platform.computeEnv({ platform: 'basalt' })));
    assert.equal(out.fetchUv, out.drawn.indexOf('uv') !== -1, JSON.stringify(settings));
  });
  assert.ok(fetchOptions.build({ secondaryLine: 'cloud' }, { platform: 'basalt' }).drawn.indexOf('cloud') !== -1);
  assert.deepEqual(fetchOptions.build(null).drawn, [], 'no stored settings draw nothing');
});

test('a placed alert fetches its metric AND its day peaks with no slot showing it — not on aplite', () => {
  const none = Object.assign({ statusRadarLeft: 'empty', statusRadarMid: 'empty', statusRadarRight: 'empty',
    statusTopLeft: 'empty' }, NOTHING_PLACED);
  const off = fetchOptions.build(none);
  assert.equal(off.fetchUv, false, 'guard: no UV slot');
  assert.equal(off.fetchAqi, false, 'guard: no AQI slot');
  assert.deepEqual(off.dayPeakCodes, []);
  const placed = placeOn(Object.assign({ provider: 'dwd' }, none), 'forecast', 'left', 'uv,aqi,wind,pollen');
  const on = fetchOptions.build(placed, { platform: 'basalt' });
  assert.equal(on.fetchUv, true);
  assert.equal(on.fetchAqi, true);
  assert.equal(on.fetchPollen, true);
  assert.deepEqual(on.dayPeakCodes, ['uv', 'wind', 'aqi']);
  assert.deepEqual(fetchOptions.build(placed, null).dayPeakCodes, ['uv', 'wind', 'aqi'],
    'a missing watchInfo counts as capable');
  // A known aplite has no On demand: it fetches nothing for alerts.
  const aplite = fetchOptions.build(placed, { platform: 'aplite' });
  assert.equal(aplite.fetchUv, false);
  assert.equal(aplite.fetchAqi, false);
  assert.equal(aplite.fetchPollen, false);
  assert.deepEqual(aplite.dayPeakCodes, []);
  // A partial blob reads the default ticks (gust, UV, AQI and wind on the Watch Status
  // Bar): with no slot showing them it still fetches UV and AQI and keeps those four day
  // records — on purpose, the owner switched those alerts on for every install.
  const partial = { statusRadarLeft: 'empty', statusRadarMid: 'empty', statusRadarRight: 'empty',
    statusTopLeft: 'empty' };
  const dflt = fetchOptions.build(partial);
  assert.equal(dflt.fetchUv, true);
  assert.equal(dflt.fetchAqi, true);
  assert.deepEqual(dflt.dayPeakCodes, ['uv', 'wind', 'gust', 'aqi']);
  // Still exactly forecast-series' predicates.
  const s = placeOn(Object.assign({}, none), 'top', 'right', 'gust');
  assert.deepEqual(fetchOptions.build(s).dayPeakCodes, forecastSeries.dayPeakCodes(s));
});

test('forecastHours: the hours the stored span sends an emery (14 / 24 or 26 / 68), 24 on every other watch and an unknown one', () => {
  const emery = { platform: 'emery' };
  assert.equal(fetchOptions.build({ forecastHours: '48' }, emery).forecastHours, 68, 'the long span');
  assert.equal(fetchOptions.build({ forecastHours: '12' }, emery).forecastHours, 14);
  assert.equal(fetchOptions.build({ forecastHours: '24' }, emery).forecastHours, 24);
  assert.equal(fetchOptions.build({}, emery).forecastHours, 24, 'absent reads the default');
  assert.equal(fetchOptions.build({ forecastHours: '36' }, emery).forecastHours, 24, 'junk reads 24');
  assert.equal(fetchOptions.build(null, emery).forecastHours, 24, 'no settings');
  // 24 h with no left axis (the numbers On graph or Off): 26, to the screen's right edge.
  assert.equal(fetchOptions.build({ forecastAxisNumbers: 'graph' }, emery).forecastHours, 26);
  assert.equal(fetchOptions.build({ forecastHours: '24', forecastAxisNumbers: 'off' }, emery).forecastHours, 26);
  assert.equal(fetchOptions.build({ forecastHours: '24', forecastAxisNumbers: 'axis' }, emery).forecastHours, 24);
  assert.equal(fetchOptions.build({ forecastHours: '12', forecastAxisNumbers: 'off' }, emery).forecastHours, 14);
  assert.equal(fetchOptions.build({ forecastHours: '48', forecastAxisNumbers: 'off' }, emery).forecastHours, 68);
  ['basalt', 'diorite', 'flint', 'aplite'].forEach((platform) => {
    assert.equal(fetchOptions.build({ forecastHours: '48' }, { platform }).forecastHours, 24, platform);
    assert.equal(fetchOptions.build({ forecastHours: '12' }, { platform }).forecastHours, 24, platform);
    assert.equal(fetchOptions.build({ forecastAxisNumbers: 'off' }, { platform }).forecastHours, 24, platform);
  });
  assert.equal(fetchOptions.build({ forecastHours: '48' }, null).forecastHours, 24, 'an unknown watch');
  assert.equal(fetchOptions.build({ forecastAxisNumbers: 'off' }, null).forecastHours, 24, 'an unknown watch, no axis');
  assert.equal(fetchOptions.build({ forecastHours: '48' }).forecastHours, 24, 'no watchInfo');
});

// The options are all an adapter reads of the span (its URLs, its window, its polar pair), so
// equal options mean byte-identical requests and payloads: a stored '48' or '12' builds the
// very options a stored '24' does on every watch but an emery, and on a watch the phone cannot
// name. (Per-adapter proof against the pre-span-revision build: the adapters' own suites pin
// their 24 h URLs.)
test('forecastHours: off emery a stored 48 or 12 builds the same options as 24', () => {
  const s = { provider: 'openmeteo', fetchUv: true, secondaryLine: 'wind', thirdLine: 'gust' };
  ['basalt', 'diorite', 'flint', 'aplite', null].forEach((platform) => {
    const info = platform ? { platform } : null;
    const day = fetchOptions.build(Object.assign({}, s, { forecastHours: '24' }), info);
    ['48', '12'].forEach((v) => {
      assert.deepEqual(fetchOptions.build(Object.assign({}, s, { forecastHours: v }), info), day,
        String(platform) + ' ' + v);
    });
    // Nor does the left axis option (emery's 26 hours at 24 h with no axis).
    ['graph', 'off'].forEach((nums) => {
      assert.deepEqual(fetchOptions.build(Object.assign({}, s, { forecastAxisNumbers: nums }), info), day,
        String(platform) + ' ' + nums);
    });
  });
  // Emery at 24 builds the options every other watch builds.
  assert.deepEqual(fetchOptions.build(Object.assign({}, s, { forecastHours: '24' }), { platform: 'emery' }),
    fetchOptions.build(Object.assign({}, s, { forecastHours: '48' }), { platform: 'basalt' }));
});
