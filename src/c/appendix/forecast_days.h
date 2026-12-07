#pragma once
// The days graph's columns (emery only; docs/adr/0014-the-days-graph-has-a-series-of-its-own.md,
// "What the watch draws"): a graph style whose hours byte is over FORECAST_MAX_ENTRIES draws
// hours / 24 days of the days series (days_series.h) in 3-hour steps. Pure and SDK-free, beside
// forecast_span.h, so the host suite pins every rule (test/c/forecast_days_test.c).
// forecast_layer.c is the one caller.
//
// THE COLUMNS. A whole number of pixels a step, the most that fit 8 steps a day into the plot's
// width W: pitch = floor(W / (days * 8)). A days graph has no axis strip (High and low On axis
// reads as On graph), so W is the screen's width: 5 days 5 px a step, 40 px a day, 200 px; 3 days
// 8 px, 64 px a day, 192 px, and the graph runs on into the 4th day's first step to the right
// edge. The days start at the plot's left edge.
//
// THE BARS. Every rain bar and every gap alike, the bar as wide as its step allows: gap =
// (pitch * 3 + 4) / 8, bar = pitch - gap (5 px: 3 px bars, 2 px gaps; 8 px: 5 px bars, 3 px
// gaps). The gap is the chart's tick column and its two pads (chart.h ChartDef): half of it,
// rounded down, each side of the bar, the odd column on the bar's left as the tick (an even gap
// has no tick column: tick_w 0).
//
// THE AXIS. Under the zero row a big tick (7 px, chart.h TICK_BIG) on the first step of each
// new local day and a small one (5 px) on every 6th clock hour between; none on step 0, the
// plot's left edge. Under them each whole day's weekday, centred in its day.
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <time.h>
#include "c/appendix/forecast_span.h"

#if defined(PBL_PLATFORM_EMERY)
#define FORECAST_DAYS_STEP_H         3
#define FORECAST_DAYS_STEP_S         (FORECAST_DAYS_STEP_H * 3600)
#define FORECAST_DAYS_STEPS_PER_DAY  (24 / FORECAST_DAYS_STEP_H)
// emery: the most steps the days series carries (days_series.h DAYS_SERIES_N_MAX): 5 days' 40
// and the vertex past the right edge.
#define FORECAST_DAYS_STEPS_MAX      41
// emery: the days a graph style's hours byte can name: 255 / 24.
#define FORECAST_DAYS_MAX            10
// emery: the narrowest step: a 1 px bar beside a 1 px gap.
#define FORECAST_DAYS_PITCH_MIN      2
// emery: the clock hours a small tick marks.
#define FORECAST_DAYS_TICK_H         6
// emery: a days graph runs up to five days past the sun-event pair (today's), so the pair
// repeats on day offsets -1..5 (forecast_night.h compute_night_segments).
#define FORECAST_DAYS_NIGHT_LAST_DAY 5
_Static_assert(FORECAST_DAYS_NIGHT_LAST_DAY <= FORECAST_NIGHT_LAST_DAY_MAX,
               "compute_night_segments' events must hold a days graph's");
_Static_assert(FORECAST_DAYS_STEPS_MAX <= FORECAST_MAX_ENTRIES,
               "the series buffers must hold a days graph's steps");

/**
 * emery: the days a graph style's hours byte names: hours / 24 when it is over
 * FORECAST_MAX_ENTRIES (72 = 3 days, 120 = 5 days), else 0: an hourly graph.
 */
static inline int forecast_days_count(int hours) {
    if (hours <= FORECAST_MAX_ENTRIES) { return 0; }
    const int days = hours / 24;
    return days > FORECAST_DAYS_MAX ? FORECAST_DAYS_MAX : days;
}

/**
 * emery: a step's whole pixels: floor(w / (days * 8)), the plot `w` px wide, at least
 * FORECAST_DAYS_PITCH_MIN.
 */
static inline int forecast_days_pitch(int days, int w) {
    const int pitch = days > 0 ? w / (days * FORECAST_DAYS_STEPS_PER_DAY) : 0;
    return pitch < FORECAST_DAYS_PITCH_MIN ? FORECAST_DAYS_PITCH_MIN : pitch;
}

/** emery: the gap between two bars at `pitch` px a step: (pitch * 3 + 4) / 8. */
static inline int forecast_days_gap(int pitch) {
    return (pitch * 3 + 4) / 8;
}

/**
 * emery: the days graph's grid for `n` steps of `days` days in a plot `w` px wide, as a
 * ForecastSpan (forecast_span.h; forecast_grid.c forecast_grid_def_for makes it the chart's
 * def): the pitch, the bar and its gap as THE BARS says. Its marks are the days graph's own
 * (forecast_days_mark), so it carries no hourly cadence; by_clock keeps forecast_span_laid_out
 * off the 24 h grid's rule.
 */
static inline ForecastSpan forecast_days_span(int days, int n, int w) {
    const int pitch = forecast_days_pitch(days, w);
    const int gap = forecast_days_gap(pitch);
    const int pad = gap / 2;
    return (ForecastSpan){ (int8_t)n, (int8_t)pad, (int8_t)(pitch - gap), 0, 0, 1,
                           (int8_t)(gap - 2 * pad) };
}

/** emery: the px of one day at `pitch` px a step. */
static inline int forecast_days_day_w(int pitch) {
    return pitch * FORECAST_DAYS_STEPS_PER_DAY;
}

/**
 * emery: step i's mark on the axis (forecast_span.h FORECAST_MARK_*: a big tick is
 * FORECAST_MARK_LABEL, but the days graph prints its weekdays itself): a big tick where the
 * step starts a new local day (`new_day`: its date differs from step i - 1's), a small one on
 * every FORECAST_DAYS_TICK_H-th clock hour `hour` between, none on step 0 (the plot's edge).
 */
static inline int forecast_days_mark(int i, int hour, bool new_day) {
    if (i == 0) { return FORECAST_MARK_NONE; }
    if (new_day) { return FORECAST_MARK_LABEL; }
    return hour % FORECAST_DAYS_TICK_H == 0 ? FORECAST_MARK_TICK : FORECAST_MARK_NONE;
}

/**
 * emery: whether day d (0 = the first) is whole on a plot `w` px wide at `pitch` px a step: it
 * gets its weekday.
 */
static inline bool forecast_days_whole(int d, int pitch, int w) {
    return (d + 1) * forecast_days_day_w(pitch) <= w;
}

/**
 * emery: the weekday of the day starting at `day_start` (a local midnight) into `out`, `n` bytes:
 * strftime's %a of its noon, clear of a daylight-saving change at either end, in the app's
 * locale as the date slot's month names are (date_format.h). The days graph's weekdays and Daily
 * summary's (docs/adr/0015) name their days through it. False when it wrote nothing.
 */
static inline bool forecast_days_weekday(char *out, size_t n, time_t day_start) {
    const time_t noon = day_start + 12 * 3600;
    return strftime(out, n, "%a", localtime(&noon)) != 0;
}

/**
 * emery: the steps before now of `n` starting at `start`: the steps that end at or before
 * `now` (the step that holds now is not past), 0 .. n - 1. They draw only the temperature,
 * in the past colour.
 */
static inline int forecast_days_past(time_t now, time_t start, int n) {
    if (now <= start || n <= 0) { return 0; }
    const int32_t k = (int32_t)((now - start) / FORECAST_DAYS_STEP_S);
    return k > n - 1 ? n - 1 : (int)k;
}
#endif  // PBL_PLATFORM_EMERY
