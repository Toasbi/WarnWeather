// test/settings/domain/saved-presets.test.js
// A preset's shape and its text (settings/domain/saved-presets.js): what every side keeps, what a text
// reads as, and what it never lets in, whatever a text or a stored list holds; the list packed, as
// the phone stores it and hands it to the page, within MAX_PRESETS and ROOM; and Restore's rules,
// which of the app's presets a list lacks and where they go back. Which settings a preset holds and
// which values fit them is the page's (test/page/settings/saved-presets-look.test.js); the codec is
// test/lib/text-pack.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../../../src/pkjs/settings/domain/saved-presets.js');
const privateSettings = require('../../../src/pkjs/settings/domain/private-settings.js');
const textPack = require('../../../src/pkjs/lib/text-pack.js');
const { inlineScriptLiteral } = require('../../../src/pkjs/config-ui/index.js');
const { seeded, randomText, WIDE } = require('../../helpers/random-text.js');
const { listLeaving } = require('../../helpers/app-presets.js');

const RAIN = { name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev',
  values: { layoutPreset: 'custom', viewCount: '2', statusBar4Name: 'Rain', radarColor: 'white', boldTime: true, n: 3 } };
// RAIN as a text reads: the user's own (no id).
const RAIN_READ = Object.assign({ id: '' }, RAIN);

/**
 * A preset's text as the dev builds' Copy gave it (format 1): the header line, then the JSON, one
 * setting a line.
 * @param {Object} preset The preset. @returns {string}
 */
function formatOne(preset) {
  return 'WarnWeather preset, format 1' + (preset.version ? ', v' + preset.version + (preset.build ? ' ' + preset.build : '')
    : '') + (preset.watch ? ', watch ' + preset.watch : '') + '\n' + JSON.stringify(Object.assign({ format: 1 }, preset), null, 1)
    + '\n';
}

/**
 * The letters a text's packed part holds as JSON reads them (what toText packed).
 * @param {string} letters The packed part. @returns {*}
 */
const unpacked = (letters) => JSON.parse(textPack.unpack(textPack.fromLetters(letters), presets.TEXT_MAX));

test('a preset travels as a header line people can read, then the preset packed in letters and digits', () => {
  const text = presets.toText(RAIN);
  const lines = text.split('\n');
  assert.equal(lines[0], 'WarnWeather preset, format 2, v3.6.0 dev, watch emery');
  assert.match(lines[1], /^[a-z2-7]+$/, 'letters and digits alone: none a chat app rewrites');
  assert.deepEqual(lines.slice(2), [''], 'one line of them, the text ending with a line break');
  assert.deepEqual(unpacked(lines[1]), Object.assign({ format: 2 }, RAIN), 'the preset with its format, as JSON');
  assert.deepEqual(presets.fromText(text), { preset: RAIN_READ, error: '' });
  assert.equal(presets.toText({ name: 'A', watch: '', version: '', build: '', values: {} }).split('\n')[0],
    'WarnWeather preset, format 2', 'a header names only what the preset knows');
  assert.equal(presets.toText(RAIN), text, 'the same text for the same preset');
});

test('a text reads from its packed part wherever a paste put it, broken, blanked or in capitals', () => {
  const text = presets.toText(RAIN);
  const [head, letters] = text.split('\n');
  const reads = (pasted, what) => assert.deepEqual(presets.fromText(pasted), { preset: RAIN_READ, error: '' }, what);
  reads(letters, 'the letters without their header');
  reads('Try this one:\n' + text + '\nThanks!', 'a message around it');
  reads(head + '\n' + letters + '\nThanks for this one', 'words of the sender\'s own after it');
  reads(head + '\r\n' + letters.replace(/(.{20})/g, '$1\r\n  ') + '\r\n', 'its lines broken, and blanks before them');
  reads(head + '\n' + letters.replace(/(.{7})/g, '$1\u200b \u00a0'), 'blanks a chat app put among them');
  reads(head + ' ' + letters, 'on its header\'s line');
  reads(head + '\n' + letters.toUpperCase(), 'in capitals');
  reads('Try this one:\n' + letters + '\n', 'a message before the letters alone');
  reads('My {night} one, with a } too:\n' + text, 'braces in a message around it: its header says it is packed');
  reads('My {night} one:\n' + letters + '\n', 'braces in a message before the letters alone');
});

