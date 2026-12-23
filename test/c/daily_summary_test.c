// Host-compiled test for src/c/appendix/daily_summary.h (Daily summary's rules, emery only):
// docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md. The data's layout and validation, the
// band's height for every look, its rows, its columns beside a days graph and on their own, the
// look the settings page counts and when the numbers are bold, each day's icon a box smaller where
// it doesn't fit beside its numbers (17, 15, 13 px, that day alone), the fit's fallback (the icon
// beside its high over its low, then without the icons, then each high over its low in the
// weekday's row), 3 days bold beside each high over its low every day, Stack high and low's high
// over its low in every look the fit takes, and that it never draws the band taller than the
// counted look, the band's gap around the '|' (never at the cost of an icon's
// box), each day's parts across, a high over its low by their digits with a minus hanging left of
// them (never out of the column or into the icon), the days before today, the setting's word, how
// the band meets a forecast graph, and which of the two names the days beside a days graph of as
// many: the band while it draws its weekdays, the graph where the fit dropped them, neither with
// the screen's Weekdays off.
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
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_NO_WD) == 38, "Weekdays off: %d",
          daily_summary_h(5 | icons | DAILY_LOOK_NO_WD));
    CHECK(daily_summary_h(5 | DAILY_LOOK_NO_WD) == 18, "5 days, no icons, Weekdays off");
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_SMALL) == 53, "15 px icons");
    // Stack high and low, the setting's STACKED (THE ROWS): the icon beside each high over its low,
    // at 5 days as at 3 (the owner, 19 Dec), counted as Bold values counts it: 55 px with the
    // weekdays and 38 without, room for the icon over each high over its low without the weekdays
    // the fit may fall back to; without the icons 52 and 35. With Bold values and the icons it has
    // no say: each high is over its low beside the icon anyway (the owner, 12 Dec).
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_STACKED) == 55
          && daily_summary_h(5 | icons | DAILY_LOOK_STACKED) == daily_summary_h(5 | icons | DAILY_LOOK_BOLD), "stacked");
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_STACKED | DAILY_LOOK_NO_WD) == 38, "stacked, Weekdays off");
    CHECK(daily_look_first(5 | icons | DAILY_LOOK_STACKED)
          == (5 | icons | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE), "5 days stacked: beside the icon, bold or not");
    CHECK(daily_summary_h(5 | DAILY_LOOK_STACKED) == 52 && daily_summary_h(3 | DAILY_LOOK_STACKED) == 52,
          "stacked without the icons");
    CHECK(daily_summary_h(5 | DAILY_LOOK_STACKED | DAILY_LOOK_NO_WD) == 35
          && daily_summary_h(3 | DAILY_LOOK_STACKED | DAILY_LOOK_NO_WD) == 35, "stacked, neither");
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_STACKED | DAILY_LOOK_BOLD) == 55
          && daily_summary_h(5 | icons | DAILY_LOOK_BOLD) == 55
          && daily_summary_h(3 | icons | DAILY_LOOK_STACKED | DAILY_LOOK_BOLD) == 52, "stacked, bold");
    CHECK(daily_summary_h(5 | DAILY_LOOK_STACKED | DAILY_LOOK_BOLD) == 52, "stacked, bold, no icons: its own");
    CHECK(daily_look_first(5 | icons | DAILY_LOOK_BOLD)
          == (5 | icons | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE), "5 days bold: beside the icon");
    CHECK(daily_look_first(5 | icons | DAILY_LOOK_BOLD | DAILY_LOOK_STACKED)
          == (5 | icons | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE), "...with Stack high and low too");
    // 3 days: the weekday over the icon beside the high|low (2 + 14 + 3 + 17 + 2).
    CHECK(daily_summary_h(3 | icons) == 38, "3 days: %d", daily_summary_h(3 | icons));
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_SMALL) == 36, "3 days, 15 px icons");
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_NO_WD) == 21, "3 days, Weekdays off");
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_STACKED) == 52, "3 days stacked");
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED) == 35,
          "3 days stacked, no weekdays");
    CHECK(daily_summary_h(3) == 35, "3 days without icons");
    CHECK(daily_summary_h(3 | DAILY_LOOK_NO_WD) == 18, "3 days, no icons, Weekdays off");
    // The icon beside its high over its low at 5 days (2 + 14 + 3 + 31 + 2, the icon centred on
    // the two lines): as tall as at 3 days, and 3 px under the icon over the high|low.
    const DailyLook tall5 = 5 | icons | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    CHECK(daily_summary_h(tall5) == 52, "5 days, the icon beside: %d", daily_summary_h(tall5));
    CHECK(daily_summary_h(tall5 | DAILY_LOOK_SMALL) == 52, "...with the 15 px icon");
    CHECK(daily_summary_h(tall5 | DAILY_LOOK_NO_WD) == 35, "...without weekdays");
    CHECK(daily_look_tall(5 | icons) == tall5 && daily_look_tall(3 | icons) == (3 | icons | DAILY_LOOK_STACKED),
          "the tall look");
    CHECK(daily_summary_h(5 | DAILY_LOOK_BESIDE) == 35 && daily_summary_h(5 | DAILY_LOOK_BESIDE | DAILY_LOOK_STACKED)
          == daily_summary_h(5 | DAILY_LOOK_STACKED), "BESIDE without the icons: nothing beside");
    // Bold values counts the room the tall look needs (THE LOOK): 3 days with the icons 52 and 35
    // without the weekdays (of 38 and 21); 5 days, and every look without the icons, as they are.
    const DailyLook bold = DAILY_LOOK_BOLD;
    CHECK(daily_summary_h(3 | icons | bold) == 52, "3 days bold: %d", daily_summary_h(3 | icons | bold));
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_NO_WD | bold) == 35, "3 days bold, Weekdays off");
    CHECK(daily_summary_h(5 | icons | bold) == 55 && daily_summary_h(5 | icons | DAILY_LOOK_NO_WD | bold) == 38,
          "5 days bold: as regular");
    CHECK(daily_summary_h(5 | bold) == 35 && daily_summary_h(3 | bold) == 35
          && daily_summary_h(3 | DAILY_LOOK_NO_WD | bold) == 18, "bold without the icons");
    // A look's own rows never count the Bold: daily_look_h is what it draws.
    CHECK(daily_look_h(3 | icons | bold) == 38 && daily_look_h(5 | icons | bold) == 55, "drawn");
    // The gap is across: no row.
    CHECK(daily_summary_h(5 | icons | (2 << DAILY_LOOK_GAP_SHIFT)) == 55, "the gap");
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
    // 3 days: the weekday on top; under it the numbers' middle row on the icon's.
    r = daily_summary_rows(3 | DAILY_LOOK_ICONS);
    CHECK(r.wd == 2 && r.icon == 19 && r.hi == 21, "3 days: %d %d %d", r.wd, r.icon, r.hi);
    r = daily_summary_rows(3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD);
    CHECK(r.icon == 2 && r.wd == -1 && r.hi == 4, "3 days, no weekdays: %d %d", r.icon, r.hi);
    r = daily_summary_rows(3 | DAILY_LOOK_ICONS | DAILY_LOOK_SMALL | DAILY_LOOK_STACKED);
    CHECK(r.wd == 2 && r.icon == 27 && r.hi == 19 && r.lo == 36, "3 days stacked: %d", r.icon);
    r = daily_summary_rows(3);
    CHECK(r.wd == 2 && r.icon == -1 && r.hi == 19, "3 days without icons");
    // 5 days, the icon beside its high over its low: the weekday on top, the icon centred on the
    // two lines, as at 3 days.
    r = daily_summary_rows(5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE);
    CHECK(r.wd == 2 && r.icon == 26 && r.hi == 19 && r.lo == 36, "5 days beside: %d %d %d %d",
          r.wd, r.icon, r.hi, r.lo);
    r = daily_summary_rows(5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE
                           | DAILY_LOOK_SMALL | DAILY_LOOK_NO_WD);
    CHECK(r.wd == -1 && r.icon == 10 && r.hi == 2 && r.lo == 19, "...15 px, no weekdays: %d", r.icon);
    // Every look's last row ends its pad above the bottom, and no setting draws taller than it counts
    // (its first look: a setting with Bold values draws none of its own).
    for (int look = 0; look < 0x800; ++look) {
        const DailyRows q = daily_summary_rows((DailyLook) look);
        const int last = (q.lo >= 0 ? q.lo : q.hi) + status_cap_h(DAILY_FONT_H);
        const int h = daily_look_h((DailyLook) look);
        CHECK(last <= h - DAILY_PAD, "look %d: text to %d of %d", look, last, h);
        if (q.icon >= 0) {
            CHECK(q.icon + daily_look_icon_px((DailyLook) look) <= h - DAILY_PAD, "look %d icon", look);
        }
        CHECK(daily_look_h(daily_look_first((DailyLook) look)) <= daily_summary_h((DailyLook) look),
              "look %d counts less than it draws", look);
    }
}

static void test_columns(void) {
    CHECK(daily_summary_col_w(5, 200, 5) == 40 && daily_summary_col_w(5, 200, 0) == 40, "5 days");
    CHECK(daily_summary_col_w(3, 200, 3) == 64, "3 days over a 3-day graph");
    CHECK(daily_summary_col_w(3, 200, 0) == 66 && daily_summary_col_w(3, 200, 5) == 66,
          "3 days on their own");
    CHECK(daily_summary_col_w(5, 200, 3) == 40, "5 days over a 3-day graph");
}

