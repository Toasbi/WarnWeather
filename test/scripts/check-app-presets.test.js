// test/scripts/check-app-presets.test.js
// The release check on the app's presets (scripts/check-app-presets.js): from the presets tip's
// release, the tip, README.md and STORE_LISTING.md promise presets that come with the app, so a
// release without them fails; before it, the working branch passes while they are still to come.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { brokenPromises, releaseAt } = require('../../scripts/check-app-presets.js');

const ROOT = path.join(__dirname, '..', '..');
const TREE = releaseAt(ROOT);
const TIP = TREE.tips.find((t) => t.id === 'presets');
// The presets tip's release, while TIPS holds the tip and after it is dropped.
const SINCE = TIP ? TIP.since : '3.7.0';
const ENTRY = { id: 'mine', text: 'WarnWeather preset, format 1\n{"format":1,"values":{}}' };

/**
 * The tree's release, with some of it changed.
 * @param {Object} over The parts to change.
 * @returns {Object} A release, as brokenPromises reads it.
 */
function release(over) {
  return Object.assign({}, TREE, over);
}

test('the tree keeps its promises: its version comes before the presets tip\'s, or the app has presets', () => {
  assert.deepEqual(brokenPromises(TREE), []);
  // The app's presets are every watch's: those made for each and the owner's.
  const appPresets = require('../../src/pkjs/settings/domain/app-presets.js');
  assert.deepEqual(TREE.entries.map((p) => p.watch + ':' + p.id), ['aplite', 'basalt', 'diorite', 'emery', 'flint', 'gabbro']
    .reduce((out, w) => out.concat(appPresets.forWatch(w).map((p) => p.watch + ':' + p.id)), []));
  assert.ok(TREE.entries.some((p) => p.id === 'keep-it-simple') && TREE.entries.some((p) => p.watch === 'basalt'));
  const run = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'check-app-presets.js')], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
});

test('the presets tip\'s release without the app\'s presets fails, naming each text that promises them', () => {
  // The texts as they are: a promise reworded out of the check's sight fails here.
  assert.deepEqual(brokenPromises(release({ version: SINCE, entries: [] })),
    (TIP ? ['the presets tip (feature-tips.js)'] : []).concat(['README.md', 'STORE_LISTING.md']));
  assert.deepEqual(brokenPromises(release({ version: SINCE, entries: [ENTRY] })), [], 'with them, it passes');
  assert.deepEqual(brokenPromises(release({ version: '3.6.1', entries: [] })), [], 'before it, too');
});

test('a promise the texts no longer make asks for nothing, and a tip dropped since leaves the lists\' own', () => {
  const lists = { 'README.md': '- Presets: save how your watch looks', 'STORE_LISTING.md': '' };
  assert.deepEqual(brokenPromises(release({ version: SINCE, entries: [],
    tips: TREE.tips.map((t) => (t.id === 'presets' ? Object.assign({}, t, { html: 'Save your look.' }) : t)),
    lists })), []);
  assert.deepEqual(brokenPromises(release({ version: '9.0.0', entries: [],
    tips: TREE.tips.filter((t) => t.id !== 'presets') })), ['README.md', 'STORE_LISTING.md']);
});
