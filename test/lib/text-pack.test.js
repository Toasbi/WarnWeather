'use strict';
// test/lib/text-pack.test.js
// The packer the saved presets travel and are stored in (src/pkjs/lib/text-pack.js): every text comes
// back as it went, whatever its characters (random ones, of every kind a JavaScript string holds, and
// real presets); a packed text holds only characters a URL carries as they are, the same for the same
// text at every run; and unpack refuses what pack didn't write, cut or changed, rather than give back
// another text, and writes no more than its caller allows. The letters a preset's Copy gives
// (toLetters) read back whatever case and blanks a chat app or a paste gave them.
const test = require('node:test');
const assert = require('node:assert/strict');
const textPack = require('../../src/pkjs/lib/text-pack.js');
const appPresets = require('../../src/pkjs/settings/domain/app-presets.js');
const { seeded, below, randomText, LOWER, WIDE } = require('../helpers/random-text.js');

const { pack, packedMax, unpack, toLetters, fromLetters, isLetters } = textPack;
/** What a packed text holds: the format's character, then base64url's. */
const PACKED_RE = /^~[A-Za-z0-9_-]*$/;
/** Room enough for any text of these tests. */
const ANY = 1e7;

/**
 * Pack a text, check what it packed to, and unpack it.
 * @param {string} text The text.
 * @returns {string} The packed text.
 */
function roundTrip(text) {
  const packed = pack(text);
  assert.match(packed, PACKED_RE);
  assert.equal(unpack(packed, text.length), text, 'back as it went: ' + JSON.stringify(text.slice(0, 40)));
  return packed;
}

/**
 * A text that says the same things again and again, as a list of presets does: random words of a
 * few, with now and then a random character.
 * @param {function(): number} rnd A random source.
 * @param {number} length About how many characters.
 * @returns {string}
 */
function wordy(rnd, length) {
  const words = Array.from({ length: 12 }, () => randomText(rnd, 2 + below(rnd, 9), LOWER));
  let out = '';
  while (out.length < length) {
    out += below(rnd, 10) ? words[below(rnd, words.length)] + (below(rnd, 3) ? '":"' : ',') : randomText(rnd, 1, [0, 0xffff]);
  }
  return out;
}

test('every text comes back as it went: random ones of every kind of character, and long runs', () => {
  const rnd = seeded(1213);
  ['', 'a', 'ab', 'aaa', 'abcabcabc', 'hello hello hello', '~\u007f\u0080', '\u0000\u0001\u007f￿',
    '😀 \ud800 \udfff \ud83d', '"\\\'<>%&?#'].forEach(roundTrip);
  // Lengths at the packer's edges: a copy of up to 65535 characters, a run longer than that.
  [65534, 65535, 65536, 65537, 140000].forEach((n) => roundTrip('x'.repeat(n)));
  roundTrip('ab'.repeat(70000) + 'c' + 'ab'.repeat(3));
  // Random characters: ASCII, wide, every code a string can hold (lone surrogates too), and texts
  // that say the same things again and again.
  const kinds = [[0x20, 0x7e], [0, 0x7f], [0x7e, 0x81], WIDE, [0, 0xffff], [0xd800, 0xdfff]];
  for (let i = 0; i < 300; i += 1) {
    const length = below(rnd, 3) ? below(rnd, 40) : below(rnd, 5000);
    roundTrip(randomText(rnd, length, kinds[i % kinds.length]));
    roundTrip(wordy(rnd, length));
  }
});

test('the app\'s presets and a hundred presets like them come back as they went, packed to little', () => {
  const app = appPresets.all();
  const one = JSON.stringify(app[0]);
  const all = JSON.stringify(app);
  // A hundred presets, each one of the app's under a name and a color of its own.
  const hundred = JSON.stringify(Array.from({ length: 100 }, (_, i) => Object.assign({}, app[i % app.length],
    { name: 'Preset ' + (i + 1), values: Object.assign({}, app[i % app.length].values, { colorTime: '#' + (0x100000 + i * 7919).toString(16) }) })));
  [one, all, hundred].forEach(roundTrip);
  assert.ok(pack(all).length * 4 < all.length, 'the app\'s presets: ' + pack(all).length + ' of ' + all.length);
  assert.ok(pack(hundred).length * 40 < hundred.length, 'a hundred: ' + pack(hundred).length + ' of ' + hundred.length);
});

test('no text packs past packedMax of its length, and one of wide characters no packer shortens comes near it', () => {
  const rnd = seeded(29);
  const kinds = [[0x20, 0x7e], WIDE, [0, 0xffff], [0xd800, 0xdfff]];
  ['', 'a', '\u0100', 'x'.repeat(70000)].concat(Array.from({ length: 200 }, (_, i) => (i % 2
    ? randomText(rnd, below(rnd, 3000), kinds[i % kinds.length]) : wordy(rnd, below(rnd, 3000))))).forEach((text) => {
    assert.ok(pack(text).length <= packedMax(text.length), text.length + ' characters: ' + pack(text).length + ' of '
      + packedMax(text.length));
  });
  [0, 1, 7, 1000, 12345].forEach((n) => {
    const text = randomText(rnd, n, WIDE);
    assert.ok(packedMax(n) - pack(text).length <= 2, n + ' wide: ' + pack(text).length + ' of ' + packedMax(n));
  });
});

