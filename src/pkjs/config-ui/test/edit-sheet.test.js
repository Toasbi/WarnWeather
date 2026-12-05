// src/pkjs/config-ui/test/edit-sheet.test.js — sheetOnly sections + the edit-sheet
// modal + the per-row pencil trigger (editSheetFrom).
const test = require('node:test');
const assert = require('node:assert/strict');
// Shared dual-use modules must populate global.PConf before engine.js reads them.
require('../lib/schema-walk.js');
require('../../lib/color.js');
require('../lib/show-when.js');
const E = require('../lib/engine.js');

// A select whose sheet resolver offers an edit sheet only for the 'wind' value,
// plus the sheetOnly section holding that sheet's fields.
const SCHEMA = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
  { title: 'Main', items: [
    { type: 'select', messageKey: 'slot', label: 'Left slot', defaultValue: 'wind',
      options: [['Wind', 'wind'], ['Time', 'time']],
      editSheetFrom: { resolver: 'slotSheet', args: { slotKey: 'slot' } } },
    { type: 'toggle', messageKey: 'flag', defaultValue: false }
  ] },
  { sheetOnly: true, sheetId: 'sheetWind', title: 'Wind thresholds', intro: 'Sheet intro.', items: [
    { type: 'text', messageKey: 'windWarn', label: 'Warn above', defaultValue: '' },
    { type: 'color', messageKey: 'windColor', label: 'Warn color', defaultValue: 0xFFAA00 }
  ] }
] }] };

global.PConf.sheetResolvers.register('slotSheet', function (S, env, args) {
  return S[args.slotKey] === 'wind' ? 'sheetWind' : null;
});

function cxFor(S, extra) {
  return Object.assign({
    S: S, ENV: {}, USERDATA: {}, openColor: null, openSelect: null, openDate: null,
    openEdit: null, selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: {} })
  }, extra || {});
}

// The app-neutral badge shape: a label, an optional parenthesised aria note, and a
// dot list the engine paints as outlined (ring) or filled swatches. The library
// knows nothing about what the colours mean.
const BADGED_SCHEMA = JSON.parse(JSON.stringify(SCHEMA));
BADGED_SCHEMA.tabs[0].sections[0].items[0].editBadgeFrom = { resolver: 'penBadge' };
global.PConf.badgeResolvers.register('penBadge', function () {
  return { label: 'Edit', ariaNote: 'highlighting on',
    dots: [{ color: '#00AAFF', ring: true }, { color: '#5500FF' }] };
});

test('sheetOnly: hidden from the tab body, still hydrated and serialized', () => {
  const S = E.hydrate(SCHEMA, {});
  assert.equal(S.windWarn, '', 'sheet field hydrates its default');
  assert.equal(S.windColor, '#FFAA00', 'sheet color hydrates (int -> hex)');
  const body = E.renderBody(SCHEMA, 't', cxFor(S));
  assert.equal(body.indexOf('data-k="windWarn"'), -1, 'sheet field not in the tab body');
  assert.equal(body.indexOf('Wind thresholds'), -1, 'sheet title not in the tab body');
  const out = E.serialize(SCHEMA, S);
  ['windWarn', 'windColor'].forEach((k) =>
    assert.ok(Object.prototype.hasOwnProperty.call(out, k), 'serialize keeps ' + k));
});

test('pencil trigger: rendered only when the sheet resolver returns a sheet id', () => {
  const S = E.hydrate(SCHEMA, {});
  const withPen = E.renderBody(SCHEMA, 't', cxFor(S));
  assert.ok(withPen.indexOf('data-edit-sheet="sheetWind"') !== -1,
    'wind value offers its edit sheet');
  // The Edit button TRAILS the control: .rgt is right-aligned and the button is one
  // fixed width, so it lands on the same right edge in every row instead of being
  // pushed around by the dropdown's current value. The colour swatch leads instead.
  assert.ok(/data-select="slot"[\s\S]*?data-edit-sheet="sheetWind"/.test(withPen),
    'Edit sits in the control cell, RIGHT of the select trigger');
  assert.ok(!/data-edit-sheet="sheetWind"[\s\S]*?data-select="slot"/.test(withPen),
    'Edit must not precede the select trigger');
  const S2 = E.hydrate(SCHEMA, { slot: 'time' });
  const noPen = E.renderBody(SCHEMA, 't', cxFor(S2));
  assert.equal(noPen.indexOf('data-edit-sheet'), -1, 'time value has no pencil');
});

test('pencil trigger aria-label: the button label leads the sentence, no stutter', () => {
  // Without a badge the label falls back to 'Edit' — the announced text must be
  // 'Edit settings for the <slot> value', not 'Edit edit settings …'.
  const S = E.hydrate(SCHEMA, {});
  const html = E.renderBody(SCHEMA, 't', cxFor(S));
  assert.ok(html.indexOf('aria-label="Edit settings for the Left slot value"') !== -1,
    'announced as "Edit settings for the <slot> value"');
  assert.equal(html.indexOf('Edit edit'), -1, 'no stuttered wording');
  // A badge keeps the same lead label and appends its ariaNote in parentheses.
  const badged = E.renderBody(BADGED_SCHEMA, 't', cxFor(E.hydrate(BADGED_SCHEMA, {})));
  assert.ok(
    badged.indexOf('aria-label="Edit settings for the Left slot value (highlighting on)"') !== -1,
    'the badge\'s ariaNote is announced after the same sentence');
});

