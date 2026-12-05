#!/usr/bin/env node
// Lockstep between the phone's countdown entries and the watch's reading of them
// (COUNTDOWN_ENTRIES_UINT8, docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md). Packs
// lists of entries with src/pkjs/alerts/domain/countdown-wire.js packEntries, has the watch's
// parser read each tuple (test/c/countdown_wire_dump.c, the binary named as the argument), and
// checks that the watch reads every entry the phone kept, field by field, and nothing else:
//   - each list goes whole up to its first entry that would pass the 256 B cap, and the entries
//     the watch would refuse (built to be refused below) are left out;
//   - the tuple is never one the watch drops (countdown_bytes_ok).
// The lists are random but the same on every run (a seeded generator), with texts of ASCII,
// two- to four-byte UTF-8, time marks and elastic names. A few tuples the phone never sends are
// fed too, so a parser that took anything would fail here. Run by scripts/test-c.sh.
'use strict';
const { execFileSync } = require('child_process');
const wire = require('../src/pkjs/alerts/domain/countdown-wire.js');
const catalog = require('../src/pkjs/status-bars/domain/status-line-catalog.js');
const pluginText = require('../src/pkjs/status-bars/domain/plugin-value-text.js');

const dump = process.argv[2];
if (!dump) {
  console.log('usage: check-countdown-wire-lockstep.js <countdown_wire_dump>');
  process.exit(2);
}

/**
 * A seeded generator (mulberry32), so every run checks the same lists.
 * @param {number} seed Its seed.
 * @returns {function(): number} A number from 0 to 1, not 1.
 */
function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = generator(0xC0DE10);
const pick = (list) => list[Math.floor(random() * list.length)];
const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));

const E = String.fromCharCode(wire.ELASTIC);
const SECONDS = Object.keys(wire.SECONDS);
const FLICKS = [null].concat(Object.keys(wire.FLICKS));
const WORDS = ['Tea', 'Dentist', 'Bus 12', 'Zürich HB', 'Café', '€5', '漢字', 'Train 😀', 'ok', ' '];

/**
 * @param {number} until The entry's end, in seconds.
 * @returns {string} A random text: words, marks and maybe an elastic name.
 */
function text(until) {
  const pieces = [];
  const count = int(0, 3);
  for (let i = 0; i < count; i++) {
    const kind = int(0, 5);
    if (kind === 0) {
      pieces.push(pluginText.momentMark(until * 1000));
    } else if (kind === 1) {
      pieces.push(pluginText.momentMark(int(0, Math.pow(pluginText.BASE, pluginText.DIGITS) - 1) * 60000));
    } else if (kind === 2) {
      pieces.push(pluginText.dayMark(Date.UTC(2026, int(0, 11), int(1, 28))));
    } else if (kind === 3) {
      const at = Date.UTC(2026, 10, 29, int(0, 23), int(0, 59));
      pieces.push(pluginText.momentMark(at, at + int(2, 500) * 60000));
    } else {
      pieces.push(pick(WORDS));
    }
  }
  if (random() < 0.5) {
    pieces.splice(int(0, pieces.length), 0, E + pick(WORDS) + E);
  }
  return pieces.filter(Boolean).join(random() < 0.5 ? ' ' : '');
}

/**
 * @returns {number[]} One to three slots, each once, in a random order.
 */
function slots() {
  const all = [0, 1, 2].sort(() => random() - 0.5);
  return all.slice(0, int(1, 3));
}

/**
 * @returns {Object} A random entry the watch takes.
 */
function goodEntry() {
  const from = int(0, 0xFFFFFFF0);
  const until = random() < 0.1 ? 0xFFFFFFFF : from + int(1, 0x7FFFFFF);
  return {
    bar: pick(catalog.ALL_LINES).id, slots: slots(), replace: random() < 0.5, seconds: pick(SECONDS),
    bold: random() < 0.5, on: random() < 0.5, flick: pick(FLICKS), icon: int(0, wire.ICON_MAX), from: from,
    until: Math.min(until, 0xFFFFFFFF), text: text(Math.min(until, 0xFFFFFFFF))
  };
}

// Entries the watch would refuse or never show, each the way the phone leaves it out.
const SPOILERS = [
  (e) => Object.assign(e, { bar: 'nowhere' }),
  (e) => Object.assign(e, { slots: [] }),
  (e) => Object.assign(e, { slots: [1, 1] }),
  (e) => Object.assign(e, { seconds: 'often' }),
  (e) => Object.assign(e, { flick: 'hide' }),
  (e) => Object.assign(e, { icon: wire.ICON_MAX + 1 }),
  (e) => Object.assign(e, { until: e.from }),
  (e) => Object.assign(e, { text: 'x'.repeat(wire.TEXT_MAX + 1) }),
  (e) => Object.assign(e, { text: E + 'alone' })
];

