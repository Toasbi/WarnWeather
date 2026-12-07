// Host-compiled test for src/c/appendix/daily_summary.h (Daily summary's rules, emery only):
// docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md. The data's layout and validation, the
// piece's height for every look, its rows, its columns beside a days graph and on their own, the
// fit's fallback (the 15 px icons, then every high over its low), each day's parts across, the
// days before today, and the split of the graph's band over and under the graph.
#include <stdio.h>
#include <string.h>

#include "c/appendix/daily_summary.h"

static int s_failures = 0;
#define CHECK(cond, ...) do { if (!(cond)) { printf("FAIL %s:%d: ", __FILE__, __LINE__); \
    printf(__VA_ARGS__); printf("\n"); s_failures++; } } while (0)

#define DAY 86400u

// A summary of n days from `start`, day i's condition i, high 10 + i, low -i.
static int make(uint8_t *d, int n, uint32_t start) {
    d[0] = (uint8_t) n;
    d[1] = (uint8_t) start;
    d[2] = (uint8_t)(start >> 8);
    d[3] = (uint8_t)(start >> 16);
    d[4] = (uint8_t)(start >> 24);
    for (int i = 0; i < n; ++i) {
        d[5 + 3 * i] = (uint8_t) i;
        d[6 + 3 * i] = (uint8_t)(int8_t)(10 + i);
        d[7 + 3 * i] = (uint8_t)(int8_t)(-i);
    }
    return 5 + 3 * n;
}

static void test_data(void) {
    uint8_t d[DAILY_SUMMARY_MAX_BYTES + 3];
    CHECK(DAILY_SUMMARY_MAX_BYTES == 20, "20 B for 5 days");
    int len = make(d, 5, 1767225600u);
    CHECK(daily_summary_valid(d, len), "5 days");
    CHECK(daily_summary_n(d) == 5 && daily_summary_start(d) == 1767225600u, "n and start");
    CHECK(daily_summary_cond(d, 4) == 4 && daily_summary_high(d, 4) == 14
          && daily_summary_low(d, 4) == -4, "a day's bytes, signed");
    CHECK(!daily_summary_valid(d, len - 1) && !daily_summary_valid(d, len + 1), "3 B a day");
    CHECK(!daily_summary_valid(d, 0) && !daily_summary_valid(NULL, 5), "no header");
    d[0] = 0;
    CHECK(!daily_summary_valid(d, 5), "no days");
    len = make(d, 6, 0);
    CHECK(!daily_summary_valid(d, len), "6 days");
    len = make(d, 1, 0);
    CHECK(daily_summary_valid(d, len), "1 day");
    d[5] = DAILY_SUMMARY_CONDS - 1;
    CHECK(daily_summary_valid(d, len), "the wind");
    d[5] = DAILY_SUMMARY_CONDS;
    CHECK(!daily_summary_valid(d, len), "no condition past the wind");
}

static void test_height(void) {
    const uint8_t icons = DAILY_LOOK_ICONS;
    CHECK(daily_summary_h(5 | icons) == 49, "5 days with icons: %d", daily_summary_h(5 | icons));
    CHECK(daily_summary_h(5) == 29, "5 days without icons: %d", daily_summary_h(5));
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_NO_WD) == 35, "under the graph: %d",
          daily_summary_h(5 | icons | DAILY_LOOK_NO_WD));
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_SMALL) == 47, "15 px icons");
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_STACKED) == 63, "stacked");
    CHECK(daily_summary_h(3 | icons) == 29, "3 days beside the icon: %d", daily_summary_h(3 | icons));
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_NO_WD) == 21, "3 days, no weekdays");
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_STACKED) == 43, "3 days stacked");
    CHECK(daily_summary_h(3) == 29, "3 days without icons");
    // Any days value but 3 reads as 5; the watch's bits never change the days.
    CHECK(daily_look_days(0) == 5 && daily_look_days(3) == 3 && daily_look_days(7) == 5
          && daily_look_days(3 | DAILY_LOOK_STACKED) == 3, "days");
}