test('badge dots: ring -> outlined, no ring -> filled, in list order', () => {
  const html = E.renderBody(BADGED_SCHEMA, 't', cxFor(E.hydrate(BADGED_SCHEMA, {})));
  assert.ok(html.indexOf('<span class="pen-dot ring" style="--th-c:#00AAFF"></span>') !== -1,
    'a ring dot renders with the ring class');
  assert.ok(html.indexOf('<span class="pen-dot fill" style="--th-c:#5500FF"></span>') !== -1,
    'a ringless dot renders with the fill class');
  assert.ok(/pen-dot ring[\s\S]*?pen-dot fill/.test(html), 'dots keep the resolver\'s order');
  // The swatch is a preview outside the button; the button still trails the control.
  assert.ok(/thr-swatch[\s\S]*?data-select="slot"[\s\S]*?thr-btn/.test(html),
    'swatch leads the control, Edit trails it');
});

test('badge with an empty dot list: the Edit button still renders, no swatch', () => {
  const EMPTY = JSON.parse(JSON.stringify(SCHEMA));
  EMPTY.tabs[0].sections[0].items[0].editBadgeFrom = { resolver: 'penBadgeOff' };
  global.PConf.badgeResolvers.register('penBadgeOff', function () {
    return { label: 'Edit', ariaNote: '', dots: [] };
  });
  const html = E.renderBody(EMPTY, 't', cxFor(E.hydrate(EMPTY, {})));
  assert.ok(html.indexOf('data-edit-sheet="sheetWind"') !== -1, 'the trigger survives');
  assert.equal(html.indexOf('pen-dot'), -1, 'no dots for an empty list');
  assert.equal(html.indexOf('thr-swatch'), -1, 'no empty swatch wrapper either');
  assert.ok(html.indexOf('aria-label="Edit settings for the Left slot value"') !== -1,
    'an empty ariaNote adds no parentheses');
});

test('badge chip: ONE colour renders the full swatch+hex readout, not a pip', () => {
  // The one-colour badge shape. A row whose sheet holds a single colour shows what the
  // sheet itself shows above its control — the same swatchReadout fragment — so the row
  // says WHICH colour is set instead of hinting at it with a 9px dot. Multi-colour rows
  // keep `dots`, which is why both shapes exist.
  const htmlLib = require('../lib/html.js');
  const CHIP = JSON.parse(JSON.stringify(SCHEMA));
  CHIP.tabs[0].sections[0].items[0].editBadgeFrom = { resolver: 'penBadgeChip' };
  global.PConf.badgeResolvers.register('penBadgeChip', function () {
    return { label: 'Edit', ariaNote: '#00AAFF', chip: '#00AAFF' };
  });
  const html = E.renderBody(CHIP, 't', cxFor(E.hydrate(CHIP, {})));
  assert.ok(html.indexOf(htmlLib.swatchReadout('#00AAFF')) !== -1,
    'the badge prints the shared readout, hookless');
  assert.ok(html.indexOf('>#00AAFF<') !== -1, 'the hex is VISIBLE on the row, not just announced');
  assert.equal(html.indexOf('pen-dot'), -1, 'a chip badge invents no dots');
  // A chip alone must open the swatch wrapper — the dots/bold guard used to collapse it.
  assert.ok(/thr-swatch[^>]*><span class="sw-wrap sw-ro">/.test(html),
    'the readout sits inside the aria-hidden preview wrapper');
  // ...and the Edit affordance is still there, still trailing the control on the right
  // edge, still announcing the colour (the readout itself is aria-hidden).
  assert.ok(/thr-swatch[\s\S]*?data-select="slot"[\s\S]*?thr-btn/.test(html),
    'readout leads the control, Edit trails it');
  assert.ok(html.indexOf('aria-label="Edit settings for the Left slot value (#00AAFF)"') !== -1,
    'the colour is announced on the button');
});

test('badge chip tracks the value, and a chipless badge grows no readout', () => {
  const CHIP = JSON.parse(JSON.stringify(SCHEMA));
  CHIP.tabs[0].sections[0].items[0].editBadgeFrom = { resolver: 'penBadgeChipFromState' };
  global.PConf.badgeResolvers.register('penBadgeChipFromState', function (S) {
    return { label: 'Edit', chip: S.windColor };
  });
  const S = E.hydrate(CHIP, {});
  assert.ok(E.renderBody(CHIP, 't', cxFor(S)).indexOf('>#FFAA00<') !== -1, 'the hydrated colour');
  S.windColor = '#123456';
  assert.ok(E.renderBody(CHIP, 't', cxFor(S)).indexOf('>#123456<') !== -1, 'and the changed one');
  // The other badge shapes are untouched by the new field: penBadge reports dots only.
  const dotted = E.renderBody(BADGED_SCHEMA, 't', cxFor(E.hydrate(BADGED_SCHEMA, {})));
  assert.equal(dotted.indexOf('sw-ro'), -1, 'a dots badge renders no readout');
});

