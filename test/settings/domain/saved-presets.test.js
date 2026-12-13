// test/settings/domain/saved-presets.test.js
// A preset's shape and its text (settings/domain/saved-presets.js): what every side keeps, what a text
// reads as, and what it never lets in, whatever a text or a stored list holds. Which settings a
// preset holds and which values fit them is the page's (test/page/settings/saved-presets-look.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const privateSettings = require('../../../src/pkjs/settings/domain/private-settings.js');
const { inlineScriptLiteral } = require('../../../src/pkjs/config-ui/index.js');

const RAIN = { name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev',
  values: { layoutPreset: 'custom', viewCount: '2', statusBar4Name: 'Rain', radarColor: 'white', boldTime: true, n: 3 } };
// RAIN as a text reads: the user's own (no id).
const RAIN_READ = Object.assign({ id: '' }, RAIN);

test('a preset travels as a header line people can read, then its JSON', () => {
  const text = presets.toText(RAIN);
  const lines = text.split('\n');
  assert.equal(lines[0], 'WarnWeather preset, format 1, v3.6.0 dev, watch emery');
  assert.deepEqual(JSON.parse(lines.slice(1).join('\n')), Object.assign({ format: 1 }, RAIN));
  assert.ok(lines.indexOf('  "statusBar4Name": "Rain",') !== -1, 'one setting a line');
  assert.deepEqual(presets.fromText(text), { preset: RAIN_READ, error: '' });
  assert.equal(presets.toText({ name: 'A', watch: '', version: '', build: '', values: {} }).split('\n')[0],
    'WarnWeather preset, format 1', 'a header names only what the preset knows');
});