// A look with the band's gap (THE GAP).
#define GAP(g) ((DailyLook)((g) << DAILY_LOOK_GAP_SHIFT))

static void test_fit(void) {
    // Gothic 24's widths: digits 9 px, '|' 3, a minus 6; bold: digits 10, '|' 4, a minus 6.
    const DailyWidths narrow = { 36, 18, 3, 9, 17, 15, 13, 0, 0 };   // 14|4
    const DailyWidths wide = { 36, 24, 3, 24, 17, 15, 13, 6, 6 };    // -12|-18
    DailyWidths days[5] = { narrow, narrow, narrow, narrow, narrow };
    CHECK(daily_summary_need(&narrow, 5 | DAILY_LOOK_ICONS, 40) == 30, "the row");
    CHECK(daily_summary_need(&narrow, 3 | DAILY_LOOK_ICONS, 66) == 17 + 4 + 30,
          "beside the icon, the weekday on its own row");
    CHECK(daily_summary_need(&narrow, 5 | DAILY_LOOK_ICONS | GAP(2), 40) == 34, "the gap either side");
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (5 | DAILY_LOOK_ICONS | GAP(2)),
          "fits, 2 px either side of the '|'");
    // 45|37 in a 5-day column of 40 (docs/adr/0015): 39 px fits, 40 does not; one such day leaves
    // the whole band without a gap.
    const DailyWidths warm = { 36, 18, 3, 18, 17, 15, 13, 0, 0 };
    DailyWidths hot = warm;
    hot.bar = 4;
    days[2] = warm;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (5 | DAILY_LOOK_ICONS), "39 px");
    days[2] = hot;
    // Past it, the icon beside its high over its low (52 px, of the 55), with the most gap that
    // keeps it: 17 + 2 + 18 = 37.
    const DailyLook tall5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (tall5 | GAP(2)), "40 px");
    // 51 px: the 17 px icon beside 24 (41) is past 39; that day's 15 px one fits, with no gap; the
    // other days keep their 17 px icons.
    days[2] = wide;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == tall5, "5 days: the icon beside");
    CHECK(daily_day_icon_px(&days[2], tall5, 40) == 15 && daily_day_icon_px(&days[0], tall5, 40) == 17,
          "5 days: that day's 15 px icon, the others' 17");
    // Wider still (30 px numbers): the icons go before the weekdays (the owner, 12 Dec), each high
    // over its low under its weekday, 52 px of the 55; the weekdays dropped, each high over its low
    // under its icon (55 px), only comes after.
    const DailyLook no_wd = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED;
    const DailyWidths wider = { 36, 30, 3, 30, 17, 15, 13, 0, 0 };
    days[2] = wider;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (5 | DAILY_LOOK_STACKED),
          "5 days: the icons go, the weekdays stay: %d", daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40));
    CHECK(daily_summary_h(5 | DAILY_LOOK_STACKED) == 52 && daily_look_h(no_wd) == 55, "52 and 55 px");
    days[2] = wide;
    // 3 days at 64 px: 17 + 4 + 51 = 72 past 63; 15 + 4 + 51 = 70 and 13 + 4 + 51 = 68, still; the
    // icon beside its high over its low is taller than the 38 a regular screen counts: without the
    // icons, the weekday over the high|low, 35 px of the 38, 2 px either side of the '|'.
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, days, 3, 64) == (3 | GAP(2)),
          "3 days: the weekdays kept");
    const DailyWidths edge = { 36, 20, 3, 20, 17, 15, 13, 0, 0 };    // 43: 64 past 63, 62 fits
    days[2] = edge;
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, days, 3, 64) == (3 | DAILY_LOOK_ICONS)
          && daily_day_icon_px(&days[2], 3 | DAILY_LOOK_ICONS, 64) == 15
          && daily_day_icon_px(&days[0], 3 | DAILY_LOOK_ICONS, 64) == 17,
          "3 days: the 15 px icon gives that day room, the others keep theirs");
    // °F beside the partly cloudy icon (23 px at 17 and at 15): 23 + 4 + 39 = 66 past 65; its 13 px
    // drawing, 17 px: 60, 2 px either side of the '|'.
    const DailyWidths pc = { 27, 18, 3, 18, 23, 23, 17, 0, 0 };   // 43|30
    DailyWidths three[3] = { pc, pc, pc };
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, three, 3, 66) == (3 | DAILY_LOOK_ICONS | GAP(2))
          && daily_day_icon_px(&three[1], 3 | DAILY_LOOK_ICONS | GAP(2), 66) == 13,
          "°F beside a wide icon: its 13 px drawing");
    // Numbers too wide even alone (65 px past 63): each high over its low beside the icon, the
    // weekday dropped, 35 px.
    const DailyWidths huge = { 36, 30, 5, 30, 17, 15, 13, 0, 0 };
    DailyWidths huge3[3] = { narrow, huge, narrow };
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, huge3, 3, 64)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "3 days stacked");
    // The fit's own SMALL is dropped; NO_WD and the counted STACKED are kept.
    days[2] = narrow;
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_SMALL
                            | DAILY_LOOK_NO_WD, days, 3, 64)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "refit");
    // Without the icons a wide day fits 3 columns; in 5 it drops the weekday for its low.
    days[1] = wide;
    CHECK(daily_summary_fit(3, days, 3, 66) == (3 | GAP(2)), "3 days without icons at 66 px");
    CHECK(daily_summary_fit(5, days, 5, 40) == (5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED),
          "5 days without icons");
    // Weekdays off at 5 days (38 px): a wide day takes its 15 px icon beside its high over its
    // low, 35; past that it loses its icon and stacks, 35.
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD, days, 5, 40)
          == (tall5 | DAILY_LOOK_NO_WD)
          && daily_day_icon_px(&days[1], tall5 | DAILY_LOOK_NO_WD, 40) == 15, "Weekdays off");
    days[1] = wider;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD, days, 5, 40)
          == (5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "Weekdays off, wider");
    // Weekdays off at 3 days (21 px) nothing taller: without the icon.
    const DailyWidths wide3 = { 36, 24, 3, 24, 26, 23, 20, 0, 0 };
    DailyWidths under3[3] = { wide3, wide3, wide3 };
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD, under3, 3, 64)
          == (3 | DAILY_LOOK_NO_WD | GAP(2)), "3 days, Weekdays off");
}

static void test_gap(void) {
    // THE GAP: 2 px either side of the '|', else 1, else 0, the most every day of the band keeps
    // its look with: once per band.
    const DailyWidths one = { 27, 18, 3, 15, 17, 15, 13, 0, 0 };    // 36: +2 is 38, +4 is 40
    DailyWidths w[5] = { one, one, one, one, one };
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, w, 5, 40) == (5 | DAILY_LOOK_ICONS | GAP(1)), "1 px");
    w[4].lo = 18;   // 39: no room
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, w, 5, 40) == (5 | DAILY_LOOK_ICONS), "0 px");
    w[4].lo = 9;
    w[0].lo = 9;
    w[1].lo = 9;
    w[2].lo = 9;
    w[3].lo = 9;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, w, 5, 40) == (5 | DAILY_LOOK_ICONS | GAP(2)), "2 px");
    // A gap never costs a look: the 15 px icons beside the high|low without a gap (15 + 4 + 43 = 62
    // of 63), never the look without the icons and 2 px either side.
    const DailyWidths edge = { 36, 20, 3, 20, 17, 15, 13, 0, 0 };
    DailyWidths e3[3] = { edge, edge, edge };
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, e3, 3, 64) == (3 | DAILY_LOOK_ICONS)
          && daily_day_icon_px(&e3[0], 3 | DAILY_LOOK_ICONS, 64) == 15, "the look first");
    // Nor an icon's box: in 66 px the 17 px icons fit with no gap (64 of 65), and a gap of 1 would
    // take each day down to its 15 px icon (66, then 64): no gap, the 17 px icons kept.
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, e3, 3, 66) == (3 | DAILY_LOOK_ICONS)
          && daily_day_icon_px(&e3[0], 3 | DAILY_LOOK_ICONS, 66) == 17
          && daily_summary_fits(e3, 3, 3 | DAILY_LOOK_ICONS | GAP(1), 66), "the icon's box first");
    // At 3 days the icon stands 4 px from its numbers whatever the gap; at 5 the icon beside its
    // high over its low stands the band's gap from them.
    CHECK(daily_need_at(&edge, 3 | DAILY_LOOK_ICONS | GAP(2), 17) == 17 + 4 + 43 + 4, "3 days");
    CHECK(daily_need_at(&edge, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | GAP(2), 17) == 17 + 4 + 20,
          "3 days, the icon beside its high over its low: no '|'");
    CHECK(daily_need_at(&edge, 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE | GAP(2), 17)
          == 17 + 2 + 20, "5 days beside");
    // A look with no '|' and nothing beside its numbers takes no gap: each high over its low under
    // its icon, or with no icon, and the icon beside them at 3 days.
    const DailyWidths huge = { 36, 30, 5, 30, 17, 15, 13, 0, 0 };
    DailyWidths h5[5] = { huge, huge, huge, huge, huge };
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, h5, 5, 40) == (5 | DAILY_LOOK_STACKED), "stacked: none");
    // Stack high and low: the icon beside each high over its low doesn't fit, so the icons go, as
    // with Bold values: no gap.
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, h5, 5, 40) == (5 | DAILY_LOOK_STACKED),
          "stacked, the icons gone: none");
    CHECK(daily_summary_fit(5, h5, 5, 40) == (5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED),
          "stacked without icons: none");
    // Where no look fits, the last no taller, without a gap: 65 px of numbers in 63.
    DailyWidths h3[3] = { huge, huge, huge };
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD, h3, 3, 64) == (3 | DAILY_LOOK_NO_WD),
          "none fits");
    CHECK(daily_summary_with_gap(3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, h3, 3, 64)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED), "3 days beside: none");
    // A gap in the look the fit starts from is the fit's own: dropped and picked again.
    DailyWidths n5[5] = { one, one, one, one, one };
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | GAP(3), n5, 5, 40) == (5 | DAILY_LOOK_ICONS | GAP(1)),
          "refit");
    CHECK(daily_look_gap(GAP(3)) == 3 && daily_look_gap(5 | DAILY_LOOK_ICONS) == 0, "read back");
}