test('badge bold flag: a pen-b "B" leads the swatch, with or without dots', () => {
  // bold + dots: the B renders inside the swatch, BEFORE the colour dots.
  const BOLD = JSON.parse(JSON.stringify(SCHEMA));
  BOLD.tabs[0].sections[0].items[0].editBadgeFrom = { resolver: 'penBadgeBold' };
  global.PConf.badgeResolvers.register('penBadgeBold', function () {
    return { label: 'Edit', ariaNote: 'always bold', bold: true,
      dots: [{ color: '#00AAFF', ring: true }] };
  });
  const html = E.renderBody(BOLD, 't', cxFor(E.hydrate(BOLD, {})));
  assert.ok(/thr-swatch[^>]*><span class="pen-b">B<\/span><span class="pen-dot ring"/.test(html),
    'the B leads the dot inside the swatch');
  // bold alone (a bold-only kind with no thresholds): the swatch renders for the
  // B even though the dot list is empty — the case the dots-only guard used to
  // collapse.
  const BOLD_ONLY = JSON.parse(JSON.stringify(SCHEMA));
  BOLD_ONLY.tabs[0].sections[0].items[0].editBadgeFrom = { resolver: 'penBadgeBoldOnly' };
  global.PConf.badgeResolvers.register('penBadgeBoldOnly', function () {
    return { label: 'Edit', ariaNote: 'always bold', bold: true, dots: [] };
  });
  const only = E.renderBody(BOLD_ONLY, 't', cxFor(E.hydrate(BOLD_ONLY, {})));
  assert.ok(only.indexOf('<span class="pen-b">B</span>') !== -1, 'the B renders without dots');
  assert.equal(only.indexOf('pen-dot'), -1, 'no dots invented for the empty list');
  assert.ok(only.indexOf('(always bold)') !== -1, 'the state is announced via ariaNote');
});

test('renderEditModal: header + intro + fields for the open sheet; \'\' otherwise', () => {
  const S = E.hydrate(SCHEMA, {});
  const html = E.renderEditModal(SCHEMA, cxFor(S, { openEdit: 'sheetWind' }));
  assert.ok(html.indexOf('<span class="ssel-modal-ttl dlg-ttl" id="esheet-ttl-sheetWind">Wind thresholds</span>') !== -1,
    'sheet title in the header');
  // The intro is in view by default, under the header — no '?' to open first.
  assert.ok(html.indexOf('<div class="ssel-list esheet"><div class="card nohdr dlg-intro"><div class="intro">Sheet intro.</div></div>') !== -1,
    'sheet intro rendered at the top of the body');
  assert.equal(html.indexOf('info-q'), -1, 'no \'?\' button by default');
  assert.ok(html.indexOf('data-k="windWarn"') !== -1, 'text field rendered in the sheet');
  assert.ok(html.indexOf('data-color="windColor"') !== -1, 'color control rendered in the sheet');
  // A full-screen dialog: × (close, discarding) and Done (keep) in its header.
  assert.ok(html.indexOf('data-dlg-close') !== -1, 'the × close button');
  assert.ok(html.indexOf('data-dlg-done') !== -1, 'the Done button');
  assert.equal(html.indexOf('data-select-close'), -1, 'not the bottom sheet\'s close hook');
  assert.equal(E.renderEditModal(SCHEMA, cxFor(S)), '', 'nothing open -> empty');
  assert.equal(E.renderEditModal(SCHEMA, cxFor(S, { openEdit: 'nope' })), '', 'unknown sheet -> empty');
});

// A sheet whose reset covers everything in it hangs the button off the TITLE rather than
// off a group sub-header, so the sheet needs no chrome row of its own. The graph-colour
// sheets are the case: a 'Colors' sub-header sat directly under a title already reading
// "Wind colors".
test('a section-level labelAction rides the sheet title, between the text and the close', () => {
  const WITH_RESET = JSON.parse(JSON.stringify(SCHEMA));
  WITH_RESET.tabs[0].sections[1].labelAction =
    { action: 'resetThings', arg: 'a,b', label: 'Reset to default' };
  const S = E.hydrate(WITH_RESET, {});
  const html = E.renderEditModal(WITH_RESET, cxFor(S, { openEdit: 'sheetWind' }));

  assert.ok(html.indexOf('data-action="resetThings"') !== -1, 'the button is rendered');
  assert.ok(html.indexOf('data-action-arg="a,b"') !== -1, 'carrying its key list');
  // The dialog header reads × · title · [reset] · Done: the reset rides the title line,
  // after its text and before Done on the right.
  const title = html.indexOf('Wind thresholds');
  const button = html.indexOf('data-action="resetThings"');
  const done = html.indexOf('data-dlg-done');
  assert.ok(title < button && button < done,
    'seated after the title text and before the Done button');
  assert.ok(/<span class="dlg-ttlline"><span class="ssel-modal-ttl dlg-ttl"[^>]*>Wind thresholds<\/span><button type="button" class="lbl-act" data-action="resetThings"/.test(html),
    'on the title line itself, right after the title');
  // Inside the header, not floated into the body — otherwise it scrolls away with the rows.
  assert.ok(button < html.indexOf('ssel-list esheet'), 'still within the header row');

  // And a sheet without one is unchanged: no stray button, close still present.
  const plain = E.renderEditModal(SCHEMA, cxFor(E.hydrate(SCHEMA, {}), { openEdit: 'sheetWind' }));
  assert.equal(plain.indexOf('lbl-act'), -1, 'no reset button when the section declares none');
  assert.ok(plain.indexOf('data-dlg-close') !== -1);
});

test('a gated sheetOnly section renders an empty modal (and no pencil can reach it)', () => {
  const GATED = JSON.parse(JSON.stringify(SCHEMA));
  GATED.tabs[0].sections[1].showWhen = { env: 'thresholds' };
  const S = E.hydrate(GATED, {});
  const cx = cxFor(S, { openEdit: 'sheetWind' });
  cx.evalCtx.env = { thresholds: false };
  assert.equal(E.renderEditModal(GATED, cx), '', 'section showWhen gates the sheet');
  cx.evalCtx.env = { thresholds: true };
  assert.ok(E.renderEditModal(GATED, cx).indexOf('data-k="windWarn"') !== -1,
    'capable env renders the sheet');
});

