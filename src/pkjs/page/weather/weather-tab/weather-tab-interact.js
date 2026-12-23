// src/pkjs/page/weather/weather-tab/weather-tab-interact.js — the Weather tab's pointer
// mechanics: the drag-pans-the-day-window gesture (with day snapping and
// rubber-banding), the tap-to-scrub handoff, and pull-to-refresh with its
// indicator pill. Owns the document listeners, the touch ones only while the
// tab is on screen (listen); everything tab-stateful
// (the prepared view, the viewed day, the crosshair, the refetch) is
// reached through the small api object weather-tab.js wires in — this
// module keeps no weather state of its own. ES5, WebView.
(function () {
    'use strict';

    // Tells a focus a redraw puts back from one the keyboard brings (focusDay).
    var focus = (typeof require !== 'undefined')
        ? require('../../../config-ui/lib/focus.js') : window.PConf.focus;

    // wired by weather-tab.js: view/day/commitDay/scrub/panTips/canPull/refresh
    var api = null;
    var wired = false;

    // The day change TRAVELS: a released pan glides onto its day rather than
    // cutting to it, so the eye can follow the timeline across instead of
    // having to re-find its place on the other side.
    //
    // It travels in one of two ways, and telling them apart is the whole
    // point of this block.
    //
    // CARRY — the pan keeps going the way the finger was already going. The
    // motion has a speed to match, so it must START at that speed and slow
    // down from there. A fixed duration cannot: an ease-out's opening speed
    // is (its initial slope) x (the distance left) / (the duration), which
    // knows nothing about the finger. Measured on the page before this: a
    // drag moving 4.0 px a frame released into a settle whose first frame
    // moved 18.6 px — the content lurching to 4.7x the speed of the hand
    // that let it go, then decelerating. So here the DURATION is derived
    // from the release speed and the distance instead (settleMsFor), and
    // the curve is a hard ease-out: most of the ground early, the last few
    // pixels settling, which reads as coming to rest rather than stopping.
    //
    // REST — a spring-back to the day already shown, a day tapped on the
    // tile row, or a release too slow to carry anything. There is no speed
    // to continue: a spring-back has to travel the OPPOSITE way to the
    // finger, so "start fast" is not continuity, it is the lurch. These
    // start from a standstill on a gentle symmetric curve.
    //
    // CARRY_MIN_V is the line between them. Under it a release is a hand
    // coming to a stop, and a settle that bolts away from a stopped finger
    // is the thing being complained about.
    // The carry curve is not one curve but a FAMILY, because a duration
    // alone cannot carry the velocity. Timing the settle off the release
    // only matches the finger while the duration is free; past
    // CARRY_MAX_MS the clamp binds and the opening speed is pinned at
    // slope x distance / 700 whatever the hand was doing. That is most of
    // the band, because the distance is a whole day: measured on a 386-px
    // viewport, a release at 0.2 px/ms with 326 px to run opened 14.5x the
    // finger's speed — three times the lurch this machinery was built to
    // remove, and worst just over CARRY_MIN_V, so the marginally FASTER
    // hand got the bigger bolt.
    //
    // So the duration stays as it was and the CURVE takes the strain:
    // cubic-bezier(x1, 1, x2, 1) opens at 1/x1 and, checked across the
    // range, peaks at t = 0 and reaches exactly 1 — it only ever slows
    // down and it always lands on the day, whatever x1. Solving 1/x1 for
    // the slope the release actually
    // needs makes the settle open at the finger's own speed wherever the
    // clamp binds, and where it does not bind the answer is CARRY_SLOPE
    // again, i.e. the curve below, unchanged.
    var EASE_CARRY = 'cubic-bezier(0.16, 1, 0.3, 1)';
    var CARRY_SLOPE = 6.14;            // its speed at t=0, x the average
    var CARRY_MIN_MS = 160;
    var CARRY_MAX_MS = 700;
    var CARRY_MIN_V = 0.2;             // px/ms — 200 px a second
    // The family's second control point, interpolated between the two
    // curves named here so the endpoints ARE those curves.
    var EASE_X2_LO = 0.3;              // x2 when the slope is CARRY_SLOPE
    var EASE_X2_HI = 0.88;             // x2 when it is REST_SLOPE

    // The from-rest curve is a different shape for a different job. It is
    // the gentlest ease-out that still only ever SLOWS DOWN: every curve
    // here was checked for that, and the symmetric ease-in-out this started
    // as failed it — from a standstill it accelerates through the middle,
    // which is a ramp-up wherever the eye is. Its duration comes from the
    // distance too, so that whatever it has to cover, it opens at about
    // REST_V and decelerates from there instead of bolting.
    var EASE_REST = 'cubic-bezier(0.61, 1, 0.88, 1)';
    var REST_SLOPE = 1.62;
    var REST_V = 0.32;                 // px/ms the rest curve opens at
    var REST_MIN_MS = 200;
    var REST_MAX_MS = 700;

    // The stylesheet's baked-in default, for the tile colours when nothing
    // has been armed (a class change outside any drag).
    var SETTLE_MS = 380;
    var SETTLE_CSS = (SETTLE_MS / 1000) + 's ' + EASE_REST;

    // The settle currently ARMED — every element that moves with the day
    // reads it from here (the panels, the tile row, the value tips riding
    // OUTSIDE the panned element, the tiles' inks) so that the CSS which
    // performs the motion and the JS timers that wait for it cannot drift
    // apart. armSettle writes it once per release, before anything moves.
    var settle = { ms: SETTLE_MS, css: SETTLE_CSS };

    /** @returns {string} The armed settle as a CSS transition tail. */
    function settleCss() { return settle.css; }

    /** @returns {number} The armed settle's duration in ms. */
    function settleMs() { return settle.ms; }

    /**
     * Clamp a duration into a range.
     * @param {number} ms Raw duration.
     * @param {number} lo Floor.
     * @param {number} hi Ceiling.
     * @returns {number} Whole ms inside [lo, hi].
     */
    /**
     * The carry curve that opens at a given slope: cubic-bezier(x1, 1, x2,
     * 1) with x1 = 1/slope, x2 interpolated so the two ends are exactly the
     * curves named above. Slopes outside [REST_SLOPE, CARRY_SLOPE] are
     * clamped. Not for monotonicity — this family holds that at any slope
     * — but because CARRY_SLOPE is already the stiffest curve that reads
     * as settling rather than snapping: it puts 64 % of the distance away
     * in the first 15 % of the clock, and spends the last two thirds of
     * the clock on the last tenth of the ground. Asking for stiffer buys
     * 13 more points of that first figure and only lengthens the crawl,
     * and it is asked for only by a hard flick with under ~60 px left to
     * run, where the whole settle is 160 ms and invisible either way.
     * Below REST_SLOPE there is nothing gentler that still only
     * decelerates. The
     * low clamp is where a settle cannot match a slow hand: it lands on the
     * rest curve's own slope, which is what the other branch would have
     * given anyway, so the two meet at CARRY_MIN_V instead of stepping.
     * @param {number} slope Wanted speed at t=0, as a multiple of the mean.
     * @returns {string} A CSS cubic-bezier(), monotone and decelerating.
     */
    function carryEase(slope) {
        var k = slope;
        // Written the NaN-safe way out of habit rather than need: the
        // caller's own branch takes a zero-distance or zero-speed release
        // to the rest curve, so nothing unrepresentable reaches here.
        if (!(k > REST_SLOPE)) { k = REST_SLOPE; }
        if (k > CARRY_SLOPE) { k = CARRY_SLOPE; }
        var lo = 1 / CARRY_SLOPE;
        var hi = 1 / REST_SLOPE;
        var x1 = 1 / k;
        var x2 = EASE_X2_LO + (EASE_X2_HI - EASE_X2_LO) * (x1 - lo) / (hi - lo);
        return 'cubic-bezier(' + x1.toFixed(3) + ', 1, ' + x2.toFixed(3) + ', 1)';
    }

    function boundMs(ms, lo, hi) {
        if (!(ms > lo)) { return lo; }
        if (ms > hi) { return hi; }
        return Math.round(ms);
    }

    /**
     * How long a settle must last for its opening speed to be `v`: the
     * curve covers `dist` at an initial (slope x dist / ms), so the
     * duration is what sets that opening speed, and it is the only thing
     * that can.
     * @param {number} dist Distance still to travel, px.
     * @param {number} v Wanted opening speed, px/ms (sign ignored).
     * @param {number} slope The curve's speed at t=0, x its average.
     * @returns {number} Raw duration in ms.
     */
    function msFor(dist, v, slope) {
        var d = Math.abs(dist);
        var sp = Math.abs(v);
        if (!(d > 0) || !(sp > 0)) { return 0; }
        return slope * d / sp;
    }

    /**
     * Choose the settle the next animated move will run on, and arm it.
     *
     * `travel` and `v` are both measured along the CONTENT's direction of
     * travel in px: the same sign means the release keeps going the way it
     * was already going, which is the only case with a speed worth
     * matching. Anything else — a spring-back, a tapped tile, a hand that
     * had already stopped — starts from rest.
     * @param {number} travel Distance the content still has to cover, px.
     * @param {number} v The content's speed at release, px/ms.
     * @returns {{ms: number, css: string}} The armed settle.
     */
    function armSettle(travel, v) {
        var ms;
        if (Math.abs(v) >= CARRY_MIN_V && travel * v > 0) {
            ms = boundMs(msFor(travel, v, CARRY_SLOPE), CARRY_MIN_MS, CARRY_MAX_MS);
            // The slope this settle needs to leave at the speed the finger
            // arrived with, over the duration it actually got.
            settle = { ms: ms, css: (ms / 1000) + 's '
                + carryEase(Math.abs(v) * ms / Math.abs(travel)) };
        } else {
            ms = boundMs(msFor(travel, REST_V, REST_SLOPE), REST_MIN_MS, REST_MAX_MS);
            settle = { ms: ms, css: (ms / 1000) + 's ' + EASE_REST };
        }
        return settle;
    }

    /**
     * A chart viewport's width: the page's own scale, one day per screen.
     * Measured only for day changes that arrive with no gesture behind them
     * (a tapped tile, an arrow key), which are rare enough to afford the
     * layout read — and which otherwise have no distance to time by.
     * @returns {number} Pixels per day, or 0 when nothing is rendered.
     */
    function pageScale() {
        if (typeof document === 'undefined' || !document.querySelector) { return 0; }
        var el = document.querySelector('.wx-pan');
        var vp = el && el.parentNode;
        return (vp && vp.clientWidth) || 0;
    }

    /**
     * Arm the settle for a day change nobody dragged. It has a distance but
     * no speed, so it is always a from-rest one — timed by how far the page
     * has to go, because jumping four days and nudging one are not the same
     * journey.
     * @param {number} fromDay Day now shown.
     * @param {number} toDay Day being moved to.
     * @returns {{ms: number, css: string}} The armed settle.
     */
    function armJump(fromDay, toDay) {
        return armSettle((toDay - fromDay) * pageScale(), 0);
    }

    // The day tiles' own edge margin (weather-tab-css.js gives the first and
    // last tile 8px), needed here because the row's resting end is measured,
    // not scrolled: without it the last day parks 8px too far left.
    // test/page/weather/weather-tab/weather-tab.test.js pins the two together.
    var EDGE_PAD = 8;

    // How long after a released pan a click is still that pan's tail. A
    // drag that STARTED on a day tile ends over one, and the engine would
    // dispatch its tap and jump to whatever day the finger happened to lift
    // over, fighting the snap.
    var TAP_SUPPRESS_MS = 400;

    var panEndedAt = 0;

    /**
     * The nearest ancestor (self included) carrying an attribute.
     * @param {?Node} node Event target.
     * @param {string} attr Attribute name.
     * @returns {?Element} The carrier, or null.
     */
    function findAttr(node, attr) {
        while (node && node.getAttribute) {
            if (node.getAttribute(attr)) { return node; }
            node = node.parentNode;
        }
        return null;
    }

    /**
     * The pan transform (percent of the wide inner element) for a day.
     * @param {number} day Day index.
     * @param {number} days Timeline day count.
     * @returns {number} translateX percentage (negative).
     */
    function panPct(day, days) {
        return -(day * 100 / days);
    }

    /**
     * Write one element's pan transform, eased or tracking the finger.
     * @param {Element} el Element to move.
     * @param {string} val transform value.
     * @param {boolean} animated Whether to ease (the day snap).
     * @returns {void}
     */
    function moveEl(el, val, animated) {
        var st = el.style;
        st.webkitTransition = animated ? '-webkit-transform ' + settle.css : 'none';
        st.transition = animated ? 'transform ' + settle.css : 'none';
        st.webkitTransform = val;
        st.transform = val;
    }

    /**
     * Apply the shared pan transform to EVERY panel's inner element — the
     * whole tab below the day selector moves as one.
     * @param {number} pct translateX percentage.
     * @param {boolean} animated Whether to ease (the day snap).
     * @returns {void}
     */
    function setPan(pct, animated) {
        if (typeof document === 'undefined' || !document.querySelectorAll) { return; }
        var els = document.querySelectorAll('.wx-pan');
        var val = 'translateX(' + pct + '%)';
        for (var i = 0; i < els.length; i += 1) { moveEl(els[i], val, animated); }
    }

    /**
     * The tile row's travel: how far it may move before its LAST SELECTABLE
     * tile sits flush against the viewport's right edge, and which day that
     * is. Tiles past the timeline's end (a provider can report more daily
     * rows than there are hours for) are drawn but never landed on, so they
     * stay outside the travel.
     *
     * Measured every time rather than cached: tile width is a percentage of
     * the page, so it changes with the window, and a render replaces the
     * row wholesale.
     * @param {number} days Selectable day count.
     * @returns {?{row: Element, max: number, top: number, pitch: number}} Row,
     *   travel, and the tile-to-tile pitch (0 when there is only one tile).
     */
    function stripRest(days) {
        if (typeof document === 'undefined' || !document.querySelector) { return null; }
        var row = document.querySelector('.wx-days');
        var vp = row && row.parentNode;
        if (!vp) { return null; }
        var tiles = row.children || [];
        var w = vp.clientWidth || 0;
        if (!tiles.length || !w) { return null; }
        var top = tiles.length - 1;
        if (days - 1 < top) { top = days - 1; }
        if (top < 0) { return null; }
        var last = tiles[top];
        // The row is not a scroll container, so there is no scrollWidth to
        // trust: its extent is that tile's right edge plus its own trailing
        // margin.
        var max = last.offsetLeft + last.offsetWidth + EDGE_PAD - w;
        if (max < 0) { max = 0; }
        // Tile to tile, gap included — the row's own unit of one day.
        var pitch = tiles.length > 1 ? tiles[1].offsetLeft - tiles[0].offsetLeft : 0;
        if (!(pitch > 0)) { pitch = 0; }
        return { row: row, max: max, top: top, pitch: pitch };
    }

    /**
     * Move the day tiles to a (possibly fractional) day: a LINEAR ramp from
     * the row's start to its end, one equal step per day.
     *
     * Every day change therefore moves the tiles, which is the whole point —
     * they are part of the pan, not a strip that catches up afterwards.
     * Centering the selected tile instead would clamp to a standstill at
     * both ends (with five days the first two and last two centre out of
     * range), so the commonest swipe of all, today to tomorrow, would move
     * nothing. The ramp keeps every selectable tile fully in view anyway,
     * and both ends of the row stop flush instead of pulling in blank space.
     * @param {number} f Day, fractional mid-drag.
     * @param {number} days Selectable day count (past the ends the panels
     *   rubber-band; the tiles simply stop).
     * @param {boolean} animated Whether to ease (the day snap).
     * @returns {void}
     */
    function setDayStrip(f, days, animated) {
        var g = stripRest(days);
        if (!g) { return; }
        var at = f < 0 ? 0 : (f > g.top ? g.top : f);
        var off = g.top > 0 ? g.max * at / g.top : 0;
        moveEl(g.row, 'translateX(' + (-off).toFixed(1) + 'px)', animated);
    }

    // A touch device follows every touchend the page did not preventDefault
    // with the COMPAT MOUSE SEQUENCE — mousedown, mouseup, click at the same
    // coordinates, a few milliseconds later — so that pages written for a
    // mouse still work under a finger. A pan preventDefaults its touchmove
    // and is therefore spared; a TAP has no move to call it on, so it is
    // always followed by the twins.
    //
    // Both the touch and the mouse handlers below are document-level and
    // both run the same beginGesture/endGesture pair, so one finger tap ran
    // the whole gesture TWICE. That was invisible while a scrub was
    // idempotent — the second one re-selected the hour the first had just
    // selected — and became total the moment a tap became a TOGGLE: the
    // touch pair put the crosshair up and the mouse pair, finding that hour
    // already selected, put it straight back down. Every tap on a phone was
    // a no-op, and the only chip left standing was the one parked on NOW.
    //
    // So a mouse press is honoured only once the last touch ENDED long
    // enough ago that it cannot be that tap's tail. Twins follow the end of
    // a touch, which is why only the two handlers that end one stamp the
    // clock. A device that has never been touched leaves it at 0, which
    // ages every mouse event by the whole epoch and lets it straight
    // through — the desktop preview and every Node test are untouched.
    var lastTouchAt = 0;
    var MOUSE_AFTER_TOUCH_MS = 700;

    /**
     * Whether a mouse event arriving now is a touch's synthesized twin.
     * @returns {boolean} True while mouse events must be ignored.
     */
    function synthMouse() {
        // Fail open on a backwards clock, like tapSuppressed below: a twin
        // arrives within milliseconds of its touch, so a NEGATIVE age is
        // never one. Suppressing on it would cost a machine with both a
        // mouse and a touchscreen its mouse until the clock caught up, to
        // save a single tap in the millisecond window where a phone could
        // re-sync its time between a finger lifting and the twin landing.
        var age = Date.now() - lastTouchAt;
        return age >= 0 && age < MOUSE_AFTER_TOUCH_MS;
    }

    /**
     * Whether a click arriving now is the tail of a pan just released.
     * @returns {boolean} True while such a click must be ignored.
     */
    function tapSuppressed() {
        // A negative age means the clock moved BACKWARDS since the pan (a
        // phone re-syncing its time, say). Fail open — a swallowed tap that
        // never unswallows would leave the tiles dead.
        var age = Date.now() - panEndedAt;
        return age >= 0 && age < TAP_SUPPRESS_MS;
    }

    /**
     * Keep the tile viewport's own scroll at zero.
     *
     * It clips with overflow:hidden, which stops the USER scrolling it but
     * not the ENGINE: bringing a focused element into view scrolls a hidden
     * box just the same (Chrome moves it 186px to reveal the last tile).
     * The row's position is a transform the viewed day owns, so a scroll
     * offset underneath it is a silent desync — every later transform would
     * be measured against a viewport that has moved.
     * @param {?Event} e Scroll event (capture phase — scroll does not bubble).
     * @returns {void}
     */
    function unscroll(e) {
        var el = e && e.target;
        if (!el || !el.className || typeof el.className !== 'string') { return; }
        if (el.className.indexOf('wx-daysvp') === -1) { return; }
        if (el.scrollLeft) { el.scrollLeft = 0; }
    }

    /**
     * A tile taking focus selects its day — which moves the row properly,
     * instead of the browser scrolling the box to reveal it.
     *
     * Pointer focus is ignored: pressing a tile focuses it before the click
     * (and before a drag that starts there has moved a pixel), so honouring
     * it would jump the day out from under the gesture. The click handler
     * owns that case, and the keyboard owns this one. So is the focus a
     * redraw puts back on the tile that had it: the day may have been
     * swiped on since.
     * @param {?Event} e Focus event.
     * @returns {void}
     */
    function focusDay(e) {
        if (gesture || tapSuppressed() || focus.restoring()) { return; }
        var vp = findAttr(e && e.target, 'data-wxvp');
        if (!vp || vp.getAttribute('data-wxvp') !== 'days') { return; }
        var arg = e.target.getAttribute && e.target.getAttribute('data-action-arg');
        if (arg === null || arg === undefined || arg === '') { return; }
        var d = parseInt(arg, 10);
        var view = api.view();
        if (!view || !(d >= 0) || d > view.days - 1) { return; }
        if (d !== api.day()) { armJump(api.day(), d); api.commitDay(d); }
    }

    // How far past the release a flicked TILE ROW is treated as still
    // carrying. It is the row's momentum expressed as time: the finger's
    // speed is projected this long and the row lands wherever that runs
    // out. Longer and every flick pins the last day; shorter and a flick is
    // just a drag that happened to be fast.
    var FLING_MS = 120;

    // Tile-widths of finger per day. The one dial for how quick the tile row
    // feels: 1 is drag-by-a-card, below 1 is quicker, above 1 slower. It
    // multiplies a MEASURED pitch, so it stays honest at any page width.
    //
    // If the complaint that comes back is only that a HARD THROW overshoots
    // — everything else landing right — this is the wrong dial for it. Clamp
    // the momentum term to a day instead (cap `-v * FLING_MS / scale` at ±1
    // in snapTargetDay): it touches nothing but the most extreme flick, and
    // it cannot spring back, since it only ever shortens the throw. Turning
    // both at once makes the next report impossible to attribute.
    var DRAG_PITCHES = 1;

    /**
     * Which day a released drag lands on.
     *
     * The two surfaces are not the same gesture and must not answer the
     * same way. A chart is a PAGE: one swipe turns one day, whichever way
     * it went, because the graphs are read a day at a time and a swipe that
     * skipped two would leave the reader looking for their place. The tile
     * row is a ROW: it scrolls, and a quick swipe across it carries on past
     * the next day the way a flicked list does — which is what puts all
     * five days within one gesture instead of four.
     * @param {number} baseDay Day when the drag started.
     * @param {number} dxPx Horizontal drag distance (px, right = positive).
     * @param {number} scale Pixels of finger per day on THIS surface.
     * @param {number} days Timeline day count.
     * @param {number} dtMs Drag duration.
     * @param {number} v Release speed in px/ms (right = positive).
     * @param {boolean} tiles True when the gesture began on the tile row.
     * @returns {number} Target day, clamped to the timeline.
     */
    function snapTargetDay(baseDay, dxPx, scale, days, dtMs, v, tiles) {
        var at = baseDay - dxPx / scale;
        // The whole day the page is ON. baseDay is where the gesture PICKED
        // the page up, and a gesture that starts mid-settle picks it up as a
        // fraction — 1.87 of the way to day 2 — so the branches below that
        // step a day from the base have to step from a whole one. Stepping
        // from the fraction carried it out to the returned day and then
        // into panDay, which four different consumers compare with === :
        // the tiles' .sel class went to nothing (every border vanished the
        // moment the settle ended and the inline ink was cleared), the
        // strip and the panels rested between days, and a tap picked the
        // wrong hour. The rounding branch never had the problem; these two
        // had it from the day the pan learned to be interrupted.
        var from = Math.round(baseDay);
        var target;
        if (tiles) {
            target = Math.round(at - (v || 0) * FLING_MS / scale);
            // A flick always moves at least one day. Rounding alone would
            // leave a short, fast swipe landing back on the day it started
            // from: a day now costs a whole tile-width of finger, so a
            // flick of a third of that rounds to nothing however hard it
            // was thrown. A swipe that fast and that far was an
            // instruction, whatever the arithmetic says.
            //
            // It is deliberately a FLICK floor, not a drag one: the dt
            // bound below is what keeps an unhurried short drag springing
            // back, which is the honest answer to "you did not drag far
            // enough". That dead zone is half a day of finger — it widened
            // with the scale, from 24 px to 57 px, and it is the first
            // place to look if the row starts feeling like it only ever
            // moves one day.
            if (target === from && dtMs < 300 && Math.abs(dxPx) > scale * 0.12) {
                target = from + (dxPx < 0 ? 1 : -1);
            }
        } else if (dtMs < 300 && Math.abs(dxPx) > scale * 0.12) {
            target = from + (dxPx < 0 ? 1 : -1);
        } else {
            target = Math.round(at);
        }
        if (target < 0) { target = 0; }
        if (target > days - 1) { target = days - 1; }
        return target;
    }

    // The trailing window the release speed is measured over. Short enough
    // that a drag which STALLED before the finger came up reads as stalled
    // — the speed that matters is the one the content had when it was let
    // go, not the average of the whole gesture.
    var VEL_MS = 90;

    /**
     * Remember one pointer sample, dropping the ones now out of the window.
     * @param {Object} g The live gesture.
     * @param {number} x Client x.
     * @param {number} t Sample time.
     * @returns {void}
     */
    function trackPoint(g, x, t) {
        g.pts.push({ x: x, t: t });
        while (g.pts.length > 2 && t - g.pts[0].t > VEL_MS) { g.pts.shift(); }
    }

    /**
     * The finger's speed as it left, over the trailing window.
     * @param {Object} g The live gesture.
     * @param {number} x Client x at release.
     * @param {number} t Release time.
     * @returns {number} px/ms, right positive; 0 when it cannot be measured.
     */
    function releaseV(g, x, t) {
        var first = g.pts.length ? g.pts[0] : null;
        if (!first) { return 0; }
        var dt = t - first.t;
        if (!(dt > 0)) { return 0; }
        return (x - first.x) / dt;
    }

    /**
     * Pixels of finger travel per day on the surface a gesture began on.
     *
     * A chart viewport IS a day, so a chart drag moves one day per screen.
     * The tile row is not: five tiles live in one screen, and its whole
     * travel is the few tiles that do not fit. Driving it at the chart's
     * scale meant a full-width sweep advanced one day and crept the row 48
     * px — the row read as stuck to the screen.
     *
     * So the row gets a scale of its own, and the one to take is its PITCH:
     * a day costs one tile-width of finger — drag by a card, advance a card,
     * which is what a peeking carousel does everywhere else.
     *
     * The row's TRAVEL is the wrong unit even though it looks like the right
     * one. Scaling by it makes the row track the finger exactly, which is
     * how a row ought to behave; but the travel is however little of the row
     * fails to fit, so it is not a property of a day at all. It was 48 px a
     * day here, and an unhurried half-screen drag therefore swallowed the
     * whole five-day timeline while every flick pinned the last day. Worse,
     * it is not even a constant: the provider decides how many tiles there
     * are, and (pitch × N − viewport) / (N − 1) runs 27 px a day at four
     * tiles, 49 at five, and at three the row fits, the travel is zero and
     * the fall-back below hands the gesture the page's 386. The same swipe
     * would mean three different things depending on how far ahead the
     * forecast happened to reach. The pitch is the same number at every N.
     *
     * The tiles are also the small part of what this swipe moves: it
     * re-pages five charts under them. At a pitch the row still follows at
     * 42 % of the finger — plainly moving with it, just not pinned to it —
     * and the fling divides by this same scale, so one number paces the drag
     * and the throw together.
     * @param {Object} g The live gesture.
     * @returns {number} Pixels per day, never zero.
     */
    function gestureScale(g) {
        if (g.tiles) {
            var r = stripRest(g.days);
            // Only a single-tile row has no pitch to measure — and it has no
            // day to change either. Everything else is paced by the row.
            if (r && r.top > 0 && r.pitch > 0) { return r.pitch * DRAG_PITCHES; }
        }
        return g.vw;
    }

    /**
     * Where the timeline actually IS, as a fractional day, read off the live
     * transform rather than taken from the committed day.
     *
     * The two agree at rest and only at rest. A settle moves the panels over
     * as much as CARRY_MAX_MS, and a finger that comes down inside that
     * window is looking at a page between two days. Starting the new drag
     * from the COMMITTED day made the first move frame — which writes
     * transition:'none', cancelling the curve — snap the whole tab from
     * wherever it had got to straight to the destination: on a 390px
     * viewport, a ~190px jolt in the frame the user expected to keep
     * gliding. Flicking day to day is how you cross five days, so it was
     * every other swipe.
     * @param {number} days Timeline day count.
     * @returns {?number} Fractional day, or null when it cannot be read.
     */
    function liveDay(days) {
        if (typeof document === 'undefined' || !document.querySelector) { return null; }
        var pan = document.querySelector('.wx-pan');
        var vp = pan && pan.parentNode;
        if (!pan || !vp || !pan.getBoundingClientRect || !vp.getBoundingClientRect) { return null; }
        var pr = pan.getBoundingClientRect();
        var vr = vp.getBoundingClientRect();
        if (!vr.width) { return null; }
        // .wx-pan is as many viewports wide as there are days, and it is
        // translated by whole viewports, so the gap between the two left
        // edges IS the day, to scale — mid-curve included, because a
        // transform in flight is what getBoundingClientRect reports.
        var f = (vr.left - pr.left) / vr.width;
        // A read that lands mid-reflow, or a transform nobody has written
        // yet, is worse than the committed day: take it only when it is
        // somewhere the timeline could actually be.
        if (!(f > -1) || !(f < days)) { return null; }
        return f;
    }

    // --- gestures: drag pans the day window, tap scrubs the crosshair --------

    var gesture = null;

    /**
     * Start tracking a pointer that landed on a chart viewport.
     * @param {number} x Client x.
     * @param {number} y Client y.
     * @param {?Node} target Event target.
     * @returns {void}
     */
    function beginGesture(x, y, target) {
        var vpEl = findAttr(target, 'data-wxvp');
        var view = api.view();
        if (!vpEl || !view || !vpEl.getBoundingClientRect) { return; }
        var w = vpEl.getBoundingClientRect().width;
        if (!w) { return; }
        var t = Date.now();
        // Where the page IS, not where the last release sent it: a finger
        // down mid-settle continues the glide instead of teleporting it.
        var live = liveDay(view.days);
        gesture = {
            x0: x, y0: y, t0: t, vw: w, mode: null,
            base: live === null ? api.day() : live, days: view.days, target: target,
            tiles: vpEl.getAttribute('data-wxvp') === 'days',
            pts: [{ x: x, t: t }]
        };
        // Measured once, at touch-down: the row's geometry cannot change
        // mid-gesture (a resize is handled when no gesture is live), and a
        // layout read per drag frame is a frame's worth of work for an
        // answer that never moves.
        gesture.scale = gestureScale(gesture);
    }

    /**
     * Track movement: decide pan vs vertical scroll once, then drag the
     * canvas live (with rubber-banding past the ends).
     * @param {number} x Client x.
     * @param {number} y Client y.
     * @param {?Event} e The move event (preventDefault while panning).
     * @returns {void}
     */
    function moveGesture(x, y, e) {
        if (!gesture) { return; }
        var dx = x - gesture.x0;
        var dy = y - gesture.y0;
        if (gesture.mode === null) {
            if (Math.abs(dx) < 7 && Math.abs(dy) < 7) { return; }
            gesture.mode = Math.abs(dx) > Math.abs(dy) ? 'pan' : 'scroll';
        }
        if (gesture.mode !== 'pan') { return; }
        if (e && e.preventDefault) { e.preventDefault(); }
        trackPoint(gesture, x, Date.now());
        var f = gesture.base - dx / gesture.scale;
        if (f < 0) { f = f * 0.35; }
        if (f > gesture.days - 1) { f = (gesture.days - 1) + (f - (gesture.days - 1)) * 0.35; }
        setPan(-(f * 100 / gesture.days), false);
        // The value tips live OUTSIDE the panned element, so they need
        // the drag position handed to them or they hang in place while
        // the values slide out from under them. Unanimated: a drag frame
        // tracks the finger exactly.
        api.panTips(f, false);
        // So does the day strip, which travels at its own scale and hands
        // its highlight over as the drag crosses the day.
        api.panStrip(f, false);
    }

    /**
     * Finish: snap a pan to its day, or treat an unmoved press as a
     * crosshair tap.
     * @param {number} x Client x at release.
     * @returns {void}
     */
    function endGesture(x) {
        if (!gesture) { return; }
        var g = gesture;
        gesture = null;
        if (g.mode === 'pan') {
            // A refetch can land mid-gesture and shrink/grow the timeline;
            // snap against the CURRENT day count, not the one at touch-down.
            var view = api.view();
            var days = view ? view.days : g.days;
            var t = Date.now();
            var dx = x - g.x0;
            var v = releaseV(g, x, t);
            var target = snapTargetDay(g.base, dx, g.scale, days, t - g.t0, v, g.tiles);
            // Arm the settle BEFORE anything moves: every element that eases
            // home reads the armed curve, and they all have to read the same
            // one. Both numbers are in the CONTENT's frame — it travels the
            // opposite way to the finger, so the speed is negated — which is
            // what lets armSettle ask the one question that matters: is this
            // release still going where it was going?
            var atRelease = g.base - dx / g.scale;
            armSettle((target - atRelease) * g.scale, -v);
            panEndedAt = t;
            api.commitDay(target);
            return;
        }
        if (g.mode === null) {
            var chart = findAttr(g.target, 'data-wxchart');
            if (chart) { api.scrub(chart, x); }
        }
    }

    /**
     * Abort (touchcancel): ease back to the resting day.
     * @returns {void}
     */
    function cancelGesture() {
        if (!gesture) { return; }
        var g = gesture;
        gesture = null;
        if (g.mode === 'pan') {
            panEndedAt = Date.now();
            // An abort has no direction worth continuing: the content goes
            // back where it came from, which is a start from rest — timed
            // by however far the drag had got before it was taken away.
            var lastX = g.pts.length ? g.pts[g.pts.length - 1].x : g.x0;
            var at = g.base - (lastX - g.x0) / g.scale;
            armSettle((api.day() - at) * g.scale, 0);
            setPan(panPct(api.day(), g.days), true);
            api.panTips(api.day(), true);
            api.panStrip(api.day(), true);
        }
    }

    // --- pull-to-refresh: a downward pull from the page top on the Weather
    // tab refetches manually (the only refresh path besides the Refresh
    // button beside the 5-day title and reopening the tab — no timers, to
    // spare keyed APIs).

    var PULL_TRIGGER_PX = 70;
    var pull = null;   // {x0, y0, engaged, armed}

    /**
     * The page's current scroll offset (whichever element scrolls).
     * @returns {number} Pixels scrolled from the top.
     */
    function pageScrollTop() {
        var sc = document.getElementById('scroll');
        var a = sc ? sc.scrollTop : 0;
        var de = document.documentElement;
        var b = (typeof window !== 'undefined' && window.pageYOffset)
            || (de && de.scrollTop) || (document.body && document.body.scrollTop) || 0;
        return a > b ? a : b;
    }

    /**
     * Show/update the pull indicator pill (created lazily). The pill rides
     * the drag: damped translateY and a fade tied to the pull distance,
     * both written every move — but the TEXT and class only when the armed
     * state actually flips. Rewriting them per touchmove re-laid the pill
     * out every frame, which is what made it stutter.
     * @param {boolean} armed Past the release threshold.
     * @param {number} dy Current downward pull distance (px).
     * @returns {void}
     */
    function showPullPill(armed, dy) {
        var el = document.getElementById('wx-ptr');
        if (!el) {
            el = document.createElement('div');
            el.id = 'wx-ptr';
            document.body.appendChild(el);
        }
        el.style.display = 'block';
        if (el.getAttribute('data-armed') !== String(armed)) {
            el.setAttribute('data-armed', String(armed));
            el.className = armed ? 'on' : '';
            el.textContent = armed ? 'Release to refresh' : 'Pull to refresh';
        }
        var travel = dy * 0.35;
        if (travel > 46) { travel = 46; }
        var fade = dy / 56;
        if (fade > 1) { fade = 1; }
        el.style.opacity = String(fade);
        var t = 'translateX(-50%) translateY(' + travel.toFixed(1) + 'px)';
        el.style.webkitTransform = t;
        el.style.transform = t;
    }

    /** @returns {void} Hide the pull indicator pill. */
    function hidePullPill() {
        var el = document.getElementById('wx-ptr');
        if (el) { el.style.display = 'none'; }
    }

    /**
     * Start tracking a possible pull: Weather tab rendered, no overlay or
     * sheet open, and the page at its top.
     * @param {number} x Client x.
     * @param {number} y Client y.
     * @returns {void}
     */
    function beginPull(x, y) {
        pull = null;
        if (!api.canPull() || !document.querySelector) { return; }
        if (!document.querySelector('.wx-days')) { return; }
        if (document.getElementById('wxloc')) { return; }
        var modal = document.getElementById('modal');
        if (modal && modal.open) { return; }
        if (pageScrollTop() > 0) { return; }
        pull = { x0: x, y0: y, engaged: false, armed: false };
    }

    /**
     * Track a pull in progress; engages on a clearly-vertical downward drag
     * and hands off to the chart pan when that gesture claims the pointer.
     * @param {number} x Client x.
     * @param {number} y Client y.
     * @param {?Event} e The move event (preventDefault while engaged).
     * @returns {void}
     */
    function movePull(x, y, e) {
        if (!pull) { return; }
        if (gesture && gesture.mode === 'pan') { pull = null; hidePullPill(); return; }
        var dy = y - pull.y0;
        var dx = x - pull.x0;
        if (!pull.engaged) {
            if (dy < -8) { pull = null; return; }
            if (dy < 14 || Math.abs(dx) > dy) { return; }
            pull.engaged = true;
        }
        if (dy < 0) { pull.engaged = false; pull.armed = false; hidePullPill(); return; }
        if (e && e.preventDefault) { e.preventDefault(); }
        pull.armed = dy >= PULL_TRIGGER_PX;
        showPullPill(pull.armed, dy);
    }

    /**
     * Release: past the threshold → refetch; either way, clean up.
     * @returns {void}
     */
    function endPull() {
        var p = pull;
        pull = null;
        hidePullPill();
        if (p && p.armed) { api.refresh(); }
    }

    // --- the touch listeners: on the document only while the tab is on screen --

    // The touchmove listener is non-passive, as the pan and the pull
    // preventDefault their moves: while it is on the document, the WebView
    // hands every touch on the page to the main thread and waits for it
    // before anything scrolls, wherever the finger is. Add a screen's rows on
    // the Watchface tab waited too (the owner, 11 Dec: "the scrolling inside
    // the layout columns still is slow"; ADR 0018). So the four touch
    // listeners go on the document as the tab comes on screen and come off
    // as it leaves (listen, from weather-tab.js); the mouse, scroll, focus
    // and resize listeners block no scroll and stay (wire).
    //
    // {passive:false}: modern webviews default document-level touchmove to
    // passive, which would ignore the pan's preventDefault; ancient ones read
    // the object as a truthy capture flag, which is also fine, and read it
    // the same way again as the listener comes off.
    var MOVE_OPTS = { passive: false, capture: true };
    var listening = false;

    /**
     * A finger down: a pan or a crosshair tap may start, and a pull.
     * @param {Object} e The touchstart.
     * @returns {void}
     */
    function onTouchStart(e) {
        var t = e.touches && e.touches[0];
        if (t && e.touches.length === 1) {
            beginGesture(t.clientX, t.clientY, e.target);
            beginPull(t.clientX, t.clientY);
        }
    }

    /**
     * A finger moving: the pan and the pull follow it.
     * @param {Object} e The touchmove (preventDefault while one of them claims it).
     * @returns {void}
     */
    function onTouchMove(e) {
        var t = e.touches && e.touches[0];
        if (t) {
            moveGesture(t.clientX, t.clientY, e);
            movePull(t.clientX, t.clientY, e);
        }
    }

    /**
     * A finger up: the last one ends the pan, the tap and the pull.
     * @param {Object} e The touchend.
     * @returns {void}
     */
    function onTouchEnd(e) {
        // A second finger lifting must not end the primary gesture at
        // its x — only the LAST finger ends the interaction.
        if (e.touches && e.touches.length) { return; }
        // Which is also the only lift the twins follow, so it is the
        // one that stamps.
        lastTouchAt = Date.now();
        var t = e.changedTouches && e.changedTouches[0];
        if (t) { endGesture(t.clientX); } else { cancelGesture(); }
        endPull();
    }

    /**
     * The touch taken away: the pan eases back, the pull ends without a refresh.
     * @returns {void}
     */
    function onTouchCancel() {
        lastTouchAt = Date.now();
        cancelGesture();
        pull = null;
        hidePullPill();
    }

    /**
     * Put the touch listeners on the document while the Weather tab is on
     * screen, and take them off while it is not, so a touch anywhere else on
     * the page scrolls without waiting for the main thread. Taken off, a pan
     * or a pull under way is dropped: the tab it moved is gone.
     * @param {boolean} on Whether the Weather tab is on screen.
     * @returns {void}
     */
    function listen(on) {
        var want = Boolean(on);
        if (want === listening || typeof document === 'undefined') { return; }
        if (want && document.addEventListener) {
            document.addEventListener('touchstart', onTouchStart, true);
            document.addEventListener('touchmove', onTouchMove, MOVE_OPTS);
            document.addEventListener('touchend', onTouchEnd, true);
            document.addEventListener('touchcancel', onTouchCancel, true);
            listening = true;
        } else if (!want && document.removeEventListener) {
            document.removeEventListener('touchstart', onTouchStart, true);
            document.removeEventListener('touchmove', onTouchMove, MOVE_OPTS);
            document.removeEventListener('touchend', onTouchEnd, true);
            document.removeEventListener('touchcancel', onTouchCancel, true);
            listening = false;
            gesture = null;
            pull = null;
            hidePullPill();
        }
    }

    /**
     * Wire the tab's state hooks and attach the document listeners that block
     * no scroll (once). The touch listeners come with the tab (listen).
     * @param {{view: function(): ?Object, day: function(): number,
     *          commitDay: function(number): void,
     *          scrub: function(Element, number): void,
     *          panTips: function(number, boolean): void,
     *          panStrip: function(number, boolean): void,
     *          canPull: function(): boolean,
     *          refresh: function(): void}} hooks Tab-state access.
     * @returns {void}
     */
    function wire(hooks) {
        api = hooks;
        if (wired || typeof document === 'undefined' || !document.addEventListener) { return; }
        wired = true;
        document.addEventListener('mousedown', function (e) {
            // Only the DOWN needs this guard, and only it may have it. It
            // is the twin that does the damage — it builds a whole phantom
            // gesture — and stopping it leaves the other two nothing to
            // act on: the mouseup below finds no gesture to end and no
            // pull to finish, and mousemove finds no gesture to drag.
            // Guarding those as well would be the real hazard on a machine
            // with both a mouse and a touchscreen, where a finger brushing
            // the screen mid-drag would strand a genuine mouse gesture
            // with no up to end it.
            if (synthMouse()) { return; }
            beginGesture(e.clientX, e.clientY, e.target);
            beginPull(e.clientX, e.clientY);
        }, true);
        document.addEventListener('mousemove', function (e) {
            // e.buttons is authoritative where it exists (0 = no button —
            // e.which stays 1 on plain moves in WebKit, so `buttons||which`
            // would treat every hover as a drag); which is the old-engine
            // fallback only when buttons is genuinely undefined.
            var down = e.buttons !== undefined ? e.buttons : e.which;
            if (down) {
                moveGesture(e.clientX, e.clientY, e);
                movePull(e.clientX, e.clientY, e);
            }
        }, true);
        document.addEventListener('mouseup', function (e) {
            endGesture(e.clientX);
            endPull();
        }, true);
        // Capture: scroll does not bubble, and the viewport element is
        // replaced on every render, so the listener cannot live on it.
        document.addEventListener('scroll', unscroll, true);
        document.addEventListener('focusin', focusDay, true);
        // A rotation reflows the tiles while the row's transform still holds
        // the old day's PIXELS, which leaves the viewed day hanging off the
        // edge (measured: the last tile 52px past a 320px viewport). The
        // panels pan in percent and need no such fix; this row is measured.
        if (typeof window !== 'undefined' && window.addEventListener) {
            window.addEventListener('resize', function () {
                if (!gesture) { api.panStrip(api.day(), false); }
            }, false);
        }
    }

    var apiOut = {
        panPct: panPct,
        setPan: setPan,
        setDayStrip: setDayStrip,
        tapSuppressed: tapSuppressed,
        snapTargetDay: snapTargetDay,
        EDGE_PAD: EDGE_PAD,
        SETTLE_CSS: SETTLE_CSS,
        MOUSE_AFTER_TOUCH_MS: MOUSE_AFTER_TOUCH_MS,
        SETTLE_MS: SETTLE_MS,
        settleCss: settleCss,
        settleMs: settleMs,
        armSettle: armSettle,
        armJump: armJump,
        CARRY_MIN_V: CARRY_MIN_V,
        CARRY_SLOPE: CARRY_SLOPE,
        REST_SLOPE: REST_SLOPE,
        CARRY_MAX_MS: CARRY_MAX_MS,
        REST_MIN_MS: REST_MIN_MS,
        REST_MAX_MS: REST_MAX_MS,
        wire: wire,
        listen: listen
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = apiOut;
    }
    if (typeof window !== 'undefined') {
        window.WeatherTabInteract = apiOut;
    }
})();
