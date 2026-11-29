// src/pkjs/config-ui/test/dialog-arg.test.js — a dialog with an argument (schema-walk.js): one
// sheetOnly section that each of its sheetArgs opens for itself, its '@' strings bound to it.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../lib/schema-walk.js');
require('../../lib/color.js');
require('../lib/show-when.js');
const E = require('../lib/engine.js');
const walk = require('../lib/schema-walk.js');

// A dialog that two slots open, each for its own Look and Label: the Label shows while the
// slot's Look is not 'icon', and its hint's resolver is told which slot it is for.
const SCHEMA = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
  { title: 'Main', items: [{ type: 'toggle', messageKey: 'flag', defaultValue: false }] },
  { sheetOnly: true, sheetId: 'pv', sheetArgs: ['left', 'right'], title: 'Plugin value', items: [
    { type: 'segmented', messageKey: '@Look', label: 'Look', defaultValue: 'text',
      options: [['Text', 'text'], ['Icon', 'icon']] },
    { type: 'text', messageKey: '@Label', label: 'Label', defaultValue: '',
      hintFrom: { resolver: 'slotHint', args: { slotKey: '@' } },
      showWhen: { key: '@Look', ne: 'icon' } }
  ] }
] }] };

global.PConf.hintResolvers.register('slotHint', function (S, env, args) { return 'For ' + args.slotKey + '.'; });

function cxFor(S, extra) {
  return Object.assign({
    S: S, ENV: {}, USERDATA: {}, openColor: null, openSelect: null, openDate: null,
    openEdit: null, selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: {} })
  }, extra || {});
}

test('each argument hydrates and serializes settings of its own', () => {
  const S = E.hydrate(SCHEMA, { rightLook: 'icon' });
  assert.deepEqual([S.leftLook, S.leftLabel, S.rightLook, S.rightLabel], ['text', '', 'icon', '']);
  assert.equal('@Look' in S, false, 'the section as written holds no setting');
  const out = E.serialize(SCHEMA, Object.assign(S, { leftLabel: 'Hall' }));
  assert.deepEqual(out, { flag: false, leftLook: 'text', leftLabel: 'Hall', rightLook: 'icon', rightLabel: '' });
});

test('a dialog opened for one argument draws and gates its own settings', () => {
  const S = E.hydrate(SCHEMA, { leftLook: 'icon', rightLabel: 'Desk' });
  const right = E.renderEditModal(SCHEMA, cxFor(S, { openEdit: 'pv:right' }));
  assert.match(right, /data-k="rightLook"/);
  assert.match(right, /value="Desk"/, 'the right slot\'s label');
  assert.match(right, /For right\./, 'its resolver is told the argument');
  assert.doesNotMatch(right, /data-k="left|data-k="@/);
  const left = E.renderEditModal(SCHEMA, cxFor(S, { openEdit: 'pv:left' }));
  assert.match(left, /data-k="leftLook"/);
  assert.doesNotMatch(left, /Label/, 'the left slot shows the icon alone, so its Label hides');
  assert.equal(E.renderEditModal(SCHEMA, cxFor(S, { openEdit: 'pv' })), '', 'the section alone opens nothing');
  assert.equal(E.renderEditModal(SCHEMA, cxFor(S, { openEdit: 'pv:middle' })), '', 'nor an argument it does not list');
});

test('the bound sections are made once and leave the schema as it was written', () => {
  const tab = SCHEMA.tabs[0];
  const first = walk.sectionsOf(tab);
  assert.deepEqual(first.map((sec) => sec.sheetId || sec.title), ['Main', 'pv:left', 'pv:right']);
  assert.equal(walk.sectionsOf(tab)[1], first[1], 'the same objects at each walk');
  assert.deepEqual([first[2].sheetArg, 'sheetArgs' in first[2]], ['right', false]);
  assert.deepEqual(Object.keys(tab.sections[1]).sort(), ['items', 'sheetArgs', 'sheetId', 'sheetOnly', 'title']);
  assert.equal(tab.sections[1].items[0].messageKey, '@Look', 'the schema keeps its marks, the URL carries no copy');
});