// --- subheader item: an in-body section header that can host the master toggle ---
// The threshold sheets grew a slot-level row (Bold) that must sit OUTSIDE the
// threshold group, so the group needs its own header — and the master on/off
// switch moves from the sheet's title row down onto that header.
const SUB_SCHEMA = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
  { sheetOnly: true, sheetId: 'sheetSub', title: 'Wind speed slot', items: [
    { type: 'segmented', messageKey: 'bold', label: 'Bold', defaultValue: 'warn',
      options: [['Off', 'off'], ['Warn', 'warn'], ['Always', 'always']] },
    { type: 'subheader', text: 'Thresholds', toggleKey: 'windOn',
      labelAction: { action: 'resetIt', arg: 'Wind', label: 'Reset to defaults' } },
    { type: 'toggle', messageKey: 'windOn', label: 'Highlight this value', defaultValue: false },
    { type: 'text', messageKey: 'windWarn', label: 'Warn above', defaultValue: '' }
  ] }
] }] };

function subCx(S, extra) {
  return Object.assign({
    S: S, ENV: {}, USERDATA: {}, openColor: null, openSelect: null, openDate: null,
    openEdit: 'sheetSub', selectQuery: '', collapsed: {},
    evalCtx: Object.assign({}, S, { env: {} })
  }, extra || {});
}

// A sub-header splits the dialog into cards: the rows above it (Bold) form the untitled
// first card, and the sub-header opens a card of its own titled by its text — the in-body
// .subhdr line it used to draw survives only in groupCard-merged tab sections.
test('subheader opens a card of its own in the sheet, titled by its text', () => {
  const S = E.hydrate(SUB_SCHEMA, {});
  const html = E.renderEditModal(SUB_SCHEMA, subCx(S));
  assert.match(html, /<div class="card nohdr"><div>[\s\S]*?data-k="bold"[\s\S]*?<div class="card"><div class="cardHdr"><span class="ttlwrap"><span class="ttl">Thresholds<\/span>[\s\S]*?data-k="windWarn"/,
    'Bold in the untitled first card, the threshold rows under the Thresholds card header');
  assert.equal(html.indexOf('subhdr'), -1, 'no in-card sub-header line');
});

test('subheader hosts the referenced toggle, which no longer renders its own row', () => {
  const S = E.hydrate(SUB_SCHEMA, { windOn: true });
  const html = E.renderEditModal(SUB_SCHEMA, subCx(S));
  const sw = html.match(/<button class="sw on"[^>]*data-k="windOn"[^>]*data-toggle="1"[^>]*>/);
  assert.ok(sw, 'the switch rides the subheader in its on state');
  assert.match(sw[0], /aria-label="Highlight this value"/, 'named from the toggle item');
  assert.equal(html.split('data-k="windOn"').length - 1, 1, 'exactly one switch, not two');
  assert.equal(html.indexOf('Highlight this value</div>'), -1, 'no separate label row');
});

test('subheader toggle reflects the off state', () => {
  const S = E.hydrate(SUB_SCHEMA, { windOn: false });
  const html = E.renderEditModal(SUB_SCHEMA, subCx(S));
  assert.match(html, /<button class="sw"[^>]*data-k="windOn"/);
});

test('the sheet title row keeps only its close and Done buttons now', () => {
  const S = E.hydrate(SUB_SCHEMA, { windOn: true });
  const html = E.renderEditModal(SUB_SCHEMA, subCx(S));
  // The whole dialog header: × · title · Done, everything before the body.
  const hdr = html.slice(0, html.indexOf('<div class="ssel-list esheet">'));
  assert.match(hdr, /^<div class="dlg-hdr">/);
  assert.match(hdr, /Wind speed slot/);
  assert.match(hdr, /data-dlg-close[\s\S]*data-dlg-done/);
  assert.equal(hdr.indexOf('data-toggle'), -1, 'master switch is no longer in the title row');
});

test('subheader carries a labelAction button', () => {
  const S = E.hydrate(SUB_SCHEMA, {});
  const html = E.renderEditModal(SUB_SCHEMA, subCx(S));
  assert.match(html, /data-action="resetIt"[^>]*data-action-arg="Wind"/);
});

test('a toggle hosted by a subheader still hydrates and serializes', () => {
  const S = E.hydrate(SUB_SCHEMA, { windOn: true });
  assert.equal(S.windOn, true);
  assert.equal(E.serialize(SUB_SCHEMA, S).windOn, true);
});

test('a hidden subheader leaves no orphan header behind', () => {
  const gated = JSON.parse(JSON.stringify(SUB_SCHEMA));
  gated.tabs[0].sections[0].items[1].showWhen = { key: 'never' };
  const S = E.hydrate(gated, {});
  const html = E.renderEditModal(gated, subCx(S));
  assert.equal(html.indexOf('Thresholds'), -1);
});

// --- hosted-row rule on the other render paths: the main loop, the inline-run
// gatherer and the divider look-ahead all share one predicate (isHostedRow) ---

test('a hosted toggle caught in an inline run renders no duplicate switch', () => {
  const HOSTED_INLINE = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    { sheetOnly: true, sheetId: 'sheetHost', title: 'Host', items: [
      { type: 'subheader', text: 'Grp', toggleKey: 'hostedOn' },
      { type: 'toggle', messageKey: 'other', label: 'Other', defaultValue: false, inline: 'pair' },
      { type: 'toggle', messageKey: 'hostedOn', label: 'Hosted', defaultValue: true, inline: 'pair' }
    ] }
  ] }] };
  const S = E.hydrate(HOSTED_INLINE, {});
  const html = E.renderEditModal(HOSTED_INLINE, cxFor(S, { openEdit: 'sheetHost' }));
  assert.equal(html.split('data-k="hostedOn"').length - 1, 1,
    'the switch renders once, on the subheader — not again in the inline row');
  assert.ok(html.indexOf('data-k="other"') !== -1, 'the non-hosted inline member still renders');
});