static void test_bold(void) {
    // Bold values is each screen's own (THE SETTING), at 3 days and at 5.
    CHECK(daily_summary_bold(3 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD), "3 days bold");
    CHECK(daily_summary_bold(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD)
          && daily_summary_bold(5 | DAILY_LOOK_NO_WD | DAILY_LOOK_BOLD), "5 days bold");
    CHECK(!daily_summary_bold(3 | DAILY_LOOK_ICONS) && !daily_summary_bold(5 | DAILY_LOOK_ICONS),
          "without Bold values");
    // The fitted look keeps no Bold: the band is laid out at what it draws.
    const DailyWidths sun = { 30, 20, 4, 20, 19, 16, 15, 0, 0 };    // bold 45|37: 44 px
    DailyWidths w[5] = { sun, sun, sun, sun, sun };
    const DailyLook tall5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    // 5 days: 44 px past 39; the 19 px sun beside its high over its low, 19 + 20 = 39, no gap.
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, w, 5, 40) == tall5, "5 days bold");
    // The 18 px rain: 1 px; the 15 px moon: 2 px. The 20 px sleet: its own 18 px drawing at 15, the
    // rain beside it at 17, 1 px.
    w[0].icon = 18; w[1].icon = 18; w[2].icon = 18; w[3].icon = 18; w[4].icon = 18;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, w, 5, 40) == (tall5 | GAP(1)), "rain");
    w[2].icon = 15;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, w, 5, 40) == (tall5 | GAP(1)),
          "a band's gap: the narrowest room");
    w[2].icon = 20;
    w[2].icon_small = 18;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, w, 5, 40) == (tall5 | GAP(1))
          && daily_day_icon_px(&w[2], tall5 | GAP(1), 40) == 15
          && daily_day_icon_px(&w[1], tall5 | GAP(1), 40) == 17, "sleet: its 15 px icon alone");
    // A 26 px icon (23 at 15, 20 at 13: the cloud's drawings until 12 Dec): no box fits beside,
    // 20 + 20 = 40 of 39; without the icons the bold pair (44 px) still doesn't: the icons go
    // before the weekdays (the owner, 12 Dec), each high over its low under its weekday, 52 px.
    w[2].icon = 26;
    w[2].icon_small = 23;
    w[2].icon_smallest = 20;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, w, 5, 40) == (5 | DAILY_LOOK_STACKED),
          "a 26 px icon");
    // Where one digit would fit under the icon on one line (10 + 4 + 16, 5|-5, is 30) 5 days bold
    // still take the icon beside each high over its low: every day as tall, as at 3 days (the owner,
    // 12 Dec: "lock stack on with bold at 5 days too").
    const DailyWidths cold = { 30, 10, 4, 16, 26, 23, 20, 0, 6 };   // 5|-5
    DailyWidths c[5] = { cold, cold, cold, cold, cold };
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, c, 5, 40) == tall5,
          "5 days bold, one digit");
    // 3 days bold: the icon beside its high over its low, every day: beside a bold 43|30 the 23 px
    // partly cloudy icon at 17 px, 23 + 4 + 20 = 47 of 65, 52 px of the 52 counted.
    const DailyWidths pc = { 30, 20, 4, 20, 23, 23, 17, 0, 0 };
    DailyWidths p3[3] = { pc, pc, pc };
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, p3, 3, 66)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED)
          && daily_day_icon_px(&p3[0], 3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, 66) == 17,
          "3 days bold: the icon kept");
    // Regular, the same widths keep the icons on one line, the 13 px drawing (17 px): 17 + 4 + 44
    // = 65 of 65, no gap.
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, p3, 3, 66) == (3 | DAILY_LOOK_ICONS)
          && daily_day_icon_px(&p3[0], 3 | DAILY_LOOK_ICONS, 66) == 13, "3 days regular");
    // Where the bold pair would fit beside the icon on one line (19 + 4 + 34, 12|6, is 57) 3 days
    // bold still take the icon beside each high over its low: every day as tall, 52 px.
    const DailyWidths mild = { 30, 20, 4, 10, 19, 16, 15, 0, 0 };
    DailyWidths m3[3] = { mild, mild, mild };
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, m3, 3, 66)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED)
          && daily_look_h(3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED) == 52, "3 days bold, every day");
    CHECK(daily_look_first(3 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD) == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED)
          && daily_look_first(3 | DAILY_LOOK_ICONS) == (3 | DAILY_LOOK_ICONS)
          && daily_look_first(3 | DAILY_LOOK_BOLD) == 3
          && daily_look_first(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD) == tall5
          && daily_look_first(5 | DAILY_LOOK_ICONS) == (5 | DAILY_LOOK_ICONS),
          "the look a setting draws first: bold with the icons beside each high over its low");
    // Weekdays off at 3 days bold (35 counted): the tall look without its weekday row.
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_BOLD, p3, 3, 66)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "3 days bold, Weekdays off");
}

// Icons' widths in the 17, 15 and 13 px boxes: some of emery's drawings' from 12 to 23 Dec, wider
// than any weather drawing is now, so two digits still take a day a box down in the cases below
// (test/layout/domain/daily-summary-look.test.js holds the drawings' own widths, and that beside
// every bold pair from -9 to 99 each keeps its 17 px drawing).
static const uint8_t CLOUD[3] = { 19, 18, 16 };
static const uint8_t SUN_CLOUD[3] = { 23, 19, 17 };
static const uint8_t MOON_CLOUD[3] = { 23, 17, 16 };
static const uint8_t SUN[3] = { 19, 16, 15 };
static const uint8_t SLEET[3] = { 20, 18, 15 };
static const uint8_t RAIN[3] = { 18, 16, 14 };

// A number's width in Gothic 24 (docs/adr/0015): digits 9 px and a minus 6; bold 10 and 6.
static int16_t num_w(int v, bool bold) {
    int w = v < 0 ? 6 : 0;
    for (int a = v < 0 ? -v : v; ; a /= 10) {
        w += bold ? 10 : 9;
        if (a < 10) { break; }
    }
    return (int16_t) w;
}

// A day as the watch measures it: a 30 px weekday, its high and low, the '|' between (3 px, bold
// 4), its icon's drawings in the three boxes, and the 6 px minus before a negative high or low.
static DailyWidths day_w(int hi, int lo, bool bold, const uint8_t *icon) {
    const DailyWidths w = { 30, num_w(hi, bold), (int16_t)(bold ? 4 : 3), num_w(lo, bold),
                            icon[0], icon[1], icon[2], (uint8_t)(hi < 0 ? 6 : 0), (uint8_t)(lo < 0 ? 6 : 0) };
    return w;
}

// Each day's box in a fitted look, as daily_summary_layer.c draws it: "17 13 13".
static const char *boxes(const DailyWidths *w, int n, DailyLook look, int col_w) {
    static char out[32];
    int at = 0;
    for (int i = 0; i < n; ++i) {
        at += snprintf(out + at, sizeof(out) - (size_t) at, i ? " %d" : "%d",
                       daily_day_icon_px(&w[i], look, col_w));
    }
    return out;
}

// THE DIGITS, for day `w` in `look` in its column [col_x, col_x + col_w) while it fits it: a high
// over its low stays in the column, clear of the icon beside it, and where its digits align (beside
// the icon) both numbers' digits stand on one digit block, or (in the column) each centred, or its
// number shifted right to the column's pad where its minus needs it.
static void check_digits(const DailyWidths *w, DailyLook look, int col_x, int col_w) {
    if (!(look & DAILY_LOOK_STACKED) || daily_summary_need(w, look, col_w) > col_w - DAILY_FIT_PAD) { return; }
    const DailyX x = daily_summary_x(w, look, col_x, col_w);
    const bool side = daily_look_side(look);
    const int clear = side ? x.icon + daily_icon_w_at(w, x.icon_px) + daily_look_icon_gap(look)
                      : col_x + DAILY_FIT_PAD;
    CHECK(!side || x.icon >= col_x + DAILY_FIT_PAD, "look %d: the icon at %d, its column at %d", look, x.icon, col_x);
    CHECK(x.hi >= clear && x.lo >= clear, "look %d: %d and %d, clear from %d", look, x.hi, x.lo, clear);
    CHECK(x.hi + w->hi <= col_x + col_w && x.lo + w->lo <= col_x + col_w, "look %d: past the column's right",
          look);
    if (side && daily_aligns_at(w, look, x.icon_px, col_w)) {
        const int block = daily_block_w(w);
        CHECK(x.hi + w->hi_minus - daily_digits_at(w->hi, w->hi_minus, block)
              == x.lo + w->lo_minus - daily_digits_at(w->lo, w->lo_minus, block), "look %d: off the block", look);
    } else if (!side) {
        const int hi = col_x + daily_half(col_w - (w->hi - w->hi_minus)) - w->hi_minus;
        const int lo = col_x + daily_half(col_w - (w->lo - w->lo_minus)) - w->lo_minus;
        CHECK((x.hi == hi || (x.hi == col_x + DAILY_FIT_PAD && hi < x.hi))
              && (x.lo == lo || (x.lo == col_x + DAILY_FIT_PAD && lo < x.lo)), "look %d: off the digits", look);
    }
}