static void test_rows(void) {
    DailyRows r = daily_summary_rows(5 | DAILY_LOOK_ICONS);
    CHECK(r.wd == 2 && r.icon == 16 && r.hi == 36 && r.lo == -1, "5 days: %d %d %d %d",
          r.wd, r.icon, r.hi, r.lo);
    r = daily_summary_rows(5);
    CHECK(r.wd == 2 && r.icon == -1 && r.hi == 16, "no icons");
    r = daily_summary_rows(5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED);
    CHECK(r.wd == -1 && r.icon == 2 && r.hi == 22 && r.lo == 36, "stacked, no weekdays");
    // Beside the icon: the block's middle row on the icon's.
    r = daily_summary_rows(3 | DAILY_LOOK_ICONS);
    CHECK(r.icon == 6 && r.wd == 2 && r.hi == 16, "3 days: %d %d %d", r.icon, r.wd, r.hi);
    r = daily_summary_rows(3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD);
    CHECK(r.icon == 2 && r.wd == -1 && r.hi == 5, "3 days, no weekdays: %d %d", r.icon, r.hi);
    r = daily_summary_rows(3 | DAILY_LOOK_ICONS | DAILY_LOOK_SMALL | DAILY_LOOK_STACKED);
    CHECK(r.icon == 14 && r.wd == 2 && r.hi == 16 && r.lo == 30, "3 days stacked: %d", r.icon);
    // Every look's last cap row ends its pad above the bottom.
    for (int look = 0; look < 128; ++look) {
        const DailyRows q = daily_summary_rows((uint8_t) look);
        const int last = (q.lo >= 0 ? q.lo : q.hi) + 11;
        const int h = daily_summary_h((uint8_t) look);
        CHECK(last <= h - DAILY_PAD, "look %d: text to %d of %d", look, last, h);
        if (q.icon >= 0) {
            CHECK(q.icon + daily_look_icon_px((uint8_t) look) <= h - DAILY_PAD, "look %d icon", look);
        }
    }
}

static void test_columns(void) {
    CHECK(daily_summary_col_w(5, 200, 5) == 40 && daily_summary_col_w(5, 200, 0) == 40, "5 days");
    CHECK(daily_summary_col_w(3, 200, 3) == 64, "3 days over a 3-day graph");
    CHECK(daily_summary_col_w(3, 200, 0) == 66 && daily_summary_col_w(3, 200, 5) == 66,
          "3 days on their own");
    CHECK(daily_summary_col_w(5, 200, 3) == 40, "5 days over a 3-day graph");
}

static void test_fit(void) {
    const DailyWidths narrow = { 27, 14, 3, 9, 17, 15 };
    const DailyWidths wide = { 27, 22, 3, 22, 17, 15 };    // -12|-18 in bold
    DailyWidths days[5] = { narrow, narrow, narrow, narrow, narrow };
    CHECK(daily_summary_need(&narrow, 5 | DAILY_LOOK_ICONS) == 26, "the row");
    CHECK(daily_summary_need(&narrow, 3 | DAILY_LOOK_ICONS) == 17 + 4 + 27, "beside the icon");
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (5 | DAILY_LOOK_ICONS),
          "fits");
    days[2] = wide;   // 47 px: past 38
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40)
          == (5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED), "5 days: the icon gains nothing");
    // 3 days at 64 px: 17 + 4 + 47 = 68 past 62; 15 + 4 + 47 = 66, still: stacked.
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, days, 3, 64)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_SMALL | DAILY_LOOK_STACKED), "3 days stacked");
    const DailyWidths edge = { 27, 20, 3, 19, 17, 15 };    // 42: 63 past 62, 61 fits
    days[2] = edge;
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, days, 3, 64)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_SMALL), "3 days: the 15 px icon gives room");
    // The fit's own bits are re-decided, NO_WD kept.
    days[2] = narrow;
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_SMALL
                            | DAILY_LOOK_NO_WD, days, 3, 64)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD), "refit");
    // Without the icons a wide day stacks.
    days[1] = wide;
    CHECK(daily_summary_fit(3, days, 3, 66) == 3, "3 days without icons at 66 px");
    CHECK(daily_summary_fit(5, days, 5, 40) == (5 | DAILY_LOOK_STACKED), "5 days without icons");
}

static void test_x(void) {
    const DailyWidths w = { 27, 14, 3, 9, 17, 15 };
    // 5 days, column 40..80: each line centred, Math.round(cx - w / 2).
    DailyX x = daily_summary_x(&w, 5 | DAILY_LOOK_ICONS, 40, 40);
    CHECK(x.wd == 47 && x.icon == 52 && x.hi == 47 && x.bar == 61 && x.lo == 64,
          "5 days: %d %d %d %d %d", x.wd, x.icon, x.hi, x.bar, x.lo);
    x = daily_summary_x(&w, 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, 0, 40);
    CHECK(x.hi == 13 && x.lo == 16 && x.bar == -1, "stacked: %d %d", x.hi, x.lo);
    // 3 days: the icon and the block (27 px) centred as one: 64 - 17 - 4 - 27 = 16, 8 each side.
    x = daily_summary_x(&w, 3 | DAILY_LOOK_ICONS, 64, 64);
    CHECK(x.icon == 72 && x.wd == 93 && x.hi == 94 && x.lo == 111, "3 days: %d %d %d %d",
          x.icon, x.wd, x.hi, x.lo);
    // An odd remainder rounds half up, a negative one too (Math.round).
    CHECK(daily_half(5) == 3 && daily_half(-1) == 0 && daily_half(-3) == -1 && daily_half(0) == 0,
          "half");
}