test('the row before a hosted toggle takes its divider from the row actually rendered next', () => {
  const DIV = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    { sheetOnly: true, sheetId: 'sheetDiv', title: 'Div', items: [
      { type: 'subheader', text: 'Grp', toggleKey: 'hostedOn' },
      { type: 'toggle', messageKey: 'before', label: 'Before', defaultValue: false },
      { type: 'toggle', messageKey: 'hostedOn', label: 'Hosted', defaultValue: true, joinPrevious: true },
      { type: 'toggle', messageKey: 'after', label: 'After', defaultValue: false }
    ] }
  ] }] };
  const S = E.hydrate(DIV, {});
  const html = E.renderEditModal(DIV, cxFor(S, { openEdit: 'sheetDiv' }));
  assert.ok(html.indexOf('<div class="row"><div class="lft"><div class="lbl">Before</div>') !== -1,
    'Before keeps its plain row class');
  assert.equal(html.indexOf('class="row nb"'), -1,
    'the suppressed toggle\'s joinPrevious must not strip the divider above it');
});

// A TOGGLE row can carry the pencil too — the retired Alerts card's rows were "show this
// alert" switches whose Edit opened the levels sheet. renderRow's .rgt.has-pen cell is
// generic over the control, so the switch sits where the select trigger sits above: the
// badge leads it, the Edit button trails it.
const TOGGLE_PEN_SCHEMA = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
  { title: 'Main', items: [
    { type: 'toggle', messageKey: 'alertWind', label: 'Wind speed', defaultValue: false,
      editSheetFrom: { resolver: 'alertSheetTest', args: { keyStem: 'Wind' } },
      editBadgeFrom: { resolver: 'penBadge', args: { keyStem: 'Wind' } } }
  ] },
  { sheetOnly: true, sheetId: 'alertWindSheet', title: 'Wind speed alert', items: [
    { type: 'text', messageKey: 'windWarn', label: 'Warn above', defaultValue: '' }
  ] }
] }] };
global.PConf.sheetResolvers.register('alertSheetTest', function (S, env, args) {
  return 'alert' + args.keyStem + 'Sheet';
});

test('a toggle row with editSheetFrom + editBadgeFrom: badge, switch, then Edit', () => {
  const S = E.hydrate(TOGGLE_PEN_SCHEMA, {});
  const html = E.renderBody(TOGGLE_PEN_SCHEMA, 't', cxFor(S));
  assert.ok(html.indexOf('<div class="rgt has-pen">') !== -1, 'the swatch+control+Edit cell');
  assert.ok(/thr-swatch[\s\S]*?data-k="alertWind"[\s\S]*?data-edit-sheet="alertWindSheet"/.test(html),
    'badge leads the switch, Edit trails it');
  assert.equal(html.split('pen-dot').length - 1, 2, 'both badge dots rendered');
  assert.ok(html.indexOf('aria-label="Edit settings for the Wind speed value (highlighting on)"') !== -1,
    'the Edit button is announced with the row label and the badge note');
  // The switch keeps its own hook: a switch click toggles, only the Edit button opens.
  assert.ok(html.indexOf('data-toggle="1"') !== -1, 'the switch is still a toggle control');
  // The sheet the Edit button names is the one renderEditModal opens for that id.
  const modal = E.renderEditModal(TOGGLE_PEN_SCHEMA, cxFor(S, { openEdit: 'alertWindSheet' }));
  assert.ok(modal.indexOf('Wind speed alert') !== -1 && modal.indexOf('data-k="windWarn"') !== -1,
    'the Edit target resolves to the sheet');
  // The pencil follows the switch's value like any row: it is there on and off.
  S.alertWind = true;
  assert.ok(E.renderBody(TOGGLE_PEN_SCHEMA, 't', cxFor(S)).indexOf('data-edit-sheet="alertWindSheet"') !== -1,
    'still offered with the switch on');
});

// --- type:'sheet': a first-class trigger row, for a sheet that belongs to no single
// control (the graph-colors sheet) rather than to one slot's value ---

function sheetTriggerSchema(item) {
  const SCH = JSON.parse(JSON.stringify(SCHEMA));
  SCH.tabs[0].sections[0].items = [
    { type: 'toggle', messageKey: 'flag', label: 'Flag', defaultValue: false },
    item
  ];
  return SCH;
}

test('type:sheet renders a trigger row for its sheet, with no key of its own', () => {
  const SCH = sheetTriggerSchema({ type: 'sheet', sheetId: 'sheetColors',
    label: 'Graph colors', hint: 'Pick the graph colors.' });
  const html = E.renderBody(SCH, 't', cxFor(E.hydrate(SCH, {})));
  assert.ok(html.indexOf('data-edit-sheet="sheetColors"') !== -1, 'opens its sheet');
  assert.ok(html.indexOf('Graph colors') !== -1, 'shows its label');
  assert.ok(html.indexOf('Pick the graph colors.') !== -1, 'shows its hint');
  assert.equal(html.split('data-k=').length - 1, 1, 'only the sibling toggle has a key');
  assert.equal(html.indexOf('aria-label="Edit settings'), -1, 'it is a row, not the per-value pencil chip');
  // Same chevron as a button row, coloured by the shared .chev rule (var(--link)) so it
  // follows the light theme instead of being frozen at the dark link colour.
  assert.ok(html.indexOf('<div class="row nav" data-edit-sheet="sheetColors" role="button" tabindex="0"') !== -1,
    'the whole row is the way in (a nav row)');
  assert.ok(html.indexOf('<span class="chev nav" aria-hidden="true">&#8250;</span>') !== -1, 'class-based chevron');
  assert.equal(html.indexOf('#FF6A52'), -1, 'no hard-coded link colour');
});