static void test_icons(void) {
    // THE ICONS (the owner, 7 Dec: "choose for now the next smaller size of the icon if it does
    // not fit"): a day whose icon doesn't fit beside its numbers takes the same icon a box smaller,
    // 15 then 13, that day alone; the look, its height and the other days' icons stay.
    const DailyLook look3 = 3 | DAILY_LOOK_ICONS;
    CHECK(num_w(45, false) + 3 + num_w(37, false) == 39 && num_w(-12, true) == 26 && num_w(105, false) == 27,
          "the widths");
    // A row of the table each: 3 days, °F regular, 45|37 (39 px), in a 3-day graph's 64 px columns
    // and in their own 66: the cloud (19 + 4 + 39 = 62), the sun (62) and the sleet (63) keep 17;
    // the partly cloudy icon's 23 px is past it (66 of 63), its 15 px drawing fits (19 + 4 + 39 =
    // 62); at night 23 then 17 at 15. Each band takes the most gap its days keep their boxes with.
    static const struct {
        const char *name;
        const uint8_t *icon;
        int px64, gap64, px66, gap66;
    } ROWS[] = {
        { "cloud", CLOUD, 17, 0, 17, 1 },
        { "partly cloudy", SUN_CLOUD, 15, 0, 15, 1 },
        { "partly cloudy at night", MOON_CLOUD, 15, 1, 15, 2 },
        { "sun", SUN, 17, 0, 17, 1 },
        { "sleet", SLEET, 17, 0, 17, 1 },
    };
    for (unsigned r = 0; r < sizeof(ROWS) / sizeof(ROWS[0]); ++r) {
        const DailyWidths w = day_w(45, 37, false, ROWS[r].icon);
        const DailyWidths band[3] = { w, w, w };
        DailyLook fit = daily_summary_fit(look3, band, 3, 64);
        CHECK(fit == (look3 | GAP(ROWS[r].gap64)) && daily_day_icon_px(&w, fit, 64) == ROWS[r].px64,
              "%s in 64 px: look %d, %d px", ROWS[r].name, fit, daily_day_icon_px(&w, fit, 64));
        fit = daily_summary_fit(look3, band, 3, 66);
        CHECK(fit == (look3 | GAP(ROWS[r].gap66)) && daily_day_icon_px(&w, fit, 66) == ROWS[r].px66,
              "%s in 66 px: look %d, %d px", ROWS[r].name, fit, daily_day_icon_px(&w, fit, 66));
        CHECK(daily_look_h(fit) == daily_summary_h(look3), "%s: the band as tall", ROWS[r].name);
    }
    // A mixed band: the sun and the cloud at 17 px beside the partly cloudy icon at 15, centred in
    // the same 17 px row; beside the 3-day graph no gap (each day's 62 of 63), alone 1 px.
    DailyWidths mixed[3] = { day_w(45, 37, false, SUN), day_w(43, 30, false, CLOUD), day_w(41, 33, false, SUN_CLOUD) };
    CHECK(daily_summary_fit(look3, mixed, 3, 64) == look3 && !strcmp(boxes(mixed, 3, look3, 64), "17 17 15"),
          "mixed in 64 px: %s", boxes(mixed, 3, look3, 64));
    CHECK(daily_summary_fit(look3, mixed, 3, 66) == (look3 | GAP(1))
          && !strcmp(boxes(mixed, 3, look3 | GAP(1), 66), "17 17 15"), "mixed in 66 px");
    // The gap never costs a box: 2 px would fit the sun only at 15 (16 + 4 + 43 = 63), so 1 px.
    const DailyWidths sun1[1] = { day_w(45, 37, false, SUN) };
    CHECK(daily_summary_fit(look3, sun1, 1, 66) == (look3 | GAP(1))
          && daily_need_at(&sun1[0], look3 | GAP(2), 15) <= 65, "the sun keeps 17 px");
    // °C, 3 days regular: the cloud beside 6|-1 (27 px) and beside -2|-8 (33 px) at 17 px, 50 and 56
    // of 63, 2 px either side of the '|' (60); beside -12|-18 (51 px) not even at 13 (71): the band
    // drops its icons, keeps its weekdays (35 px of 38).
    DailyWidths c3[3] = { day_w(6, -1, false, CLOUD), day_w(-2, -8, false, CLOUD), day_w(4, 0, false, SUN) };
    CHECK(daily_summary_fit(look3, c3, 3, 64) == (look3 | GAP(2)) && !strcmp(boxes(c3, 3, look3, 64), "17 17 17"),
          "°C regular: %s", boxes(c3, 3, look3, 64));
    c3[1] = day_w(-12, -18, false, CLOUD);
    CHECK(daily_summary_fit(look3, c3, 3, 64) == (3 | GAP(2)), "°C regular, -12|-18: no icons");
    // °F past two digits: 105|82 (48 px) fits beside none of these icons' 13 px drawings (15 + 4 +
    // 48 = 67 of 63): no icons.
    DailyWidths hot[3] = { day_w(105, 82, false, SUN), mixed[0], mixed[0] };
    CHECK(daily_summary_fit(look3, hot, 3, 64) == (3 | GAP(2)), "105|82: no icons");
    // 3 days bold: the icon beside its high over its low every day, every icon at 17 px, °F
    // (23 + 4 + 20 = 47 of 63) and °C alike: nothing steps down there.
    const DailyLook bold3 = 3 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, tall3 = 3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED;
    DailyWidths b3[3] = { day_w(45, 37, true, CLOUD), day_w(43, 30, true, SUN_CLOUD), day_w(41, 33, true, SUN) };
    CHECK(daily_summary_fit(bold3, b3, 3, 64) == tall3 && !strcmp(boxes(b3, 3, tall3, 64), "17 17 17"),
          "3 days bold °F: %s", boxes(b3, 3, tall3, 64));
    DailyWidths bc[3] = { day_w(9, -1, true, CLOUD), day_w(-12, -18, true, SLEET), day_w(2, -3, true, SUN) };
    CHECK(daily_summary_fit(bold3, bc, 3, 66) == tall3 && !strcmp(boxes(bc, 3, tall3, 66), "17 17 17"),
          "3 days bold °C: %s", boxes(bc, 3, tall3, 66));
    CHECK(daily_summary_fit(bold3 | DAILY_LOOK_NO_WD, bc, 3, 66) == (tall3 | DAILY_LOOK_NO_WD),
          "3 days bold, Weekdays off: 35 px");
    // 5 days bold, °F (two bold digits, 20 px): the icon beside its high over its low, each icon in
    // the box it fits, 39 px: the sun and the cloud 17 (19 + 20), the sleet 15 (18 + 20), the
    // partly cloudy icons 15 (19 + 20, at night 17 + 20). A three-digit 104 (30 px) fits beside none
    // (16 + 30 = 46 beside the cloud at 13): the band leaves out its icons and keeps its weekdays,
    // each high over its low under its weekday, 52 px (the owner, 12 Dec: "leave out all icons
    // before the weekdays").
    const DailyLook bold5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD;
    const DailyLook tall5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    DailyWidths f5[5] = { day_w(45, 37, true, SUN), day_w(43, 30, true, SLEET), day_w(41, 33, true, SUN_CLOUD),
                          day_w(44, 36, true, MOON_CLOUD), day_w(40, 31, true, RAIN) };
    CHECK(daily_summary_fit(bold5, f5, 5, 40) == tall5 && !strcmp(boxes(f5, 5, tall5, 40), "17 15 15 15 17"),
          "5 days bold °F: %s", boxes(f5, 5, tall5, 40));
    f5[4] = day_w(40, 31, true, CLOUD);
    CHECK(daily_summary_fit(bold5, f5, 5, 40) == tall5 && !strcmp(boxes(f5, 5, tall5, 40), "17 15 15 15 17"),
          "5 days bold °F with a cloud: %s", boxes(f5, 5, tall5, 40));
    f5[4] = day_w(104, 81, true, CLOUD);
    CHECK(daily_summary_fit(bold5, f5, 5, 40) == (5 | DAILY_LOOK_STACKED)
          && !strcmp(boxes(f5, 5, 5 | DAILY_LOOK_STACKED, 40), "0 0 0 0 0"),
          "5 days bold °F with a 104: the icons go, the weekdays stay");
    // With the screen's Weekdays off there are none to keep: each high over its low without the
    // icons, 35 px of the 38 counted (under its icon, 55, is taller).
    CHECK(daily_summary_fit(bold5 | DAILY_LOOK_NO_WD, f5, 5, 40) == (5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED),
          "...Weekdays off");
    // 5 days bold, °C: one wide day (12|-1, 40 px) takes the band to the icon beside its high over
    // its low; the sun beside 12 over -1 at 15 (THE DIGITS: the 1 under the 12 where a 1 would
    // stand, its minus hanging 1 px past the 12: 16 + 21 = 37; at 17 px 40 of 39), the cloud beside
    // 9 over -1 (16 px) at 17 (19 + 16 = 35), the partly cloudy icon beside 11 over 4 at 15; no gap
    // (the partly cloudy icon's 19 + 20 = 39).
    DailyWidths c5[5] = { day_w(12, -1, true, SUN), day_w(9, -1, true, CLOUD), day_w(11, 4, true, SUN_CLOUD),
                          day_w(3, -2, true, SLEET), day_w(7, 2, true, RAIN) };
    CHECK(daily_summary_fit(bold5, c5, 5, 40) == tall5 && !strcmp(boxes(c5, 5, tall5, 40), "15 17 15 17 17"),
          "5 days bold °C: %s", boxes(c5, 5, tall5, 40));
    // 5 days regular: the icon over the high|low, as wide as the column allows, keeps 17 px (the
    // partly cloudy icons' 23 of 39).
    DailyWidths r5[5] = { day_w(45, 37, false, CLOUD), day_w(43, 30, false, SUN_CLOUD), day_w(41, 33, false, SUN),
                          day_w(44, 36, false, SLEET), day_w(40, 31, false, MOON_CLOUD) };
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, r5, 5, 40) == (5 | DAILY_LOOK_ICONS)
          && !strcmp(boxes(r5, 5, 5 | DAILY_LOOK_ICONS, 40), "17 17 17 17 17"), "5 days regular: 17 px");
    // Beside a short graph the 15 px icons (daily_summary_plot_look) make the look's box 15: a day
    // steps from there, the cloud beside -5|-12 (42 px) to 13 (18 + 4 + 42 = 64, 16 + 4 + 42 = 62
    // of 63).
    const DailyWidths cold3[3] = { mixed[0], mixed[1], day_w(-5, -12, false, CLOUD) };
    CHECK(!strcmp(boxes(mixed, 3, look3 | DAILY_LOOK_SMALL, 64), "15 15 15")
          && !strcmp(boxes(cold3, 3, look3 | DAILY_LOOK_SMALL, 64), "15 15 13"), "the plot's 15 px row");
}