test('a format 1 text, the dev builds\' JSON, still reads, wherever it sits in what was pasted', () => {
  const text = formatOne(RAIN);
  const json = text.split('\n').slice(1).join('\n');
  assert.deepEqual(presets.fromText(text), { preset: RAIN_READ, error: '' });
  assert.deepEqual(presets.fromText(json).preset, RAIN_READ, 'the JSON without its header');
  assert.deepEqual(presets.fromText('Try this one:\n' + text + '\nThanks!').preset, RAIN_READ, 'a message around it');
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
  assert.equal(presets.fromText('{"format": 3, "name": "From later", "values": {}}').error, 'newer');
  assert.equal(presets.fromText('WarnWeather preset, format 3, v4.0.0 release\nwhatever comes next').error, 'newer',
    'a newer header, whatever follows it');
  assert.equal(presets.fromText('x'.repeat(presets.TEXT_MAX) + '{"format":1,"values":{}}').error, 'unreadable',
    'a text longer than any preset');
  // A packed text garbled or cut on its way, or one that packs no preset: no preset, never a throw.
  const [head, letters] = presets.toText(RAIN).split('\n');
  const swap = (at) => letters.slice(0, at) + (letters.charAt(at) === 'a' ? 'b' : 'a') + letters.slice(at + 1);
  const packs = (value) => head + '\n' + textPack.toLetters(textPack.pack(JSON.stringify(value)));
  [head + '\n' + letters.slice(0, -3), head + '\n' + letters.slice(3), head + '\n' + swap(0), head + '\n' + swap(40),
    head + '\n' + swap(letters.length - 1), head + '\n' + letters + 'a8', head + '\n' + letters.replace(/a/g, '0'), head,
    head + '\nThanks', packs([RAIN]), packs('text'), packs({ format: 2, values: [] }), packs({ format: 1.5, values: {} })]
    .forEach((text, i) => assert.equal(presets.fromText(text).error, 'unreadable', i + ': ' + text.slice(-30)));
  assert.equal(presets.fromText(packs(Object.assign({}, RAIN, { format: 3 }))).error, 'newer', 'the format packed');
  // One that unpacks to more than any preset is never written out (lib/text-pack.js unpack's max).
  const long = packs({ format: 2, name: 'Long', values: { radarNoRainText: 'a'.repeat(presets.TEXT_MAX) } });
  assert.ok(long.length < 1000, 'premise: a short text');
  assert.equal(presets.fromText(long).error, 'unreadable');
});

test('a hostile text keeps nothing but plain values of settings-shaped keys, and no private setting', () => {
  const hostile = '{"format": 1, "name": ' + JSON.stringify('Evil\u0000\n\tpreset' + ' x'.repeat(40))
    + ', "watch": "../../etc", "version": "3.6.0; rm -rf", "build": "DEV!", "values": {'
    + '"__proto__": {"polluted": true}, "constructor": "x", "theme": "light",'
    + ' "nested": {"a": 1, "__proto__": {"polluted": true}}, "list": [1, {"__proto__": {"polluted": true}}],'
    + ' "nan": null, "big": "' + 'b'.repeat(presets.VALUE_MAX + 1) + '", "bad key": "x", "1st": "x",'
    + ' "huge": {"b": "' + 'b'.repeat(presets.VALUE_MAX) + '"},'
    + ' "owmApiKey": "SECRET", "location": "52.5,13.4", "statusBar4Name": "Rain"}}';
  const packedHostile = 'WarnWeather preset, format 2\n' + textPack.toLetters(textPack.pack(hostile.replace('"format": 1',
    '"format": 2')));
  assert.deepEqual(presets.fromText(packedHostile), presets.fromText(hostile), 'packed, it reads the same');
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
  assert.equal(JSON.stringify(unpacked(text.split('\n')[1])).indexOf('PRIVATE'), -1);
});

/**
 * A preset whose values pack to about `size` characters and no fewer: random wide characters,
 * which pack to 24 bits each.
 * @param {string} name Its name. @param {number} size The characters. @param {number} seed Its randomness.
 * @returns {Object}
 */
function bigPreset(name, size, seed) {
  return { id: '', name: name, watch: '', version: '', build: '', values: {
    radarNoRainText: randomText(seeded(seed), Math.floor(size / 4), WIDE) } };
}