test('type:sheet falls back to editSheetFrom, and renders nothing when nothing resolves', () => {
  const VIA_RESOLVER = sheetTriggerSchema({ type: 'sheet', label: 'Wind',
    editSheetFrom: { resolver: 'slotSheet', args: { slotKey: 'slot' } } });
  const S = E.hydrate(VIA_RESOLVER, { slot: 'wind' });
  assert.ok(E.renderBody(VIA_RESOLVER, 't', cxFor(S)).indexOf('data-edit-sheet="sheetWind"') !== -1,
    'the resolver supplies the sheet id when the item names none');
  const S2 = E.hydrate(VIA_RESOLVER, { slot: 'time' });
  assert.equal(E.renderBody(VIA_RESOLVER, 't', cxFor(S2)).indexOf('data-edit-sheet'), -1,
    'resolver returns null -> no row');
  const BARE = sheetTriggerSchema({ type: 'sheet', label: 'Nowhere' });
  const bare = E.renderBody(BARE, 't', cxFor(E.hydrate(BARE, {})));
  assert.equal(bare.indexOf('Nowhere'), -1, 'no sheet id and no resolver -> no row');
  assert.ok(bare.indexOf('data-k="flag"') !== -1, 'the rest of the section still renders');
});

// Every sheet row is a nav row now (the whole row opens the full-screen dialog); a badge
// no longer turns it into a preview + Edit row — its preview rides the nav row instead,
// before the chevron.
test('type:sheet WITH a badge renders as a nav row with the badge preview before the chevron', () => {
  // The per-metric graph-colour rows: no control to pick, just the colours they hold
  // and the way in. The row has no messageKey, so its identity rides editBadgeFrom.args.
  let seenArgs = null;
  global.PConf.badgeResolvers.register('scopeBadge', function (S, env, args) {
    seenArgs = args;
    return { label: 'Edit', dots: [{ color: '#55AAFF' }, { color: '#0055AA', ring: true }] };
  });
  const BADGED = sheetTriggerSchema({ type: 'sheet', sheetId: 'sheetColors',
    label: 'Wind speed', editBadgeFrom: { resolver: 'scopeBadge', args: { scope: 'wind' } } });
  const html = E.renderBody(BADGED, 't', cxFor(E.hydrate(BADGED, {})));
  assert.equal(seenArgs && seenArgs.scope, 'wind', 'the badge resolver gets the row\'s args');
  assert.ok(html.indexOf('<div class="row nav" data-edit-sheet="sheetColors"') !== -1,
    'the row itself opens the sheet');
  assert.equal(html.indexOf('thr-btn'), -1, 'no separate Edit button');
  assert.equal(html.indexOf('has-pen'), -1, 'no swatch+Edit control cell');
  assert.equal(html.split('pen-dot').length - 1, 2, 'both badge dots rendered');
  assert.ok(html.indexOf('<div class="lbl">Wind speed</div>') !== -1, 'the label still shows');
  assert.ok(/<div class="rgt"><span class="thr-swatch" aria-hidden="true"><span class="pen-dot fill" style="--th-c:#55AAFF"><\/span><span class="pen-dot ring" style="--th-c:#0055AA"><\/span><\/span><span class="chev nav" aria-hidden="true">&#8250;<\/span><\/div>/.test(html),
    'the preview sits right before the chevron, nothing in between');

  // Same item without the badge: the same nav row, with no preview.
  const PLAIN = sheetTriggerSchema({ type: 'sheet', sheetId: 'sheetColors', label: 'Wind speed' });
  const plain = E.renderBody(PLAIN, 't', cxFor(E.hydrate(PLAIN, {})));
  assert.ok(plain.indexOf('<div class="rgt"><span class="chev nav" aria-hidden="true">&#8250;</span></div>') !== -1, 'a bare chevron row');
  assert.equal(plain.indexOf('thr-swatch'), -1, 'no preview');
  assert.equal(plain.indexOf('thr-btn'), -1, 'and no Edit button');
});

