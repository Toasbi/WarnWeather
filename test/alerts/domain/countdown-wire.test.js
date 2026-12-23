// The countdown alerts' entries (COUNTDOWN_ENTRIES_UINT8, docs/adr/0010): packed by the phone
// (countdown-wire.js), checked, stored and parsed by the watch (app_message.c ->
// countdown_bytes_ok -> persist slot 68; countdown.c countdown_next). These pins hold the
// packer to countdown.h's layout and limits; scripts/check-countdown-wire-lockstep.js (in
// scripts/test-c.sh) has the watch's own parser read what it packs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readC, cDefine, cEnum } = require('../../helpers/c-source.js');
const wire = require('../../../src/pkjs/alerts/domain/countdown-wire.js');
const catalog = require('../../../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginText = require('../../../src/pkjs/status-bars/domain/plugin-value-text.js');
const platform = require('../../../src/pkjs/config-ui/lib/platform.js');

const countdownH = readC('src/c/appendix/countdown.h');
const statusLineH = readC('src/c/appendix/status_line.h');
const E = String.fromCharCode(wire.ELASTIC);

// 12:00 UTC on 29 November 2026, and an hour later.
const FROM = Date.UTC(2026, 10, 29, 12, 0, 0) / 1000;
const UNTIL = FROM + 3600;

/**
 * @param {Object} [over] Fields to change.
 * @returns {Object} An entry the watch takes: the strip's middle slot, then its left.
 */
function entry(over) {
  return Object.assign({ bar: 'top', slots: [1, 0], replace: true, seconds: 'lastMinute', bold: false,
    icon: catalog.ICONS.COUNTDOWN, from: FROM, until: UNTIL, text: 'Tea' }, over);
}

/**
 * @param {number} n A second.
 * @returns {number[]} Its four bytes, the lowest first.
 */
function le(n) {
  return [n & 0xFF, (n >>> 8) & 0xFF, (n >>> 16) & 0xFF, n >>> 24];
}

test('the layout and its limits are countdown.h\'s', () => {
  assert.equal(wire.ENTRIES_MAX_BYTES, cDefine(countdownH, 'COUNTDOWN_ENTRIES_MAX_BYTES'));
  assert.equal(wire.HEAD_BYTES, cDefine(countdownH, 'COUNTDOWN_HEAD_BYTES'));
  assert.equal(wire.TEXT_MAX, cDefine(countdownH, 'COUNTDOWN_TEXT_MAX'));
  assert.equal(wire.REPLACE, cDefine(countdownH, 'COUNTDOWN_REPLACE'));
  assert.equal(wire.BOLD, cDefine(countdownH, 'COUNTDOWN_BOLD'));
  assert.equal(wire.ON, cDefine(countdownH, 'COUNTDOWN_ON'));
  assert.equal(wire.FLICK_SHIFT, cDefine(countdownH, 'COUNTDOWN_FLICK_SHIFT'));
  assert.equal(wire.FLICKS.keep, cEnum(countdownH, 'COUNTDOWN_FLICK_KEEP'));
  assert.equal(wire.FLICKS.icon, cEnum(countdownH, 'COUNTDOWN_FLICK_ICON'));
  assert.equal(cEnum(countdownH, 'COUNTDOWN_FLICK_NONE'), 0, 'no big alert sends 0');
  assert.deepEqual(Object.keys(wire.FLICKS), ['keep', 'icon']);
  // Bits 6-7 of byte 1, read by countdown_flick: the slots' three codes end at bit 5.
  assert.match(countdownH, /return \(uint8_t\)\(e->slots >> COUNTDOWN_FLICK_SHIFT\);/);
  assert.equal(wire.FLICK_SHIFT, 2 * 3);
  assert.equal(wire.ELASTIC, cDefine(countdownH, 'COUNTDOWN_ELASTIC'));
  assert.equal(wire.SECONDS_TEXT_MAX, cDefine(countdownH, 'COUNTDOWN_SECONDS_TEXT_MAX'));
  assert.equal(wire.SECONDS.never, cEnum(countdownH, 'COUNTDOWN_SECONDS_NEVER'));
  assert.equal(wire.SECONDS.lastMinute, cEnum(countdownH, 'COUNTDOWN_SECONDS_LAST_MINUTE'));
  assert.equal(wire.SECONDS.always, cEnum(countdownH, 'COUNTDOWN_SECONDS_ALWAYS'));
  // Bits 4-5, read by countdown_seconds.
  assert.equal(wire.SECONDS_SHIFT, 4);
  assert.match(countdownH, /\(e->flags >> 4\) & 3u/);
  // The bar's 3 bits hold every line, and every line is its StatusLineId.
  assert.match(countdownH, /return e->flags & 7u;/);
  const names = { forecast: 'FORECAST', radar: 'RADAR', top: 'TOP', health: 'HEALTH', bar4: 'BAR4', bar5: 'BAR5',
    bar6: 'BAR6' };
  catalog.ALL_LINES.forEach((line, i) => {
    assert.equal(cEnum(statusLineH, 'STATUS_LINE_' + names[line.id]), i, line.id);
  });
  assert.ok(catalog.ALL_LINES.length <= 8);
  // The highest icon the watch takes.
  const max = /#define STATUS_ICON_MAX (\w+)/.exec(statusLineH);
  assert.ok(max, 'STATUS_ICON_MAX names an icon');
  assert.equal(wire.ICON_MAX, cEnum(statusLineH, max[1]));
  // The key is declared, and one tuple holds the most entries.
  const template = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'package.template.json'), 'utf8'));
  assert.ok(template.pebble.messageKeys.indexOf(wire.KEY) !== -1, wire.KEY + ' is a message key');
  assert.ok(wire.ENTRIES_MAX_BYTES >= wire.HEAD_BYTES + wire.TEXT_MAX);
});

