// test/settings/domain/saved-presets.test.js
// A preset's shape and its text (settings/domain/saved-presets.js): what every side keeps, what a text
// reads as, and what it never lets in, whatever a text or a stored list holds; and Restore's rules,
// which of the app's presets a list lacks and where they go back. Which settings a preset holds and
// which values fit them is the page's (test/page/settings/saved-presets-look.test.js).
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
    + '"__proto__": {"polluted": true}, "constructor": "x", "theme": "light",'
    + ' "nested": {"a": 1, "__proto__": {"polluted": true}}, "list": [1, {"__proto__": {"polluted": true}}],'
    + ' "nan": null, "big": "' + 'b'.repeat(presets.VALUE_MAX + 1) + '", "bad key": "x", "1st": "x",'
    + ' "huge": {"b": "' + 'b'.repeat(presets.VALUE_MAX) + '"},'
    + ' "owmApiKey": "SECRET", "location": "52.5,13.4", "statusBar4Name": "Rain"}}';
  const read = presets.fromText(hostile);
  assert.equal(read.error, '');
  assert.equal(({}).polluted, undefined, 'nothing reached Object.prototype');
  assert.deepEqual(Object.keys(read.preset.values).sort(), ['constructor', 'list', 'nested', 'statusBar4Name', 'theme'],
    'plain values of settings-shaped keys only, an object or a list as plain data within VALUE_MAX (the page then '
    + 'asks the schema)');
  assert.equal(Object.getPrototypeOf(read.preset.values.nested), Object.prototype, 'no object took another prototype');
  assert.equal(read.preset.values.nested.polluted, undefined);
  assert.equal(read.preset.values.list[1].polluted, undefined);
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
  // Presets that each cost a third of ROOM: two fit, the third doesn't. A '€' costs the URL nine.
  const fill = Math.floor((presets.ROOM / 3 - presets.sizeOf({ values: { graphStyles: '' } })) / 9);
  const third = (n) => ({ name: 'Big ' + n, values: { graphStyles: '€'.repeat(fill) } });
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

test('sizeOf counts what a preset costs the page\'s URL: to the character with its other fields at their longest', () => {
  // The page's script writes userData as JavaScript literals (config-ui/lib/script-literal.js), which
  // the URL then carries URI-encoded, a comma between two presets of the list.
  const texts = ['plain', '<'.repeat(30), '\\'.repeat(30), '"'.repeat(30), "'".repeat(30), "a'b\"c", '  ',
    '€'.repeat(30), '\u{1F4A1}'.repeat(15), 'a\tb\u007f\n', '50% ~!/=', '</script>', '{"a":"b"}'];
  const paid = (preset) => encodeURIComponent(inlineScriptLiteral(preset)).length + encodeURIComponent(',').length;
  texts.forEach((text) => {
    const values = presets.cleanValues({ statusBar4Name: text, graphStyles: text + text, boldTime: true, viewCount: 3,
      held: { names: [text], styles: [null, { secondaryLine: text, gridLines: true }] } });
    // Every field beside the values at its longest: a name of the characters that cost the most.
    const longest = presets.cleanPreset({ id: 'a' + '-'.repeat(presets.ID_MAX - 1), name: '€'.repeat(presets.NAME_MAX),
      watch: 'abcdefghijklmnop', version: '333.333.333', build: 'abcdefghijkl', values: values });
    assert.equal(longest.id.length, presets.ID_MAX);
    assert.equal(longest.watch, 'abcdefghijklmnop');
    assert.equal(longest.build, 'abcdefghijkl');
    assert.equal(paid(longest), presets.sizeOf(longest), JSON.stringify(text) + ': what the page pays');
    // A shorter field, or any name, costs no more.
    [{ id: '', name: text, watch: 'emery', version: '3.6.1', build: 'dev' }, { name: "'".repeat(presets.NAME_MAX) },
      { name: '\\'.repeat(presets.NAME_MAX) }, { name: '<'.repeat(presets.NAME_MAX) }].forEach((fields) => {
      const preset = Object.assign({}, longest, fields);
      assert.ok(paid(preset) <= presets.sizeOf(preset), JSON.stringify(fields) + ': ' + paid(preset) + ' > '
        + presets.sizeOf(preset));
    });
  });
});