test('a badged type:sheet row honours hintFrom: the resolver reads S, with no row value', () => {
  // The Alert settings card's rows: each prints its item's live state under the label.
  let seen = null;
  global.PConf.hintResolvers.register('flagState', function (S, env, args) {
    seen = args;
    return S.flag ? 'On · ' + args.what : 'Off';
  });
  global.PConf.badgeResolvers.register('plainEdit', function () { return { label: 'Edit', dots: [] }; });
  const item = { type: 'sheet', sheetId: 'sheetColors', label: 'Rain', hint: 'static',
    hintFrom: { resolver: 'flagState', args: { what: 'levels' } },
    editBadgeFrom: { resolver: 'plainEdit' } };
  const SCH = sheetTriggerSchema(item);
  const off = E.renderBody(SCH, 't', cxFor(E.hydrate(SCH, { flag: false })));
  assert.ok(off.indexOf('<div class="hint">Off</div>') !== -1, 'the derived hint replaces the static one');
  assert.equal(off.indexOf('static'), -1, 'the static hint is not printed');
  assert.equal(seen.value, undefined, 'a sheet row has no value to hand over');
  assert.equal(seen.what, 'levels', 'the schema args pass through');
  const on = E.renderBody(SCH, 't', cxFor(E.hydrate(SCH, { flag: true })));
  assert.ok(on.indexOf('<div class="hint">On · levels</div>') !== -1, 'follows S on the next render');
  // Keyless: nothing for repaintDerivedHints to find it by, so no data-hint-for.
  assert.equal(on.indexOf('data-hint-for'), -1, 'no data-hint-for="undefined" on a keyless row');
  // A null answer falls back to the static hint, as on a value row.
  global.PConf.hintResolvers.register('nothing', function () { return null; });
  const FALLBACK = sheetTriggerSchema(Object.assign({}, item, { hintFrom: { resolver: 'nothing' } }));
  assert.ok(E.renderBody(FALLBACK, 't', cxFor(E.hydrate(FALLBACK, {}))).indexOf('<div class="hint">static</div>') !== -1);
});

test('a subheader-hosted toggle honours its disabledWhen: disabled switch, held value, swallowed tap', () => {
  const SCH = JSON.parse(JSON.stringify(SUB_SCHEMA));
  SCH.tabs[0].sections[0].items[2].disabledWhen = { key: 'bold', eq: 'always' };
  const held = E.renderEditModal(SCH, subCx(E.hydrate(SCH, { windOn: true, bold: 'always' })));
  assert.match(held, /<button class="sw on" data-k="windOn" data-toggle="1" aria-label="Highlight this value" disabled><i><\/i><\/button>/,
    'the switch renders disabled, keeping its on look');
  const live = E.renderEditModal(SCH, subCx(E.hydrate(SCH, { windOn: true, bold: 'warn' })));
  assert.equal(live.indexOf(' disabled>'), -1, 'live again once the condition lifts');
  const shell = require('node:fs').readFileSync(require('node:path').resolve(__dirname, '..', 'lib', 'shell.html'), 'utf8');
  assert.match(shell, /\.sw\[disabled\] \{[^}]*opacity/, 'shell.html dims a disabled switch');
});

test('type:sheet honors showWhen like any other row', () => {
  const SCH = sheetTriggerSchema({ type: 'sheet', sheetId: 'sheetColors', label: 'Graph colors',
    showWhen: { env: 'color' } });
  const cx = cxFor(E.hydrate(SCH, {}));
  cx.evalCtx.env = { color: false };
  assert.equal(E.renderBody(SCH, 't', cx).indexOf('Graph colors'), -1, 'gated out on a b&w watch');
  cx.evalCtx.env = { color: true };
  assert.ok(E.renderBody(SCH, 't', cx).indexOf('Graph colors') !== -1, 'shown on a color watch');
});

test('a sheet renders a checklist in place: plain rows under its one header, a gated row inert with its ticks', () => {
  global.PConf.optionsResolvers.register('sheetChecklist', () => [
    ['One', 'a', { keys: ['l1', 'r1'] }], ['Two', 'b', { keys: ['l2', 'r2'], disabled: true, desc: 'Not here' }]]);
  const SCH = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    { title: 'Main', items: [{ type: 'sheet', sheetId: 'pick', label: 'Pick' }] },
    { sheetOnly: true, sheetId: 'pick', title: 'Pick things', intro: '<b>Bar</b><br>Tick them.', items: [
      { type: 'checklist', label: 'Things', check: 'c', writeWith: 'pickTick',
        columns: [{ label: 'L' }, { label: 'R' }], optionsFrom: { resolver: 'sheetChecklist' } }
    ] },
    { sheetOnly: true, sheetId: 'lists', items: ['l1', 'r1', 'l2', 'r2'].map((k) =>
      ({ type: 'hidden', messageKey: k, defaultValue: k === 'r2' ? 'c' : '' })) }
  ] }] };
  const sheet = E.renderEditModal(SCH, cxFor(E.hydrate(SCH, {}), { openEdit: 'pick' }));
  assert.ok(sheet.indexOf('<div class="ssel-list esheet"><div class="card nohdr dlg-intro"><div class="intro"><b>Bar</b><br>Tick them.</div></div>') !== -1,
    'the intro leads');
  assert.ok(sheet.indexOf('<div class="chk-list" role="group" aria-label="Things"><div class="subhdr grp chk-hdr">'
    + '<span>Things</span><span class="chk-caps" aria-hidden="true"><span>L</span><span>R</span></span></div>'
    + '<div class="row chk-opt nb">') !== -1, 'the label heads the grid, over the captions');
  // A dialog's rows sit in its untitled card, after the intro's card; the grid gets no card
  // (or title) of its own.
  assert.equal(sheet.split('class="card').length - 1, 2, 'the intro card and one card for the rows, none for the grid');
  assert.ok(sheet.indexOf('<div class="card nohdr">') !== -1, 'and that card is untitled');
  assert.match(sheet, /aria-checked="false" aria-label="One, L" data-k="l1" data-check="c" data-write="pickTick">/);
  assert.match(sheet, /aria-checked="true" aria-label="Two, R" data-k="r2" data-check="c" data-write="pickTick" disabled aria-disabled="true">/);
});