static void test_past(void) {
    const uint32_t start = 1767225600u;   // a midnight
    CHECK(daily_summary_past(start, 5, start) == 0, "today first");
    CHECK(daily_summary_past(start, 5, start + DAY) == 1, "a day on");
    CHECK(daily_summary_past(start, 5, start + 3 * DAY + 3600) == 3, "a day after DST");
    CHECK(daily_summary_past(start, 5, start + DAY - 3600) == 1, "after a 23-hour day");
    CHECK(daily_summary_past(start, 2, start + 5 * DAY) == 2, "all gone");
    CHECK(daily_summary_column(start, 0, start) == 0 && daily_summary_column(start, 4, start) == 4,
          "columns");
    CHECK(daily_summary_column(start, 0, start + DAY) == -1, "before the graph");
    CHECK(daily_summary_column(start + DAY, 0, start) == 1, "a day after the graph's start");
    CHECK(daily_summary_column(start, 2, start + 3600) == 2
          && daily_summary_column(start, 2, start - 3600) == 2, "an hour's shift either way");
}

static void test_split(void) {
    const uint8_t look = 5 | DAILY_LOOK_ICONS;
    DailySplit s = daily_summary_split(DAILY_PLACE_OVER, look, 100, true);
    CHECK(s.sum_y == 0 && s.sum_h == 49 && s.graph_y == 49 && s.graph_h == 51 && s.ticks_only
          && s.lead == 0 && s.look == look, "over, joined");
    s = daily_summary_split(DAILY_PLACE_OVER, look, 100, false);
    CHECK(!s.ticks_only && s.graph_h == 51 && s.look == look, "over, on its own");
    const uint8_t under = daily_summary_base_look(look, DAILY_PLACE_UNDER, true);
    CHECK(under == (look | DAILY_LOOK_NO_WD), "under a days graph: no weekdays");
    CHECK(daily_summary_base_look(look | 0x30, DAILY_PLACE_UNDER, false) == look
          && daily_summary_base_look(look, DAILY_PLACE_OVER, true) == look
          && daily_summary_base_look(look, DAILY_PLACE_CLOCK, true) == look, "keeps its weekdays");
    s = daily_summary_split(DAILY_PLACE_UNDER, under, 100, true);
    CHECK(s.graph_y == 0 && s.graph_h == 61 && s.sum_y == 61 && s.sum_h == 39 && s.lead == 4
          && !s.ticks_only, "under: %d %d %d", s.graph_h, s.sum_y, s.sum_h);
    // The graph's lines under 20 rows with 17 px icons: 15 px.
    s = daily_summary_split(DAILY_PLACE_OVER, look, 80, false);
    CHECK(s.look == (look | DAILY_LOOK_SMALL) && s.sum_h == 47 && s.graph_h == 33, "15 px: %d",
          s.graph_h);
    s = daily_summary_split(DAILY_PLACE_OVER, look, 80, true);
    CHECK(s.look == look && s.graph_h == 31, "the ticks alone leave room");
    s = daily_summary_split(DAILY_PLACE_UNDER, under, 79, true);   // 79 - 35 - 4 - 20 = 20
    CHECK(s.look == under, "20 rows keep the 17 px icons");
    s = daily_summary_split(DAILY_PLACE_UNDER, under, 78, true);
    CHECK(s.look == (under | DAILY_LOOK_SMALL) && s.sum_h == 4 + 33, "19 rows: 15 px");
    s = daily_summary_split(DAILY_PLACE_OVER, 5, 20, false);
    CHECK(s.graph_h == 0 && s.sum_h == 20, "a band too short: the graph gets nothing");
}

int main(void) {
    test_data();
    test_height();
    test_rows();
    test_columns();
    test_fit();
    test_x();
    test_past();
    test_split();
    if (s_failures) {
        printf("daily_summary_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("daily_summary_test OK\n");
    return 0;
}
