// test/scripts/load-preset.test.js
// scripts/load-preset.js: a preset's export text applied as the settings page applies it (the
// real page, booted in Node), the settings the phone would store from it, and the push into a
// running emulator over pypkjs' websocket, here against a fake pypkjs that speaks its frames.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const loader = require('../../scripts/load-preset.js');
const presets = require('../../src/pkjs/settings/domain/saved-presets.js');
const preview = require('../../scripts/preview-config-page.js');
const configUi = require('../../src/pkjs/config-ui/index.js');
const schema = require('../../src/pkjs/page/settings/schema.js');

const TEXT = presets.toText({ name: 'Rain focus', watch: 'emery', version: '3.6.0', build: 'dev', values: {
  layoutPreset: 'custom', viewCount: '2', viewBody1: 'radar', radarColor: 'white',
  statusTopLeft: 'hr', largeGraphFont: false, colorTime: '#FF5500', owmApiKey: 'THEIR_KEY', madeUp: 'x' } });

test('the command line names the text, the watch and --push in any order', () => {
  assert.deepEqual(loader.parseArgs(['preset.txt']), { file: 'preset.txt', platform: null, push: false });
  assert.deepEqual(loader.parseArgs(['basalt', '--push', '-']), { file: '-', platform: 'basalt', push: true });
});

test('a text loads on its own watch as the page applies it, and the phone would store it so', async () => {
  const r = await loader.load(TEXT);
  assert.equal(r.platform, 'emery');
  assert.deepEqual(r.dropped, ['madeUp'], 'a key no preset holds is refused; the API key never got in');
  assert.deepEqual(r.notHere, []);
  assert.equal(r.applied.length, 7);
  assert.equal(r.blob.viewBody1, 'radar');
  assert.equal(r.blob.colorTime, '#FF5500');
  assert.equal(r.blob.onboardingDone, true);
  assert.equal(JSON.stringify(r.blob).indexOf('THEIR_KEY'), -1);
  assert.equal('presets' in r.blob, false, 'the page\'s list stays as it was');
  const stored = loader.storedOf(r.blob);
  assert.equal(stored.colorTime, configUi.hexToInt('#FF5500'), 'colors stored as the phone stores them');
  assert.equal(stored.statusTopLeft, 'hr');
  assert.match(loader.report(r), /^Preset "Rain focus" \(emery, v3\.6\.0, dev\) on emery:\n {2}applied 7 of its 7 values/);
});

test('on another watch it keeps only what that watch has, and says what it left', async () => {
  const r = await loader.load(TEXT, { platform: 'basalt' });
  assert.equal(r.platform, 'basalt');
  assert.deepEqual(r.notHere, ['largeGraphFont']);
  assert.deepEqual(r.misfit, ['statusTopLeft'], 'basalt shows no heart rate');
  const fresh = await loader.load(presets.toText({ name: 'Nothing', watch: 'basalt', values: {} }), { platform: 'basalt' });
  assert.equal(r.blob.statusTopLeft, fresh.blob.statusTopLeft, 'that slot keeps basalt\'s own');
  assert.equal(r.blob.viewBody1, 'radar');
  const out = loader.report(r);
  assert.match(out, /not on basalt: largeGraphFont/);
  assert.match(out, /didn't fit basalt, kept as they were: statusTopLeft/);
});

test('a text that holds no preset stops the load with the page\'s words', async () => {
  await assert.rejects(loader.load('hello'), /WarnWeather couldn't read this preset/);
  await assert.rejects(loader.load('{"format": ' + (presets.FORMAT + 1) + ', "values": {}}'), /newer version of WarnWeather/);
});

test('the emulator\'s page is read from the URL it opened at: the hosted helper or a data: URL', () => {
  const html = '<html><script>\nINJECTED_SCHEMA=[];INJECTED_CFG={theme:\'light\',colorTime:\'#FF5500\'};'
    + 'INJECTED_ENV={platform:\'basalt\',buildProfile:\'dev\'};INJECTED_USERDATA={presets:null};INJECTED_RETURN=\'$$RETURN_TO$$\';\n'
    + '</script></html>';
  const want = { cfg: { theme: 'light', colorTime: '#FF5500' }, env: { platform: 'basalt', buildProfile: 'dev' },
    userData: { presets: null } };
  assert.deepEqual(loader.injectedOf('https://example.github.io/clay/emulator.html#' + encodeURIComponent(html)), want);
  assert.deepEqual(loader.injectedOf('data:text/html;charset=utf-8,' + encodeURIComponent(html)), want);
  assert.throws(() => loader.injectedOf('http://localhost:1234/config/x/'), /holds no page/);
});

test('pypkjs\' frames: ask for the page, read its URL, hand back the Save, spot a message to the watch', () => {
  assert.deepEqual(Array.from(loader.configFrame(1)), [0x0a, 0x01]);
  const saved = loader.configFrame(2, '%7B%22a%22%3A1%7D');
  // As libpebble2's AppConfigResponse frames it (pebble emu-app-config).
  assert.equal(Buffer.from(saved).toString('latin1'), '\n\x02\x00\x00\x00\x11%7B%22a%22%3A1%7D');
  const opened = Buffer.concat([Buffer.from([0x0a, 0x01, 0, 0, 0, 5]), Buffer.from('url#x')]);
  assert.equal(loader.openedUrl(new Uint8Array(opened)), 'url#x');
  assert.equal(loader.openedUrl(saved), null);
  assert.equal(loader.isAppMessage(Uint8Array.from([0x01, 0x00, 0x10, 0x00, 0x30, 0x01])), true);
  assert.equal(loader.isAppMessage(Uint8Array.from([0x01, 0x00, 0x10, 0x07, 0xd1])), false, 'a log line');
  assert.equal(loader.isAppMessage(Uint8Array.from([0x00, 0x00, 0x10, 0x00, 0x30])), false, 'a message from the watch');
});

test('the emulator is the one pebble-tool records as running, or the one named', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'load-preset-'));
  const file = path.join(dir, 'pb-emulator.json');
  const entry = (pid, port) => ({ '4.44': { qemu: { pid: pid, port: 1 }, pypkjs: { pid: pid + 1, port: port } } });
  fs.writeFileSync(file, JSON.stringify({ emery: entry(100, 5000), basalt: entry(200, 6000) }));
  const alive = (pid) => pid < 200;
  assert.deepEqual(loader.findEmulator(null, file, alive), { platform: 'emery', port: 5000 });
  assert.throws(() => loader.findEmulator('basalt', file, alive), /No basalt emulator is running/);
  assert.throws(() => loader.findEmulator(null, file, () => true), /More than one emulator is running \(emery, basalt\)/);
  assert.deepEqual(loader.findEmulator('basalt', file, () => true), { platform: 'basalt', port: 6000 });
  assert.throws(() => loader.findEmulator(null, path.join(dir, 'none.json'), alive), /No emulator is running/);
  fs.rmSync(dir, { recursive: true });
});

