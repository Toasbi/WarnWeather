// test/helpers/temp-curve.js — a forecast preview's temperature curve as its markup draws it
// (src/pkjs/page/forecast-graphs/preview-forecast.js drawTempCurve): its strokes are the picture's
// only paths with round caps. A curve that takes several colours is there once in each, in the band
// of the frame that shows it: an <svg> that clips to its box.
'use strict';
const assert = require('node:assert/strict');

const STROKE = new RegExp('<path (class="past" )?d="([^"]+)" fill="none" stroke="([^"]+)" stroke-width="([\\d.]+)"'
  + ' stroke-linecap="round"></path>', 'g');
const BAND = /<svg x="0" y="([\d.]+)" width="200" height="([\d.]+)" viewBox="([^"]+)">(.*?)<\/svg>/g;

/**
 * The curve's strokes, in the order drawn.
 * @param {string} svg SVG markup.
 * @returns {Array.<{past: boolean, d: string, color: string, width: number,
 *     band: ?{top: number, bottom: number}}>} past: of a days graph's steps before now; band: the
 *     ys of the frame that show the stroke, null for one drawn whole.
 */
function tempStrokes(svg) {
  const strokes = (markup, band) => [...markup.matchAll(STROKE)].map(([, past, d, color, width]) =>
    ({ past: Boolean(past), d, color, width: Number(width), band }));
  const all = strokes(svg, null);
  const banded = [...svg.matchAll(BAND)].flatMap(([, y, h, viewBox, markup]) => {
    assert.equal(viewBox, '0 ' + y + ' 200 ' + h, 'a band keeps the frame\'s coordinates');
    return strokes(markup, { top: Number(y), bottom: Number(y) + Number(h) });
  });
  if (!banded.length) { return all; }
  assert.equal(banded.length, all.length, 'no stroke outside the bands');
  return banded;
}

/**
 * The colours the curve shows: a list for each of its bands, from the top, in the order drawn.
 * @param {string} svg SVG markup.
 * @returns {Array.<string[]>} One list while it draws whole.
 */
function tempInks(svg) {
  const inks = new Map();
  tempStrokes(svg).forEach(({ band, color }) => {
    const top = band && band.top;
    inks.set(top, (inks.get(top) || []).concat(color));
  });
  return [...inks.values()];
}

/**
 * The ys at which the curve changes colour, from the top: the edges its bands share.
 * @param {string} svg SVG markup.
 * @returns {number[]} None while it draws whole.
 */
function colorEdges(svg) {
  const bands = [...svg.matchAll(BAND)].map((m) => ({ top: Number(m[1]), bottom: Number(m[1]) + Number(m[2]) }));
  bands.forEach((b, i) => assert.ok(Math.abs(b.top - (i ? bands[i - 1].bottom : 0)) < 1e-6,
    'each band starts where the one over it ends, the first at the frame\'s top'));
  if (bands.length) {
    assert.ok(bands[bands.length - 1].bottom >= Number(/viewBox="0 0 200 ([\d.]+)"/.exec(svg)[1]) - 1e-3,
      'and the last runs down to the frame\'s foot');
  }
  return bands.slice(1).map((b) => b.top);
}

module.exports = { tempStrokes, tempInks, colorEdges };