test('a block pinned above a dialog gets { dialog: true } and the dialog it is in; the tab\'s pinned block gets no fourth argument', () => {
  const seen = [];
  E.blocks.register('pinProbe', function (S, env, userData, opts) {
    seen.push(opts);
    return '<i>probe</i>';
  });
  const PINNED = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', pinBlock: 'pinProbe', sections: [
    { title: 'Main', items: [{ type: 'toggle', messageKey: 'flag', label: 'Flag', defaultValue: false }] },
    { sheetOnly: true, sheetId: 'probeSheet', title: 'Probe', pinBlock: 'pinProbe', items: [
      { type: 'toggle', messageKey: 'flag2', label: 'Flag 2', defaultValue: false }
    ] }
  ] }] };
  const S = E.hydrate(PINNED, {});
  E.renderBody(PINNED, 't', cxFor(S));
  const html = E.renderEditModal(PINNED, cxFor(S, { openEdit: 'probeSheet' }));
  assert.ok(html.indexOf('<i>probe</i>') !== -1, 'premise: the dialog pins the block');
  // sheet: one block can draw a different picture per dialog (each status bar's); from: the
  // dialog it was opened from (a slot's dialog draws that bar).
  E.renderEditModal(PINNED, cxFor(S, { openEdit: 'probeSheet', editParent: 'parentSheet' }));
  assert.deepEqual(seen, [undefined, { dialog: true, sheet: 'probeSheet', from: null },
    { dialog: true, sheet: 'probeSheet', from: 'parentSheet' }]);
});

test('a dialog titled by the settings, whose title renames: a pencil, then a field with OK in Done\'s place', () => {
  E.displayResolvers.register('probeName', function (S) { return S.probeName || 'Probe <bar>'; });
  const RENAME = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    { title: 'Main', items: [{ type: 'hidden', messageKey: 'probeName', defaultValue: '' }] },
    { sheetOnly: true, sheetId: 'probeSheet', title: 'Probe', titleBy: { resolver: 'probeName' },
      rename: { key: 'probeName', label: 'Probe name', placeholder: 'Probe', maxlength: 24 }, items: [
        { type: 'toggle', messageKey: 'flag2', label: 'Flag 2', defaultValue: false }
      ] }
  ] }] };
  const S = E.hydrate(RENAME, {});
  let html = E.renderEditModal(RENAME, cxFor(S, { openEdit: 'probeSheet' }));
  assert.ok(html.indexOf('<span class="ssel-modal-ttl dlg-ttl" id="esheet-ttl-probeSheet">Probe &lt;bar&gt;</span>') !== -1,
    'the title is the resolver\'s, escaped');
  assert.ok(html.indexOf('data-dlg-rename aria-label="Rename Probe &lt;bar&gt;"') !== -1, 'the pencil after it');
  assert.ok(html.indexOf('data-dlg-done') !== -1, 'Done');
  assert.equal(html.indexOf('data-dlg-rename-in'), -1, 'no field yet');
  html = E.renderEditModal(RENAME, cxFor(S, { openEdit: 'probeSheet', renaming: 'probeSheet' }));
  assert.ok(html.indexOf('<input type="text" class="ui-rn-in" data-dlg-rename-in maxlength="24" autocomplete="off" '
    + 'aria-label="Probe name" placeholder="Probe" value="Probe &lt;bar&gt;">') !== -1, 'the field holds the name shown');
  assert.ok(html.indexOf('data-dlg-rename-ok>OK</button>') !== -1, 'OK');
  assert.equal(html.indexOf('data-dlg-done'), -1, 'in Done\'s place');
  assert.ok(html.indexOf('<span class="ssel-modal-ttl sr-only" id="esheet-ttl-probeSheet">') !== -1,
    'the title stays, for the dialog\'s label');
  // Another dialog renaming leaves this one's title alone.
  html = E.renderEditModal(RENAME, cxFor(S, { openEdit: 'probeSheet', renaming: 'other' }));
  assert.equal(html.indexOf('data-dlg-rename-in'), -1);
});


test('a page module\'s word at the dialog\'s top: under the pinned block, above the intro, for the dialog named', () => {
  E.blocks.register('topPin', function () { return '<i>pin</i>'; });
  E.hooks.onDialogTop(function (ctx) {
    return ctx.S.topProbe && ctx.dialog === 'topSheet' ? '<b>top ' + ctx.env.platform + '</b>' : '';
  });
  E.hooks.onDialogTop(function () { return null; });
  const TOP = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [
    { title: 'Main', items: [{ type: 'toggle', messageKey: 'topProbe', label: 'Probe', defaultValue: false }] },
    { sheetOnly: true, sheetId: 'topSheet', title: 'Top', intro: 'Its intro.', pinBlock: 'topPin', items: [
      { type: 'toggle', messageKey: 'flag3', label: 'Flag 3', defaultValue: false }] },
    { sheetOnly: true, sheetId: 'otherSheet', title: 'Other', items: [
      { type: 'toggle', messageKey: 'flag4', label: 'Flag 4', defaultValue: false }] }
  ] }] };
  const S = E.hydrate(TOP, { topProbe: true });
  const html = E.renderEditModal(TOP, cxFor(S, { openEdit: 'topSheet', ENV: { platform: 'emery' } }));
  assert.ok(html.indexOf('<div class="pin-blk"><i>pin</i></div></div><b>top emery</b><div class="card nohdr dlg-intro">')
    !== -1, html);
  assert.equal(E.renderEditModal(TOP, cxFor(S, { openEdit: 'otherSheet' })).indexOf('<b>top'), -1, 'another dialog');
  assert.equal(E.renderEditModal(TOP, cxFor(E.hydrate(TOP, {}), { openEdit: 'topSheet', ENV: { platform: 'emery' } }))
    .indexOf('<b>top'), -1, 'the module has nothing to say: nothing');
});
