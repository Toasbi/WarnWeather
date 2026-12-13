// scripts/load-preset.js — loads a preset's export text (the text a preset's Copy gives, settings
// page › Watchface tab › Presets › My presets) the way the settings page applies it, so you can see
// what the sender's watch shows:
//   build/preset-settings.json  the settings as the phone would store them after Apply and Save
//                               (clay-settings' form: colors as ints), on a fresh install's
//                               settings for everything the preset leaves out;
//   build/preset-preview.html   the settings page opened on those settings (the preview-config
//                               page: open it in a desktop browser), the preset its list, on in
//                               the switcher.
// With --push it applies the preset in the running emulator instead, over the settings stored
// there, and saves them as the settings page's Save does: pypkjs opens the app's settings page
// (as `pebble emu-app-config` does) and is handed back the saved settings, which the app's PKJS
// stores and sends to the watch. The emulator must run this build, started with TMPDIR as now
// (pebble-tool keeps its emulators in $TMPDIR/pb-emulator.json).
//
// The preset applies through the page's own code: the settings page built from source, booted in
// Node against the fake DOM the tests boot it on (test/helpers/page-harness.js), its Apply run and
// its Save tapped. A watch other than the preset's keeps only the keys it has, as on the phone.
//
// Usage: node scripts/load-preset.js <file|-> [platform] [--push]
//   file      the export text ('-' reads it from stdin)
//   platform  the watch to load it on (default: the preset's own; with --push, the emulator's)
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const preview = require('./preview-config-page.js');
const presets = require(path.join(ROOT, 'src/pkjs/settings/domain/saved-presets.js'));
const presetsStore = require(path.join(ROOT, 'src/pkjs/settings/adapter/saved-presets-store.js'));
const configUi = require(path.join(ROOT, 'src/pkjs/config-ui'));
const schema = require(path.join(ROOT, 'src/pkjs/page/settings/schema.js'));
const { bootGeneratedPage } = require(path.join(ROOT, 'test/helpers/page-harness.js'));
const { injectedIn } = require(path.join(ROOT, 'test/helpers/settings-url.js'));
// The hidden setting the presets' list rides a Save in, which the phone takes out of the settings.
const { PRESETS_KEY } = require(path.join(ROOT, 'src/pkjs/settings/domain/private-settings.js'));

const OUT_SETTINGS = path.join(ROOT, 'build/preset-settings.json');
const OUT_PAGE = path.join(ROOT, 'build/preset-preview.html');
// pypkjs' websocket: 0x0a is the app config channel; 0x01 asks for the settings page (and is
// how pypkjs answers with its URL), 0x02 hands back what the page saved.
const CONFIG = 0x0a;
const CONFIG_OPEN = 0x01;
const CONFIG_SAVED = 0x02;
// A websocket frame from the phone to the watch (pypkjs _handle_outbound): a Pebble Protocol
// packet, its endpoint at bytes 3 and 4; 48 is an AppMessage.
const PHONE_TO_WATCH = 0x01;
const APP_MESSAGE = 48;
// How long a push waits for the phone to send the watch the saved settings.
const DELIVERY_MS = 8000;

/**
 * @param {string[]} args The command line after the script.
 * @returns {{file: ?string, platform: ?string, push: boolean}} What it asks for.
 */
function parseArgs(args) {
  const out = { file: null, platform: null, push: false };
  (args || []).forEach((a) => {
    if (a === '--push') { out.push = true; } else if (preview.PLATFORMS.indexOf(a) !== -1 && !out.platform) {
      out.platform = a;
    } else if (!out.file) { out.file = a; }
  });
  return out;
}

/**
 * @param {*} v A value from the page's realm (the vm sandbox).
 * @returns {*} The same as plain data of this realm.
 */