test('an entry\'s head and text, byte by byte', () => {
  const bytes = wire.entryBytes(entry({ from: 0x01020304, until: 0x0A0B0C0D }));
  assert.deepEqual(bytes, [
    2 | wire.REPLACE | (1 << 4),   // the strip, Replace slot text, Last minute
    2 | (1 << 2),                  // the middle slot, then the left
    catalog.ICONS.COUNTDOWN,
    0x04, 0x03, 0x02, 0x01, 0x0D, 0x0C, 0x0B, 0x0A,
    3, 0x54, 0x65, 0x61]);
  // Bold, Always, beside the slot's text, in all three slots from the right.
  const flags = wire.entryBytes(entry({ bar: 'bar6', slots: [2, 1, 0], replace: false, seconds: 'always',
    bold: true }));
  assert.equal(flags[0], 6 | (2 << 4) | wire.BOLD);
  assert.equal(flags[1], 3 | (2 << 2) | (1 << 4));
  assert.equal(wire.entryBytes(entry({ seconds: 'never', replace: false }))[0], 2);
  // An event's window while it's on, and After a flick on top of the slots.
  assert.equal(wire.entryBytes(entry({ on: true }))[0], 2 | wire.REPLACE | (1 << 4) | wire.ON);
  assert.equal(wire.entryBytes(entry({ on: false }))[0] & wire.ON, 0);
  assert.equal(wire.entryBytes(entry({ flick: 'keep' }))[1], 2 | (1 << 2) | (1 << 6));
  assert.equal(wire.entryBytes(entry({ flick: 'icon' }))[1], 2 | (1 << 2) | (2 << 6));
  assert.equal(wire.entryBytes(entry({ flick: null }))[1], 2 | (1 << 2), 'no big alert');
  assert.equal(wire.entryBytes(entry({ bar: 'bar6', slots: [2, 1, 0], flick: 'icon' }))[1],
    3 | (2 << 2) | (1 << 4) | (2 << 6), 'three slots and Icon');
  // Each line's place.
  catalog.ALL_LINES.forEach((line, i) => {
    assert.equal(wire.entryBytes(entry({ bar: line.id }))[0] & 7, i, line.id);
  });
  // The window's last second.
  assert.deepEqual(wire.entryBytes(entry({ until: 0xFFFFFFFF })).slice(7, 11), [0xFF, 0xFF, 0xFF, 0xFF]);
  assert.deepEqual(wire.entryBytes(entry()).slice(3, 11), le(FROM).concat(le(UNTIL)));
});

