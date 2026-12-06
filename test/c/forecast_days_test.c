// Host-compiled test for src/c/appendix/forecast_days.h (the days graph's columns, emery only),
// the days graph's axis (forecast_grid.c forecast_grid_fill_axis_days, #included as
// forecast_span_test.c includes it) and src/c/appendix/days_series.h (the days series' layout
// and its validation): docs/adr/0014-the-days-graph-has-a-series-of-its-own.md.
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "c/appendix/config.h"
int config_axis_hour(int hour) { return hour % 24; }
#include "c/appendix/forecast_grid.c"
#include "c/appendix/days_series.h"

static int s_failures = 0;
#define CHECK(cond, ...) do { if (!(cond)) { printf("FAIL %s:%d: ", __FILE__, __LINE__); \
    printf(__VA_ARGS__); printf("\n"); s_failures++; } } while (0)

static void set_zone(const char *tz) {
    setenv("TZ", tz, 1);
    tzset();
}

// The style's hours byte: over 68 a days graph of hours / 24 days, else hourly.
static void test_count(void) {
    CHECK(forecast_days_count(0) == 0 && forecast_days_count(24) == 0
          && forecast_days_count(68) == 0, "hourly");
    CHECK(forecast_days_count(72) == 3 && forecast_days_count(120) == 5, "3 and 5 days");
    CHECK(forecast_days_count(69) == 2 && forecast_days_count(255) == FORECAST_DAYS_MAX,
          "the bounds: %d %d", forecast_days_count(69), forecast_days_count(255));
}

// The columns: floor(W / (days * 8)) whole px; every bar and every gap alike.
static void test_columns(void) {
    CHECK(forecast_days_pitch(5, 200) == 5 && forecast_days_pitch(3, 200) == 8, "5 and 8 px");
    CHECK(forecast_days_day_w(5) == 40 && forecast_days_day_w(8) == 64, "40 and 64 px a day");
    CHECK(forecast_days_pitch(5, 199) == 4 && forecast_days_pitch(10, 200) == 2
          && forecast_days_pitch(10, 100) == FORECAST_DAYS_PITCH_MIN, "narrower");
    // 5 px: 3 px bars, 2 px gaps; 8 px: 5 px bars, 3 px gaps.
    CHECK(forecast_days_gap(5) == 2 && forecast_days_gap(8) == 3, "the gaps");
    ForecastSpan s = forecast_days_span(5, 41, 200);
    CHECK(forecast_span_pitch(s) == 5 && s.bar_w == 3 && s.tick_w + 2 * s.bar_pad == 2
          && s.slots == 41, "5 days: pitch %d bar %d gap %d", forecast_span_pitch(s), s.bar_w,
          s.tick_w + 2 * s.bar_pad);
    CHECK(s.tick_w == 0 && s.bar_pad == 1, "an even gap: no tick column, a pad each side");
    // The 5 days fill the 200 px: 40 steps, and the 41st's vertex lies past the edge.
    CHECK(forecast_span_x(s, 40) == 200 && forecast_span_drawn(s, 41, 200) == 40, "5 days' edge");
    s = forecast_days_span(3, 26, 200);
    CHECK(forecast_span_pitch(s) == 8 && s.bar_w == 5 && s.tick_w == 1 && s.bar_pad == 1,
          "3 days: pitch %d bar %d", forecast_span_pitch(s), s.bar_w);
    // 192 px for the 3 days, then the 4th day's first step to the edge; its 26th vertex past.
    CHECK(forecast_span_x(s, 24) == 192 && forecast_span_x(s, 25) == 200
          && forecast_span_drawn(s, 26, 200) == 25, "3 days' edge");
    // The chart's def: the bar bar_dx right of the tick, every bar and gap one width.
    for (int days = 1; days <= FORECAST_DAYS_MAX; ++days) {
        for (int w = 140; w <= 200; ++w) {
            const ForecastSpan d = forecast_days_span(days, 41, w);
            const ChartDef def = forecast_grid_def_for(d);
            const int pitch = forecast_days_pitch(days, w), gap = forecast_days_gap(pitch);
            CHECK(chart_def_pitch(&def) == pitch && def.bar_w == pitch - gap && def.bar_w >= 1
                  && def.tick_w >= 0 && def.tick_w <= 1 && def.tick_w + 2 * def.bar_pad == gap,
                  "days %d w %d", days, w);
            CHECK(days * FORECAST_DAYS_STEPS_PER_DAY * pitch <= w
                  || pitch == FORECAST_DAYS_PITCH_MIN, "the days fit: days %d w %d", days, w);
        }
    }
}

// Whole days get their weekday; the past steps end at or before now.
static void test_days_and_past(void) {
    CHECK(forecast_days_whole(4, 5, 200) && !forecast_days_whole(5, 5, 200), "5 days: 5 names");
    CHECK(forecast_days_whole(2, 8, 200) && !forecast_days_whole(3, 8, 200), "3 days: 3 names");
    const time_t start = 1781049600;   // a midnight
    CHECK(forecast_days_past(start - 60, start, 41) == 0 && forecast_days_past(start, start, 41) == 0,
          "nothing past before or at the start");
    CHECK(forecast_days_past(start + 15 * 3600, start, 41) == 5, "15:00: steps 0..4 past");
    CHECK(forecast_days_past(start + 16 * 3600, start, 41) == 5, "16:00: the 15:00 step holds now");
    CHECK(forecast_days_past(start + 18 * 3600 - 1, start, 41) == 5
          && forecast_days_past(start + 18 * 3600, start, 41) == 6, "the step's end");
    CHECK(forecast_days_past(start + 400 * 3600, start, 41) == 40, "at most n - 1");
}