// The cases of test_digits that fit their column: all but four beside the icon at 5 days, where a
// bold -12 (26 px) or a 105 (27, bold 30) doesn't fit even beside the 13 px rain (14 px wide).
#define FITTED 68

static void test_digits(void) {
    // THE DIGITS (the owner, 11 Dec: "the digits should be aligned above each other when there is
    // a - sign before.. currently it centres including the minus sign.. but that looks off"):
    // wherever a high stands over its low, each number stands by its digits, a minus hanging left
    // of them. The owner's 5 days bold °C (test_icons), the icon beside each high over its low: the
    // sun beside 12 over -1 at 15 px, the 12's digits from 19 and the 1's 5 px on, where a 1 would
    // stand under 12, its minus 1 px left of the 12 (before: the -1 centred whole, its 1 from 28,
    // 3 px right); 9 over -1 and 3 over -2 each digit straight under the other, the minus to the
    // left (before: the 9 and the 3 3 px left of the 1 and the 2).
    const DailyLook tall5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    const DailyWidths c5[5] = { day_w(12, -1, true, SUN), day_w(9, -1, true, CLOUD), day_w(11, 4, true, SUN_CLOUD),
                                day_w(3, -2, true, SLEET), day_w(7, 2, true, RAIN) };
    DailyX x = daily_summary_x(&c5[0], tall5, 0, 40);
    CHECK(x.icon_px == 15 && x.icon == 2 && x.hi == 19 && x.lo == 18, "12 over -1: %d %d %d %d", x.icon_px, x.icon,
          x.hi, x.lo);
    x = daily_summary_x(&c5[1], tall5, 40, 40);
    CHECK(x.icon_px == 17 && x.icon == 43 && x.hi == 68 && x.lo == 62, "9 over -1: %d %d %d", x.icon, x.hi, x.lo);
    x = daily_summary_x(&c5[3], tall5, 120, 40);
    CHECK(x.icon_px == 17 && x.icon == 122 && x.hi == 148 && x.lo == 142, "3 over -2: %d %d %d", x.icon, x.hi, x.lo);
    // Without a minus nothing moves: 11 over 4 and 7 over 2 as before.
    x = daily_summary_x(&c5[2], tall5, 80, 40);
    CHECK(x.icon_px == 15 && x.icon == 81 && x.hi == 100 && x.lo == 105, "11 over 4: %d %d %d", x.icon, x.hi, x.lo);
    x = daily_summary_x(&c5[4], tall5, 160, 40);
    CHECK(x.icon == 166 && x.hi == 184 && x.lo == 184, "7 over 2: %d %d %d", x.icon, x.hi, x.lo);
    // In the column, the icon over them (the fit's every high over its low in the weekday's row):
    // the 1 of -1 under the 12 where a 1 would stand, the 5 of -5 under the 12 of -12, each centred
    // by its digits; -12 over -15 and 9 over 0 straight; 105 over 82 as before.
    const DailyLook under5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED;
    const struct { int hi, lo, x_hi, x_lo; } UNDER[] = {
        { 12, -1, 10, 9 }, { -5, -12, 9, 4 }, { 3, -2, 15, 9 }, { -12, -15, 4, 4 }, { 9, 0, 15, 15 }, { 105, 82, 5, 10 },
    };
    for (unsigned k = 0; k < sizeof(UNDER) / sizeof(UNDER[0]); ++k) {
        const DailyWidths w = day_w(UNDER[k].hi, UNDER[k].lo, true, CLOUD);
        x = daily_summary_x(&w, under5, 0, 40);
        CHECK(x.hi == UNDER[k].x_hi && x.lo == UNDER[k].x_lo, "%d over %d under the icon: %d %d", UNDER[k].hi,
              UNDER[k].lo, x.hi, x.lo);
    }
    // Every case, bold and regular, in each look a high stands over its low in: the icon beside them
    // at 5 days (40 px) and at 3 (a 3-day graph's 64 px and its own 66), the icon over them, and none
    // at 5 and at 3. Wherever the day fits its column, its digits align: they stand centred on one
    // another (twice the centre the same, a px apart where a digit fewer leaves an odd px to split),
    // the minus left of its digits, and the day in its column, clear of its icon. Beside the icon at
    // 5 days a bold -12 and a 105 don't fit even at 13 px (the band takes another look).
    static const int PAIRS[][2] = { { 3, -2 }, { 12, -1 }, { -5, -12 }, { -12, -15 }, { 9, 0 }, { 105, 82 } };
    static const struct { DailyLook look; int col_w; } LOOKS[] = {
        { 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE, 40 },
        { 3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, 64 }, { 3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, 66 },
        { 5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED, 40 },
        { 5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED, 40 }, { 3 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED, 66 },
    };
    int cases = 0, fitted = 0;
    for (unsigned p = 0; p < sizeof(PAIRS) / sizeof(PAIRS[0]); ++p) {
        for (int bold = 0; bold <= 1; ++bold) {
            const DailyWidths w = day_w(PAIRS[p][0], PAIRS[p][1], bold, RAIN);
            const int nh = w.hi - w.hi_minus, nl = w.lo - w.lo_minus;
            for (unsigned l = 0; l < sizeof(LOOKS) / sizeof(LOOKS[0]); ++l) {
                const DailyLook look = LOOKS[l].look;
                const int col_w = LOOKS[l].col_w;
                ++cases;
                if (daily_summary_need(&w, look, col_w) > col_w - DAILY_FIT_PAD) { continue; }
                ++fitted;
                x = daily_summary_x(&w, look, col_w, col_w);
                const int dh = x.hi + w.hi_minus, dl = x.lo + w.lo_minus;
                const int off = (2 * dh + nh) - (2 * dl + nl);
                CHECK(daily_aligns_at(&w, look, x.icon_px, col_w), "%d over %d, look %d: aligns", PAIRS[p][0],
                      PAIRS[p][1], look);
                CHECK(nh == nl ? off == 0 : off >= -1 && off <= 1, "%d over %d%s, look %d in %d: digits from %d and %d",
                      PAIRS[p][0], PAIRS[p][1], bold ? " bold" : "", look, col_w, dh, dl);
                CHECK(bold ? off == 0 : true, "%d over %d bold, look %d: the digits' centres %d apart", PAIRS[p][0],
                      PAIRS[p][1], look, off);
                check_digits(&w, look, col_w, col_w);
            }
        }
    }
    CHECK(cases == 6 * 2 * 6 && fitted == FITTED, "every case: %d, %d fitted", cases, fitted);
    // 3 over -2: the 2 straight under the 3, the minus a whole minus left of it.
    const DailyWidths m = day_w(3, -2, true, RAIN);
    x = daily_summary_x(&m, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, 0, 64);
    CHECK(x.lo + 6 == x.hi && x.hi >= x.icon + 18 + DAILY_ICON_GAP + 6, "3 over -2: %d %d", x.hi, x.lo);
    // A high|low on one line is centred whole, as it was: -3|-8 at 5 days regular.
    const DailyWidths one = day_w(-3, -8, false, RAIN);
    x = daily_summary_x(&one, 5 | DAILY_LOOK_ICONS, 0, 40);
    CHECK(x.hi == daily_half(40 - (one.hi + one.bar + one.lo)) && x.bar == x.hi + one.hi && x.lo == x.bar + one.bar,
          "one line: %d %d %d", x.hi, x.bar, x.lo);
    // Where no box leaves the room, the day keeps the box it fits in and the number with the minus
    // shifts right just enough: beside an icon 19 px wide in every box, 12 over -1 bold needs 39 px
    // centred whole (fits) and 40 aligned (doesn't): the -1 shifts 1 px, its minus at the 12's left.
    const uint8_t wide19[3] = { 19, 19, 19 };
    const DailyWidths tight = day_w(12, -1, true, wide19);
    CHECK(daily_day_icon_px(&tight, tall5, 40) == 17 && !daily_aligns_at(&tight, tall5, 17, 40)
          && !daily_aligns_at(&tight, tall5, 13, 40), "no box aligns");
    x = daily_summary_x(&tight, tall5, 0, 40);
    CHECK(x.icon == 1 && x.hi == 20 && x.lo == 20, "shifted: %d %d %d", x.icon, x.hi, x.lo);
    // In the column a minus that would reach within 1 px of its left edge, its day line, shifts its
    // number right: a bold -128 (36 px) in 40 px has its digits centred at 5, its minus at -1.
    const DailyWidths cold = day_w(-128, -1, true, RAIN);
    x = daily_summary_x(&cold, 5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED, 40, 40);
    CHECK(x.hi == 41 && x.lo == 40 + 15 - 6, "-128 at the pad: %d %d", x.hi, x.lo);
}

