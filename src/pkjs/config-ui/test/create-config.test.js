// src/pkjs/config-ui/test/create-config.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const configUi = require('../index.js');

const SCHEMA = { appName: 'X', versionLabel: 'v0', tabs: [ { id: 't', label: 'T', sections: [ { title: 'S', items: [
  { type: 'radio', messageKey: 'provider', defaultValue: 'dwd', options: [['D','dwd'],['O','owm']] },
  { type: 'color', messageKey: 'tint', defaultValue: 0xFF0055 }
] } ] } ] };
const PAGE = '<html><script>var INJECTED_SCHEMA=null,INJECTED_CFG=null,INJECTED_ENV=null,INJECTED_USERDATA=null,INJECTED_RETURN=null;/*__PCONF_INJECT__*/\n/*__PCONF_CONCAT__*/</script></html>';

test('re-exports pure helpers', () => {
  assert.equal(configUi.isColorPlatform('flint'), false);
  assert.equal(configUi.intToHex(0), '#000000');
});

test('createConfig instance: defaults, isColorKey, parseResponse', () => {
  const inst = configUi.createConfig({ schema: SCHEMA, page: PAGE });
  assert.deepEqual(inst.getDefaults(), { provider: 'dwd', tint: 0xFF0055 });
  assert.equal(inst.isColorKey('tint'), true);
  assert.equal(inst.isColorKey('provider'), false);
  const blob = inst.parseResponse(encodeURIComponent(JSON.stringify({ provider: 'owm', tint: '#0055AA' })));
  assert.equal(blob.provider, 'owm');
  assert.equal(blob.tint, 0x0055AA);
});

test("parseResponse: a blank color value survives as the '' sentinel, not NaN/null", () => {
  const inst = configUi.createConfig({ schema: SCHEMA, page: PAGE });
  const blob = inst.parseResponse(encodeURIComponent(JSON.stringify({ provider: 'owm', tint: '' })));
  assert.equal(blob.tint, '');
  // NaN would JSON-stringify to null in the stored settings blob
  assert.equal(JSON.parse(JSON.stringify(blob)).tint, '');
});

test('parseResponse: a response the host already decoded is not decoded again', () => {
  // Core Devices' Pebble app decodes the pebblejs://close# fragment before firing
  // webviewclosed; a second decode threw on a lone '%' and rewrote '%41' to 'A'.
  const inst = configUi.createConfig({ schema: SCHEMA, page: PAGE });
  const sent = { provider: 'owm', tint: '#0055AA', radarNoRainText: 'Rain 0%', sep: '%41' };
  const decoded = inst.parseResponse(JSON.stringify(sent));
  assert.equal(decoded.radarNoRainText, 'Rain 0%');
  assert.equal(decoded.sep, '%41');
  assert.equal(decoded.tint, 0x0055AA);
  // The raw (still encoded) shape the page sends keeps decoding exactly once.
  const encoded = inst.parseResponse(encodeURIComponent(JSON.stringify(sent)));
  assert.deepEqual(encoded, decoded);
});

test('generateUrl: data URL, colors int->hex, env from watchInfo, markers handled', () => {
  const inst = configUi.createConfig({ schema: SCHEMA, page: PAGE });
  const url = inst.generateUrl({ values: inst.getDefaults(), watchInfo: { platform: 'basalt' }, userData: {} });
  assert.equal(url.indexOf('data:text/html;charset=utf-8,'), 0);
  const decoded = decodeURIComponent(url);
  assert.equal(decoded.indexOf('/*__PCONF_INJECT__*/'), -1, 'inject marker consumed');
  assert.ok(decoded.indexOf('/*__PCONF_CONCAT__*/') !== -1, 'concat marker preserved');
  // The values go in as JavaScript literals (inline-literal.test.js): bare keys, single quotes.
  assert.ok(decoded.indexOf("tint:'#FF0055'") !== -1, 'color injected as hex');
  assert.ok(decoded.indexOf('color:true') !== -1, 'env: basalt = color');
  assert.ok(decoded.indexOf("messageKey:'provider'") !== -1, 'schema injected');
});

test('generateUrl: an instance writes its schema at the first open only, the same at every open', () => {
  let reads = 0;
  const note = { type: 'text' };
  Object.defineProperty(note, 'label', { enumerable: true, get() { reads += 1; return 'A note'; } });
  const schema = { appName: 'X', tabs: [{ id: 't', label: 'T', sections: [{ title: 'S', items: [note] }] }] };
  const inst = configUi.createConfig({ schema: schema, page: PAGE });
  const open = () => decodeURIComponent(inst.generateUrl({ values: {}, watchInfo: { platform: 'basalt' }, userData: {} }));
  const before = reads;
  const first = open();
  const written = reads;
  assert.ok(written > before, 'premise: writing the schema reads the note\'s label');
  assert.ok(first.indexOf("label:'A note'") !== -1);
  assert.equal(open(), first, 'the same page');
  assert.equal(reads, written, 'not written again');
  assert.equal(decodeURIComponent(configUi.createConfig({ schema: schema, page: PAGE }).generateUrl({ values: {},
    watchInfo: { platform: 'basalt' }, userData: {} })), first, 'another instance writes its own, the same');
  assert.ok(reads > written);
});