function plain(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

/**
 * Apply a preset's export text on a settings page and save it, as Apply and then Save on the
 * page do.
 * @param {string} text The export text.
 * @param {{platform: ?string, cfg: ?Object, env: ?Object, userData: ?Object}} [opts] The watch
 *   (the preset's own by default, basalt for a preset that names none the app builds for); the
 *   stored settings the page opens on, as the page holds them (colors '#RRGGBB'; a fresh
 *   install's by default); what the phone adds to the watch's env (the preview's by default:
 *   preview-config-page.js envFor); the page's userData.
 * @returns {Promise<{preset: Object, platform: string, dropped: string[], applied: string[],
 *   misfit: string[], notHere: string[], blob: Object}>} The preset as the page reads it; the
 *   watch; the keys the text held that the page refused at import (a value this app can't take,
 *   or a key no preset holds); the preset's keys Apply set; those whose value doesn't fit this
 *   watch, kept as they were (saved-presets-look.js applyPlan's `skipped`); those this watch doesn't
 *   have; the settings blob Save hands the phone (the page's form).
 */
async function load(text, opts) {
  opts = opts || {};
  const raw = presets.fromText(text);
  if (raw.error) { throw new Error(errorText(raw.error)); }
  const platform = opts.platform
    || (preview.PLATFORMS.indexOf(raw.preset.watch) !== -1 ? raw.preset.watch : 'basalt');
  const env = opts.env || preview.envFor(platform);
  const page = bootGeneratedPage(Object.assign({}, opts.cfg || {}, { onboardingDone: true }), platform,
    { env: env, userData: opts.userData || {} });
  const ctx = page.ctx;
  const read = page.window.SavedPresetsLook.fromText(ctx.schema, text, ctx.ENV);
  if (read.error) { throw new Error(errorText(read.error)); }
  const dropped = Object.keys(raw.preset.values).filter((k) => !(k in read.preset.values));
  const plan = plain(page.window.SavedPresetsPage.applyToPage(ctx.S, read.preset, ctx.ENV, ctx.schema));
  ctx.render();
  const blob = await page.save();
  const held = Object.keys(read.preset.values);
  return { preset: plain(read.preset), platform: platform, dropped: dropped,
    applied: held.filter((k) => plan.set.indexOf(k) !== -1), misfit: plan.skipped,
    notHere: held.filter((k) => plan.set.indexOf(k) === -1 && plan.skipped.indexOf(k) === -1), blob: blob };
}

/**
 * @param {string} code A presets.fromText error code.
 * @returns {string} What the settings page says for it.
 */
function errorText(code) {
  // The page's own words (saved-presets-page.js ERRORS), read without booting a page.
  const ERRORS = require(path.join(ROOT, 'src/pkjs/page/settings/saved-presets-page.js')).ERRORS;
  return ERRORS[code] || code;
}

/**
 * The settings as the phone stores them from a page's Save (index.js webviewclosed:
 * parseResponse, the presets list taken out by saved-presets-store.js).
 * @param {Object} blob The saved settings blob (the page's form).
 * @returns {Object} The stored settings (colors as ints).
 */
function storedOf(blob) {
  const stored = configUi.createConfig({ schema: schema, page: '' }).parseResponse(JSON.stringify(blob));
  delete stored[PRESETS_KEY];
  return stored;
}

/**
 * What the app's settings page was handed (its injected line: config-ui/index.js
 * injectIntoPage), from the URL the app opened it at: in the emulator, the hosted helper with the
 * page in its #hash; on a phone, a data: URL. The line is the app's own JavaScript literals.
 * @param {string} url The URL.
 * @returns {{cfg: Object, env: Object, userData: Object}} The stored settings (the page's form),
 *   the env and the userData.
 */
function injectedOf(url) {
  let html;
  if (url.indexOf('data:') === 0) {
    html = decodeURIComponent(url.slice(url.indexOf(',') + 1));
  } else if (url.indexOf('#') !== -1) {
    html = decodeURIComponent(url.slice(url.indexOf('#') + 1));
  } else {
    throw new Error('The settings page came at ' + url + ', which holds no page to read.');
  }
  const sandbox = injectedIn(html);
  if (!sandbox) { throw new Error('The settings page holds no settings to read.'); }
  return { cfg: plain(sandbox.INJECTED_CFG) || {}, env: plain(sandbox.INJECTED_ENV) || {},
    userData: plain(sandbox.INJECTED_USERDATA) || {} };
}

/**
 * @param {number} kind CONFIG_OPEN or CONFIG_SAVED.
 * @param {string} [text] What it carries.
 * @returns {Uint8Array} The websocket frame: 0x0a, the kind, then for a text its byte length
 *   (4 bytes, big-endian) and its UTF-8 bytes.
 */
function configFrame(kind, text) {
  if (text === undefined) { return Uint8Array.from([CONFIG, kind]); }
  const body = Buffer.from(text, 'utf8');
  const out = Buffer.alloc(6 + body.length);
  out[0] = CONFIG;
  out[1] = kind;
  out.writeUInt32BE(body.length, 2);
  body.copy(out, 6);
  return new Uint8Array(out);
}

/**
 * @param {Uint8Array} data A frame from pypkjs.
 * @returns {?string} The settings page's URL when it is pypkjs opening the page, else null.
 */
function openedUrl(data) {
  if (data.length < 6 || data[0] !== CONFIG || data[1] !== CONFIG_OPEN) { return null; }
  const buf = Buffer.from(data);
  return buf.slice(6, 6 + buf.readUInt32BE(2)).toString('utf8');
}

/**
 * @param {Uint8Array} data A frame from pypkjs.
 * @returns {boolean} Whether it is an AppMessage from the phone to the watch.
 */
function isAppMessage(data) {
  return data.length >= 5 && data[0] === PHONE_TO_WATCH && ((data[3] << 8) | data[4]) === APP_MESSAGE;
}

/**
 * The pypkjs port of a running emulator, from pebble-tool's record of them.
 * @param {?string} platform The emulator's watch, or null for the only one running.
 * @param {string} [file] The record (default $TMPDIR/pb-emulator.json).
 * @param {function(number): boolean} [alive] Whether a process runs.
 * @returns {{platform: string, port: number}} The emulator.
 */
function findEmulator(platform, file, alive) {
  file = file || path.join(os.tmpdir(), 'pb-emulator.json');
  alive = alive || ((pid) => { try { process.kill(pid, 0); return true; } catch (e) { return false; } });
  let info = {};
  try { info = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { info = {}; }
  const running = [];
  Object.keys(info).forEach((p) => {
    Object.keys(info[p] || {}).forEach((v) => {
      const e = info[p][v];
      if (e && e.pypkjs && e.qemu && alive(e.pypkjs.pid) && alive(e.qemu.pid)) {
        running.push({ platform: p, port: e.pypkjs.port });
      }
    });
  });
  const found = running.filter((e) => !platform || e.platform === platform);
  if (found.length === 1) { return found[0]; }
  if (!found.length) {
    throw new Error('No ' + (platform ? platform + ' ' : '') + 'emulator is running (' + file + '). Start one with '
      + '`mise install-emulator ' + (platform || 'emery') + '`, with TMPDIR as now.');
  }
  throw new Error('More than one emulator is running (' + found.map((e) => e.platform).join(', ')
    + '): name the one to load the preset on.');
}

/**
 * Apply a preset in the running emulator and save it, as the settings page's Apply and Save do.
 * @param {string} text The export text.
 * @param {{port: number, connect: (function(string): Object|undefined), log: (function(string)|undefined),
 *   timeoutMs: (number|undefined)}} opts pypkjs' port; how to open a websocket (the global
 *   WebSocket by default); where to say what happens; how long to wait for each answer.
 * @returns {Promise<Object>} load()'s result, and `delivered`: whether the phone then sent the
 *   watch an AppMessage.
 */
function push(text, opts) {
  const connect = opts.connect || ((url) => new WebSocket(url));
  const log = opts.log || (() => {});
  const timeoutMs = opts.timeoutMs || 20000;
  return new Promise((resolve, reject) => {
    const ws = connect('ws://localhost:' + opts.port + '/');
    let stage = 'open';
    let result = null;
    let timer = null;
    /**
     * @param {string} next The stage to wait in.
     * @param {number} ms How long.
     * @returns {void}
     */
    function wait(next, ms) {
      stage = next;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (stage === 'delivery') { finish(null, Object.assign({ delivered: false }, result)); return; }
        finish(new Error(stage === 'page'
          ? 'The emulator didn\'t open the settings page. Is WarnWeather the watchface it shows?'
          : 'The emulator didn\'t answer on port ' + opts.port + '.'));
      }, ms);
    }
    /**
     * @param {?Error} err What went wrong.
     * @param {Object} [value] The result.
     * @returns {void}
     */
    function finish(err, value) {
      if (stage === 'done') { return; }
      stage = 'done';
      clearTimeout(timer);
      try { ws.close(); } catch (e) { /* closing anyway */ }
      if (err) { reject(err); } else { resolve(value); }
    }
    ws.binaryType = 'arraybuffer';
    wait('open', timeoutMs);
    ws.onerror = () => finish(new Error('Couldn\'t reach the emulator on port ' + opts.port + '.'));
    ws.onopen = () => {
      log('Opening the settings page in the emulator…');
      wait('page', timeoutMs);
      ws.send(configFrame(CONFIG_OPEN));
    };
    ws.onmessage = (ev) => {
      const data = new Uint8Array(ev.data);
      if (stage === 'page') {
        const url = openedUrl(data);
        if (url === null) { return; }
        stage = 'apply';
        clearTimeout(timer);
        let page;
        try { page = injectedOf(url); } catch (e) { finish(e); return; }
        load(text, { platform: page.env.platform, cfg: page.cfg, env: page.env, userData: page.userData })
          .then((r) => {
            result = r;
            log('Saving…');
            wait('delivery', Math.min(timeoutMs, DELIVERY_MS));
            ws.send(configFrame(CONFIG_SAVED, encodeURIComponent(JSON.stringify(r.blob))));
          }, finish);
      } else if (stage === 'delivery' && isAppMessage(data)) {
        finish(null, Object.assign({ delivered: true }, result));
      }
    };
  });
}