static uint32_t s_seed = 2024;

// A width a day's part could measure: 0 to `max` px.
static uint8_t any(int max) {
    s_seed = s_seed * 1103515245u + 12345u;
    return (uint8_t)((s_seed >> 16) % (uint32_t)(max + 1));
}

static void test_never_taller(void) {
    // Whatever the days measure, beside whatever graph, the watch draws the band no taller than
    // the look the settings page counted (view-cycle.js dailyLookOf, held to daily_wire_look by
    // scripts/check-daily-summary-lockstep.js), with Bold values or without, Stack high and low or
    // without; the fitted look keeps no Bold, its gap leaves every day its column, its icon's box
    // and its digits' alignment, 3 days bold with the icons draw each icon beside its high over its
    // low, as tall as counted, every time, Stack high and low draws every high over its low, and no
    // high over its low leaves its column or runs into its icon (THE DIGITS).
    int cases = 0;
    for (int d = 3; d <= 5; d += 2) {
        for (int icons = 0; icons <= 1; ++icons) {
            for (int wd = 0; wd <= 1; ++wd) {
                for (int bold = 0; bold <= 3; ++bold) {
                    const bool stacked = bold > 1;
                    const uint32_t wire = (uint32_t)(1 | (d == 3 ? DAILY_WIRE_3DAYS : 0))
                                          | (icons ? 0 : DAILY_WIRE_ICONS_OFF)
                                          | (wd ? 0 : DAILY_WIRE_WD_OFF) | ((bold & 1) ? DAILY_WIRE_BOLD : 0)
                                          | (stacked ? DAILY_WIRE_STACKED : 0);
                    const DailyLook counted = daily_wire_look(wire, 0);
                    const int h = daily_summary_h(counted);
                    for (int join = DAILY_JOIN_NONE; join <= DAILY_JOIN_UNDER; ++join) {
                        for (int g = 0; g <= 5; ++g) {
                            const int col_w =
                                daily_summary_col_w(d, 200, join != DAILY_JOIN_NONE ? g : 0);
                            for (int k = 0; k < 400; ++k) {
                                DailyWidths w[DAILY_SUMMARY_DAYS_MAX];
                                for (int i = 0; i < d; ++i) {
                                    w[i].wd = any(40);
                                    w[i].hi = any(30);
                                    w[i].bar = any(5);
                                    w[i].lo = any(30);
                                    w[i].icon = any(26);
                                    w[i].icon_small = any(23);
                                    w[i].icon_smallest = any(20);
                                    w[i].hi_minus = (uint8_t)(any(1) ? daily_min(any(7), w[i].hi) : 0);
                                    w[i].lo_minus = (uint8_t)(any(1) ? daily_min(any(7), w[i].lo) : 0);
                                }
                                const DailyLook fit = daily_summary_fit(counted, w, d, col_w);
                                const bool ticks = daily_summary_ticks_only(counted, fit, (uint8_t) join, g);
                                const DailyLook drawn = daily_summary_plot_look(fit, any(120), ticks);
                                CHECK(daily_summary_h(drawn) <= h, "look %d drawn at %d (%d px past %d)",
                                      counted, drawn, daily_summary_h(drawn), h);
                                CHECK(!(fit & DAILY_LOOK_BOLD), "look %d fitted bold", counted);
                                CHECK(daily_look_gap(fit) == 0 || daily_summary_fits(w, d, fit, col_w),
                                      "look %d: a gap past the column", counted);
                                for (int i = 0; i < d; ++i) {
                                    const DailyLook bare = (DailyLook)(fit & ~DAILY_LOOK_GAP);
                                    const int px = daily_day_icon_px(&w[i], bare, col_w);
                                    CHECK(daily_day_icon_px(&w[i], fit, col_w) == px,
                                          "look %d: the gap costs day %d its icon's box", counted, i);
                                    CHECK(daily_aligns_at(&w[i], fit, px, col_w) == daily_aligns_at(&w[i], bare, px, col_w),
                                          "look %d: the gap costs day %d its digits' alignment", counted, i);
                                    check_digits(&w[i], drawn, i * col_w, col_w);
                                }
                                if (d == 3 && (bold & 1) && icons) {
                                    CHECK((fit & DAILY_LOOK_ICONS) && (fit & DAILY_LOOK_STACKED)
                                          && daily_look_h(drawn) == h, "look %d: 3 days bold drawn as %d",
                                          counted, drawn);
                                }
                                CHECK(!stacked || (fit & DAILY_LOOK_STACKED),
                                      "look %d: Stack high and low drawn as %d", counted, fit);
                                ++cases;
                            }
                        }
                    }
                }
            }
        }
    }
    CHECK(cases == 2 * 2 * 2 * 4 * 3 * 6 * 400, "every case: %d", cases);
}

