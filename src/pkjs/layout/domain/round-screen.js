// src/pkjs/layout/domain/round-screen.js — ES5, watch runtime. The round screen (the Pebble Round 2,
// config-ui/lib/platform.js ROUND_PLATFORMS) as the watch lays a view out on it, for the phone's fit
// check (view-cycle.js stackNeed) and the settings page's pictures (page/layout/watch-layout.js
// roundLayout): how wide the circle is at a row (src/c/appendix/round_screen.h), and what each band
// takes and needs (src/c/windows/layout_round.c, its ROUND_* numbers and band_of). Why the graph
// stands in the middle: docs/adr/0019-a-round-screen-seats-the-graph-in-the-middle.md.
// Held to the watch by scripts/check-fit-lockstep.js.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated <script> in
// the settings page (before view-cycle.js, which reads it at load).
(function () {
  // The screen's diameter, px.
  var D = 260;
  // The Watch bar: one line of Gothic 18 in its band. `under` is where a clock's slot starts below
  // it, in the rows only the line's tails reach; `end` the first row the line does not paint, where
  // any other band starts.
  var STRIP = { y: 14, h: 17, font: 18, under: 27, end: 29 };
  // A status row's Gothic size: the large one, and the squeezed one of a full screen, which a row
  // under ROW_LARGE_W columns wide takes too (view_spec.h layout_row_tier): the Pebble Time 2's rows
  // have as many.
  var ROW_FONT = { row: 24, rowFull: 18 };
  var ROW_LARGE_W = 196;
  // The clock's slot: its digits' 46 rows and 6 clear ones to each side.
  var CLOCK_H = 58;
  // The calendar: Gothic 18 in rows of 18, its columns at most emery's 28 px; a digit's clear rows
  // in its cell.
  var CAL = { row: 18, font: 18, colMax: 28, inkOver: 3, inkUnder: 4 };
  // A sized radar or graph's row, the rows clear under a graph, and its columns to the screen's
  // sides where the circle allows them.
  var GRAPH = { row: 20, gap: 3, x: 8 };
  // Rows from a forecast or health graph's zero row to its frame's end (daily_summary.h
  // DAILY_GRAPH_FOOT): the hour labels under it give way to the circle one by one.
  var PLOT_FOOT = 20;
  // Each kind of band: its rows (0: as many as it is given), the clear rows over its first wide ink
  // and under its last, the columns it needs on the two, and the clear rows after it. `plot` is the
  // forecast or health graph, `rowFull` a status row in the squeezed font.
  var KIND = {
    clock: { h: CLOCK_H, over: 6, under: 6, need: 164, foot: 164, gap: 0 },
    row: { h: 21, over: 3, under: 4, need: 176, foot: 176, gap: 0 },
    rowFull: { h: 20, over: 5, under: 4, need: 176, foot: 176, gap: 0 },
    cal: { h: 0, over: 0, under: 0, need: 156, foot: 156, gap: 0 },
    daily: { h: 0, over: 2, under: 2, need: 180, foot: 180, gap: 1 },
    radar: { h: 0, over: 0, under: 0, need: 171, foot: 195, gap: GRAPH.gap },
    plot: { h: 0, over: 7, under: 0, need: 176, foot: 200, gap: GRAPH.gap }
  };

  /**
   * floor(sqrt(v)), as round_screen.h round_isqrt.
   * @param {number} v A whole number from 0 on.
   * @returns {number}
   */
  function isqrt(v) {
    var r = Math.floor(Math.sqrt(v));
    while (r * r > v) { r--; }
    while ((r + 1) * (r + 1) <= v) { r++; }
    return r;
  }

  /**
   * The columns the circle takes of a row at either end (round_inset): the row's first column whole
   * on screen. A row off the screen is all inset.
   * @param {number} y The row, from the screen's top.
   * @returns {number} px
   */
  function inset(y) {
    var off = 2 * y + 1 - D;
    if (off <= -D || off >= D) { return D / 2; }
    return Math.floor((D - isqrt(D * D - off * off) + 1) / 2);
  }

  /**
   * The inset that keeps a box on screen from row y0 to row y1 (round_inset_box).
   * @param {number} y0 Its first row. @param {number} y1 Its last.
   * @returns {number} px
   */
  function insetBox(y0, y1) {
    return Math.max(inset(y0), inset(y1));
  }

  /**
   * The first row from the top at least `w` columns wide (round_first_row); as many rows from the
   * bottom are.
   * @param {number} w Columns.
   * @returns {number} a row
   */
  function firstRow(w) {
    return Math.floor((D - isqrt(D * D - w * w)) / 2);
  }

  /**
   * Whether the clock's AM/PM label stands on the digits' last rows rather than their first
   * (round_label_low): the edge nearer the screen's middle.
   * @param {number} inkTop The digits' first row. @param {number} inkH Their rows.
   * @returns {boolean}
   */
  function labelLow(inkTop, inkH) {
    return 2 * inkTop + inkH < D;
  }

  /**
   * A band's part in the stack, by its kind (layout_round.c band_of).
   * @param {string} id Its letter (view-cycle.js STACK_ORDERS, 'G' the body, 'D' Daily summary).
   * @param {string} kind A KIND key.
   * @param {number} [h] Its rows, where its kind has none of its own.
   * @returns {{band: string, kind: string, h: number, gap: number, over: number, under: number,
   *   need: number, foot: number}}
   */
  function band(id, kind, h) {
    var k = KIND[kind];
    return { band: id, kind: kind, h: k.h || h || 0, gap: k.gap, over: k.over, under: k.under,
             need: k.need, foot: k.foot };
  }

  /**
   * Where a stack starts and the row it must end before (layout_round.c stack_round): the circle
   * bounds it by its first and its last band, the Watch bar by its line.
   * @param {!Array<!Object>} bands The stack's bands (band), top to bottom.
   * @param {boolean} strip Whether the screen shows the Watch bar.
   * @returns {{start: number, floor: number}} rows
   */
  function bounds(bands, strip) {
    if (!bands.length) { return { start: STRIP.y, floor: D }; }
    var first = bands[0], last = bands[bands.length - 1];
    var start = firstRow(first.need) - first.over;
    if (strip) { start = Math.max(start, first.kind === 'clock' ? STRIP.under : STRIP.end); }
    return { start: start, floor: Math.min(D, D - firstRow(last.foot) + last.under) };
  }

  var api = { D: D, STRIP: STRIP, ROW_FONT: ROW_FONT, ROW_LARGE_W: ROW_LARGE_W, CLOCK_H: CLOCK_H, CAL: CAL, GRAPH: GRAPH,
    PLOT_FOOT: PLOT_FOOT, inset: inset, insetBox: insetBox, firstRow: firstRow, labelLow: labelLow,
    band: band, bounds: bounds };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (typeof window !== 'undefined') { window.RoundScreen = api; }
})();
