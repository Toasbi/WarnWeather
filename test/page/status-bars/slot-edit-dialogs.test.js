// test/page/status-bars/slot-edit-dialogs.test.js — a status slot's Edit button (blocks.js
// statusSlotEditSheet) opens a dialog with something in it: on every watch, with Health on a screen
// or not, for every item the slot lists offer, the dialog the button names opens, with a row in
// view and no card that opens on its More options alone. A dialog's rows have gates of their own
// (schema.js, schema-gates.js) that the button doesn't read, so a row gated off can leave the
// button opening nothing: Heart rate's, whose one row waited for healthMode, which follows the
// screens only from the Save on. Read off the real generated page (helpers/page-harness.js), whose
// page modules register every resolver the dialogs read.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { bootGeneratedPage } = require('../../helpers/page-harness.js');
const schema = require('../../../src/pkjs/page/settings/schema.js');
const { eachItem } = require('../../../src/pkjs/config-ui/lib/schema-walk.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');

// The five watches the app is built for, and one that didn't say what it is (null).
const WATCHES = ['aplite', 'basalt', 'diorite', 'emery', 'flint', 'gabbro', null];
// Health on no screen ('off', also until the Save after a health item is picked: screens.js
// deriveModes) and on one.
const HEALTH_MODES = ['off', 'slot'];
// Where no Icon pick is drawn (a watch that didn't say what it is), these dialogs hold only what
// the slot shows, their intro, as every watch's did before the Icon rows.
const INTRO_ONLY = ['humidity', 'rainAmount', 'dayLength'];

// Every status slot's select, with its Edit button.
const SLOTS = [];
eachItem(schema, (item) => {
  if (item.editSheetFrom && item.editSheetFrom.resolver === 'statusSlotEditSheet') { SLOTS.push(item); }
});

test('every status slot\'s Edit button opens a dialog with a row in view, on every watch, Health on a screen or not', () => {
  assert.equal(SLOTS.length, 21, 'premise: the slots of the four bars and of bars 4 to 6');
  let opened = 0;
  WATCHES.forEach((p) => {
    // What the phone adds: the plugins and its battery, so the slot lists offer every item.
    const phone = { plugins: true, phoneBattery: true };
    const env = Object.assign(platform.computeEnv(p ? { platform: p } : null), phone);
    const page = bootGeneratedPage(null, p || 'unknown', { env: Object.assign({ platform: env.platform }, phone) });
    const PC = page.window.PConf;
    HEALTH_MODES.forEach((healthMode) => {
      // Each item the slot lists offer, at the first slot that offers it.
      const at = {};
      SLOTS.forEach((slot) => {
        PC.engine.resolveOptionsFrom(slot, Object.assign({}, page.S, { healthMode: healthMode }), env).forEach((o) => {
          if (!(o[2] && o[2].groupHeader) && !(o[1] in at)) { at[o[1]] = slot.messageKey; }
        });
      });
      Object.keys(at).forEach((code) => {
        const S = Object.assign({}, page.S, { healthMode: healthMode, [at[code]]: code });
        const sheet = PC.sheetResolvers.get('statusSlotEditSheet')(S, env, { messageKey: at[code] });
        if (!sheet) { return; }
        opened++;
        const what = (p || 'a watch that didn\'t say') + ', Health on ' + (healthMode === 'off' ? 'no' : 'a')
          + ' screen, ' + code;
        const html = PC.engine.renderEditModal(schema, { S: S, ENV: env, USERDATA: {}, openEdit: sheet, openColor: null,
          openSelect: null, selectQuery: '', collapsed: {}, evalCtx: Object.assign({}, S, { env: env }) });
        assert.ok(html, what + ': the dialog opens');
        const introOnly = !env.slotIcons && INTRO_ONLY.includes(code) && html.indexOf('dlg-intro') !== -1;
        assert.ok(html.indexOf('<div class="row') !== -1 || introOnly, what + ': a row in view');
        assert.equal(html.indexOf('<div><button type="button" class="row more-row"'), -1,
          what + ': no card opens on its More options alone');
      });
    });
  });
  assert.ok(opened > 250, 'premise: the dialogs were opened: ' + opened);
});
