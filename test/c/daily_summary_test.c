// Host-compiled test for src/c/appendix/daily_summary.h (Daily summary's rules, emery only):
// docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md. The data's layout and validation, the
// band's height for every look, its rows, its columns beside a days graph and on their own, the
// look the settings page counts, the fit's fallback (the 15 px icons, then each high over its low
// in the weekday's row, then without the icons) and that it never draws the band taller than the
// counted look, each day's parts across, the days before today, the setting's word, and how the
// band meets a forecast graph.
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
    // Gothic 24: a 14-row cap (docs/adr/0015: 2 + 14 + 3 + 17 + 3 + 14 + 2).
    CHECK(status_cap_h(DAILY_FONT_H) == 14, "the cap: %d", status_cap_h(DAILY_FONT_H));
    CHECK(daily_summary_h(5 | icons) == 55, "5 days with icons: %d", daily_summary_h(5 | icons));
    CHECK(daily_summary_h(5) == 35, "5 days without icons: %d", daily_summary_h(5));
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_NO_WD) == 38, "under the graph: %d",
          daily_summary_h(5 | icons | DAILY_LOOK_NO_WD));
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_SMALL) == 53, "15 px icons");
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_STACKED) == 72, "stacked");
    CHECK(daily_summary_h(3 | icons) == 35, "3 days beside the icon: %d", daily_summary_h(3 | icons));
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_NO_WD) == 21, "3 days, no weekdays");
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_STACKED) == 52, "3 days stacked");
    CHECK(daily_summary_h(3) == 35, "3 days without icons");
    // Any days value but 3 reads as 5; the watch's bits never change the days.
    CHECK(daily_look_days(0) == 5 && daily_look_days(3) == 3 && daily_look_days(7) == 5
          && daily_look_days(3 | DAILY_LOOK_STACKED) == 3, "days");
}

static void test_rows(void) {
    DailyRows r = daily_summary_rows(5 | DAILY_LOOK_ICONS);
    CHECK(r.wd == 2 && r.icon == 19 && r.hi == 39 && r.lo == -1, "5 days: %d %d %d %d",
          r.wd, r.icon, r.hi, r.lo);
    r = daily_summary_rows(5);
    CHECK(r.wd == 2 && r.icon == -1 && r.hi == 19, "no icons");
    r = daily_summary_rows(5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED);
    CHECK(r.wd == -1 && r.icon == 2 && r.hi == 22 && r.lo == 39, "stacked, no weekdays");
    // Beside the icon: the block's middle row on the icon's.
    r = daily_summary_rows(3 | DAILY_LOOK_ICONS);
    CHECK(r.icon == 9 && r.wd == 2 && r.hi == 19, "3 days: %d %d %d", r.icon, r.wd, r.hi);
    r = daily_summary_rows(3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD);
    CHECK(r.icon == 2 && r.wd == -1 && r.hi == 4, "3 days, no weekdays: %d %d", r.icon, r.hi);
    r = daily_summary_rows(3 | DAILY_LOOK_ICONS | DAILY_LOOK_SMALL | DAILY_LOOK_STACKED);
    CHECK(r.icon == 19 && r.wd == 2 && r.hi == 19 && r.lo == 36, "3 days stacked: %d", r.icon);
    // Every look's last cap row ends its pad above the bottom.
    for (int look = 0; look < 128; ++look) {
        const DailyRows q = daily_summary_rows((uint8_t) look);
        const int last = (q.lo >= 0 ? q.lo : q.hi) + status_cap_h(DAILY_FONT_H);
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
    // Gothic 24's widths: digits 9 px, '|' 3, a minus 6 (bold one more each).
    const DailyWidths narrow = { 36, 18, 3, 9, 17, 15 };   // 14|4
    const DailyWidths wide = { 36, 24, 3, 24, 17, 15 };    // -12|-18
    DailyWidths days[5] = { narrow, narrow, narrow, narrow, narrow };
    CHECK(daily_summary_need(&narrow, 5 | DAILY_LOOK_ICONS) == 30, "the row");
    CHECK(daily_summary_need(&narrow, 3 | DAILY_LOOK_ICONS) == 17 + 4 + 36, "beside the icon");
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (5 | DAILY_LOOK_ICONS),
          "fits");
    // 45|37 in a 5-day column of 40 (docs/adr/0015): 39 px fits, 40 does not.
    const DailyWidths warm = { 36, 18, 3, 18, 17, 15 };
    DailyWidths hot = warm;
    hot.bar = 4;
    days[2] = warm;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (5 | DAILY_LOOK_ICONS), "39 px");
    days[2] = hot;
    // Past it, each high over its low in the weekday's row: the same 55 px.
    const uint8_t no_wd = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == no_wd, "40 px");
    CHECK(daily_summary_h(no_wd) == 55, "as tall");
    days[2] = wide;   // 51 px: past 39
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == no_wd, "5 days: the icon gains nothing");
    // 3 days at 64 px: 17 + 4 + 51 = 72 past 63; 15 + 4 + 51 = 70, still: each high over its low
    // beside the 17 px icon, the weekday dropped, 35 px as set.
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, days, 3, 64)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "3 days stacked");
    const DailyWidths edge = { 36, 20, 3, 20, 17, 15 };    // 43: 64 past 63, 62 fits
    days[2] = edge;
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, days, 3, 64)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_SMALL), "3 days: the 15 px icon gives room");
    // °F beside the widest drawings (23 px at 17 and at 15): 23 + 4 + 39 = 66 past 65.
    const DailyWidths cloud = { 27, 18, 3, 18, 23, 23 };   // 43|30
    DailyWidths three[3] = { cloud, cloud, cloud };
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, three, 3, 66)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED)
          && daily_summary_h(3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED) == 35,
          "°F beside a wide icon: 35 px as counted");
    // The fit's own SMALL is re-decided; NO_WD and the counted STACKED are kept.
    days[2] = narrow;
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_SMALL
                            | DAILY_LOOK_NO_WD, days, 3, 64)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "refit");
    // Without the icons a wide day fits 3 columns; in 5 it drops the weekday for its low.
    days[1] = wide;
    CHECK(daily_summary_fit(3, days, 3, 66) == 3, "3 days without icons at 66 px");
    CHECK(daily_summary_fit(5, days, 5, 40) == (5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED),
          "5 days without icons");
    // Right under a 5-day graph (no weekdays, 38 px) a wide day loses its icon and stacks: 35.
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD, days, 5, 40)
          == (5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "under the graph");
    // Right under a 3-day graph (21 px) nothing taller: without the icon.
    const DailyWidths wide3 = { 36, 24, 3, 24, 26, 23 };
    DailyWidths under3[3] = { wide3, wide3, wide3 };
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD, under3, 3, 64)
          == (3 | DAILY_LOOK_NO_WD), "under a 3-day graph");
}