/**
 * @param {Object} r load()'s result.
 * @returns {string} What the load did, for the terminal.
 */
function report(r) {
  const p = r.preset;
  const held = Object.keys(p.values).length;
  const lines = ['Preset "' + p.name + '" (' + [p.watch, p.version ? 'v' + p.version : '', p.build]
    .filter(Boolean).join(', ') + ') on ' + r.platform + ':',
  '  applied ' + r.applied.length + ' of its ' + held + ' values; the look settings it doesn\'t hold are back at '
    + 'their defaults'];
  if (r.notHere.length) { lines.push('  not on ' + r.platform + ': ' + r.notHere.join(', ')); }
  if (r.misfit.length) { lines.push('  didn\'t fit ' + r.platform + ', kept as they were: ' + r.misfit.join(', ')); }
  if (r.dropped.length) {
    lines.push('  refused at import (not a preset setting, or a value WarnWeather can\'t take): ' + r.dropped.join(', '));
  }
  return lines.join('\n');
}

/**
 * @param {?string} file The export text's file, '-' or null for stdin.
 * @returns {string} The text.
 */
function readText(file) {
  return fs.readFileSync(!file || file === '-' ? 0 : file, 'utf8');
}

/**
 * @param {string[]} argv The command line after the script.
 * @returns {Promise<void>}
 */
