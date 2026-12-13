'use strict';
// scripts/check-app-presets.js: a release check (RELEASE.md, The app's presets). The presets tip
// (src/pkjs/notices/domain/feature-tips.js) and the feature lists of README.md and STORE_LISTING.md
// promise presets that come with the app (src/pkjs/settings/domain/app-presets.js: those made for
// each watch, MADE, and the owner's, ENTRIES). A release at or past the tip's own (its since) that
// still says so ships them, or fails here. Before that release the version is the last one's, so
// the working branch passes while the presets are still to come. The Release Notification Required
// workflow runs it on the release PR, which carries the new version;
// test/scripts/check-app-presets.test.js runs it on the tree as `mise test` does.

const fs = require('fs');
const path = require('path');
const { compareSemver } = require('../src/pkjs/notices/domain/release-notifications.js');

// The words that promise the app's presets: the tip's "then Discover presets to try mine", and the
// feature lists' "try ones that come with the app".
const TIP_WORDS = /\btry mine\b/;
const LIST_WORDS = /\bcome with the app\b/;
const LISTS = ['README.md', 'STORE_LISTING.md'];

/**
 * The texts that promise the app's presets in a release that has none.
 * @param {{version: string, tips: Array<Object>, lists: Object<string, string>, entries: Array}} release
 *   Its version (package.template.json), feature-tips.js TIPS, the texts of README.md and
 *   STORE_LISTING.md by name, and the app's presets of every watch it is built for (app-presets.js
 *   forWatch).
 * @returns {string[]} Each text that breaks its promise, [] for none.
 */
function brokenPromises(release) {
  const tip = release.tips.find((t) => t.id === 'presets');
  // A tip dropped a few releases after its own (RELEASE.md, Feature tip) shipped long before.
  if ((tip && compareSemver(release.version, tip.since) < 0) || release.entries.length) { return []; }
  const broken = tip && TIP_WORDS.test(tip.html) ? ['the presets tip (feature-tips.js)'] : [];
  return broken.concat(LISTS.filter((name) => LIST_WORDS.test(release.lists[name] || '')));
}

/**
 * The release a checkout holds, as brokenPromises reads it.
 * @param {string} root The checkout.
 * @returns {{version: string, tips: Array<Object>, lists: Object<string, string>, entries: Array}}
 */
function releaseAt(root) {
  const lists = {};
  LISTS.forEach((name) => { lists[name] = fs.readFileSync(path.join(root, name), 'utf8'); });
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.template.json'), 'utf8'));
  const appPresets = require(path.join(root, 'src/pkjs/settings/domain/app-presets.js'));
  return {
    version: pkg.version,
    tips: require(path.join(root, 'src/pkjs/notices/domain/feature-tips.js')).TIPS,
    lists,
    entries: pkg.pebble.targetPlatforms.reduce((out, watch) => out.concat(appPresets.forWatch(watch)), [])
  };
}

if (require.main === module) {
  const release = releaseAt(path.join(__dirname, '..'));
  const broken = brokenPromises(release);
  if (broken.length) {
    console.error(release.version + ' promises the app\'s presets, and app-presets.js has none for any watch: '
      + broken.join(', ') + '. Make them (node scripts/gen-app-presets.js) or add the owner\'s to ENTRIES, or take '
      + 'the promise out of these texts.');
    process.exit(1);
  }
  console.log(release.version + ': the app\'s presets keep their promises.');
}

module.exports = { brokenPromises, releaseAt };