test('a setting\'s JSON text of an object or a list is held as that object or list, and given back as that text', () => {
  const graphs = { names: ['', 'Long'], styles: [null, { secondaryLine: 'feels', gcPrecipLineDark: '#00FFFF', gridLines: true }] };
  const text = JSON.stringify(graphs);
  const held = presets.cleanValues({ graphStyles: text, theme: 'light', list: '[1,"a"]', count: 3 });
  assert.deepEqual(held, { graphStyles: graphs, theme: 'light', list: [1, 'a'], count: 3 });
  assert.deepEqual(presets.settingsValues(held), { graphStyles: text, theme: 'light', list: '[1,"a"]', count: 3 },
    'the same text back, byte for byte');
  assert.deepEqual(presets.cleanValues(held), held, 'held values stay held');
  // A text JSON.stringify wouldn't write stays a text: its way back would be another text.
  ['{ "a": 1 }', '[1, 2]', '{"a":1.50}', '{"a":', '{not json}', '[]x', '{}{}'].forEach((s) => {
    assert.equal(presets.cleanValues({ v: s }).v, s, s);
  });
  assert.deepEqual(presets.cleanValues({ v: '{}' }).v, {});
  // Within VALUE_MAX, as a text of that object's.
  const long = { a: 'x'.repeat(presets.VALUE_MAX - 8) };
  assert.equal(JSON.stringify(long).length, presets.VALUE_MAX);
  assert.deepEqual(presets.cleanValues({ v: long }).v, long);
  assert.deepEqual(presets.cleanValues({ v: { a: long.a + 'x' } }), {});
  // What a preset holds costs the page's URL less: no quote paid for twice, as an escape too.
  assert.ok(presets.sizeOf({ values: held }) < presets.sizeOf({ values: { graphStyles: text, theme: 'light',
    list: '[1,"a"]', count: 3 } }));
});

test('a text, and a stored list, from before presets held the graphs as JSON read the same, the graphs as JSON', () => {
  const graphs = { names: ['', 'Long'], styles: [null, { secondaryLine: 'feels', gridLines: true }] };
  const old = { name: 'Old', watch: 'emery', version: '3.6.1', build: 'dev', values: { theme: 'light',
    graphStyles: JSON.stringify(graphs) } };
  // The text 3.6.1 gave: the graphs' JSON text as a string, every quote in it escaped.
  const oldText = 'WarnWeather preset, format 1, v3.6.1 dev, watch emery\n'
    + JSON.stringify(Object.assign({ format: 1 }, old), null, 1) + '\n';
  assert.ok(oldText.indexOf('"graphStyles": "{\\"names\\":') !== -1, 'premise: the old text escapes the graphs');
  const read = presets.fromText(oldText);
  assert.equal(read.error, '');
  assert.deepEqual(read.preset.values, { theme: 'light', graphStyles: graphs });
  const text = presets.toText(read.preset);
  assert.equal(text.indexOf('\\"'), -1, 'the text Copy gives now escapes no quote');
  assert.ok(text.indexOf('    "secondaryLine": "feels",') !== -1, 'the graphs read as JSON');
  assert.deepEqual(presets.fromText(text).preset, read.preset, 'and read back the same');
  assert.deepEqual(presets.cleanList([old])[0].values, { theme: 'light', graphStyles: graphs }, 'a stored list too');
});

// ── Restore: the app's presets a list lacks ───────────────────────────────

/**
 * One of the app's presets (app-presets.js), as a list keeps one.
 * @param {string} id Its id. @param {string} name Its name. @param {Object} [values] Its values.
 * @returns {Object}
 */
function appPreset(id, name, values) {
  return { id: id, name: name, watch: 'basalt', version: '3.6.1', build: 'release', values: values || { theme: 'light' } };
}

const APP = [appPreset('a', 'Alpha'), appPreset('b', 'Bravo'), appPreset('c', 'Charlie')];