async function main(argv) {
  const args = parseArgs(argv);
  const text = readText(args.file);
  if (args.push) {
    const emu = findEmulator(args.platform);
    const r = await push(text, { port: emu.port, log: (s) => console.log(s) });
    console.log(report(r));
    console.log(r.delivered ? 'Saved in the ' + emu.platform + ' emulator; its phone sent the settings to the watch.'
      : 'Saved in the ' + emu.platform + ' emulator. Its phone sent the watch nothing within ' + DELIVERY_MS / 1000
        + ' s: the watch may '
        + 'already show these settings, or check `pebble logs`.');
    return;
  }
  const r = await load(text, { platform: args.platform });
  const stored = storedOf(r.blob);
  fs.mkdirSync(path.dirname(OUT_SETTINGS), { recursive: true });
  fs.writeFileSync(OUT_SETTINGS, JSON.stringify(stored, null, 1) + '\n');
  const pageCfg = Object.assign({}, r.blob);
  delete pageCfg[PRESETS_KEY];
  // The preset its list, as the phone hands a stored list over, and apart from it the watch's app's
  // presets (saved-presets-store.js pageData).
  fs.writeFileSync(OUT_PAGE, preview.run({ platform: r.platform, cfg: pageCfg,
    userData: presetsStore.pageData([r.preset], r.platform) }));
  console.log(report(r));
  console.log('wrote ' + path.relative(ROOT, OUT_SETTINGS) + ' and ' + path.relative(ROOT, OUT_PAGE));
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}

module.exports = { parseArgs, load, storedOf, injectedOf, configFrame, openedUrl, isAppMessage, findEmulator,
  push, report, OUT_SETTINGS, OUT_PAGE };
