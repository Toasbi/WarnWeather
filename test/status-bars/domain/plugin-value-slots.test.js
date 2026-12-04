'use strict';
// What a Plugin value slot shows (plugin-value-slots.js): its values and its slot text as the
// slot's settings keep them. The settings a slot kept before them moved onto them in 3.5.0
// (test/settings/domain/migrations/plugin-value-values.test.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const slots = require('../../../src/pkjs/status-bars/domain/plugin-value-slots.js');
const pluginValues = require('../../../src/pkjs/status-bars/domain/plugin-values.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');

const HUE = '0d1f5c4e-2b3a-4c5d-8e9f-a0b1c2d3e4f5';
const PHONE = '00000000-0000-0000-0001-000000000001';
const SLOT = 'statusTopMid';
const KEYS = catalog.pluginValueKeys(SLOT);

/**
 * @param {Object} fields A value's fields that are not where a value starts.
 * @returns {Object} The value (plugin-value-slots.js SlotValue).
 */
function value(fields) {
  return Object.assign({ source: HUE, path: 'home/room_lights/on', position: 1, id: '', name: '', format: '',
    decimals: '', pluginName: '', valueName: '' }, fields);
}

test('the values setting writes each value\'s fields and reads them back', () => {
  const values = [value({ pluginName: 'Hue', valueName: 'Room lights on' }),
    value({ position: 0, id: 'room/3!~', name: 'Kitchen & hall', format: 'short', decimals: '1' }),
    value({ source: 'c2', path: '' }), value({ position: 3, format: 'until' })];
  const text = slots.formatValues(values);
  assert.equal(text.split('~').length, 4, 'a ~ between the values, and none inside one');
  assert.equal(text.split('~')[1], HUE + '!home/room_lights/on!=room%2F3%21%7E=Kitchen & hall!short!1',
    'an exact item: its id and its name, each separator in them URI-encoded');
  assert.equal(text.split('~')[2], 'c2', 'a complication: its place alone');
  assert.deepEqual(slots.valuesOf(text), values);
  assert.deepEqual(slots.valuesOf(HUE + '!home/room_lights/on!=room%2F3%21%7E=Kitchen%20%26%20hall!short!1')[0],
    values[1], 'a name URI-encoded whole, as the slot text\'s first dev builds wrote it, reads the same');
});

test('another app\'s names cost the settings page\'s URL once: written as they are, but for what would break them', () => {
  const named = value({ position: 0, id: 'Wohnzimmer 1', name: 'K\u00fcche \u2615', pluginName: '50% \u00e9t\u00e9',
    valueName: 'a\tb\u2028' });
  const text = slots.formatValues([named]);
  assert.equal(text, HUE + '!home/room_lights/on!=Wohnzimmer 1=K\u00fcche \u2615!!!50%25 \u00e9t\u00e9/a%09b\u2028');
  assert.deepEqual(slots.valuesOf(text), [named]);
  assert.equal(slots.costOf([named]), encodeURIComponent(text).length);
  // What the page's script would write escaped, and so pay for twice, goes URI-encoded.
  const quoted = value({ position: 0, id: 'a"b', name: '<b> \\ \'c\'' });
  assert.equal(slots.formatValues([quoted]), HUE + '!home/room_lights/on!=a%22b=%3Cb> %5C \'c\'');
  assert.deepEqual(slots.valuesOf(slots.formatValues([quoted])), [quoted]);
});

test('a slot\'s values cost the URL VALUES_COST at most: the names go first, the last value\'s first', () => {
  const named = (n) => value({ position: 0, id: 'room ' + n, name: 'n'.repeat(slots.NAME_MAX),
    pluginName: 'p'.repeat(slots.NAME_MAX), valueName: 'v'.repeat(slots.NAME_MAX) });
  const four = [named(1), named(2), named(3), named(4)];
  assert.ok(slots.costOf(four) > slots.VALUES_COST, 'four values with long names cost more');
  const kept = slots.fitValues(four);
  assert.ok(slots.costOf(kept) <= slots.VALUES_COST);
  assert.deepEqual(kept.map((v) => v.pluginName.length), [slots.NAME_MAX, slots.NAME_MAX, 0, 0], 'the last ones\' names');
  assert.deepEqual(kept.map((v) => v.id), ['room 1', 'room 2', 'room 3', 'room 4'], 'every value stays');
  assert.deepEqual(slots.fitValues([named(1)]), [named(1)], 'values that fit stay as they are');
  const long = value({ position: 0, id: '\u20ac'.repeat(pluginValues.MAX_INSTANCE_ID) });
  assert.equal(slots.fitValues([long]), null, 'an id that costs more than the slot has: none');
  assert.deepEqual(slots.fitValues([null, named(1)]).map(Boolean), [false, true], 'a value not well-formed keeps its place');
});