test('a list keeps MAX_PRESETS presets at most, within ROOM beside the app\'s presets, each named', () => {
  const many = [];
  for (let i = 0; i < presets.MAX_PRESETS + 3; i += 1) { many.push({ name: i === 2 ? '' : 'P' + i, values: { theme: 'light' } }); }
  const list = presets.cleanList(many.concat([null, 'x', 7]), []);
  assert.equal(list.length, presets.MAX_PRESETS);
  assert.equal(list[2].name, 'Preset 3', 'one without a name is named as a new one would be');
  assert.deepEqual(presets.cleanList('[]', []), []);
  assert.deepEqual(presets.cleanList(null, []), []);
  // Presets that each pack to about a third of ROOM: two fit beside the app's, a third doesn't.
  const app = [Object.assign({ id: 'app' }, bigPreset('App', presets.ROOM / 4, 9))];
  const third = (n) => bigPreset('Big ' + n, presets.ROOM / 3, n);
  assert.equal(presets.cleanList([third(1), third(2), third(3), third(4)], app).length, 2, 'the longest start that fits');
  assert.equal(presets.cleanList([third(1), third(2), third(3)], []).length, 2, 'the app\'s count too: without them, 2');
  assert.equal(presets.cleanList([third(1), third(2)], []).length, 2);
  const full = presets.cleanList([third(1), third(2)], app);
  assert.ok(presets.fits(full, app) && !presets.fits(full.concat([third(3)]), app), 'premise: two fit, three don\'t');
  assert.equal(presets.roomFor(full, third(3), app), 'room');
  assert.equal(presets.roomFor(full, { name: 'x', values: {} }, app), '', 'a small one still fits');
  assert.equal(presets.roomFor(many.slice(0, presets.MAX_PRESETS), { name: 'x', values: {} }, []), 'full');
  assert.equal(presets.roomFor([], RAIN, []), '');
});

test('an addition leaves SPARE of ROOM free; the phone cuts a list only past ROOM', () => {
  // A list a Delete or a rename took past what an addition may fill: the phone keeps it whole.
  const list = listLeaving(presets.SPARE / 2, []);
  assert.ok(presets.packedSize(list, []) > presets.ROOM - presets.SPARE, 'premise: within SPARE of ROOM');
  assert.deepEqual(presets.cleanList(list, []).map((p) => p.name), ['Big'], 'kept whole');
  assert.equal(presets.fits(list, []), false, 'no room for it as an addition');
  assert.equal(presets.roomFor([], list[0], []), 'room');
  assert.equal(presets.roomBeside([], presets.packedSize([], []), list[0], []), 'room');
  assert.equal(presets.restore([], [Object.assign({ id: 'big' }, list[0])], []).restored.length, 0, 'nor as a Restore');
  assert.equal(presets.cleanList(listLeaving(-50, []), []).length, 0, 'past ROOM: cut');
});

test('New preset\'s room beside a list counted once: the preset alone, then the list with it near ROOM', (t) => {
  const app = [Object.assign({ id: 'app' }, RAIN)];
  const list = [bigPreset('Big', presets.ROOM / 2, 1)];
  const used = presets.packedSize(list, app);
  const packs = t.mock.method(textPack, 'pack');
  assert.equal(presets.roomBeside(list, used, RAIN, app), '');
  assert.equal(packs.mock.callCount(), 1, 'the preset alone');
  assert.equal(presets.roomBeside(list, used, bigPreset('Half', presets.ROOM / 2, 2), app), 'room');
  assert.equal(packs.mock.callCount(), 3, 'near ROOM, the list with it');
  // One too big alone that packs to little beside the list (a twin of a preset there) fits: the
  // list with it is counted.
  const twin = Object.assign({}, list[0], { name: 'Twin' });
  assert.ok(used + presets.packList([twin]).length > presets.ROOM, 'premise: too big alone');
  assert.equal(presets.roomBeside(list, used, twin, app), '');
  assert.equal(presets.roomBeside(Array(presets.MAX_PRESETS).fill(RAIN), 0, RAIN, app), 'full');
});

