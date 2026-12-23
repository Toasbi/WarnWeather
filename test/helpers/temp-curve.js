// test/helpers/temp-curve.js — a forecast preview's temperature curve as its markup draws it
// (src/pkjs/page/forecast-graphs/preview-forecast.js drawTempCurve): its strokes are the picture's
// only paths with round caps. A curve that crosses freezing, with Blue below freezing on, is there
// twice, red and blue, each in the band of the frame on its side: an <svg> that clips to its box.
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
 * The y at which the curve changes colour, the edge its two bands share.
 * @param {string} svg SVG markup.
 * @returns {?number} null while the curve does not cross freezing.
 */
function freezingY(svg) {
  const [over, under, ...more] = [...svg.matchAll(BAND)].map((m) => ({ top: Number(m[1]), bottom: Number(m[1]) + Number(m[2]) }));
  if (!over) { return null; }
  assert.deepEqual([over.top, under.top, more.length], [0, over.bottom, 0], 'the blue\'s band starts where the red\'s ends');
  assert.ok(under.bottom >= Number(/viewBox="0 0 200 ([\d.]+)"/.exec(svg)[1]), 'and runs down to the frame\'s foot');
  return over.bottom;
}

module.exports = { tempStrokes, freezingY };
