'use strict';
// The data sources' credits their terms ask for, where the page shows their data and in
// Setup › Privacy & data sources (the store listing points there).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const walk = require('../../../src/pkjs/config-ui/lib/schema-walk.js');

/** @returns {Object[]} Every item of the schema. */
function items() {
  const out = [];
  walk.eachItem(schema, (item) => { out.push(item); });
  return out;
}
const byKey = (key) => items().find((i) => i.messageKey === key);

test('Tomorrow.io is credited wherever it can be picked', () => {
  assert.match(byKey('provider').hintByValue.tomorrowio, /Powered by <a [^>]*tomorrow\.io[^>]*>Tomorrow\.io<\/a>/);
  assert.match(byKey('radarSource').hintByValue.tomorrowio, /Powered by <a [^>]*tomorrow\.io[^>]*>Tomorrow\.io<\/a>/);
});

test('the air quality sources and the place search name their data', () => {
  const aqi = byKey('aqiSource').hintByValue;
  assert.match(aqi.openmeteo, /Copernicus Atmosphere Monitoring Service/);
  assert.match(aqi.waqi, /World Air Quality Index Project and the environmental agencies/);
  assert.match(aqi.auto, /Copernicus/);
  assert.match(aqi.auto, /World Air Quality Index Project/);
  assert.match(byKey('location').hint, /Search by <a [^>]*locationiq\.com[^>]*>LocationIQ\.com<\/a>/);
});

test('Setup lists the privacy summary, every data source with its licence and the icon libraries', () => {
  const setup = schema.tabs.find((t) => t.id === 'setup');
  const privacy = setup.sections.find((s) => s.id === 'privacy');
  // Read-only rows: a label over grey text, as the telemetry switch above them reads.
  const rows = privacy.items.filter((i) => i.type === 'readout');
  assert.deepEqual(rows.map((i) => i.label), ['Privacy', 'Data sources', 'Icons']);
  const texts = rows.map((i) => i.hint).join('\n');
  ['Open-Meteo.com', 'MET Norway', 'Deutscher Wetterdienst', 'OpenWeather', 'Tomorrow.io', 'Weather Underground',
    'Yandex Weather', 'Rainbow.ai', 'Copernicus Atmosphere Monitoring Service', 'World Air Quality Index Project',
    'powered by Esri', 'LocationIQ.com', 'GeoNames', 'Nager.Date', 'CC BY 4.0', '&copy; OpenWeather',
    'never sends your location'].forEach((name) => assert.ok(texts.indexOf(name) !== -1, name));
  // The libraries the watch's drawings and the page's outlines are adapted from, each with its
  // holder and licence as scripts/pixel-icons/THIRD_PARTY.md gives them.
  assert.equal(rows[2].hint, 'Many icons are adapted from Tabler Icons &copy; Paweł Kuna (MIT License) and Lucide '
    + '&copy; Lucide Icons and Contributors (ISC License).');
  const notes = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'scripts', 'pixel-icons', 'THIRD_PARTY.md'), 'utf8');
  [['Tabler Icons', 'MIT License'], ['Lucide', 'ISC License']].forEach(([library, licence]) => {
    const section = notes.split('\n## ').find((part) => part.indexOf(library + ' (') === 0);
    const holder = /Copyright \(c\) [0-9-]+(?:present)? (.+)/.exec(section)[1];
    assert.ok(section.indexOf(licence) !== -1, library + ': ' + licence);
    assert.ok(rows[2].hint.indexOf(library + ' &copy; ' + holder + ' (' + licence + ')') !== -1, library + ': ' + holder);
  });
});

// Telemetry's header also counts the settings page's warnings by kind (telemetry-settings.js
// warningsCode), which say what keeps the phone from what it was set up to do: the texts that say what
// it sends name them, on the page and in the README.
test('what telemetry sends names the warnings it counts, on the page and in the README', () => {
  const setup = schema.tabs.find((t) => t.id === 'setup');
  const privacy = setup.sections.find((s) => s.id === 'privacy').items.find((i) => i.label === 'Privacy');
  const sends = (text) => text.slice(0, text.indexOf('. It never sends'));
  const words = 'how many of each kind of warning the settings page shows';
  assert.ok(sends(privacy.hint).endsWith(', which settings are used, and ' + words), privacy.hint);
  const readme = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'README.md'), 'utf8');
  const section = readme.split('\n## ').find((part) => part.indexOf('Privacy and data sources\n') === 0);
  assert.ok(sends(section).endsWith(', which settings are used and ' + words), section);
});

test('the telemetry switch sits in Setup › Privacy & data sources, above what it sends, not in Misc', () => {
  const setup = schema.tabs.find((t) => t.id === 'setup');
  const privacy = setup.sections.find((s) => s.id === 'privacy');
  assert.equal(privacy.items[0].messageKey, 'telemetryEnabled', 'the card opens with the switch');
  assert.equal(privacy.items[0].defaultValue, true);
  const misc = setup.sections.find((s) => s.id === 'about');
  assert.ok(!misc.items.some((i) => i.messageKey === 'telemetryEnabled'), 'no longer in Misc');
});
