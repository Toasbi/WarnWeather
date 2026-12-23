// src/pkjs/forecast-graphs/domain/days-graph.js — ES5. The days graph's columns (emery only;
// docs/adr/0014-the-days-graph-has-a-series-of-its-own.md, "What the watch draws"): the settings
// page's mirror of the watch's rules in src/c/appendix/forecast_days.h (its comment states them:
// THE COLUMNS, THE BARS, THE AXIS). Every function here is that header's function of the same name
// (forecast_days_<name>), in the same integer arithmetic, so the forecast preview draws a days
// graph's steps, bars, ticks and weekdays exactly where the watch does;
// scripts/check-forecast-days-lockstep.js holds the two together over
// test/c/forecast_days_dump.c's results, and test/forecast-graphs/domain/days-graph.test.js pins
// the mirror's own cases.
//
// A graph style stored at 72 or 120 hours draws hours / 24 days in 3-hour steps from today's
// midnight. Step i's vertex stands i * pitch px right of the plot's left edge, its rain bar
// tickW + pad px right of that, `bar` px wide; the days start at the plot's left edge, and a
// graph whose days leave columns over runs on into the next day to the right edge.
//
// Dual-context: a CommonJS module on the phone and in the tests, a plain concatenated <script> in
// the settings-page webview (window.DaysGraph), which has no require(). A leaf: it reads nothing.
(function () {
    var STEP_H = 3;              // FORECAST_DAYS_STEP_H: a step is 3 hours
    var STEP_S = STEP_H * 3600;  // FORECAST_DAYS_STEP_S
    var STEPS_PER_DAY = 24 / STEP_H;   // FORECAST_DAYS_STEPS_PER_DAY: 8
    var STEPS_MAX = 41;          // FORECAST_DAYS_STEPS_MAX: 5 days' 40 and the vertex past them
    var DAYS_MAX = 10;           // FORECAST_DAYS_MAX: the days an hours byte can name, 255 / 24
    var PITCH_MIN = 2;           // FORECAST_DAYS_PITCH_MIN: a 1 px bar beside the 1 px tick column
    var TICK_W = 1;              // FORECAST_DAYS_TICK_W: a gap's tick column, the 24 h graph's
    var PAD = 1;                 // FORECAST_DAYS_PAD: the pad each side of it
    var PAD_FROM = TICK_W + 2 * PAD + 1;   // FORECAST_DAYS_PAD_FROM: the narrowest step with pads
    var TICK_H = 6;              // FORECAST_DAYS_TICK_H: the clock hours a small tick marks
    var NIGHT_LAST_DAY = 5;      // FORECAST_DAYS_NIGHT_LAST_DAY: the sun's pair repeats to day 5
    var MAX_ENTRIES = 68;        // forecast_span.h FORECAST_MAX_ENTRIES: the longest hourly graph
    // forecast_span.h FORECAST_MARK_*: no mark, a small tick, a big tick (a days graph prints its
    // weekdays itself, so a big tick carries no label).
    var MARK = { NONE: 0, TICK: 1, LABEL: 2 };

    /**
     * The days a graph style's hours byte names (forecast_days_count): hours / 24 when it is over
     * MAX_ENTRIES (72 = 3 days, 120 = 5 days), at most DAYS_MAX, else 0, an hourly graph.
     * @param {number} hours The hours byte, 0..255.
     * @returns {number}
     */
    function count(hours) {
        if (hours <= MAX_ENTRIES) { return 0; }
        var days = Math.floor(hours / 24);
        return days > DAYS_MAX ? DAYS_MAX : days;
    }

    /**
     * A step's whole pixels (forecast_days_pitch): floor(w / (days * 8)), the plot `w` px wide,
     * at least PITCH_MIN.
     * @param {number} days The days, 0..DAYS_MAX.
     * @param {number} w The plot's width, px (not negative).
     * @returns {number}
     */
    function pitch(days, w) {
        var p = days > 0 ? Math.floor(w / (days * STEPS_PER_DAY)) : 0;
        return p < PITCH_MIN ? PITCH_MIN : p;
    }

    /**
     * The pad each side of a bar at `p` px a step (forecast_days_pad): PAD, none under PAD_FROM px,
     * where the tick column alone is the gap.
     * @param {number} p The pitch, px.
     * @returns {number}
     */
    function pad(p) {
        return p >= PAD_FROM ? PAD : 0;
    }

    /**
     * The gap between two bars at `p` px a step (forecast_days_gap): the tick column and its two
     * pads.
     * @param {number} p The pitch, px.
     * @returns {number}
     */
    function gap(p) {
        return TICK_W + 2 * pad(p);
    }

    /**
     * The days graph's grid (forecast_days_span, the fields the chart's def takes): `n` slots, a
     * bar `bar` px wide with `pad` px each side of it, and the tick column left of the first pad
     * (`tickW`: 1), so every tick stands in the middle of its gap. Every step is pitch(days, w)
     * px: tickW + 2 pad + bar.
     * @param {number} days The days.
     * @param {number} n The steps the series holds.
     * @param {number} w The plot's width, px.
     * @returns {{slots: number, pad: number, bar: number, tickW: number, pitch: number}}
     */
    function span(days, n, w) {
        var p = pitch(days, w);
        return { slots: n, pad: pad(p), bar: p - gap(p), tickW: TICK_W, pitch: p };
    }

    /**
     * The px of one day at `p` px a step (forecast_days_day_w).
     * @param {number} p The pitch, px.
     * @returns {number}
     */
    function dayW(p) {
        return p * STEPS_PER_DAY;
    }

    /**
     * Step i's mark on the axis (forecast_days_mark): a big tick (MARK.LABEL) where the step
     * starts a new local day, a small one (MARK.TICK) on every TICK_H-th clock hour between, none
     * on step 0, the plot's left edge.
     * @param {number} i The step.
     * @param {number} hour The step's local clock hour, 0..23.
     * @param {boolean} newDay Its date differs from step i - 1's.
     * @returns {number} MARK.NONE, MARK.TICK or MARK.LABEL
     */
    function mark(i, hour, newDay) {
        if (i === 0) { return MARK.NONE; }
        if (newDay) { return MARK.LABEL; }
        return hour % TICK_H === 0 ? MARK.TICK : MARK.NONE;
    }

    /**
     * Whether day d (0 = the first) is whole on a plot `w` px wide at `p` px a step
     * (forecast_days_whole): it gets its weekday.
     * @param {number} d The day.
     * @param {number} p The pitch, px.
     * @param {number} w The plot's width, px.
     * @returns {boolean}
     */
    function whole(d, p, w) {
        return (d + 1) * dayW(p) <= w;
    }

    /**
     * The steps before now of `n` starting at `start` (forecast_days_past): the steps that end at
     * or before `now` (the step that holds now is not past), 0 .. n - 1. They draw only the
     * temperature, in its past colours.
     * @param {number} now Now, epoch seconds.
     * @param {number} start The first step's time, epoch seconds.
     * @param {number} n The steps.
     * @returns {number}
     */
    function past(now, start, n) {
        if (now <= start || n <= 0) { return 0; }
        var k = Math.floor((now - start) / STEP_S);
        return k > n - 1 ? n - 1 : k;
    }

    /**
     * A temperature colour as those steps draw it (forecast_days_past_argb, on the page's own form of a
     * colour): each channel at one of the two middle steps of the watch's four, so red is
     * GColorRoseVale, white GColorLightGray and black GColorDarkGray.
     * @param {string} color '#RRGGBB', one of the watch's 64, in capitals.
     * @returns {string} '#RRGGBB'.
     */
    function pastColor(color) {
        return color.replace(/[0-9A-F]{2}/g, function (c) { return c < '80' ? '55' : 'AA'; });
    }

    var api = {
        STEP_H: STEP_H,
        STEP_S: STEP_S,
        STEPS_PER_DAY: STEPS_PER_DAY,
        STEPS_MAX: STEPS_MAX,
        DAYS_MAX: DAYS_MAX,
        PITCH_MIN: PITCH_MIN,
        TICK_W: TICK_W,
        PAD: PAD,
        PAD_FROM: PAD_FROM,
        TICK_H: TICK_H,
        NIGHT_LAST_DAY: NIGHT_LAST_DAY,
        MAX_ENTRIES: MAX_ENTRIES,
        MARK: MARK,
        count: count,
        pitch: pitch,
        pad: pad,
        gap: gap,
        span: span,
        dayW: dayW,
        mark: mark,
        whole: whole,
        past: past,
        pastColor: pastColor
    };

    // Dual-context export — mirrors the tail of src/pkjs/forecast-graphs/domain/temp-grid.js.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
    if (typeof window !== 'undefined') {
        window.DaysGraph = api;
    }
})();