test('generateUrl: the page a phone opens, byte for byte', () => {
  // A hint three items repeat, which the schema's text writes once (inlineScriptShared), as it does the app's own
  // schema's few hundred.
  const hint = 'Shown on the watch\'s "Forecast bar"';
  const schema = { appName: 'X', versionLabel: 'v0', tabs: [{ id: 't', label: 'T', sections: [{ title: 'S', items: [
    { type: 'radio', messageKey: 'provider', defaultValue: 'dwd', options: [['D', 'dwd'], ['O', 'owm']], description: hint },
    { type: 'color', messageKey: 'tint', defaultValue: 0xFF0055, description: hint },
    { type: 'toggle', messageKey: 'shown', defaultValue: true, description: hint }
  ] }] }] };
  const inst = configUi.createConfig({ schema: schema, page: PAGE });
  const url = inst.generateUrl({ values: { provider: 'owm', tint: 0x0055AA, shown: false, location: 'a</script>"b' },
    watchInfo: { platform: 'basalt' }, env: { phoneBattery: true }, userData: { lastFetchSuccess: 'X' } });
  // The injected line, in the shell's order: the schema, the stored values (the colour as hex), the watch's env with
  // what the phone adds, userData and the return target.
  const line = String.raw`INJECTED_SCHEMA=(function(_0){return {appName:'X',versionLabel:'v0',tabs:[{id:'t',label:'T',`
    + String.raw`sections:[{title:'S',items:[{type:'radio',messageKey:'provider',defaultValue:'dwd',options:[['D','dwd'],`
    + String.raw`['O','owm']],description:_0},{type:'color',messageKey:'tint',defaultValue:16711765,description:_0},`
    + String.raw`{type:'toggle',messageKey:'shown',defaultValue:true,description:_0}]}]}]};}('Shown on the watch\'s `
    + String.raw`"Forecast bar"'));INJECTED_CFG={provider:'owm',tint:'#0055AA',shown:false,location:'a\u003c/script>"b'};`
    + String.raw`INJECTED_ENV={color:true,platform:'basalt',health:true,radar:true,themePolarity:true,hr:false,`
    + String.raw`thresholds:true,colorBacklight:false,lineStyles:true,roundedCorners:false,onDemand:true,fineBattery:false,`
    + String.raw`forecastSpan:false,graphStyles:false,extraBars:false,countdowns:false,alertFlick:false,highLow:false,`
    + String.raw`slotIcons:true,round:false,phoneBattery:true};INJECTED_USERDATA={lastFetchSuccess:'X'};`
    + String.raw`INJECTED_RETURN="pebblejs://close#";`;
  assert.equal(url, 'data:text/html;charset=utf-8,' + encodeURIComponent(PAGE.replace('/*__PCONF_INJECT__*/', () => line)));
});

test('injectPage takes the schema as its text alone, which its caller writes once and keeps', () => {
  assert.throws(() => configUi.injectPage(PAGE, { schema: SCHEMA, cfg: {}, env: null, userData: {}, returnTo: '#' }),
    /no schemaText/, 'the schema itself is no part it writes');
});

test('Layer-1 Clay-compat: getSettings persists, setSettings RMW, meta.userData + no-arg generateUrl', () => {
  const store = (function () { var m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; })();
  const inst = configUi.createConfig({ schema: SCHEMA, page: PAGE, options: { storage: store, storageKey: 'clay-settings' } });
  // getSettings parses + persists (colors hex->int) and returns the blob
  const blob = inst.getSettings(encodeURIComponent(JSON.stringify({ provider: 'owm', tint: '#0055AA' })));
  assert.equal(blob.tint, 0x0055AA);
  assert.equal(JSON.parse(store.getItem('clay-settings')).provider, 'owm');
  // setSettings(key,val) read-modify-writes
  inst.setSettings('provider', 'dwd');
  assert.equal(JSON.parse(store.getItem('clay-settings')).provider, 'dwd');
  // no-arg generateUrl reads values from storage + userData from meta.userData
  inst.meta.userData = { lastFetchSuccess: 'X' };
  const decoded = decodeURIComponent(inst.generateUrl({ watchInfo: { platform: 'basalt' } }));
  assert.ok(decoded.indexOf("provider:'dwd'") !== -1, 'values pulled from storage');
  assert.ok(decoded.indexOf("lastFetchSuccess:'X'") !== -1, 'userData pulled from meta');
});