test('a list packs as the phone stores it and a Save hands it back, and the page gets it with the app\'s presets', () => {
  const app = [Object.assign({ id: 'app' }, RAIN)];
  const list = presets.cleanList([RAIN, Object.assign({}, RAIN, { name: 'Two', values: { theme: 'dark' } })], app);
  const packed = presets.packList(list);
  assert.match(packed, /^~[A-Za-z0-9_-]+$/, 'characters a URL carries as they are');
  assert.deepEqual(presets.unpackList(packed), list);
  assert.deepEqual(presets.unpackList(presets.packList([])), []);
  ['', 'x', '~', packed.slice(0, -2), textPack.pack('{"a":1}'), textPack.pack('[1'), 42, null].forEach((bad) => {
    assert.throws(() => presets.unpackList(bad), /Not a packed|JSON|Unexpected|Expected/, String(bad));
  });
  // What the phone hands the page: the app's presets first, then the list (pageText).
  const text = presets.pageText(list, app);
  assert.match(text, /^~[A-Za-z0-9_-]+$/);
  assert.deepEqual(presets.pageLists(text), { list: list, app: app });
  assert.equal(text.length, presets.packedSize(list, app), 'packedSize counts what the page gets');
  assert.equal(encodeURIComponent(inlineScriptLiteral(text)).length, text.length + 2,
    'one URL character a character, and its two quotes');
  assert.deepEqual(presets.pageLists(presets.pageText('not a list', app)).list, [], 'untrusted: cleaned first');
  // A list that unpacks to more than any list of presets holds is never written out.
  assert.throws(() => presets.unpackList(textPack.pack('[' + '0,'.repeat(presets.LIST_TEXT_MAX / 2) + '0]')),
    /longer than/);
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
  const packed = 'WarnWeather preset, format 2\n' + textPack.toLetters(textPack.pack(json.replace('"format":1', '"format":2')));
  assert.equal(presets.fromText(packed).preset.id, '', 'a packed one too');
  assert.deepEqual(presets.cleanList([app, Object.assign({}, app, { name: 'Copy' }), Object.assign({}, app, { id: 'other' })], [])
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
  // What a preset holds is shorter: no quote written twice, as an escape too.
  assert.ok(JSON.stringify(held).length < JSON.stringify({ graphStyles: text, theme: 'light', list: '[1,"a"]', count: 3 }).length);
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
  assert.deepEqual(unpacked(text.split('\n')[1]).values.graphStyles, graphs, 'the text Copy gives now packs the graphs as JSON');
  assert.deepEqual(presets.fromText(text).preset, read.preset, 'and reads back the same');
  assert.deepEqual(presets.cleanList([old], [])[0].values, { theme: 'light', graphStyles: graphs }, 'a stored list too');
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
  let r = presets.restore([renamed, own], APP, APP);
  assert.deepEqual(r.list.map((p) => p.name), ['Alpha', 'B, renamed', 'Charlie', 'Mine']);
  assert.deepEqual(r.restored.map((p) => p.id), ['a', 'c']);
  assert.deepEqual(presets.missing(r.list, APP), [], 'none left missing');
  assert.equal(r.list[1], renamed, 'one there stays as it is');
  r = presets.restore([own], APP, APP);
  assert.deepEqual(r.list.map((p) => p.id), ['a', 'b', 'c', ''], 'all back at the top, in their order');
  r = presets.restore([a, own, c], APP, APP);
  assert.deepEqual(r.list.map((p) => p.id), ['a', 'b', '', 'c'], 'after the one before it');
  r = presets.restore([a, b, c], APP, APP);
  assert.deepEqual(r.restored, [], 'nothing to put back');
  assert.deepEqual(r.list, [a, b, c]);
  const list = [own];
  presets.restore(list, APP, APP);
  assert.deepEqual(list, [own], 'the list given stays as it was');
});

test('Restore gives a preset it puts back a name no other preset has', () => {
  const r = presets.restore([{ id: '', name: 'Alpha', watch: '', version: '', build: '', values: {} }], [APP[0]], APP);
  assert.deepEqual(r.list.map((p) => [p.id, p.name]), [['a', 'Alpha 2'], ['', 'Alpha']]);
});

test('Restore puts back only what fits: up to MAX_PRESETS, within ROOM; the rest stays missing', (t) => {
  const own = (n) => ({ id: '', name: 'Own ' + n, watch: '', version: '', build: '', values: {} });
  const nine = [];
  for (let i = 0; i < presets.MAX_PRESETS - 1; i += 1) { nine.push(own(i)); }
  let r = presets.restore(nine, APP, APP);
  assert.deepEqual(r.restored.map((p) => p.id), ['a'], 'one place left: the first');
  assert.deepEqual(presets.missing(r.list, APP).map((p) => p.name), ['Bravo', 'Charlie']);
  assert.equal(r.list.length, presets.MAX_PRESETS);
  r = presets.restore(r.list, APP, APP);
  assert.deepEqual(r.restored, [], 'a full list takes none');
  assert.deepEqual(presets.missing(r.list, APP).map((p) => p.id), ['b', 'c']);
  // No room left in ROOM for Bravo's big values, but for Charlie's: the room counts the list beside
  // the app's presets as the phone hands them (beside), each the size of a few.
  const bravo = Object.assign({}, bigPreset('Bravo', presets.ROOM / 2, 2), { id: 'b' });
  const app = [APP[0], bravo, APP[2]];
  const big = bigPreset('Big', presets.ROOM * 0.6, 1);
  const packs = t.mock.method(textPack, 'pack');
  r = presets.restore([big], app, APP);
  assert.deepEqual(r.restored.map((p) => p.id), ['a', 'c']);
  assert.deepEqual(presets.missing(r.list, app).map((p) => p.id), ['b']);
  assert.ok(presets.fits(r.list, APP));
  assert.ok(packs.mock.callCount() > 1, 'one at a time where they don\'t fit all at once');
  packs.mock.resetCalls();
  r = presets.restore([], app, APP);
  assert.deepEqual(r.restored.map((p) => p.id), ['a', 'b', 'c'], 'all of them where they fit');
  assert.equal(packs.mock.callCount(), 1, 'packed once');
});