static void test_x(void) {
    const DailyWidths w = { 27, 14, 3, 9, 17, 15, 13, 0, 0 };
    // 5 days, column 40..80: each line centred, Math.round(cx - w / 2).
    DailyX x = daily_summary_x(&w, 5 | DAILY_LOOK_ICONS, 40, 40);
    CHECK(x.wd == 47 && x.icon == 52 && x.hi == 47 && x.bar == 61 && x.lo == 64,
          "5 days: %d %d %d %d %d", x.wd, x.icon, x.hi, x.bar, x.lo);
    x = daily_summary_x(&w, 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, 0, 40);
    CHECK(x.hi == 13 && x.lo == 16 && x.bar == -1, "stacked: %d %d", x.hi, x.lo);
    // 3 days: the icon and the high|low (26 px) centred as one, 64 - 17 - 4 - 26 = 17 rounded up
    // on the left; the weekday over them centred in the column.
    x = daily_summary_x(&w, 3 | DAILY_LOOK_ICONS, 64, 64);
    CHECK(x.icon == 73 && x.wd == 83 && x.hi == 94 && x.bar == 108 && x.lo == 111,
          "3 days: %d %d %d %d", x.icon, x.wd, x.hi, x.lo);
    // Without the icons, every line centred in the column, as at 5 days.
    x = daily_summary_x(&w, 3, 64, 64);
    CHECK(x.wd == 83 && x.hi == 83, "3 days without icons: %d %d", x.wd, x.hi);
    // The gap either side of the '|': 14 + 2 + 3 + 2 + 9 = 30 centred, 45.
    x = daily_summary_x(&w, 5 | DAILY_LOOK_ICONS | GAP(2), 40, 40);
    CHECK(x.hi == 45 && x.bar == 61 && x.lo == 66, "5 days, 2 px: %d %d %d", x.hi, x.bar, x.lo);
    x = daily_summary_x(&w, 3 | DAILY_LOOK_ICONS | GAP(1), 0, 66);
    CHECK(x.icon == 9 && x.hi == 30 && x.bar == 45 && x.lo == 49, "3 days, 1 px: %d %d %d %d",
          x.icon, x.hi, x.bar, x.lo);
    // 5 days, the icon beside its high over its low: the two centred as one with the band's gap
    // between them, 40 - 17 - 1 - 14 = 8 left over; each number centred on the wider.
    x = daily_summary_x(&w, 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE | GAP(1), 0, 40);
    CHECK(x.wd == 7 && x.icon == 4 && x.hi == 22 && x.bar == -1 && x.lo == 25,
          "5 days beside: %d %d %d %d", x.wd, x.icon, x.hi, x.lo);
    // Each day's icon in the box it takes, as wide as its drawing there: in a 3-day graph's 64 px,
    // 45|37 (39 px) beside the partly cloudy icon's 13 px drawing (17 px), 64 - 17 - 4 - 39 = 4
    // left over, 2 on the left; over the numbers at 5 days, the look's own box.
    const DailyWidths pc = { 27, 18, 3, 18, 23, 23, 17, 0, 0 };
    x = daily_summary_x(&pc, 3 | DAILY_LOOK_ICONS, 64, 64);
    CHECK(x.icon_px == 13 && x.icon == 66 && x.hi == 87, "3 days, 13 px: %d %d %d", x.icon_px, x.icon,
          x.hi);
    x = daily_summary_x(&pc, 5 | DAILY_LOOK_ICONS, 0, 40);
    CHECK(x.icon_px == 17 && x.icon == 9, "5 days, over the numbers: %d %d", x.icon_px, x.icon);
    x = daily_summary_x(&pc, 5 | DAILY_LOOK_ICONS | DAILY_LOOK_SMALL, 0, 40);
    CHECK(x.icon_px == 15 && x.icon == 9, "...beside a short graph: %d", x.icon_px);
    x = daily_summary_x(&pc, 3, 0, 64);
    CHECK(x.icon_px == 0, "no icons");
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
    // Screen 0: place 3, 5 days; screen 1: none; screen 2: place 2, 3 days, Weekdays off.
    const uint32_t wire = 0x0A03 | (DAILY_WIRE_WD_OFF << 2);
    CHECK(wire == 0x40A03, "the word");
    CHECK(daily_wire_place(wire, 0) == 3 && daily_wire_place(wire, 1) == 0
          && daily_wire_place(wire, 2) == 2, "places");
    CHECK(daily_wire_look(wire, 0) == (5 | DAILY_LOOK_ICONS)
          && daily_wire_look(wire, 2) == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD), "looks");
    // Each screen's Weather icons off on its own bit.
    CHECK(daily_wire_look(wire | DAILY_WIRE_ICONS_OFF, 0) == 5
          && daily_wire_look(wire | DAILY_WIRE_ICONS_OFF, 2) == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD),
          "screen 0's icons off");
    CHECK(daily_wire_look(wire | (DAILY_WIRE_ICONS_OFF << 2), 2) == (3 | DAILY_LOOK_NO_WD),
          "screen 2's icons off");
    // The first builds' bit 12 (Weather icons for every screen) is read by nothing.
    CHECK(daily_wire_look(0x1A03, 0) == (5 | DAILY_LOOK_ICONS) && daily_wire_look(0x0A03, 0) == (5 | DAILY_LOOK_ICONS)
          && daily_wire_look(0x1A03, 2) == (3 | DAILY_LOOK_ICONS), "bit 12");
    // A screen's 3 days without a place: no place, its look kept for nothing.
    CHECK(daily_wire_place(0x0008, 0) == 0, "3 days alone");
    // Each screen's Bold values on its own bit, 19 + i.
    CHECK(daily_wire_look(wire | DAILY_WIRE_BOLD, 0) == (5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD)
          && daily_wire_look(wire | DAILY_WIRE_BOLD, 2) == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD),
          "screen 0 bold");
    CHECK(daily_wire_look(wire | (DAILY_WIRE_BOLD << 2), 2)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_BOLD)
          && daily_wire_look(wire | (DAILY_WIRE_BOLD << 2), 0) == (5 | DAILY_LOOK_ICONS), "screen 2 bold");
    // Each screen's Stack high and low on its own bit, 22 + i, after the screens' Bold values.
    CHECK(daily_wire_look(wire | DAILY_WIRE_STACKED, 0) == (5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED)
          && daily_wire_look(wire | DAILY_WIRE_STACKED, 2) == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD),
          "screen 0 stacked");
    CHECK(daily_wire_look(wire | (DAILY_WIRE_STACKED << 2), 2)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED)
          && daily_wire_look(wire | (DAILY_WIRE_STACKED << 2), 0) == (5 | DAILY_LOOK_ICONS), "screen 2 stacked");
    CHECK(daily_wire_look(DAILY_WIRE_STACKED << 1, 1) == (5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED)
          && daily_wire_look(DAILY_WIRE_STACKED << 1, 0) == (5 | DAILY_LOOK_ICONS), "screen 1 stacked");
    CHECK((DAILY_WIRE_BOLD << 3) == DAILY_WIRE_STACKED, "right after the Bold values' bits");
    CHECK(DAILY_WIRE_MASK == 0x1FFEFFF, "25 bits, bit 12 aside");
    CHECK(DAILY_WIRE_MASK == (0xFFFu | 0x7u * DAILY_WIRE_ICONS_OFF | 0x7u * DAILY_WIRE_WD_OFF
                              | 0x7u * DAILY_WIRE_BOLD | 0x7u * DAILY_WIRE_STACKED),
          "the screens' 4 bits each and their four 3-bit fields, nothing else");
    CHECK((DAILY_LOOK_SET & (DAILY_LOOK_SMALL | DAILY_LOOK_BESIDE | DAILY_LOOK_GAP)) == 0
          && (DAILY_LOOK_SET & DAILY_LOOK_BOLD) && (DAILY_LOOK_SET & DAILY_LOOK_NO_WD)
          && (DAILY_LOOK_SET & DAILY_LOOK_STACKED), "what the setting sets");
}

static void test_stack(void) {
    // Stack high and low (the owner, 11 Dec: "can we add an option to stack the high low number
    // instead?!"). 5 days: the weekday, under it the icon beside the high over the low, as Bold
    // values draws them (the owner, 19 Dec: the icon went over the high with Bold values off), the
    // icon the band's gap from them, no '|', in Gothic 24: 52 px drawn, 55 counted as Bold values
    // counts them.
    const DailyLook stack5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED;
    const DailyLook beside5 = stack5 | DAILY_LOOK_BESIDE;
    const DailyWidths warm = { 36, 18, 3, 18, 17, 15, 13, 0, 0 };   // 45|37
    DailyWidths days[5] = { warm, warm, warm, warm, warm };
    CHECK(daily_summary_fit(stack5, days, 5, 40) == (beside5 | GAP(2)), "5 days stacked: %d",
          daily_summary_fit(stack5, days, 5, 40));
    CHECK(daily_summary_h(stack5) == 55 && daily_look_h(beside5) == 52, "5 days stacked: %d px",
          daily_summary_h(stack5));
    const DailyRows r = daily_summary_rows(beside5 | GAP(2));
    CHECK(r.wd == 2 && r.icon == 26 && r.hi == 19 && r.lo == 36 && r.lo + 14 + DAILY_PAD == 52,
          "5 days stacked: rows %d %d %d %d", r.wd, r.icon, r.hi, r.lo);
    const DailyX x = daily_summary_x(&warm, beside5 | GAP(2), 40, 40);
    CHECK(x.bar == -1 && x.icon == 42 && x.hi == 61 && x.lo == 61 && x.icon_px == 17,
          "5 days stacked: across %d %d %d %d", x.icon, x.icon_px, x.hi, x.lo);
    // Its one-line look draws the same days on one line, 55 px: Stack high and low alone stacks them.
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (5 | DAILY_LOOK_ICONS), "5 days, one line");
    // Bold values: Stack high and low has no say, the icon beside each high over its low (52 of the
    // 55 px counted, the owner, 12 Dec): the look the stack draws without it.
    CHECK(daily_summary_fit(stack5 | DAILY_LOOK_BOLD, days, 5, 40) == (beside5 | GAP(2)), "5 days stacked, bold");
    // Numbers past the column beside the icon (40 px of 39): every look it falls back to still
    // stacks them, in Bold values' order; none fits, so the last no taller: the weekdays go only
    // now, after the looks without the icons (the owner, 12 Dec), each high over its low under its
    // icon.
    const DailyWidths huge = { 36, 40, 3, 9, 17, 15, 13, 0, 0 };
    days[2] = huge;
    CHECK(daily_summary_fit(stack5, days, 5, 40) == (stack5 | DAILY_LOOK_NO_WD)
          && daily_summary_fit(stack5 | DAILY_LOOK_BOLD, days, 5, 40) == (stack5 | DAILY_LOOK_NO_WD),
          "past the column: %d", daily_summary_fit(stack5, days, 5, 40));
    // Weekdays off: the icon beside its high over its low, 35 px.
    days[2] = warm;
    CHECK(daily_summary_fit(stack5 | DAILY_LOOK_NO_WD, days, 5, 40) == (beside5 | DAILY_LOOK_NO_WD | GAP(2))
          && daily_summary_h(stack5 | DAILY_LOOK_NO_WD) == 38, "5 days stacked, Weekdays off");
    // 3 days: the icon beside its high over its low, as Bold values draws it: 52 px, no gap.
    const DailyLook stack3 = 3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED;
    DailyWidths three[3] = { warm, warm, warm };
    CHECK(daily_summary_fit(stack3, three, 3, 66) == stack3 && daily_summary_h(stack3) == 52, "3 days stacked");
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS, three, 3, 66) != stack3, "3 days, one line");
    // A day too wide beside even its 13 px icon (20 + 4 + 42 = 66 of 65): the icons go, every high
    // still over its low, where its one line would fit (42|9, 54 px).
    const DailyWidths wide = { 36, 42, 3, 9, 26, 23, 20, 0, 0 };
    DailyWidths wide3[3] = { warm, wide, warm };
    CHECK(daily_summary_fit(stack3, wide3, 3, 66) == (3 | DAILY_LOOK_STACKED), "3 days stacked, the icons gone: %d",
          daily_summary_fit(stack3, wide3, 3, 66));
    // Beside a short forecast graph, the 15 px icons: 53 px, as Bold values counts them.
    CHECK(daily_summary_h(daily_summary_plot_look(stack5, 30, false)) == 53
          && daily_summary_h(daily_summary_plot_look(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, 30, false)) == 53,
          "beside a short graph");
}