test('pack gives the same text for the same text, at every run: the format the phone stores the presets in', () => {
  // These pin the format: a change that packs them otherwise leaves every list stored before unread.
  assert.equal(pack(''), '~gAAAA');
  assert.equal(pack('hello hello hello'), '~CTQytjY3kEJgK5puA');
  assert.equal(pack('{"theme":"light","themeColor":"light","é€":"😀"}'),
    '~Bi9kTo0MraykR0RNjSztDoRFkSB6G3tje5QmCj-AdL-QVlgY_7B6_7wARPto3t4');
  const text = wordy(seeded(7), 20000);
  assert.equal(pack(text), pack(text));
});

test('unpack refuses what pack didn\'t write: no text, other characters, cut, longer, or changed', () => {
  const text = wordy(seeded(99), 3000);
  const packed = pack(text);
  [undefined, null, 42, {}, [packed], '', 'x', '~', '~~', 'A' + packed.slice(1), packed.replace('~', '!'),
    packed + 'A', packed + '~', packed.slice(0, 5) + '=' + packed.slice(6), packed.slice(0, 9) + 'é' + packed.slice(10),
    packed.slice(0, 9) + ' ' + packed.slice(9)].forEach((bad) => {
    assert.throws(() => unpack(bad, ANY), /^Error: Not a packed text: /, JSON.stringify(String(bad).slice(0, 30)));
  });
  for (let n = 0; n < packed.length; n += 1) {
    assert.throws(() => unpack(packed.slice(0, n), ANY), /Not a packed text/, 'cut at ' + n);
  }
  // Every character changed in turn, to each of a few others: refused, or the very same text (a copy
  // read from another place that holds the same characters).
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const rnd = seeded(5);
  let refused = 0, same = 0;
  for (let i = 1; i < packed.length; i += 1) {
    for (let k = 0; k < 4; k += 1) {
      const c = ALPHABET.charAt(below(rnd, 64));
      if (c === packed.charAt(i)) { continue; }
      let back = null;
      try { back = unpack(packed.slice(0, i) + c + packed.slice(i + 1), ANY); } catch (e) { refused += 1; }
      if (back !== null) {
        assert.equal(back, text, 'a changed text that reads gives the same text, at ' + i);
        same += 1;
      }
    }
  }
  assert.ok(refused > 50 * same, refused + ' refused, ' + same + ' the same');
  // Random texts of the alphabet.
  for (let i = 0; i < 2000; i += 1) {
    assert.throws(() => unpack('~' + randomText(rnd, 1 + below(rnd, 60), ALPHABET), ANY), /Not a packed text/);
  }
});

test('unpack writes no more than its caller allows, however long a text says it is', () => {
  const text = 'y'.repeat(5000);
  assert.equal(unpack(pack(text), 5000), text);
  assert.throws(() => unpack(pack(text), 4999), /longer than 4999 characters/);
  // A text that says it is 2^29 - 1 characters long (29 zero bits, then 2^29 in 30 bits), and then
  // little: refused before anything is written.
  assert.throws(() => unpack('~AAAABAAAAAAAAAAA', 1e6), /its text is longer than 1000000 characters/);
  assert.throws(() => unpack('~AAAAAAAAAAAAAAAAAAAAAAAA', ANY), /a number too long/);
});

test('the letters a Copy gives: a-z and 2-7, back as they went whatever case and blanks a paste gave them', () => {
  const rnd = seeded(31);
  for (let i = 0; i < 200; i += 1) {
    const packed = pack(below(rnd, 2) ? wordy(rnd, below(rnd, 3000)) : randomText(rnd, below(rnd, 300), [0, 0xffff]));
    const letters = toLetters(packed);
    assert.match(letters, /^[a-z2-7]*$/);
    assert.equal(fromLetters(letters), packed);
    // Upper case, line breaks, blanks and the zero-width characters an app may put in a long word.
    const messy = letters.toUpperCase().replace(/(.{1,23})/g, (m) => m + ['\n', ' ', '\r\n', '​', '\t', '⁠'][below(rnd, 6)]);
    assert.equal(fromLetters('  ' + messy + '\n'), packed);
    assert.equal(isLetters('  ' + messy + '\n'), true, 'isLetters says so of what fromLetters reads');
  }
  const letters = toLetters(pack('hello hello hello'));
  ['-', '_', '~', '0', '1', '8', '9', '=', 'é', '.'].forEach((c) => {
    assert.throws(() => fromLetters(letters.slice(0, 4) + c + letters.slice(4)), /Not a packed text: a character that is no letter/, c);
    assert.equal(isLetters(letters.slice(0, 4) + c + letters.slice(4)), false, 'nor isLetters: ' + c);
  });
  // A letter lost or one too many: refused by fromLetters or by unpack.
  for (let n = 0; n < letters.length; n += 1) {
    const cut = letters.slice(0, n) + letters.slice(n + 1);
    assert.throws(() => unpack(fromLetters(cut), ANY), /Not a packed text/, 'without letter ' + n);
  }
  assert.throws(() => unpack(fromLetters(letters + 'a'), ANY), /Not a packed text/, 'one more');
  assert.throws(() => unpack(fromLetters(letters + 'q'), ANY), /Not a packed text/, 'one more');
  ['', 'x', 'hello', 42, null].forEach((bad) => assert.throws(() => toLetters(bad), /Not a packed text/));
});