test('another app\'s names keep their value whole, whatever they hold', () => {
  // A value's fields are joined with '!' and the values with '~', which another app's names may
  // hold: each part of the path is URI-encoded, as an id and a name are.
  const odd = value({ path: 'kwh~today/now!/min%max', pluginName: 'Strom ~!', valueName: '50%' });
  const text = slots.formatValues([odd, value({ position: 2 })]);
  assert.equal(text.split('~').length, 2, 'two values, a ~ between them alone');
  assert.equal(text.split('~')[0].split('!')[1], 'kwh%7Etoday/now%21/min%25max');
  assert.deepEqual(slots.valuesOf(text), [odd, value({ position: 2 })]);
  // A plugin that names its category to look like a second value of another plugin's reads
  // its own value, and no other.
  const posing = value({ path: 'x~' + PHONE + '!calendar/event/title' });
  assert.deepEqual(slots.valuesOf(slots.formatValues([posing])), [posing]);
  assert.equal(slots.valuesOf(HUE + '!home%2Fx/room_lights/on!1')[0], null, 'a part that holds a / is no part');
});

test('a name cut to its room keeps its characters whole, and a half one another app sent goes', () => {
  const name = 'a'.repeat(slots.NAME_MAX - 1) + '\ud83c\udf82 im Garten';
  const exact = value({ position: 0, id: 'room 3', name: name, pluginName: 'Lamp \ud83d', valueName: '\udca1 on' });
  const read = slots.valuesOf(slots.formatValues([exact]))[0];
  assert.equal(read.name, 'a'.repeat(slots.NAME_MAX - 1), 'the emoji that does not fit goes whole');
  assert.equal(read.pluginName, 'Lamp \ufffd');
  assert.equal(read.valueName, '\ufffd on');
  assert.equal(slots.cutText('ab\ud83c\udf82', 3), 'ab');
  assert.equal(slots.cutText('ab\ud83c\udf82', 4), 'ab\ud83c\udf82');
  assert.equal(slots.textOf('x'.repeat(slots.TEXT_MAX - 1) + '\ud83c\udf82'), 'x'.repeat(slots.TEXT_MAX - 1));
});

test('a value that is not well-formed reads as none, and the tokens after it keep their values', () => {
  const good = slots.formatValues([value({})]);
  const read = slots.valuesOf(['not-a-uuid!home/room_lights/on!1', HUE + '!home/room_lights!1', good,
    HUE + '!home/room_lights/on!17', HUE + '!home/room_lights/on!=%E0%A4%A=x', good].join('~'));
  assert.deepEqual(read.map(Boolean), [false, false, true, false], 'four values at most');
  assert.deepEqual(slots.valuesOf(''), []);
  assert.deepEqual(slots.valuesOf(undefined), []);
  assert.equal(slots.valuesOf(HUE.toUpperCase() + '!home/room_lights/on!1')[0].source, HUE, 'a uuid in lower case');
  assert.equal(slots.valuesOf(HUE + '!home/room_lights/on!2!x!7')[0].format, '', 'no format of any shape: Auto');
  assert.equal(slots.valuesOf(HUE + '!home/room_lights/on!2!!7')[0].decimals, '', 'decimals past 3: As sent');
  const long = 'n'.repeat(40);
  assert.equal(slots.valuesOf(HUE + '!home/room_lights/on!=a=' + long)[0].name, long.slice(0, slots.NAME_MAX));
});