/**
 * @param {Object} e An entry.
 * @returns {boolean} Whether its text keeps to the cap, on the wire and shown.
 */
function textFits(e) {
  return Buffer.byteLength(e.text, 'utf8') <= wire.TEXT_MAX && wire.textRoom(e.text, e.seconds, e.until) <= wire.TEXT_MAX;
}

/**
 * The entries the watch should read from a list: those it takes, in order, until one would pass
 * the cap.
 * @param {Array<{entry: Object, good: boolean}>} list The list, each entry with whether it is one
 *   the watch takes.
 * @returns {Object[]} The entries.
 */
function expected(list) {
  const out = [];
  let bytes = 0;
  for (const item of list) {
    if (!item.good) { continue; }
    const size = wire.HEAD_BYTES + Buffer.byteLength(item.entry.text, 'utf8');
    if (bytes + size > wire.ENTRIES_MAX_BYTES) { break; }
    bytes += size;
    out.push(item.entry);
  }
  return out;
}

/**
 * @param {Object} e An entry.
 * @returns {string} It as the dump prints one.
 */
function asDumped(e) {
  const s = [0, 1, 2].map((k) => (k < e.slots.length ? e.slots[k] : -1));
  return [catalog.ALL_LINES.indexOf(catalog.lineById(e.bar)), e.replace ? 1 : 0, wire.SECONDS[e.seconds],
    e.bold ? 1 : 0, e.on ? 1 : 0, s.join(','), e.flick ? wire.FLICKS[e.flick] : 0, e.icon, e.from, e.until,
    Buffer.from(e.text, 'utf8').toString('hex')].join(':');
}

const lists = [];
for (let n = 0; n < 2000; n++) {
  const list = [];
  const count = int(0, 12);
  for (let i = 0; i < count; i++) {
    const entry = goodEntry();
    if (random() < 0.15) {
      pick(SPOILERS)(entry);
      list.push({ entry: entry, good: false });
    } else {
      list.push({ entry: entry, good: textFits(entry) });
    }
  }
  lists.push(list);
}

const tuples = lists.map((list) => wire.packEntries(list.map((item) => item.entry)));
// Tuples the phone never sends, which the watch must refuse: 257 B (an empty entry, then more
// bytes than an entry holds), a text past its cap, a slot twice, an After a flick past Icon (bits
// 6-7 of byte 1 at 3), on three slots and on one.
const head = (flags, slots, icon, n) => [flags, slots, icon, 0, 0, 0, 0, 1, 0, 0, 0, n];
const foreign = [
  head(0, 1, 0, 0).concat(new Array(wire.ENTRIES_MAX_BYTES + 1 - wire.HEAD_BYTES).fill(0x41)),
  head(0, 1, 0, wire.TEXT_MAX + 1).concat(new Array(wire.TEXT_MAX + 1).fill(0x41)),
  head(0, 1 | (1 << 2), 0, 0),
  head(0, 1 | (2 << 2) | (3 << 4) | (3 << wire.FLICK_SHIFT), 0, 0),
  head(wire.ON, 1 | (3 << wire.FLICK_SHIFT), 0, 0)
];

const input = tuples.concat(foreign).map((t) => Buffer.from(t).toString('hex')).join('\n') + '\n';
const out = execFileSync(dump, [], { input: input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .split('\n').slice(0, tuples.length + foreign.length);

let bad = 0;
let entries = 0;
let leftOut = 0;
const report = (msg) => {
  if (bad < 15) { console.log(msg); }
  bad++;
};
tuples.forEach((t, n) => {
  if (t.length > wire.ENTRIES_MAX_BYTES) { report('list ' + n + ': ' + t.length + ' B, past the cap'); }
  const want = expected(lists[n]);
  entries += want.length;
  leftOut += lists[n].length - want.length;
  const line = 'ok ' + want.length + want.map((e) => ' ' + asDumped(e)).join('');
  if (out[n] !== line) {
    report('MISMATCH list ' + n + '\n  watch ' + out[n] + '\n  phone ' + line);
  }
});
foreign.forEach((t, i) => {
  const got = out[tuples.length + i];
  if (got !== 'bad') { report('the watch takes a tuple the phone never sends (' + i + '): ' + got); }
});
if (bad) {
  console.log(bad + ' countdown tuple(s) disagree');
  process.exit(1);
}
console.log('countdown wire lockstep OK (' + tuples.length + ' tuples, ' + entries + ' entries read, '
  + leftOut + ' left out)');