test('the text goes as UTF-8, with its marks and its elastic part', () => {
  const mark = pluginText.momentMark(UNTIL * 1000);
  const text = E + 'Café' + E + ' ' + mark;
  const bytes = wire.entryBytes(entry({ text: text }));
  const encoded = Array.from(Buffer.from(text, 'utf8'));
  assert.equal(bytes[11], encoded.length);
  assert.deepEqual(bytes.slice(12), encoded);
  assert.equal(bytes[12], wire.ELASTIC);
  assert.equal(encoded.length, 1 + 5 + 1 + 1 + 5, 'é takes two bytes, the mark five');
});

test('a text keeps to 32 bytes on the wire and as the watch shows it', () => {
  const mark = pluginText.momentMark(UNTIL * 1000);
  const other = pluginText.momentMark((UNTIL + 120) * 1000);
  assert.ok(wire.entryBytes(entry({ text: 'x'.repeat(32) })));
  assert.equal(wire.entryBytes(entry({ text: 'x'.repeat(33) })), null);
  assert.equal(wire.entryBytes(entry({ text: 'x'.repeat(31) + 'é' })), null, '33 bytes in 32 characters');
  // A mark takes the widest text it writes, "23h59'" (6), though it is 5 bytes on the wire.
  assert.equal(wire.textRoom('x'.repeat(26) + mark, 'lastMinute', UNTIL), 32);
  assert.ok(wire.entryBytes(entry({ text: 'x'.repeat(26) + mark })));
  assert.equal(wire.entryBytes(entry({ text: 'x'.repeat(27) + mark })), null, '31 bytes that show as 33');
  // With Always the mark of until's minute counts in seconds a day long: "23h59'59s" (9).
  assert.equal(wire.textRoom('x'.repeat(23) + mark, 'always', UNTIL), 32);
  assert.ok(wire.entryBytes(entry({ seconds: 'always', text: 'x'.repeat(23) + mark })));
  assert.equal(wire.entryBytes(entry({ seconds: 'always', text: 'x'.repeat(24) + mark })), null);
  assert.ok(wire.entryBytes(entry({ seconds: 'lastMinute', text: 'x'.repeat(24) + mark })), 'its last minute: "59s"');
  assert.equal(wire.textRoom(other, 'always', UNTIL), 6, 'a mark of another minute');
  // The elastic bytes show as nothing, though they take the wire's.
  assert.equal(wire.textRoom(E + 'x'.repeat(30) + E, 'never', UNTIL), 30);
  assert.ok(wire.entryBytes(entry({ text: E + 'x'.repeat(30) + E })));
  assert.equal(wire.entryBytes(entry({ text: E + 'x'.repeat(31) + E })), null, '33 bytes that show as 31');
});

