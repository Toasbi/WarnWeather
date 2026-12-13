// test/helpers/random-text.js
// Texts no packer can shorten, the same at every run: a seeded random source (xorshift32) and texts
// of its picks, for the codec's tests (test/lib/text-pack.test.js) and the heaviest list of saved
// presets (test/helpers/app-presets.js heaviestList).
'use strict';

/**
 * A random source that gives the same numbers for the same seed.
 * @param {number} seed A whole number, not 0.
 * @returns {function(): number} Each call the next number, 0 or more and below 1.
 */
function seeded(seed) {
  let x = (seed >>> 0) || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}

/**
 * @param {function(): number} rnd A random source (seeded).
 * @param {number} n How many.
 * @returns {number} A whole number, 0 or more and below n.
 */
function below(rnd, n) {
  return Math.floor(rnd() * n);
}

/**
 * A text of random characters.
 * @param {function(): number} rnd A random source (seeded).
 * @param {number} length How many characters.
 * @param {string|Array<number>} from The characters to pick from, or a range of codes [first, last].
 * @returns {string}
 */
function randomText(rnd, length, from) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += typeof from === 'string' ? from.charAt(below(rnd, from.length))
      : String.fromCharCode(from[0] + below(rnd, from[1] - from[0] + 1));
  }
  return out;
}

/** Lower case letters and digits. */
const LOWER = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** Letters, digits and '_': what a settings key holds after its first letter. */
const KEY_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_';
/** CJK ideographs: wide characters, no blank among them. */
const WIDE = [0x4e00, 0x9fff];

module.exports = { seeded, below, randomText, LOWER, KEY_CHARS, WIDE };