test('a text reads from its JSON alone, wherever it sits in what was pasted', () => {
  const json = presets.toText(RAIN).split('\n').slice(1).join('\n');
  assert.deepEqual(presets.fromText(json).preset, RAIN_READ, 'the JSON without its header');
  assert.deepEqual(presets.fromText('Try this one:\n' + presets.toText(RAIN) + '\nThanks!').preset, RAIN_READ,
    'a message around it');
  const curled = json.replace(/"/g, (q, at) => (at % 2 ? '“' : '”'));
  assert.deepEqual(presets.fromText(curled).preset, RAIN_READ, 'quotes a keyboard curled');
});

test('a text that holds no preset says why: empty, unreadable, or newer', () => {
  assert.equal(presets.fromText('').error, 'empty');
  assert.equal(presets.fromText('  \n\t').error, 'empty');
  assert.equal(presets.fromText(null).error, 'empty');
  ['hello', '{', '{"format": 1, "values": {}', '[1, 2]', '{"values": {}}', '{"format": "1", "values": {}}',
    '{"format": 1.5, "values": {}}', '{"format": 0, "values": {}}', '{"format": 1}', '{"format": 1, "values": []}',
    '{"format": 1, "values": "a=b"}', '{"format": 1, "values": null}']
    .forEach((text) => assert.equal(presets.fromText(text).error, 'unreadable', text));
  assert.equal(presets.fromText('{"format": 2, "name": "From later", "values": {}}').error, 'newer');
  assert.equal(presets.fromText('x'.repeat(presets.TEXT_MAX) + '{"format":1,"values":{}}').error, 'unreadable',
    'a text longer than any preset');
});

test('a hostile text keeps nothing but plain values of settings-shaped keys, and no private setting', () => {
  const hostile = '{"format": 1, "name": ' + JSON.stringify('Evil\u0000\n\tpreset' + ' x'.repeat(40))
    + ', "watch": "../../etc", "version": "3.6.0; rm -rf", "build": "DEV!", "values": {'
    + '"__proto__": {"polluted": true}, "constructor": "x", "theme": "light", "nested": {"a": 1}, "list": [1],'
    + ' "nan": null, "big": "' + 'b'.repeat(presets.VALUE_MAX + 1) + '", "bad key": "x", "1st": "x",'
    + ' "owmApiKey": "SECRET", "location": "52.5,13.4", "statusBar4Name": "Rain"}}';
  const read = presets.fromText(hostile);
  assert.equal(read.error, '');
  assert.equal(({}).polluted, undefined, 'nothing reached Object.prototype');
  assert.deepEqual(Object.keys(read.preset.values).sort(), ['constructor', 'statusBar4Name', 'theme'],
    'plain values of settings-shaped keys only (the page then asks the schema)');
  assert.equal(read.preset.name, ('Evil preset' + ' x'.repeat(40)).slice(0, presets.NAME_MAX).replace(/ +$/, ''),
    'a name on one line, at most NAME_MAX characters');
  assert.equal(read.preset.watch, '');
  assert.equal(read.preset.version, '');
  assert.equal(read.preset.build, '');
});

test('no private setting gets into a preset: the API keys, the location, the user\'s words, another app\'s data', () => {
  const values = {};
  privateSettings.HIDDEN_KEYS.forEach((k) => { values[k] = 'PRIVATE'; });
  values.theme = 'light';
  assert.deepEqual(presets.cleanValues(values), { theme: 'light' });
  ['owmApiKey', 'yandexApiKey', 'tomorrowioApiKey', 'rainbowApiKey', 'location', 'presets']
    .forEach((k) => assert.ok(privateSettings.isHidden(k), k));
  const text = presets.toText(presets.cleanPreset({ name: 'A', values: values }));
  assert.equal(text.indexOf('PRIVATE'), -1);
});

test('a list keeps MAX_PRESETS presets at most, within ROOM, each named', () => {
  const many = [];
  for (let i = 0; i < presets.MAX_PRESETS + 3; i += 1) { many.push({ name: i === 2 ? '' : 'P' + i, values: { theme: 'light' } }); }
  const list = presets.cleanList(many.concat([null, 'x', 7]));
  assert.equal(list.length, presets.MAX_PRESETS);
  assert.equal(list[2].name, 'Preset 3', 'one without a name is named as a new one would be');
  assert.deepEqual(presets.cleanList('[]'), []);
  assert.deepEqual(presets.cleanList(null), []);
  // Presets that each cost a third of ROOM: two fit, the third doesn't.
  const third = (n) => ({ name: 'Big ' + n, values: { graphStyles: '€'.repeat(Math.floor(presets.ROOM / 3 / 9) - 40) } });
  assert.ok(presets.sizeOf(third(1)) <= presets.ROOM / 3);
  assert.ok(presets.sizeOf(third(1)) > presets.ROOM / 4);
  assert.equal(presets.cleanList([third(1), third(2), third(3), third(4)]).length, 3);
  const full = presets.cleanList([third(1), third(2), third(3)]);
  assert.equal(presets.roomFor(full, third(4)), 'room');
  assert.equal(presets.roomFor(many.slice(0, presets.MAX_PRESETS), { name: 'x', values: {} }), 'full');
  assert.equal(presets.roomFor([], RAIN), '');
});

test('an id says which of the app\'s presets one is: kept when well formed, never from a text, one per list', () => {
  const app = Object.assign({ id: 'rain-focus' }, RAIN);
  assert.equal(presets.cleanPreset(app).id, 'rain-focus');
  ['Rain', 'rain focus', '1st', '-a', 'a'.repeat(presets.ID_MAX + 1), 7, null, '<b>']
    .forEach((id) => assert.equal(presets.cleanPreset(Object.assign({}, RAIN, { id: id })).id, '', String(id)));
  assert.equal(presets.cleanPreset(Object.assign({}, RAIN, { id: 'a'.repeat(presets.ID_MAX) })).id, 'a'.repeat(presets.ID_MAX));
  assert.equal(presets.cleanPreset(RAIN).id, '', 'the user\'s own');
  const text = presets.toText(app);
  assert.equal(text.indexOf('rain-focus'), -1, 'the text leaves the id out');
  const json = JSON.stringify(Object.assign({ format: 1 }, app));
  assert.equal(presets.fromText(json).preset.id, '', 'a text that gives one is read as the user\'s own');
  assert.deepEqual(presets.cleanList([app, Object.assign({}, app, { name: 'Copy' }), Object.assign({}, app, { id: 'other' })])
    .map((p) => [p.name, p.id]), [['Rain focus', 'rain-focus'], ['Copy', ''], ['Rain focus', 'other']],
  'a later preset with an id the list holds is the user\'s own');
});

test('a free name is the name, or the name with the next number no other preset has', () => {
  const list = [{ name: 'Rain' }, { name: 'Rain 2' }, { name: 'Sun' }];
  assert.equal(presets.freeName(list, 'Snow'), 'Snow');
  assert.equal(presets.freeName(list, 'Rain'), 'Rain 3');
  assert.equal(presets.freeName(list, 'Rain', 0), 'Rain', 'the preset being renamed keeps its own name');
  const long = 'x'.repeat(presets.NAME_MAX);
  assert.equal(presets.freeName([{ name: long }], long), 'x'.repeat(presets.NAME_MAX - 2) + ' 2', 'within NAME_MAX');
});

test('a new preset is named after the next number no preset has', () => {
  assert.equal(presets.nextName([]), 'Preset 1');
  assert.equal(presets.nextName([{ name: 'Rain' }]), 'Preset 2');
  assert.equal(presets.nextName([{ name: 'Preset 2' }]), 'Preset 3');
});

test('a name keeps one line of NAME_MAX characters at most', () => {
  assert.equal(presets.cleanName('  Rain\n\nfocus  '), 'Rain focus');
  assert.equal(presets.cleanName(42), '');
  assert.equal(presets.cleanName('a'.repeat(99)).length, presets.NAME_MAX);
});

test('sizeOf counts at least what a preset costs the page\'s URL, whatever it holds', () => {
  // The page's script writes userData as JavaScript literals (config-ui/index.js), which the URL
  // then carries URI-encoded.
  const texts = ['plain', '<'.repeat(30), '\\'.repeat(30), '"'.repeat(30), "'".repeat(30), "a'b\"c", '  ',
    '€'.repeat(30), '\u{1F4A1}'.repeat(15), 'a\tb\u007f\n', '50% ~!/=', '</script>', '{"a":"b"}'];
  texts.forEach((text) => {
    // Every field beside the name and the values at its longest.
    const preset = { id: 'a' + '-'.repeat(presets.ID_MAX - 1), name: text, watch: 'abcdefghijklmnop',
      version: '333.333.333', build: 'abcdefghijkl', values: { statusBar4Name: text, graphStyles: text + text, boldTime: true,
        viewCount: 3 } };
    assert.deepEqual(presets.cleanPreset(preset).id, preset.id);
    assert.deepEqual(presets.cleanPreset(preset).watch, preset.watch);
    const paid = encodeURIComponent(inlineScriptLiteral(preset)).length;
    assert.ok(paid <= presets.sizeOf(preset), JSON.stringify(text) + ': ' + paid + ' > ' + presets.sizeOf(preset));
  });
});
