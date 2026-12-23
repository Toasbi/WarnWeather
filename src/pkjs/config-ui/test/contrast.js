'use strict';
// The contrast of two colors, for the tests that hold a text to WCAG 2.2's 4.5:1.

/**
 * A color's red, green, blue and alpha.
 * @param {string} c '#RRGGBB' or 'rgba(r,g,b,a)'.
 * @returns {number[]}
 */
function rgba(c) {
  return c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat([1])
    : c.match(/[\d.]+/g).map(Number);
}

/**
 * The contrast ratio of two opaque colors (WCAG 2.2, relative luminance).
 * @param {string} a @param {string} b
 * @returns {number}
 */
function contrast(a, b) {
  const lum = (c) => rgba(c).slice(0, 3).map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

module.exports = { rgba, contrast };