// The axis: a big tick on each new day's first step, a small one every 6 clock hours, nothing
// on step 0 and no labels; across a daylight-saving change the big tick stays on the new day.
static void test_axis(void) {
    ChartAxisSlot slots[FORECAST_DAYS_STEPS_MAX];
    memset(slots, 0x55, sizeof(slots));
    set_zone("UTC0");
    const time_t midnight = 1781049600;   // 2026-06-10 00:00 UTC
    forecast_grid_fill_axis_days(slots, 41, midnight);
    for (int i = 0; i < 41; ++i) {
        const int hour = (i * 3) % 24;
        const ChartTickKind want = i == 0 ? TICK_NONE : hour == 0 ? TICK_BIG
                                   : hour % 6 == 0 ? TICK_SMALL : TICK_NONE;
        CHECK(slots[i].tick == want && slots[i].label[0] == '\0', "step %d: tick %d", i,
              slots[i].tick);
    }
    // A zone whose clocks jump at 03:00 (forecast_span_test.c's): 2026-03-29 00:00 XST, the
    // clock skips 03:00, so the steps read 0, 4, 7, ... and the next days start at 01:00.
    set_zone("XST-1XDT,M3.5.0/3,M10.5.0/4");
    const time_t spring = 1774738800;
    forecast_grid_fill_axis_days(slots, 41, spring);
    CHECK(slots[8].tick == TICK_BIG && slots[16].tick == TICK_BIG && slots[7].tick == TICK_NONE,
          "spring forward: the new days' first steps");
    CHECK(slots[2].tick == TICK_NONE, "07:00 has no 6-hour tick: %d", slots[2].tick);
    set_zone("UTC0");
}

// The series' layout: n, the step, the trend bits and the exact length; the readers.
static void test_series(void) {
    uint8_t d[DAYS_SERIES_MAX_BYTES];
    memset(d, 0, sizeof(d));
    d[0] = 41; d[1] = 3; d[2] = 0x7F;
    d[3] = 0x00; d[4] = 0x5E; d[5] = 0x29; d[6] = 0x6A;   // 0x6A295E00
    d[7] = 0xF6; d[8] = 0xFF;                            // -10 °F
    d[9] = 0x5A; d[10] = 0x00;                           // 90 °F
    for (int b = 0; b < 7; ++b) {
        for (int i = 0; i < 41; ++i) { d[11 + b * 41 + i] = (uint8_t)(b * 10 + i); }
    }
    CHECK(DAYS_SERIES_MAX_BYTES == 298, "the largest tuple: %d", DAYS_SERIES_MAX_BYTES);
    CHECK(days_series_valid(d, 298), "a whole series");
    CHECK(!days_series_valid(d, 297) && !days_series_valid(d, 299), "the length is exact");
    CHECK(!days_series_valid(d, 0) && !days_series_valid(NULL, 298) && !days_series_valid(d, 10),
          "no header");
    CHECK(days_series_n(d) == 41 && days_series_start(d) == 0x6A295E00u
          && days_series_temp_min(d) == -10 && days_series_temp_max(d) == 90, "the header");
    CHECK(days_series_trend(d, 0) == d + 11 && days_series_trend(d, 6) == d + 11 + 6 * 41
          && days_series_trend(d, 6)[3] == 63, "the trends in bit order");
    CHECK(days_series_trend(d, 7) == NULL && days_series_trend(d, -1) == NULL, "no such bit");
    d[1] = 1;
    CHECK(!days_series_valid(d, 298), "the step is 3 hours");
    d[1] = 3;
    d[2] = 0xFF;
    CHECK(!days_series_valid(d, 11 + 8 * 41), "bits 0..6 only");
    // The temperature and the bars: 2 trends, and a missing trend reads NULL.
    d[0] = 26; d[2] = 0x41;
    CHECK(days_series_valid(d, 11 + 2 * 26) && !days_series_valid(d, 11 + 3 * 26), "two trends");
    CHECK(days_series_trend(d, 6) == d + 11 + 26 && days_series_trend(d, 1) == NULL,
          "the bars after the temperature, no SECOND");
    d[0] = 1;
    CHECK(!days_series_valid(d, 11 + 2), "n 2 at least");
    d[0] = 42;
    CHECK(!days_series_valid(d, 11 + 2 * 42), "n 41 at most");
    d[0] = 2; d[2] = 0;
    CHECK(days_series_valid(d, 11), "no trends: the header alone");
}

int main(void) {
    set_zone("UTC0");
    test_count();
    test_columns();
    test_days_and_past();
    test_axis();
    test_series();
    if (s_failures) {
        printf("forecast_days_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("forecast_days_test OK\n");
    return 0;
}