static void test_counted(void) {
    // The settings page counts each high over its low at 5 days with Bold values (72 px).
    CHECK(daily_summary_counted_look(5 | DAILY_LOOK_ICONS, true) == (5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED)
          && daily_summary_h(5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED) == 72, "5 days bold");
    CHECK(daily_summary_counted_look(5 | DAILY_LOOK_ICONS, false) == (5 | DAILY_LOOK_ICONS), "5 days");
    CHECK(daily_summary_counted_look(3 | DAILY_LOOK_ICONS, true) == (3 | DAILY_LOOK_ICONS), "3 days bold");
    CHECK(daily_summary_counted_look(5, true) == (5 | DAILY_LOOK_STACKED), "5 days bold, no icons");
    CHECK(daily_summary_counted_look(5 | 0x70, false) == 5, "the setting's bits");
}

static uint32_t s_seed = 2024;

// A width a day's part could measure: 0 to `max` px.
static uint8_t any(int max) {
    s_seed = s_seed * 1103515245u + 12345u;
    return (uint8_t)((s_seed >> 16) % (uint32_t)(max + 1));
}

static void test_never_taller(void) {
    // Whatever the days measure, beside whatever graph, the watch draws the band no taller than
    // the look the settings page counted (view-cycle.js dailyLookOf, held to
    // daily_summary_counted_look by scripts/check-daily-summary-lockstep.js).
    int cases = 0;
    for (int d = 3; d <= 5; d += 2) {
        for (int icons = 0; icons <= 1; ++icons) {
            for (int bold = 0; bold <= 1; ++bold) {
                const uint8_t counted = daily_summary_counted_look(
                    (uint8_t)(d | (icons ? DAILY_LOOK_ICONS : 0)), bold != 0);
                const int h = daily_summary_h(counted);
                for (int join = DAILY_JOIN_NONE; join <= DAILY_JOIN_UNDER; ++join) {
                    for (int g = 0; g <= 5; ++g) {
                        const uint8_t base = daily_summary_base_look(counted, (uint8_t) join, g);
                        const bool ticks = daily_summary_ticks_only(base, (uint8_t) join, g);
                        const int col_w = daily_summary_col_w(d, 200, join != DAILY_JOIN_NONE ? g : 0);
                        for (int k = 0; k < 400; ++k) {
                            DailyWidths w[DAILY_SUMMARY_DAYS_MAX];
                            for (int i = 0; i < d; ++i) {
                                w[i].wd = any(40);
                                w[i].hi = any(30);
                                w[i].bar = any(5);
                                w[i].lo = any(30);
                                w[i].icon = any(26);
                                w[i].icon_small = any(23);
                            }
                            const uint8_t fit = daily_summary_fit(base, w, d, col_w);
                            const uint8_t drawn = daily_summary_plot_look(fit, any(120), ticks);
                            CHECK(daily_summary_h(drawn) <= h, "look %d drawn at %d (%d px past %d)",
                                  counted, drawn, daily_summary_h(drawn), h);
                            ++cases;
                        }
                    }
                }
            }
        }
    }
    CHECK(cases == 2 * 2 * 2 * 3 * 6 * 400, "every case: %d", cases);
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

static void test_wire(void) {
    // Screen 0: place 3, 5 days; screen 1: none; screen 2: place 2, 3 days; Weather icons.
    const uint16_t wire = 0x1A03;
    CHECK(daily_wire_place(wire, 0) == 3 && daily_wire_place(wire, 1) == 0
          && daily_wire_place(wire, 2) == 2, "places");
    CHECK(daily_wire_look(wire, 0) == (5 | DAILY_LOOK_ICONS)
          && daily_wire_look(wire, 2) == (3 | DAILY_LOOK_ICONS), "looks");
    CHECK(daily_wire_look(0x0A03, 2) == 3 && daily_wire_look(0x0A03, 0) == 5, "no icons");
    // A screen's 3 days without a place: no place, its look kept for nothing.
    CHECK(daily_wire_place(0x0008, 0) == 0, "3 days alone");
    CHECK(DAILY_WIRE_MASK == 0x1FFF, "13 bits");
}

static void test_join(void) {
    const uint8_t look = 5 | DAILY_LOOK_ICONS;
    // Right under a days graph of its days: no weekdays; of other days, or not under: its own.
    CHECK(daily_summary_base_look(look, DAILY_JOIN_UNDER, 5) == (look | DAILY_LOOK_NO_WD), "under");
    CHECK(daily_summary_base_look(look, DAILY_JOIN_UNDER, 3) == look
          && daily_summary_base_look(look, DAILY_JOIN_UNDER, 0) == look
          && daily_summary_base_look(look, DAILY_JOIN_OVER, 5) == look
          && daily_summary_base_look(look, DAILY_JOIN_NONE, 5) == look, "keeps its weekdays");
    CHECK(daily_summary_base_look(3 | DAILY_LOOK_ICONS, DAILY_JOIN_UNDER, 3)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD), "3 days under 3");
    CHECK(daily_summary_base_look(look | 0x50, DAILY_JOIN_NONE, 0) == look, "the setting's bits");
    CHECK(daily_summary_base_look(look | DAILY_LOOK_STACKED, DAILY_JOIN_UNDER, 5)
          == (look | DAILY_LOOK_STACKED | DAILY_LOOK_NO_WD), "the counted high over low kept");
    // Right over a days graph of its days, the graph keeps its ticks alone.
    CHECK(daily_summary_ticks_only(look, DAILY_JOIN_OVER, 5), "over 5");
    CHECK(!daily_summary_ticks_only(look, DAILY_JOIN_OVER, 3)
          && !daily_summary_ticks_only(look, DAILY_JOIN_OVER, 0)
          && !daily_summary_ticks_only(look, DAILY_JOIN_UNDER, 5)
          && !daily_summary_ticks_only(look, DAILY_JOIN_NONE, 5), "keeps its weekdays");
    // The graph's lines under 20 rows with 17 px icons: 15 px.
    CHECK(daily_summary_plot_look(look, 40, false) == look, "20 rows over the foot");
    CHECK(daily_summary_plot_look(look, 39, false) == (look | DAILY_LOOK_SMALL), "19 rows");
    CHECK(daily_summary_plot_look(look, 27, true) == look
          && daily_summary_plot_look(look, 26, true) == (look | DAILY_LOOK_SMALL), "the ticks");
    CHECK(daily_summary_plot_look(5, 10, false) == 5, "no icons");
}

int main(void) {
    test_data();
    test_height();
    test_rows();
    test_columns();
    test_fit();
    test_counted();
    test_never_taller();
    test_x();
    test_past();
    test_wire();
    test_join();
    if (s_failures) {
        printf("daily_summary_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("daily_summary_test OK\n");
    return 0;
}