test('an entry the watch would refuse, or never show, is none', () => {
  const none = (over, why) => assert.equal(wire.entryBytes(entry(over)), null, why);
  none({ bar: 'nowhere' }, 'a bar the watch has not');
  none({ slots: [] }, 'no slot ticked');
  none({ slots: [3] }, 'a fourth slot');
  none({ slots: [0, 0] }, 'a slot twice');
  none({ slots: [0, 1, 2, 0] }, 'four slots');
  none({ slots: 'left' }, 'no list');
  none({ seconds: 'sometimes' }, 'no Show seconds');
  none({ seconds: 'toString' }, 'an inherited name');
  none({ flick: 'hide' }, 'no After a flick');
  none({ flick: 'toString' }, 'an inherited After a flick');
  none({ flick: 3 }, 'a code, not a setting');
  none({ icon: -1 }, 'below the icons');
  none({ icon: wire.ICON_MAX + 1 }, 'past the icons');
  none({ icon: 1.5 }, 'no icon id');
  none({ icon: '13' }, 'a string');
  none({ until: FROM }, 'a window that ends as it starts');
  none({ from: UNTIL + 1 }, 'one that ends before it starts');
  none({ from: -1 }, 'before the epoch');
  none({ from: FROM + 0.5 }, 'no whole second');
  none({ until: 0x100000000 }, 'past the four bytes');
  none({ text: E + 'Tea' }, 'an elastic byte alone');
  none({ text: E + 'T' + E + 'e' + E + 'a' + E }, 'two elastic parts');
  none({ text: null }, 'no text');
  assert.ok(wire.entryBytes(entry({ text: '' })), 'an empty text: the icon alone');
  assert.ok(wire.entryBytes(entry({ icon: 0 })));
  assert.ok(wire.entryBytes(entry({ icon: wire.ICON_MAX })));
});

test('the entries go in order, up to the first that doesn\'t fit', () => {
  const a = entry({ text: 'a' });
  const b = entry({ text: 'b'.repeat(32) });
  const bad = entry({ slots: [] });
  const packed = wire.packEntries([a, bad, b]);
  assert.deepEqual(packed, wire.entryBytes(a).concat(wire.entryBytes(b)), 'the one the watch would refuse is left out');
  assert.deepEqual(wire.packEntries([]), []);
  // 44 B each: five fill 220 B, and a sixth would make 264.
  const full = [0, 1, 2, 3, 4].map((i) => entry({ text: String(i).repeat(32) }));
  const filler = entry({ text: 'f'.repeat(24) });   // 36 B: 256 in all
  assert.equal(wire.packEntries(full.concat([filler])).length, 256, 'exactly the cap');
  const over = entry({ text: 'o'.repeat(25) });     // 37 B: one too many
  const small = entry({ text: '' });                // 12 B, which would fit
  const cut = wire.packEntries(full.concat([over, small]));
  assert.equal(cut.length, 220, 'the one that doesn\'t fit and every one after it are left out');
  assert.deepEqual(cut, [].concat.apply([], full.map(wire.entryBytes)));
});

test('a watch that shows countdowns is sent every entry it should hold; no other watch any', () => {
  const emery = platform.computeEnv({ platform: 'emery' });
  assert.deepEqual(wire.payloadFor([entry()], emery), { COUNTDOWN_ENTRIES_UINT8: wire.entryBytes(entry()) });
  assert.deepEqual(wire.payloadFor([], emery), { COUNTDOWN_ENTRIES_UINT8: [] }, 'none takes the last one away');
  ['aplite', 'basalt', 'diorite', 'flint', ''].forEach((p) => {
    assert.equal(wire.payloadFor([entry()], platform.computeEnv({ platform: p })), null, p || 'an unknown watch');
  });
  assert.equal(wire.payloadFor([entry()], null), null);
});

test('env.countdowns holds exactly where wscript defines WW_COUNTDOWNS', () => {
  const wscript = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'wscript'), 'utf8');
  const guard = /if platform (==|in) (\([^)]*\)|\[[^\]]*\]|'\w+'):\s*\n\s*ctx\.env\.CFLAGS \+= \['-DWW_COUNTDOWNS=1'\]/
    .exec(wscript);
  assert.ok(guard, 'wscript defines WW_COUNTDOWNS for a list of platforms');
  const shown = guard[2].match(/'(\w+)'/g).map((name) => name.slice(1, -1));
  ['aplite', 'basalt', 'diorite', 'emery', 'flint', 'gabbro'].forEach((p) => {
    assert.equal(platform.computeEnv({ platform: p }).countdowns, shown.indexOf(p) !== -1, p);
  });
  assert.equal(platform.computeEnv(null).countdowns, false, 'an unknown watch shows none');
});
