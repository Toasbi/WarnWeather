// test/helpers/saved-presets-look-golden.js — builds test/saved-presets-look.golden.json: the settings a saved
// preset holds (page/settings/saved-presets-look.js lookKeys), each with the watches it holds it on, on a
// phone that gives the page all it can (plugins, the phone's battery). A preset holds how the watch
// looks and nothing else (the owner, 12 Dec 2026: "just the looks"), and
// test/page/settings/saved-presets-look.test.js pins what that is to this file.
//
// After a DELIBERATE change to what a preset holds, rewrite it with
//     node test/helpers/saved-presets-look-golden.js --write
// and review its diff: a setting that comes or goes changes what every preset carries.
'use strict';
const fs = require('fs');
const path = require('path');
require('../../src/pkjs/config-ui/lib/schema-walk.js');
require('../../src/pkjs/lib/color.js');
require('../../src/pkjs/config-ui/lib/show-when.js');
require('../../src/pkjs/config-ui/lib/engine.js');
require('../../src/pkjs/page/settings/blocks.js');
const look = require('../../src/pkjs/page/settings/saved-presets-look.js');
const schema = require('../../src/pkjs/page/settings/schema.js');
const platform = require('../../src/pkjs/config-ui/lib/platform.js');

const GOLDEN_PATH = path.join(__dirname, '..', 'saved-presets-look.golden.json');
// Every platform the app builds for (package.template.json's targetPlatforms).
const PLATFORMS = require('../../package.template.json').pebble.targetPlatforms;
// What index.js adds to a watch's env on a phone with plugins and a readable battery.
const PHONE = { plugins: true, phoneBattery: true };

/**
 * @returns {Object<string, string[]>} Each setting a preset holds on a watch, in the schema's order,
 *   with the watches that hold it.
 */
function build() {
  const out = {};
  PLATFORMS.forEach((watch) => {
    look.lookKeys(schema, Object.assign(platform.computeEnv({ platform: watch }), PHONE)).forEach((k) => {
      (out[k] = out[k] || []).push(watch);
    });
  });
  return out;
}

/** @returns {Object<string, string[]>} The golden as committed. */
function read() {
  return JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));
}

/**
 * @param {Object<string, string[]>} golden The golden.
 * @returns {string} Its text: a setting a line, so a diff names each one that comes or goes.
 */
function text(golden) {
  return '{\n' + Object.keys(golden).map((k) => ' ' + JSON.stringify(k) + ': ' + JSON.stringify(golden[k]))
    .join(',\n') + '\n}\n';
}

if (require.main === module) {
  if (process.argv.indexOf('--write') === -1) {
    process.stdout.write(text(build()));
  } else {
    fs.writeFileSync(GOLDEN_PATH, text(build()));
    console.log('wrote ' + path.relative(process.cwd(), GOLDEN_PATH));
  }
}

module.exports = { build, read, GOLDEN_PATH };