test('the slot text: its words and a token for each value, two braces writing one', () => {
  assert.deepEqual(slots.piecesOf('Tide {1} at {2}'), [{ words: 'Tide ' }, { token: 1 }, { words: ' at ' }, { token: 2 }]);
  assert.deepEqual(slots.piecesOf('{{1}} {5} {x}{4}'), [{ words: '{1} {5} {x}' }, { token: 4 }]);
  assert.deepEqual(slots.piecesOf('{1}{2}'), [{ token: 1 }, { token: 2 }]);
  assert.equal(slots.textOf(undefined), '{1}', 'none set: the first value alone');
  assert.equal(slots.textOf(''), '{1}');
  assert.equal(slots.textOf('x'.repeat(60)).length, slots.TEXT_MAX);
  assert.equal(slots.asText('a {b}'), 'a {{b}}');
  assert.deepEqual(slots.piecesOf(slots.asText('a {b}')), [{ words: 'a {b}' }]);
});

test('a slot with its values set shows them, its text, Look and icon', () => {
  const S = { [KEYS.values]: slots.formatValues([value({})]), [KEYS.text]: 'Lights {1}', [KEYS.look]: 'both',
    [KEYS.icon]: 'switch', [KEYS.plugin]: PHONE, [KEYS.id]: 'phone/phone_state/wifi' };
  assert.deepEqual(slots.slotOf(S, SLOT), { text: 'Lights {1}', values: [value({})], look: 'both', icon: 'switch' },
    'the settings kept before go unread');
  assert.deepEqual(slots.slotOf({ [KEYS.values]: '' }, SLOT).values, [], 'none: the slot shows --');
  assert.deepEqual(slots.slotOf({ [KEYS.plugin]: HUE, [KEYS.id]: 'home/room_lights/on' }, SLOT),
    { text: '{1}', values: [], look: undefined, icon: undefined }, 'no values set: none, whatever else is kept');
  assert.deepEqual(slots.slotOf(null, SLOT).values, []);
});

test('the source a value is read from: the first entry, the one it names, or a complication', () => {
  assert.equal(slots.sourceOfValue(value({})).key, HUE + '/home/room_lights/on');
  assert.equal(slots.sourceOfValue(value({ position: 0, id: 'room/3' })).key,
    HUE + '#' + encodeURIComponent('room/3') + '/home/room_lights/on');
  assert.equal(slots.sourceOfValue(value({ source: 'c4', path: '' })).complication, 4);
  assert.equal(slots.sourceOfValue(value({ position: 2 })).key, HUE + '@2/home/room_lights/on', 'a later list position');
  assert.equal(slots.sourceOfValue(null), null);
});

test('each plugin\'s Updates: one setting for every slot, a complication\'s under the Preferences plugin', () => {
  const TIDE = '5a1d3c2e-9b8f-4e7d-a6c5-b4a3f2e1d0c9';
  assert.equal(slots.EVERY_KEY, 'pluginValueEvery');
  assert.deepEqual(slots.everiesOf(HUE.toUpperCase() + '=15~' + TIDE + '=180'), { [HUE]: '15', [TIDE]: '180' },
    'each uuid in lower case');
  assert.deepEqual(slots.everiesOf(['x=15', HUE + '=45', HUE, '=15', TIDE + '=360', ''].join('~')), { [TIDE]: '360' },
    'only a uuid with an Updates choice');
  [undefined, null, '', 5].forEach((text) => assert.deepEqual(slots.everiesOf(text), {}, String(text)));
  assert.equal(slots.formatEveries({ [TIDE]: '180', [HUE]: '15' }), HUE + '=15~' + TIDE + '=180', 'in the uuids\' order');
  assert.equal(slots.formatEveries({}), '');
  assert.deepEqual(slots.everiesOf(slots.formatEveries({ [TIDE]: '180', [HUE]: '15' })), { [HUE]: '15', [TIDE]: '180' });
  assert.equal(slots.pluginOf(value({})), HUE);
  assert.equal(slots.pluginOf(value({ source: 'c3', path: '' })), pluginValues.PREFERENCES);
  const S = { [slots.EVERY_KEY]: HUE + '=15~' + pluginValues.PREFERENCES + '=360' };
  const set = { text: '{1}', values: [], look: undefined, icon: undefined };
  assert.equal(slots.everyFor(S, set, value({})), '15', 'its plugin\'s');
  assert.equal(slots.everyFor(S, set, value({ source: 'c3', path: '' })), '360', 'the Complications entry\'s');
  assert.equal(slots.everyFor(S, set, value({ source: TIDE })), undefined, 'none set: the default');
  assert.equal(slots.everyFor(null, set, value({})), undefined);
});
