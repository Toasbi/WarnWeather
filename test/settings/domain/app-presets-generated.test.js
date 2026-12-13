// test/settings/domain/app-presets-generated.test.js
// The presets made for each watch (src/pkjs/settings/domain/app-presets.generated.js): the committed
// module is what scripts/gen-app-presets.js makes now, on the settings page built from the source, so
// a change to Add a screen's cards, to the owner's Keep it simple or to a setting's default can't leave
// Discover presets offering what the page no longer makes. What the module holds is
// test/settings/domain/app-presets.test.js's; that each reads back clean on its watch,
// test/page/settings/saved-presets-look.test.js's; that each screen is its card,
// test/page/layout/app-preset-screens.test.js's.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const gen = require('../../../scripts/gen-app-presets.js');

test('the committed module is what the settings page makes now', () => {
  // About ten seconds: a page booted for each preset, as a user makes it (the script's header).
  assert.equal(fs.readFileSync(gen.OUT, 'utf8'), gen.build(), 'stale: run node scripts/gen-app-presets.js');
});
