// src/pkjs/page/layout/watch-layout.js — ES5, WebView (+ Node for tests). Where the watch places
// each band of a view on its screen (layout.c layout_compute_spec), for the settings page's
// pictures of the watch (preview-watch.js layoutView). It places the bands on the seats of the
// phone's fit engine (view-cycle.js: topShape, rowTier, rowSeat) and is held to the watch's own
// placement by scripts/check-fit-lockstep.js (its R lines). Only the page draws with it, so it
// stays out of view-cycle.js, which the watch-runtime bake carries.
(function () {
  var NODE = typeof require !== 'undefined';
  var VC = NODE ? require('../../layout/domain/view-cycle.js') : VIEW_CYCLE;
  // The round screen's geometry (layout_round.c's numbers).
  var RS = NODE ? require('../../layout/domain/round-screen.js') : window.RoundScreen;
  // A days graph's columns, which its band on a round screen ends with.
  var DG = NODE ? require('../../forecast-graphs/domain/days-graph.js') : window.DaysGraph;
  var FIT_PX = VC.FIT_PX, STACK_ORDERS = VC.STACK_ORDERS;
  var extFields = VC.extFields, sizeRows = VC.sizeRows, topShape = VC.topShape;
  var rowTier = VC.rowTier, rowSeat = VC.rowSeat, isStacked = VC.isStacked;
  var dailySummaryH = VC.dailySummaryH, dailyLook = VC.dailyLook, DAILY_PX = VC.DAILY_PX;
  var TIER_FULL = VC.TIER_FULL, TIER_COMPACT = VC.TIER_COMPACT;
  var TOP_EMPTY = VC.TOP_EMPTY, BODY_NONE = VC.BODY_NONE, BODY_FC = VC.BODY_FC;
  var STATUS_SRC_NONE = VC.STATUS_SRC_NONE;
  var ALIGN_CLOCK = VC.ALIGN_CLOCK, ALIGN_CENTER = VC.ALIGN_CENTER, ALIGN_BOTTOM = VC.ALIGN_BOTTOM;

  // The rest of layout.c's per-family numbers its placement uses, kept in lockstep with the C
  // engine by scripts/check-fit-lockstep.js (its R lines): the window's top pad
  // (LAYOUT_PAD_TOP), the floor the stack ends on (the screen's height less LAYOUT_PAD_BOTTOM),
  // the screen's height, the large Gothic the strip, the calendar and the COMPACT / NONE rows
  // draw in (STATUS_LARGE_FONT_H), the rows between the strip's ink and a calendar under it
  // (STATUS_STRIP_CAL_GAP), STATUS_TOP_STRIP_LIFT and the calendar's text lift
  // (CALENDAR_FONT_OFFSET, CALENDAR_TEXT_SHIFT_Y). The row seats' own numbers are view-cycle.js
  // SEAT_PX.
  var PLACE_PX = {
    padTop: [0, 2], floor: [168, 224], height: [168, 228], largeFont: [18, 24],
    stripCalGap: [0, 2], stripLift: 2, calLift: 5
  };

  // status_metrics.h's Gothic model, in C's integer arithmetic: where a line of `ch` rows seats
  // in a band, its cap's height and the blank rows above the cap.
  /** @param {number} a @param {number} b @returns {number} C's truncating a / b */
  function cdiv(a, b) { var q = a / b; return q < 0 ? Math.ceil(q) : Math.floor(q); }
  /** @param {number} ch @returns {number} status_glyph_below */
  function statusGlyphBelow(ch) { return cdiv(ch + 6, 4); }
  /** @param {number} ch @returns {number} status_descender_h */
  function statusDescender(ch) { return cdiv(ch + 3, 6); }
  /** @param {number} ch @returns {number} status_cap_h */
  function statusCapH(ch) { return cdiv(ch, 2) + 2; }
  /** @param {number} ch @returns {number} status_ink_top */
  function statusInkTop(ch) { return ch - statusCapH(ch); }

  /**
   * status_seat_y: the line's top in a band, its cap centred on the band's middle unless its
   * descenders would leave the band.
   * @param {number} bandH the band's height
   * @param {number} ch the line's content height (its Gothic size)
   * @returns {number} rows below the band's top
   */
  function statusSeatY(bandH, ch) {
    var y = cdiv(bandH, 2) - ch + statusGlyphBelow(ch);
    var fit = bandH - ch - statusDescender(ch);
    return y < fit ? y : fit;
  }

  /**
   * calendar_metrics.h calendar_text_top: a date's line top in its cell (emery: the line centred
   * in the cell, then lifted; the 144 px watches: lifted out of the cell's top; a round screen:
   * the digits' rows centred in the cell).
   * @param {number} cellY @param {number} cellH @param {number} ch
   * @param {number} f family index (view-cycle.js familyOf)
   * @returns {number}
   */
  function calendarTextTop(cellY, cellH, ch, f) {
    if (f === VC.FAMILY_ROUND) { return cellY + cdiv(cellH - statusCapH(ch), 2) - statusInkTop(ch); }
    return f ? cellY + cdiv(cellH - ch, 2) - PLACE_PX.calLift : cellY - PLACE_PX.calLift;
  }

  /**
   * Where each band of a view lands on its screen: layout.c layout_compute_spec, for the settings
   * page's pictures of the watch. The seats of stackSeats' walk, placed from the strip's
   * reserve down: a top area leading under the strip on the strip's ink, a row on the band
   * row_seat gives it inside its slot (trimmed clear of a radar or graph above it), the band
   * that fills taking what the others leave, the clock's ink centred between its neighbours'
   * ink (clock_seat_y), and a stack that fills nothing moved by its Position
   * (stack_align_offset). A preset-shaped view walks its tier's legacy order, as the watch. On
   * the Pebble Time 2 Daily summary is a band of its own in its slot, seated as a calendar is.
   * @param {!Object} s view spec as the watch lays it out
   * @param {number} f family index (0 = 144 px, 1 = emery)
   * @param {{centreOff: number, inkH: number}} ink the time font's ClockInk (clock_ink.c)
   * @returns {{tier: number, fill: string, bands: !Array<{band: string, y: number, h: number}>}}
   *     the rows' tier, the band that fills ('G' the body, 'T' the top area, '' none), and each
   *     present band ('T' top, 'C' clock, 'A'/'B' status rows, 'G' body, 'D' Daily summary) top
   *     to bottom, with its rows on the screen
   */
  function stackLayout(s, f, ink) {
    var e = extFields(s), top = topShape(s, e), tier = rowTier(s, top.rows, f === 1 && Boolean(s.daily));
    var row = FIT_PX.row[f], timeH = FIT_PX.clock[f], strip = !s.stripOff;
    var contentY = PLACE_PX.padTop[f], floor = PLACE_PX.floor[f];
    var largeCh = PLACE_PX.largeFont[f], stripH = FIT_PX.statusLarge[f];
    // The rows' Gothic: the full tier's is the squeezed band less its clearances.
    var rowCh = tier === TIER_FULL ? FIT_PX.statusFull[f] - 2 * FIT_PX.gap[f] : largeCh;
    var bodyOn = s.body !== BODY_NONE;
    var bodyRows = bodyOn ? sizeRows(e.bodySize, 0, s.body === BODY_FC) : 0;
    var bodyFill = bodyOn && !bodyRows;
    var order = isStacked(s) ? (s.order || 0) : (s.tier === TIER_COMPACT ? 0 : 1);
    // Daily summary (the Pebble Time 2): a band of its own before its walk slot.
    var daily = f === 1 && Boolean(s.daily), join = daily ? VC.dailyJoin(s) : VC.DAILY_JOIN_NONE;
    var seq = VC.dailySeq((STACK_ORDERS[order] || STACK_ORDERS[0]) + 'G', daily ? s.daily : 0), list = [], j, b;
    var present = { T: s.top !== TOP_EMPTY && top.rows > 0, C: !s.clockOff,
                    A: s.statusUpper !== STATUS_SRC_NONE, B: s.statusLower !== STATUS_SRC_NONE, G: bodyOn,
                    D: daily };
    for (j = 0; j < seq.length; j++) { if (present[seq.charAt(j)]) { list.push(seq.charAt(j)); } }
    var isRow = { A: true, B: true }, prevOf = {}, nextOf = {}, seat = {};
    var gapPx = FIT_PX.gap[f];
    // Pass 1: each present band's seat.
    for (j = 0; j < list.length; j++) {
      b = list[j];
      var prev = j > 0 ? list[j - 1] : null, next = j + 1 < list.length ? list[j + 1] : null;
      prevOf[b] = prev;
      nextOf[b] = next;
      if (b === 'T') {
        var tH = top.fill ? 0 : top.rows * row;
        var freed = Boolean(isRow[next]) && list[j + 2] === 'C';
        var tGap = (next === 'C' || freed || (next === 'D' && join === VC.DAILY_JOIN_UNDER)) ? 0 : gapPx;
        seat[b] = { pitch: tH, bandH: tH, off: 0, gap: tGap };
      } else if (b === 'C') {
        var cOff = (!prev && strip) ? 1 : 0;   // the noCal seat
        seat[b] = { pitch: timeH + cOff, bandH: timeH, off: cOff, gap: 0 };
      } else if (b === 'G') {
        // Daily summary under a graph it does not join keeps a calendar's clearance.
        seat[b] = { pitch: bodyRows * row, bandH: bodyRows * row, off: 0,
                    gap: (next === 'D' && join !== VC.DAILY_JOIN_UNDER) ? gapPx : 0 };
      } else if (b === 'D') {
        // Its own height, and right under a forecast graph the rows between the two.
        var dH = dailySummaryH(dailyLook(s)) + (join === VC.DAILY_JOIN_UNDER ? DAILY_PX.graphGap : 0);
        seat[b] = { pitch: dH, bandH: dH, off: 0, gap: (next === 'C' || join === VC.DAILY_JOIN_OVER) ? 0 : gapPx };
      } else {
        seat[b] = rowSeat(prev, next, Boolean(isRow[prev]) && seat[prev].under, f, tier);
      }
    }
    // The strip's ink: its line's seat less the lift, and the rows it paints (descenders too).
    var stripSeat = statusSeatY(stripH, largeCh) - PLACE_PX.stripLift;
    var stripInkEnd = contentY + stripSeat + largeCh + statusDescender(largeCh);
    var calY = stripInkEnd + PLACE_PX.stripCalGap[f];   // strip_calendar_seat
    var start = floor - (strip ? FIT_PX.availStrip[f] : FIT_PX.availNoStrip[f]);
    // A row or the graph leading under the strip starts on the first row the strip does not paint.
    if (strip && list.length && (list[0] === 'G' || isRow[list[0]]) && start < stripInkEnd) { start = stripInkEnd; }
    if (top.fill && present.T) {
      var fixed = 0;
      for (j = 0; j < list.length; j++) {
        if (list[j] !== 'T') { fixed += seat[list[j]].pitch; }
        if (j + 1 < list.length) { fixed += seat[list[j]].gap; }
      }
      // Daily summary leading under the strip, on its ink, keeps the rows it slid.
      if (strip && list[0] === 'D' && calY > start) { fixed += calY - start; }
      seat.T.pitch = seat.T.bandH = Math.max(floor - start - fixed, 0);
    }
    // A filling body over Daily summary leaves it its rows and the clearance between.
    var fillTail = nextOf.G === 'D' ? seat.G.gap + seat.D.pitch : 0;
    // Pass 2: place, each slot after the clearance the one above owes, clamped to the floor.
    var rect = {}, topSlot = start, y = start, pending = 0, blockEnd = start;
    for (j = 0; j < list.length; j++) {
      b = list[j];
      var sb = seat[b];
      y = Math.min(y + pending, floor);
      var fills = b === 'G' && bodyFill;
      var pitch = Math.max(Math.min(fills ? floor - y - fillTail : sb.pitch, floor - y), 0);
      var ry = y + sb.off, rh = fills ? pitch : sb.bandH;
      if ((b === 'T' || b === 'D') && j === 0 && strip) {
        ry = calY;   // on the strip's ink
        if (b === 'T' && top.fill) { rh = y + pitch - ry; }   // a fill still ends on its slot
      }
      // A row between a radar/graph top and the clock never overlaps it: its blank top is trimmed.
      if (isRow[b] && prevOf[b] === 'T' && top.sized && ry < rect.T.y + rect.T.h) {
        rh -= rect.T.y + rect.T.h - ry;
        ry = rect.T.y + rect.T.h;
      }
      ry = Math.min(ry, floor);
      rh = Math.max(Math.min(rh, floor - ry), 0);
      rect[b] = { band: b, y: ry, h: rh };
      if (b === 'T') { topSlot = y; }
      y += pitch;
      pending = sb.gap;
      // A radar/graph top slid onto the strip's ink pays its clearance from where it ends; nothing
      // overlaps Daily summary, nor the graph top it joins right under it.
      if (b === 'T' && top.sized && sb.gap > 0 && ry + rh > y) {
        pending += ry + rh - y;
      } else if ((b === 'D' || (b === 'T' && top.sized && nextOf.T === 'D')) && ry + rh > y) {
        pending += ry + rh - y;
      }
      blockEnd = Math.max(blockEnd, ry + rh, y);
    }
    // The clock's ink centred between its neighbours' ink (clock_seat_y); a top area counts as
    // a calendar of its rows in the calendar's seat, Daily summary as its ink, its pad in.
    if (present.C) {
      var above = prevOf.C, below = nextOf.C;
      var calTop = (!prevOf.T && strip) ? calY : topSlot;
      var calEnd = top.fill ? topSlot + seat.T.pitch : calTop + (seat.T ? seat.T.bandH : 0);
      var aboveInk = !above ? (strip ? contentY + stripSeat + largeCh - 1 : contentY - 1)
        : above === 'D' ? rect.D.y + rect.D.h - DAILY_PX.pad - 1
        : above === 'T' ? calendarTextTop(calEnd - row, row, largeCh, f) + largeCh - 1
        : rect[above].y + statusSeatY(rect[above].h, rowCh) + statusInkTop(rowCh) + statusCapH(rowCh) - 1;
      var belowInk = !below ? blockEnd
        : below === 'G' ? rect.G.y
        : below === 'D' ? rect.D.y + DAILY_PX.pad
        : below === 'T' ? calendarTextTop(calTop, row, largeCh, f) + statusInkTop(largeCh)
        : rect[below].y + statusSeatY(rect[below].h, rowCh) + statusInkTop(rowCh);
      var inkInBand = cdiv(rect.C.h, 2) + ink.centreOff - cdiv(ink.inkH, 2);
      rect.C.y = cdiv(aboveInk + belowInk - ink.inkH + 1, 2) - inkInBand;
    }
    // Position: only a stack nothing fills moves (the strip is pinned).
    var off = 0, fill = bodyFill ? 'G' : (top.fill && present.T) ? 'T' : '';
    if (!fill) {
      var slack = Math.max(floor - blockEnd, 0), align = s.align || ALIGN_CLOCK;
      if (align === ALIGN_BOTTOM) {
        off = slack;
      } else if (align === ALIGN_CENTER || (align === ALIGN_CLOCK && !present.C)) {
        off = cdiv(slack, 2);
      } else if (align === ALIGN_CLOCK) {
        var target = cdiv(PLACE_PX.height[f], 2) - cdiv(timeH, 2) - ink.centreOff;
        off = Math.min(Math.max(target - rect.C.y, 0), slack);
      }
    }
    return { tier: tier, fill: fill, bands: list.map(function (k) {
      return { band: k, y: rect[k].y + off, h: rect[k].h };
    }) };
  }

  /**
   * The columns a round screen leaves a band, its frame's left edge and width (layout_round.c
   * frame_of): a calendar's seven whole columns, a graph's from its highest curve row to its zero
   * row, a row of text's on its inked rows.
   * @param {!Object} r a placed band (view-cycle.js roundStack's, with its `y`)
   * @returns {{x: number, w: number}}
   */
  function roundFrame(r) {
    var D = RS.D, end = r.y + r.h - 1, x;
    if (r.kind === 'cal') {
      var col = Math.min(cdiv(D - 2 * RS.insetBox(r.y, end), 7), RS.CAL.colMax);
      return { x: cdiv(D - 7 * col, 2), w: 7 * col };
    }
    if (r.kind === 'radar') { x = RS.insetBox(r.y, end) + 1; }
    else if (r.kind === 'plot') { x = RS.insetBox(r.y + r.over, end - RS.PLOT_FOOT) + 1; }
    else { x = RS.insetBox(r.y + r.over - 1, end - r.under + 1) + 1; }
    if (r.kind === 'radar' || r.kind === 'plot') { x = Math.max(x, RS.GRAPH.x); }
    return { x: x, w: D - 2 * x };
  }

  // The first row of the Watch bar's line on a round screen (its band's seat, lifted as anywhere).
  var ROUND_STRIP_LINE = RS.STRIP.y + statusSeatY(RS.STRIP.h, RS.STRIP.font) - PLACE_PX.stripLift;

  /**
   * The Watch bar's box on a round screen: the columns the circle leaves its line's capitals
   * (layout_round.c), the same on every view.
   * @returns {{x: number, y: number, w: number, h: number}}
   */
  function roundStrip() {
    var x = RS.inset(ROUND_STRIP_LINE + statusInkTop(RS.STRIP.font) - 1) + 1;
    return { x: x, y: RS.STRIP.y, w: RS.D - 2 * x, h: RS.STRIP.h };
  }

  /**
   * The columns of a band the circle leaves ink on its rows from `from` on (layer_round.h
   * layer_round_span): a graph's hour labels and weekdays, which stand nearer the screen's edge than
   * the rows its frame was cut to the circle on.
   * @param {{x: number, y: number, w: number, h: number}} box the band
   * @param {number} from the first of the rows, from the band's top
   * @returns {{left: number, right: number}} the first and the last column, from the band's left
   */
  function roundSpan(box, from) {
    var inset = RS.insetBox(box.y + from, box.y + box.h - 1);
    return { left: Math.max(inset - box.x, 0), right: Math.min(RS.D - 1 - inset - box.x, box.w - 1) };
  }

  /**
   * The band a view draws its forecast graph in.
   * @param {!Object} s view spec
   * @returns {string} 'G' the body, 'T' the top area, '' for none
   */
  function forecastBand(s) {
    return s.body === VC.BODY_FC ? 'G' : s.top === VC.TOP_GRAPH && s.topKind !== VC.TOP_KIND_HEALTH ? 'T' : '';
  }

  /**
   * The columns a screen's forecast graph has on a round watch, where they move with its rows: what
   * the hours of its long span are counted on (weather/domain/forecast-span-hours.js THE PLOT).
   * @param {Object} S Settings.
   * @param {?Object} env Platform env.
   * @param {number} i The screen's place.
   * @returns {number} px; 0 on every other watch, and for a screen without a forecast graph
   */
  function graphWidth(S, env, i) {
    var s = env && env.round ? VC.screensCycle(S, env)[i] : null, band = s ? forecastBand(s) : '';
    // The clock's ink moves the clock alone.
    return !band ? 0 : roundLayout(s, { centreOff: 0, inkH: 0 }).bands.reduce(function (w, b) {
      return b.band === band ? b.w : w;
    }, 0);
  }

  /**
   * Where each band of a view lands on a round screen: layout_round.c stack_round, for the settings
   * page's pictures of the watch. The bands stand one under the other from the rows the circle and
   * the Watch bar leave (roundStack), the filling graph taking the rest; the clock's digits stand
   * halfway between their neighbours' ink; a stack nothing fills is moved by its Position; and each
   * band takes the columns the circle leaves on its own rows (roundFrame), a days graph's no more
   * than its days fill.
   * @param {!Object} s view spec as the watch lays it out, compiled for a round one (`round`), with
   *   the days its forecast graph draws in `graphDays` (absent: an hourly graph)
   * @param {{centreOff: number, inkH: number}} ink the time font's ClockInk (clock_ink.c)
   * @returns {{tier: number, fill: string, strip: {x: number, y: number, w: number, h: number},
   *     bands: !Array<{band: string, x: number, y: number, w: number, h: number}>}} the rows' tier,
   *     the band that fills, the Watch bar's box (`h` 0 without it), and each present band top to
   *     bottom
   */
  function roundLayout(s, ink) {
    var st = VC.roundStack(s), bands = st.bands, floor = st.floor, D = RS.D, strip = !s.stripOff;
    var clockAt = -1, y = st.start, last = bands[bands.length - 1], clockY = 0, off = 0;
    bands.forEach(function (r, i) {
      if (r.band === st.fill) { r.h = Math.max(floor - st.start - st.used, 0); }
      y = Math.min(y, floor);   // a stack too tall for the screen loses its last rows
      r.h = Math.min(r.h, floor - y);
      r.y = y;
      y += r.h + r.gap;
      if (r.kind === 'clock') { clockAt = i; }
    });
    var end = last ? last.y + last.h : st.start;
    var inkTop = cdiv(RS.CLOCK_H, 2) + ink.centreOff - cdiv(ink.inkH, 2);
    if (clockAt >= 0) {
      var over = bands[clockAt - 1], under = bands[clockAt + 1];
      if ((over || strip) && under) {
        var above = !over ? ROUND_STRIP_LINE + RS.STRIP.font - 1
          : over.y + over.h - 1 - (over.kind === 'cal' ? RS.CAL.inkUnder : over.under);
        var below = under.y + (under.kind === 'cal' ? RS.CAL.inkOver
          : under.kind === 'radar' || under.kind === 'plot' ? 0 : under.over);
        clockY = cdiv(above + below - ink.inkH + 1, 2) - inkTop;   // clock_seat_y
      } else {
        clockY = bands[clockAt].y - ink.centreOff;
      }
    }
    if (!st.fill) {
      var slack = Math.max(floor - end, 0), align = s.align || ALIGN_CLOCK;
      off = align === ALIGN_BOTTOM ? slack
        : align === ALIGN_CENTER || (align === ALIGN_CLOCK && clockAt < 0) ? cdiv(slack, 2)
        : align === ALIGN_CLOCK
          ? Math.min(Math.max(cdiv(D, 2) - cdiv(RS.CLOCK_H, 2) - ink.centreOff - clockY, 0), slack) : 0;
    }
    var out = bands.map(function (r, i) {
      r.y = (i === clockAt ? clockY : r.y) + off;
      if (i !== clockAt) {
        var fr = roundFrame(r);
        return { band: r.band, x: fr.x, y: r.y, w: fr.w, h: r.h };
      }
      // The clock's is as wide as the screen is beside its AM/PM label (clock_frame).
      var top = r.y + inkTop, foot = top + ink.inkH - 1, cap = statusCapH(18) - 1;
      var x = 1 + (RS.labelLow(top, ink.inkH) ? RS.insetBox(foot - cap, foot) : RS.insetBox(top, top + cap));
      return { band: r.band, x: x, y: r.y, w: D - 2 * x, h: RS.CLOCK_H };
    });
    // Daily summary right over the forecast graph it joins shares its columns, the narrower of the
    // two; a days graph's band ends with its last day, in the middle of its columns.
    var over = VC.dailyJoin(s) === VC.DAILY_JOIN_OVER;
    var forecast = forecastBand(s);
    out.forEach(function (g, i) {
      if (g.band !== forecast) { return; }
      var d = over && i > 0 && out[i - 1].h ? out[i - 1] : null, x = d ? Math.max(d.x, g.x) : g.x;
      if (s.graphDays) {
        var w = s.graphDays * DG.dayW(DG.pitch(s.graphDays, D - 2 * x));
        if (w < D - 2 * x) { x = cdiv(D - w, 2); }
      }
      [g].concat(d || []).forEach(function (b) {
        b.x = x;
        b.w = D - 2 * x;
      });
    });
    var bar = roundStrip();
    if (!strip) { bar.h = 0; }
    return { tier: st.tier, fill: st.fill, bands: out, strip: bar };
  }

  var api = { PLACE_PX: PLACE_PX, stackLayout: stackLayout, roundLayout: roundLayout, roundStrip: roundStrip,
    roundSpan: roundSpan, graphWidth: graphWidth, calendarTextTop: calendarTextTop, statusSeatY: statusSeatY,
    statusGlyphBelow: statusGlyphBelow };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  if (typeof window !== 'undefined') { window.WatchLayout = api; }
})();
