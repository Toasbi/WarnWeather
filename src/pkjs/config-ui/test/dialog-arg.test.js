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

// A dialog's own parts (engine.js): a block among its rows, drawn as it comes and told its
// argument; a row that waits under More options only while a condition holds (`more` as a
// condition); a card whose More options open by themselves where a condition says so
// (moreOpenWhen, on the section for its first card or on a subheader), in place of its rows
// differing from their defaults; and a control row's label from the live settings (labelFrom).
const PARTS = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
  { title: 'Main', items: [{ type: 'toggle', messageKey: 'flag', defaultValue: false }] },
  { sheetOnly: true, sheetId: 'pv', sheetArgs: ['left', 'right'], title: 'Plugin value',
    moreOpenWhen: { key: '@Own', eq: true }, items: [
      { type: 'segmented', messageKey: '@Look', label: 'Look', defaultValue: 'text',
        options: [['Text', 'text'], ['Icon', 'icon']], more: { key: '@Quick', eq: true } },
      { type: 'block', block: 'slotCard', blockArgs: { slotKey: '@' }, showWhen: { key: '@Look', ne: 'icon' } },
      { type: 'toggle', messageKey: '@Quick', label: 'Quick', defaultValue: true },
      { type: 'toggle', messageKey: '@Own', label: 'Own', defaultValue: false },
      { type: 'subheader', text: '', moreOpenWhen: { key: '@Own', eq: true } },
      { type: 'select', messageKey: '@Every', label: 'Updates', defaultValue: 'a', options: [['A', 'a'], ['B', 'b']],
        labelFrom: { resolver: 'everyLabel', args: { slotKey: '@' } }, more: true }
    ] }
] }] };
global.PConf.blocks.register('slotCard', (S, env, ud, args) => (args.slotKey === 'gone' ? ''
  : '<p class="card-of">' + args.slotKey + '</p>'));
global.PConf.hintResolvers.register('everyLabel', (S, env, args) => (S[args.slotKey + 'Every'] === 'b'
  ? 'Updates: ' + args.slotKey : null));

/** @param {Object} S Settings. @param {string} arg The dialog's argument. @returns {string} Its dialog. */
const partsOf = (S, arg) => E.renderEditModal(PARTS, cxFor(S, { openEdit: 'pv:' + arg }));

test('a block item: its page module\'s rows where it stands, told the dialog\'s argument, no .blockrow', () => {
  const html = partsOf(E.hydrate(PARTS, { leftQuick: false }), 'left');
  const at = html.indexOf('<p class="card-of">left</p>');
  assert.ok(at !== -1, 'the block, for the left slot');
  assert.ok(html.indexOf('data-k="leftLook"') < at && at < html.indexOf('data-k="leftQuick"'), 'between its rows');
  assert.equal(html.indexOf('blockrow'), -1, 'drawn as it comes');
  assert.equal(partsOf(E.hydrate(PARTS, { leftQuick: false, leftLook: 'icon' }), 'left').indexOf('card-of'), -1,
    'its showWhen hides it');
});

test('more as a condition: the row waits under More options only while it holds', () => {
  const quick = partsOf(E.hydrate(PARTS, {}), 'left');
  assert.equal(quick.indexOf('data-k="leftLook"'), -1, 'Quick: the Look under More options');
  assert.match(quick, /More options/);
  const own = partsOf(E.hydrate(PARTS, { leftQuick: false }), 'left');
  assert.ok(own.indexOf('data-k="leftLook"') < own.indexOf('<p class="card-of">left</p>'), 'not: in its place');
});

test('moreOpenWhen: a card\'s More options open by themselves where it says so, whatever the rows hold', () => {
  const shut = partsOf(E.hydrate(PARTS, { leftEvery: 'b' }), 'left');
  assert.equal((shut.match(/aria-expanded="false"><span class="more-lbl">More options/g) || []).length, 2,
    'a row off its default opens neither card');
  const open = partsOf(E.hydrate(PARTS, { leftOwn: true }), 'left');
  assert.equal((open.match(/Fewer options/g) || []).length, 2, 'the first card by the section\'s, the next by its subheader\'s');
  assert.ok(open.indexOf('data-k="leftLook"') !== -1 && open.indexOf('data-select="leftEvery"') !== -1);
  assert.equal(partsOf(E.hydrate(PARTS, { leftOwn: true }), 'right').indexOf('Fewer options'), -1,
    'the right slot\'s dialog reads its own');
});

test('moreKey: a card\'s More options start anew for each value of the setting it names', () => {
  const schema = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    { sheetOnly: true, sheetId: 'add', sheetArgs: ['left'], title: 'Add', items: [
      { type: 'toggle', messageKey: '@Own', label: 'Own', defaultValue: false },
      { type: 'subheader', text: 'Values', moreOpenWhen: { key: '@Own', eq: true }, moreKey: '@Plugin' },
      { type: 'toggle', messageKey: '@Extra', label: 'Extra', defaultValue: false, more: true }] }] }] };
  const moreOpen = {};
  const drawn = (S) => E.renderEditModal(schema, cxFor(Object.assign(E.hydrate(schema, {}), S),
    { openEdit: 'add:left', moreOpen: moreOpen }));
  assert.match(drawn({ leftPlugin: 'a b', leftOwn: false }), /data-more="dlg:add:left\/1#more=a%20b" aria-expanded="false"/);
  assert.match(drawn({ leftPlugin: 'c', leftOwn: true }), /data-more="dlg:add:left\/1#more=c" aria-expanded="true"/,
    'another value: judged anew');
  assert.match(drawn({ leftPlugin: 'a b', leftOwn: true }), /aria-expanded="false"/, 'the first as it was left');
  assert.match(drawn({ leftOwn: true }), /data-more="dlg:add:left\/1#more=" aria-expanded="true"/, 'none set');
});

test('labelFrom on a control row: its label from the live settings, else its own', () => {
  const cx = (S) => cxFor(S, { openEdit: 'pv:left', moreOpen: { 'dlg:pv:left/1#more': true } });
  const S = E.hydrate(PARTS, { leftEvery: 'b' });
  assert.match(E.renderEditModal(PARTS, cx(S)), /<div class="lbl">Updates: left<\/div>/);
  S.leftEvery = 'a';
  assert.match(E.renderEditModal(PARTS, cx(S)), /<div class="lbl">Updates<\/div>/, 'none from the resolver: its own');
});

// A block that says how many rows it draws ({html, rows}): its card's More options counts them;
// a block that answers a string counts as one.
test('a block that says how many rows it draws: its card\'s More options counts them', () => {
  global.PConf.blocks.register('threeRows', () => ({ html: '<p>a</p><p>b</p><p>c</p>', rows: 3 }));
  global.PConf.blocks.register('oneRow', () => '<p>one</p>');
  const schema = (block) => ({ appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    { sheetOnly: true, sheetId: 'd', title: 'D', items: [
      { type: 'toggle', messageKey: 'flag', label: 'Flag', defaultValue: false },
      { type: 'block', block: block, more: true }] }] }] });
  const drawn = (block, moreOpen) => E.renderEditModal(schema(block),
    cxFor(E.hydrate(schema(block), {}), { openEdit: 'd', moreOpen: moreOpen || {} }));
  assert.match(drawn('threeRows'), /<span class="more-n">3 more<\/span>/);
  assert.match(drawn('oneRow'), /<span class="more-n">1 more<\/span>/);
  assert.match(drawn('threeRows', { 'dlg:d/0#more': true }), /<p>a<\/p><p>b<\/p><p>c<\/p>/, 'its rows, once open');
});