test('a preset of the app\'s is missing when no preset of the list has its id, whatever the names', () => {
  const list = APP.slice();
  assert.deepEqual(presets.missing(list, APP), []);
  list[1] = Object.assign({}, list[1], { name: 'My own name' });
  assert.deepEqual(presets.missing(list, APP), [], 'a renamed one is still there');
  assert.deepEqual(presets.missing([list[0], { id: '', name: 'Bravo', values: {} }], APP).map((p) => p.id), ['b', 'c'],
    'a preset of the user\'s own under its name isn\'t it');
  assert.deepEqual(presets.missing([], APP).map((p) => p.id), ['a', 'b', 'c']);
});

test('Restore puts back what a list lacks, each after the app\'s presets before it, and leaves the rest', () => {
  const [a, b, c] = APP;
  const own = { id: '', name: 'Mine', watch: 'emery', version: '', build: '', values: { theme: 'light' } };
  const renamed = Object.assign({}, b, { name: 'B, renamed' });
  let r = presets.restore([renamed, own], APP);
  assert.deepEqual(r.list.map((p) => p.name), ['Alpha', 'B, renamed', 'Charlie', 'Mine']);
  assert.deepEqual(r.restored.map((p) => p.id), ['a', 'c']);
  assert.deepEqual(presets.missing(r.list, APP), [], 'none left missing');
  assert.equal(r.list[1], renamed, 'one there stays as it is');
  r = presets.restore([own], APP);
  assert.deepEqual(r.list.map((p) => p.id), ['a', 'b', 'c', ''], 'all back at the top, in their order');
  r = presets.restore([a, own, c], APP);
  assert.deepEqual(r.list.map((p) => p.id), ['a', 'b', '', 'c'], 'after the one before it');
  r = presets.restore([a, b, c], APP);
  assert.deepEqual(r.restored, [], 'nothing to put back');
  assert.deepEqual(r.list, [a, b, c]);
  const list = [own];
  presets.restore(list, APP);
  assert.deepEqual(list, [own], 'the list given stays as it was');
});

test('Restore gives a preset it puts back a name no other preset has', () => {
  const r = presets.restore([{ id: '', name: 'Alpha', watch: '', version: '', build: '', values: {} }], [APP[0]]);
  assert.deepEqual(r.list.map((p) => [p.id, p.name]), [['a', 'Alpha 2'], ['', 'Alpha']]);
});

test('Restore puts back only what fits: up to MAX_PRESETS, within ROOM; the rest stays missing', () => {
  const own = (n) => ({ id: '', name: 'Own ' + n, watch: '', version: '', build: '', values: {} });
  const nine = [];
  for (let i = 0; i < presets.MAX_PRESETS - 1; i += 1) { nine.push(own(i)); }
  let r = presets.restore(nine, APP);
  assert.deepEqual(r.restored.map((p) => p.id), ['a'], 'one place left: the first');
  assert.deepEqual(presets.missing(r.list, APP).map((p) => p.name), ['Bravo', 'Charlie']);
  assert.equal(r.list.length, presets.MAX_PRESETS);
  r = presets.restore(r.list, APP);
  assert.deepEqual(r.restored, [], 'a full list takes none');
  assert.deepEqual(presets.missing(r.list, APP).map((p) => p.id), ['b', 'c']);
  // No room left in ROOM for Bravo's big values (each value at most VALUE_MAX), but for Charlie's.
  const heavy = { graphStyles: 'x'.repeat(presets.VALUE_MAX), statusBar4Name: 'x'.repeat(presets.VALUE_MAX),
    statusBar5Name: 'x'.repeat(presets.VALUE_MAX) };
  assert.ok(3 * presets.VALUE_MAX > presets.ROOM / 2);
  const app = [APP[0], appPreset('b', 'Bravo', heavy), APP[2]];
  const big = { id: '', name: 'Big', watch: '', version: '', build: '', values: heavy };
  r = presets.restore([big], app);
  assert.deepEqual(r.restored.map((p) => p.id), ['a', 'c']);
  assert.deepEqual(presets.missing(r.list, app).map((p) => p.id), ['b']);
  assert.ok(presets.usedRoom(r.list) <= presets.ROOM);
});