static void test_join(void) {
    const uint8_t look = 5 | DAILY_LOOK_ICONS;
    // Right over or right under a days graph of its days, with its weekdays, the graph keeps its
    // ticks alone: the weekdays never show twice.
    CHECK(daily_summary_ticks_only(look, look, DAILY_JOIN_OVER, 5), "over 5");
    CHECK(daily_summary_ticks_only(look, look, DAILY_JOIN_UNDER, 5), "under 5");
    CHECK(daily_summary_ticks_only(3 | DAILY_LOOK_ICONS, 3 | DAILY_LOOK_ICONS, DAILY_JOIN_OVER, 3)
          && daily_summary_ticks_only(3 | DAILY_LOOK_ICONS, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_SMALL,
                                      DAILY_JOIN_UNDER, 3),
          "3 days over and under 3");
    CHECK(!daily_summary_ticks_only(look, look, DAILY_JOIN_OVER, 3)
          && !daily_summary_ticks_only(look, look, DAILY_JOIN_UNDER, 0)
          && !daily_summary_ticks_only(look, look, DAILY_JOIN_NONE, 5), "a graph of other days or none");
    // The screen's Weekdays off (the owner, 11 Dec: "When weekdays are disabled and it's sitting
    // above/below the graph, then the weekdays of the graph should not be shown"): the band draws
    // none, and the graph drops its own too, over it or under it, in whatever look the fit takes.
    const DailyLook off = look | DAILY_LOOK_NO_WD;
    CHECK(daily_summary_ticks_only(off, off, DAILY_JOIN_OVER, 5)
          && daily_summary_ticks_only(off, off, DAILY_JOIN_UNDER, 5)
          && daily_summary_ticks_only(off, off | DAILY_LOOK_STACKED, DAILY_JOIN_OVER, 5)
          && daily_summary_ticks_only(off | DAILY_LOOK_BOLD, off | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE,
                                      DAILY_JOIN_UNDER, 5)
          && daily_summary_ticks_only(5 | DAILY_LOOK_NO_WD, 5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED,
                                      DAILY_JOIN_UNDER, 5)
          && daily_summary_ticks_only(3 | DAILY_LOOK_NO_WD, 3 | DAILY_LOOK_NO_WD, DAILY_JOIN_UNDER, 3),
          "Weekdays off: none");
    // Beside a graph of other days, or none it joins, the graph keeps its own: it names its days.
    CHECK(!daily_summary_ticks_only(off, off, DAILY_JOIN_OVER, 3)
          && !daily_summary_ticks_only(off, off, DAILY_JOIN_UNDER, 0)
          && !daily_summary_ticks_only(off, off, DAILY_JOIN_NONE, 5), "Weekdays off beside other days or none");
    // The fit's own drop of the band's weekdays, the screen's Weekdays on (every high over its low
    // in the weekday's row, or the last look when none fits): the graph keeps its own, so the days
    // stay named.
    CHECK(!daily_summary_ticks_only(look, look | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED, DAILY_JOIN_OVER, 5)
          && !daily_summary_ticks_only(look | DAILY_LOOK_BOLD, look | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED,
                                       DAILY_JOIN_UNDER, 5)
          && !daily_summary_ticks_only(5, 5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED, DAILY_JOIN_OVER, 5)
          && !daily_summary_ticks_only(3 | DAILY_LOOK_ICONS, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD
                                       | DAILY_LOOK_STACKED, DAILY_JOIN_UNDER, 3),
          "the fit's drop");
    // Measured: 5 days bold °F with a cloudy 104 (test_icons) over a 5-day graph leave out their
    // icons and keep the band's weekdays (the owner, 12 Dec), so the graph shows its ticks alone;
    // with the screen's Weekdays off the same days take each high over its low without the icons,
    // and the graph shows its ticks alone too.
    const DailyLook bold5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD;
    const DailyWidths f5[5] = { day_w(45, 37, true, SUN), day_w(43, 30, true, SLEET),
                                day_w(41, 33, true, SUN_CLOUD), day_w(44, 36, true, MOON_CLOUD),
                                day_w(104, 81, true, CLOUD) };
    const int col5 = daily_summary_col_w(5, 200, 5);
    DailyLook fit = daily_summary_fit(bold5, f5, 5, col5);
    CHECK(col5 == 40 && fit == (5 | DAILY_LOOK_STACKED)
          && daily_summary_ticks_only(bold5, fit, DAILY_JOIN_OVER, 5)
          && daily_summary_ticks_only(bold5, fit, DAILY_JOIN_UNDER, 5), "°F bold with a 104: look %d", fit);
    // With Weather icons off the band has no room for its weekdays over each high over its low
    // (52 px of the 35 counted): the bold pair (44 px of 39) drops the band's weekdays, and the
    // graph keeps its own, so the days stay named.
    fit = daily_summary_fit(5 | DAILY_LOOK_BOLD, f5, 5, col5);
    CHECK(fit == (5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED)
          && !daily_summary_ticks_only(5 | DAILY_LOOK_BOLD, fit, DAILY_JOIN_OVER, 5)
          && !daily_summary_ticks_only(5 | DAILY_LOOK_BOLD, fit, DAILY_JOIN_UNDER, 5),
          "°F bold without the icons: look %d", fit);
    fit = daily_summary_fit(bold5 | DAILY_LOOK_NO_WD, f5, 5, col5);
    CHECK(fit == (5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED)
          && daily_summary_ticks_only(bold5 | DAILY_LOOK_NO_WD, fit, DAILY_JOIN_OVER, 5)
          && daily_summary_ticks_only(bold5 | DAILY_LOOK_NO_WD, fit, DAILY_JOIN_UNDER, 5),
          "...with Weekdays off: look %d", fit);
    // The graph's lines under 20 rows with 17 px icons: 15 px.
    CHECK(daily_summary_plot_look(look, 40, false) == look, "20 rows over the foot");
    CHECK(daily_summary_plot_look(look, 39, false) == (look | DAILY_LOOK_SMALL), "19 rows");
    CHECK(daily_summary_plot_look(look, 27, true) == look
          && daily_summary_plot_look(look, 26, true) == (look | DAILY_LOOK_SMALL), "the ticks");
    CHECK(daily_summary_plot_look(5, 10, false) == 5, "no icons");
    // The icon beside its high over its low takes the 15 px icon the same way, its gap kept.
    const DailyLook tall5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE | GAP(1);
    CHECK(daily_summary_plot_look(tall5, 39, false) == (tall5 | DAILY_LOOK_SMALL)
          && daily_summary_h(tall5 | DAILY_LOOK_SMALL) == daily_summary_h(tall5), "beside");
    CHECK(daily_summary_ticks_only(bold5, tall5, DAILY_JOIN_OVER, 5), "beside: its weekdays name the columns");
}

static void test_weekdays_once(void) {
    // Right over or right under a days graph of its days, whatever the days measure: with the
    // screen's Weekdays on, the days are named once, by the band while the fit keeps its weekdays,
    // else by the graph; with them off, by neither (the owner, 11 Dec).
    int cases = 0, dropped = 0;
    for (int d = 3; d <= 5; d += 2) {
        for (int icons = 0; icons <= 1; ++icons) {
            for (int wd = 0; wd <= 1; ++wd) {
                for (int bold = 0; bold <= 3; ++bold) {
                    const uint32_t wire = (uint32_t)(1 | (d == 3 ? DAILY_WIRE_3DAYS : 0))
                                          | (icons ? 0 : DAILY_WIRE_ICONS_OFF)
                                          | (wd ? 0 : DAILY_WIRE_WD_OFF) | ((bold & 1) ? DAILY_WIRE_BOLD : 0)
                                          | (bold > 1 ? DAILY_WIRE_STACKED : 0);
                    const DailyLook set = daily_wire_look(wire, 0);
                    const int col_w = daily_summary_col_w(d, 200, d);
                    for (int join = DAILY_JOIN_OVER; join <= DAILY_JOIN_UNDER; ++join) {
                        for (int k = 0; k < 400; ++k) {
                            DailyWidths w[DAILY_SUMMARY_DAYS_MAX];
                            for (int i = 0; i < d; ++i) {
                                w[i].wd = any(40);
                                w[i].hi = any(30);
                                w[i].bar = any(5);
                                w[i].lo = any(30);
                                w[i].icon = any(26);
                                w[i].icon_small = any(23);
                                w[i].icon_smallest = any(20);
                            }
                            const DailyLook fit = daily_summary_fit(set, w, d, col_w);
                            const bool band = !(fit & DAILY_LOOK_NO_WD);
                            const bool graph = !daily_summary_ticks_only(set, fit, (uint8_t) join, d);
                            if (wd) {
                                CHECK(band != graph, "look %d drawn as %d: weekdays %s", set, fit,
                                      band ? "twice" : "nowhere");
                                dropped += !band;
                            } else {
                                CHECK(!band && !graph, "look %d drawn as %d: Weekdays off, yet named", set, fit);
                            }
                            ++cases;
                        }
                    }
                }
            }
        }
    }
    CHECK(cases == 2 * 2 * 2 * 4 * 2 * 400, "every case: %d", cases);
    CHECK(dropped > 0, "no fit dropped the band's weekdays: the graph's own went untested");
}

int main(void) {
    test_data();
    test_height();
    test_rows();
    test_columns();
    test_fit();
    test_gap();
    test_bold();
    test_icons();
    test_digits();
    test_never_taller();
    test_x();
    test_past();
    test_wire();
    test_stack();
    test_join();
    test_weekdays_once();
    if (s_failures) {
        printf("daily_summary_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("daily_summary_test OK\n");
    return 0;
}