/**
 * A fake pypkjs: it answers the request for the settings page with the URL the app opened it at,
 * records the saved settings it is handed, and then sends the watch an AppMessage.
 * @param {string} pageUrl The URL to answer with.
 * @param {{deliver: boolean}} [opts] Whether the phone then sends the watch anything.
 * @returns {{connect: function(string): Object, got: Object}} The connector and what it got.
 */
function fakePypkjs(pageUrl, opts) {
  const got = { url: null, frames: [], saved: null };
  return { got, connect(url) {
    got.url = url;
    const ws = { close() { ws.closed = true; } };
    const tell = (bytes) => setImmediate(() => ws.onmessage({ data: new Uint8Array(bytes).buffer }));
    ws.send = (frame) => {
      got.frames.push(Array.from(frame.slice(0, 2)));
      if (frame[1] === 0x01) {
        tell([0x01, 0x00, 0x05, 0x07, 0xd1, 1, 2, 3]);   // a log line first: not the page
        tell(loader.configFrame(1, pageUrl));
      } else if (frame[1] === 0x02) {
        got.saved = Buffer.from(frame.slice(6)).toString('utf8');
        if (!opts || opts.deliver !== false) { tell([0x01, 0x00, 0x10, 0x00, 0x30, 0x01]); }
      }
    };
    setImmediate(() => ws.onopen());
    return ws;
  } };
}

/** @returns {string} The URL the emulator's app opens its settings at, holding a basalt's settings. */
function emulatorPage() {
  const cfg = { theme: 'light', timeFont: 'leco', provider: 'dwd', location: '52.52,13.40', owmApiKey: 'MY_KEY' };
  const html = '<script>\nINJECTED_SCHEMA=[];INJECTED_CFG=' + JSON.stringify(cfg) + ';INJECTED_ENV='
    + JSON.stringify(Object.assign(preview.envFor('basalt'), { buildProfile: 'dev' })) + ';INJECTED_USERDATA={};\n</script>';
  return 'https://example.github.io/clay/emulator.html#' + encodeURIComponent(html);
}

test('--push applies the preset over the emulator\'s own settings and hands pypkjs the Save', async () => {
  const pypkjs = fakePypkjs(emulatorPage());
  const r = await loader.push(TEXT, { port: 4321, connect: pypkjs.connect });
  assert.equal(pypkjs.got.url, 'ws://localhost:4321/');
  assert.deepEqual(pypkjs.got.frames, [[0x0a, 0x01], [0x0a, 0x02]]);
  assert.equal(r.platform, 'basalt', 'the emulator\'s watch');
  assert.equal(r.delivered, true);
  const saved = configUi.createConfig({ schema: schema, page: '' }).parseResponse(pypkjs.got.saved);
  assert.equal(saved.viewBody1, 'radar', 'the preset applied');
  assert.equal(saved.timeFont, 'roboto', 'the look it left out back at its default');
  assert.equal(saved.provider, 'dwd', 'the emulator\'s own settings stay');
  assert.equal(saved.location, '52.52,13.40');
  assert.equal(saved.owmApiKey, 'MY_KEY');
});

test('--push says so when the phone sends the watch nothing, or the page never opens', async () => {
  const quiet = fakePypkjs(emulatorPage(), { deliver: false });
  const r = await loader.push(TEXT, { port: 1, connect: quiet.connect, timeoutMs: 50 });
  assert.equal(r.delivered, false);
  const deaf = { connect() { const ws = { send() {}, close() {} }; setImmediate(() => ws.onopen()); return ws; } };
  await assert.rejects(loader.push(TEXT, { port: 1, connect: deaf.connect, timeoutMs: 50 }),
    /didn't open the settings page/);
});
