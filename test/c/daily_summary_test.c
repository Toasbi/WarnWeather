// Host-compiled test for src/c/appendix/daily_summary.h (Daily summary's rules, emery only):
// docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md. The data's layout and validation, the
// font each look prints in (Gothic 24 at 3 days, Gothic 18 at 5) and what 5 days fit in it, the
// band's height for every look, its rows, its columns beside a days graph and on their own, the
// look the settings page counts and when the numbers are bold, each day's icon a box smaller where
// it doesn't fit beside its numbers (17, 15, 13 px, that day alone), the fit's fallback (the icon
// beside its high over its low, then without the icons, then each high over its low in the
// weekday's row), 3 days bold beside each high over its low every day, and that it never draws the
// band taller than the counted look, the band's gap around the '|' (never at the cost of an icon's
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
    // THE FONT: Gothic 24 at 3 days, a 14-row cap 10 rows under its box's top; Gothic 18 at 5, an
    // 11-row cap 7 rows under it (the owner, 11 Dec: "make it a notch smaller"), whatever else the
    // look holds: the fit never changes the days, so never the font.
    CHECK(daily_look_font_h(3 | icons) == 24 && daily_look_cap(3 | icons) == 14
          && status_ink_top(daily_look_font_h(3 | icons)) == 10, "3 days: Gothic 24");
    CHECK(daily_look_font_h(5 | icons) == 18 && daily_look_cap(5 | icons) == 11
          && status_ink_top(daily_look_font_h(5 | icons)) == 7, "5 days: Gothic 18");
    for (int look = 0; look < 0x800; ++look) {
        const DailyLook k = (DailyLook) look;
        CHECK(daily_look_font_h(k) == (daily_look_days(k) == 3 ? DAILY_FONT_H : DAILY_FONT_H_5DAYS)
              && daily_look_cap(k) == status_cap_h(daily_look_font_h(k)), "look %d: font %d", look,
              daily_look_font_h(k));
    }
    // 5 days: 2 + 11 + 3 + 17 + 3 + 11 + 2 (docs/adr/0015), 6 rows under Gothic 24's 55.
    CHECK(daily_summary_h(5 | icons) == 49, "5 days with icons: %d", daily_summary_h(5 | icons));
    CHECK(daily_summary_h(5) == 29, "5 days without icons: %d", daily_summary_h(5));
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_NO_WD) == 35, "Weekdays off: %d",
          daily_summary_h(5 | icons | DAILY_LOOK_NO_WD));
    CHECK(daily_summary_h(5 | DAILY_LOOK_NO_WD) == 15, "5 days, no icons, Weekdays off");
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_SMALL) == 47, "15 px icons");
    CHECK(daily_summary_h(5 | icons | DAILY_LOOK_STACKED) == 63, "stacked");
    // 3 days: the weekday over the icon beside the high|low (2 + 14 + 3 + 17 + 2).
    CHECK(daily_summary_h(3 | icons) == 38, "3 days: %d", daily_summary_h(3 | icons));
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_SMALL) == 36, "3 days, 15 px icons");
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_NO_WD) == 21, "3 days, Weekdays off");
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_STACKED) == 52, "3 days stacked");
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED) == 35,
          "3 days stacked, no weekdays");
    CHECK(daily_summary_h(3) == 35, "3 days without icons");
    CHECK(daily_summary_h(3 | DAILY_LOOK_NO_WD) == 18, "3 days, no icons, Weekdays off");
    // The icon beside its high over its low at 5 days (2 + 11 + 3 + 25 + 2, the icon centred on
    // the two lines): 6 px under the icon over the high|low.
    const DailyLook tall5 = 5 | icons | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    CHECK(daily_summary_h(tall5) == 43, "5 days, the icon beside: %d", daily_summary_h(tall5));
    CHECK(daily_summary_h(tall5 | DAILY_LOOK_SMALL) == 43, "...with the 15 px icon");
    CHECK(daily_summary_h(tall5 | DAILY_LOOK_NO_WD) == 29, "...without weekdays");
    CHECK(daily_look_tall(5 | icons) == tall5 && daily_look_tall(3 | icons) == (3 | icons | DAILY_LOOK_STACKED),
          "the tall look");
    CHECK(daily_summary_h(5 | DAILY_LOOK_BESIDE) == 29 && daily_summary_h(5 | DAILY_LOOK_BESIDE | DAILY_LOOK_STACKED)
          == daily_summary_h(5 | DAILY_LOOK_STACKED), "BESIDE without the icons: nothing beside");
    // Bold values counts the room the tall look needs (THE LOOK): 3 days with the icons 52 and 35
    // without the weekdays (of 38 and 21); 5 days (43 and 29 of 49 and 35), and every look without
    // the icons, as they are.
    const DailyLook bold = DAILY_LOOK_BOLD;
    CHECK(daily_summary_h(3 | icons | bold) == 52, "3 days bold: %d", daily_summary_h(3 | icons | bold));
    CHECK(daily_summary_h(3 | icons | DAILY_LOOK_NO_WD | bold) == 35, "3 days bold, Weekdays off");
    CHECK(daily_summary_h(5 | icons | bold) == 49 && daily_summary_h(5 | icons | DAILY_LOOK_NO_WD | bold) == 35,
          "5 days bold: as regular");
    CHECK(daily_summary_h(5 | bold) == 29 && daily_summary_h(3 | bold) == 35
          && daily_summary_h(3 | DAILY_LOOK_NO_WD | bold) == 18, "bold without the icons");
    // A look's own rows never count the Bold: daily_look_h is what it draws.
    CHECK(daily_look_h(3 | icons | bold) == 38 && daily_look_h(5 | icons | bold) == 49, "drawn");
    // The gap is across: no row.
    CHECK(daily_summary_h(5 | icons | (2 << DAILY_LOOK_GAP_SHIFT)) == 49, "the gap");
    // Any days value but 3 reads as 5; the watch's bits never change the days.
    CHECK(daily_look_days(0) == 5 && daily_look_days(3) == 3 && daily_look_days(7) == 5
          && daily_look_days(3 | DAILY_LOOK_STACKED) == 3, "days");
}

static void test_rows(void) {
    // 5 days, each line's Gothic 18 cap 11 rows: the weekday's, 3 rows, the icon, 3 rows, the
    // high|low's.
    DailyRows r = daily_summary_rows(5 | DAILY_LOOK_ICONS);
    CHECK(r.wd == 2 && r.icon == 16 && r.hi == 36 && r.lo == -1, "5 days: %d %d %d %d",
          r.wd, r.icon, r.hi, r.lo);
    r = daily_summary_rows(5);
    CHECK(r.wd == 2 && r.icon == -1 && r.hi == 16, "no icons");
    r = daily_summary_rows(5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED);
    CHECK(r.wd == -1 && r.icon == 2 && r.hi == 22 && r.lo == 36, "stacked, no weekdays");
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
    // two lines (25 rows), as at 3 days.
    r = daily_summary_rows(5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE);
    CHECK(r.wd == 2 && r.icon == 20 && r.hi == 16 && r.lo == 30, "5 days beside: %d %d %d %d",
          r.wd, r.icon, r.hi, r.lo);
    r = daily_summary_rows(5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE
                           | DAILY_LOOK_SMALL | DAILY_LOOK_NO_WD);
    CHECK(r.wd == -1 && r.icon == 7 && r.hi == 2 && r.lo == 16, "...15 px, no weekdays: %d", r.icon);
    // Every look's last row ends its pad above the bottom, in its own font's cap, and no look draws
    // taller than it counts.
    for (int look = 0; look < 0x800; ++look) {
        const DailyRows q = daily_summary_rows((DailyLook) look);
        const int last = (q.lo >= 0 ? q.lo : q.hi) + daily_look_cap((DailyLook) look);
        const int h = daily_look_h((DailyLook) look);
        CHECK(last <= h - DAILY_PAD, "look %d: text to %d of %d", look, last, h);
        if (q.icon >= 0) {
            CHECK(q.icon + daily_look_icon_px((DailyLook) look) <= h - DAILY_PAD, "look %d icon", look);
        }
        CHECK(h <= daily_summary_h((DailyLook) look), "look %d counts less than it draws", look);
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
    // The fit reads widths, whatever font measured them: these are Gothic 24's (digits 9 px, '|' 3,
    // a minus 6), the 3-day font, at 5 days too; test_font measures 5 days in their Gothic 18.
    const DailyWidths narrow = { 36, 18, 3, 9, 17, 15, 13, 0, 0 };   // 14|4
    const DailyWidths wide = { 36, 24, 3, 24, 17, 15, 13, 6, 6 };    // -12|-18
    DailyWidths days[5] = { narrow, narrow, narrow, narrow, narrow };
    CHECK(daily_summary_need(&narrow, 5 | DAILY_LOOK_ICONS, 40) == 30, "the row");
    CHECK(daily_summary_need(&narrow, 3 | DAILY_LOOK_ICONS, 66) == 17 + 4 + 30,
          "beside the icon, the weekday on its own row");
    CHECK(daily_summary_need(&narrow, 5 | DAILY_LOOK_ICONS | GAP(2), 40) == 34, "the gap either side");
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (5 | DAILY_LOOK_ICONS | GAP(2)),
          "fits, 2 px either side of the '|'");
    // A 39 px day (Gothic 24's 45|37) in a 5-day column of 40 fits, a 40 px one does not; one such
    // day leaves the whole band without a gap.
    const DailyWidths warm = { 36, 18, 3, 18, 17, 15, 13, 0, 0 };
    DailyWidths hot = warm;
    hot.bar = 4;
    days[2] = warm;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (5 | DAILY_LOOK_ICONS), "39 px");
    days[2] = hot;
    // Past it, the icon beside its high over its low (43 px, of the 49), with the most gap that
    // keeps it: 17 + 2 + 18 = 37.
    const DailyLook tall5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == (tall5 | GAP(2)), "40 px");
    // 51 px: the 17 px icon beside 24 (41) is past 39; that day's 15 px one fits, with no gap; the
    // other days keep their 17 px icons.
    days[2] = wide;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == tall5, "5 days: the icon beside");
    CHECK(daily_day_icon_px(&days[2], tall5, 40) == 15 && daily_day_icon_px(&days[0], tall5, 40) == 17,
          "5 days: that day's 15 px icon, the others' 17");
    // Wider still (30 px numbers), each high over its low in the weekday's row: the same 49 px.
    const DailyLook no_wd = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED;
    const DailyWidths wider = { 36, 30, 3, 30, 17, 15, 13, 0, 0 };
    days[2] = wider;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, days, 5, 40) == no_wd, "5 days: the weekdays go");
    CHECK(daily_summary_h(no_wd) == 49 && daily_summary_h(no_wd) == daily_summary_h(5 | DAILY_LOOK_ICONS),
          "as tall");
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
    // Weekdays off at 5 days (35 px): a wide day takes its 15 px icon beside its high over its
    // low, 29; past that it loses its icon and stacks, 29.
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
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS, h5, 5, 40)
          == (5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "stacked: none");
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
    // The fitted look keeps no Bold: the band is laid out at what it draws. The widths are Gothic 24
    // Bold's (digits 10 px, '|' 4), the 3-day font, at 5 days too: the rule reads widths, whatever
    // font measured them (test_font measures 5 days in their Gothic 18).
    const DailyWidths sun = { 30, 20, 4, 20, 19, 16, 15, 0, 0 };    // 45|37: 44 px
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
    // The 26 px cloud (23 at 15, 20 at 13): no icon fits beside, 20 + 20 = 40 of 39; without the
    // icons the bold pair (44 px) still doesn't: each high over its low under its icon, the
    // weekdays dropped, 49 px.
    w[2].icon = 26;
    w[2].icon_small = 23;
    w[2].icon_smallest = 20;
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, w, 5, 40)
          == (5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "a cloud");
    // One digit fits beside the icon's high|low bold: 10 + 4 + 16 (5|-5) = 30, 2 px either side.
    const DailyWidths cold = { 30, 10, 4, 16, 26, 23, 20, 0, 6 };   // 5|-5
    DailyWidths c[5] = { cold, cold, cold, cold, cold };
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, c, 5, 40) == (5 | DAILY_LOOK_ICONS | GAP(2)),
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
          && daily_look_first(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD) == (5 | DAILY_LOOK_ICONS),
          "the look a setting draws first: 3 days bold with the icons beside each high over its low");
    // Weekdays off at 3 days bold (35 counted): the tall look without its weekday row.
    CHECK(daily_summary_fit(3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_BOLD, p3, 3, 66)
          == (3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED), "3 days bold, Weekdays off");
}

// emery's drawings' widths in the 17, 15 and 13 px boxes (resources/pixel-icons.json, 7 Dec;
// test/layout/domain/daily-summary-look.test.js holds them to the drawings).
static const uint8_t CLOUD[3] = { 26, 23, 20 };
static const uint8_t SUN_CLOUD[3] = { 23, 23, 17 };
static const uint8_t MOON_CLOUD[3] = { 23, 17, 16 };
static const uint8_t SUN[3] = { 19, 16, 15 };
static const uint8_t SLEET[3] = { 20, 18, 15 };
static const uint8_t RAIN[3] = { 18, 16, 14 };
static const uint8_t MOON[3] = { 15, 15, 11 };
static const uint8_t SNOW[3] = { 19, 18, 15 };

// A minus as the font of `days` measures it (THE FONT): 6 px in Gothic 24 and Gothic 18, 7 in
// Gothic 18 Bold (scripts/text-fonts-system.json).
static uint8_t minus_w(int days, bool bold) {
    return (uint8_t)(days == 5 && bold ? 7 : 6);
}

// A number's width in the font of `days` (THE FONT; docs/adr/0015): at 3 days Gothic 24, digits
// 9 px, bold 10; at 5 days Gothic 18, digits 7 px, bold 8; and its minus.
static int16_t num_w(int v, bool bold, int days) {
    int w = v < 0 ? minus_w(days, bold) : 0;
    for (int a = v < 0 ? -v : v; ; a /= 10) {
        w += days == 5 ? (bold ? 8 : 7) : (bold ? 10 : 9);
        if (a < 10) { break; }
    }
    return (int16_t) w;
}

// A day of a `days` summary as the watch measures it in their font: a 30 px weekday, its high and
// low, the '|' between (3 px, bold 4, in both fonts), its icon's drawings in the three boxes, and
// the minus before a negative high or low.
static DailyWidths day_w(int days, int hi, int lo, bool bold, const uint8_t *icon) {
    const uint8_t m = minus_w(days, bold);
    const DailyWidths w = { 30, num_w(hi, bold, days), (int16_t)(bold ? 4 : 3), num_w(lo, bold, days),
                            icon[0], icon[1], icon[2], (uint8_t)(hi < 0 ? m : 0), (uint8_t)(lo < 0 ? m : 0) };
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

static void test_font(void) {
    // THE FONT (the owner, 11 Dec: "the daily summary for 5 days where each temp has two digits.. is
    // just too cramped.. could we change the font size and make it a notch smaller?!"): 5 days print
    // in Gothic 18, a notch under 3 days' Gothic 24, at every temperature: two digits are 14 px, bold
    // 16, where they were 18 and 20.
    const DailyLook look5 = 5 | DAILY_LOOK_ICONS, bold5 = look5 | DAILY_LOOK_BOLD;
    const DailyLook tall5 = look5 | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    CHECK(num_w(45, false, 5) == 14 && num_w(45, true, 5) == 16 && num_w(45, false, 3) == 18
          && num_w(45, true, 3) == 20, "two digits");
    CHECK(num_w(-1, false, 5) == 13 && num_w(-1, true, 5) == 15 && num_w(105, true, 5) == 24, "a minus, three digits");
    // Two digits each, with every drawing: regular, 31 px under the icon, 2 px either side of the
    // '|' (35 of the column's 39), where Gothic 24's 39 px left no gap; bold, 36 px, 1 px either side
    // (38), the icon over the numbers at 17 px, where Gothic 24's 44 px stacked each high over its
    // low (beside the icon, a box smaller where it had to, or under it with the weekdays dropped).
    static const uint8_t *const DRAWINGS[] = { SUN, MOON, SUN_CLOUD, MOON_CLOUD, CLOUD, SLEET, RAIN, SNOW };
    for (unsigned k = 0; k < sizeof(DRAWINGS) / sizeof(DRAWINGS[0]); ++k) {
        const DailyWidths r[1] = { day_w(5, 45, 37, false, DRAWINGS[k]) };
        const DailyWidths r24[1] = { day_w(3, 45, 37, false, DRAWINGS[k]) };
        CHECK(daily_summary_fit(look5, r, 1, 40) == (look5 | GAP(2)) && daily_summary_fit(look5, r24, 1, 40) == look5,
              "45|37 regular, drawing %u: look %d", k, daily_summary_fit(look5, r, 1, 40));
        const DailyWidths b[1] = { day_w(5, 45, 37, true, DRAWINGS[k]) };
        const DailyWidths b24[1] = { day_w(3, 45, 37, true, DRAWINGS[k]) };
        CHECK(daily_summary_fit(bold5, b, 1, 40) == (look5 | GAP(1))
              && daily_day_icon_px(&b[0], look5 | GAP(1), 40) == 17
              && (daily_summary_fit(bold5, b24, 1, 40) & DAILY_LOOK_STACKED),
              "45|37 bold, drawing %u: look %d", k, daily_summary_fit(bold5, b, 1, 40));
    }
    // A minus: 12|-1 bold is 35 px (Gothic 18 Bold's minus is 7 px), 2 px either side; -5|-12
    // regular 36, 1 px.
    const DailyWidths m1[1] = { day_w(5, 12, -1, true, CLOUD) };
    const DailyWidths m2[1] = { day_w(5, -5, -12, false, CLOUD) };
    CHECK(daily_summary_fit(bold5, m1, 1, 40) == (look5 | GAP(2)) && daily_summary_fit(look5, m2, 1, 40) == (look5 | GAP(1)),
          "a minus: %d %d", daily_summary_fit(bold5, m1, 1, 40), daily_summary_fit(look5, m2, 1, 40));
    // Two digits each below zero, -12|-18 (43 px, bold 50), don't fit their line: the icon beside its
    // high over its low, by their 14 px digit block (bold 16) and the minus hanging 6 px (bold 7) left
    // of it: regular, the sun at 17 (19 + 14 + 6 = 39); bold, at 15 (16 + 16 + 7).
    const DailyWidths c[1] = { day_w(5, -12, -18, false, SUN) };
    const DailyWidths cb[1] = { day_w(5, -12, -18, true, SUN) };
    CHECK(daily_summary_fit(look5, c, 1, 40) == tall5 && daily_day_icon_px(&c[0], tall5, 40) == 17
          && daily_summary_fit(bold5, cb, 1, 40) == tall5 && daily_day_icon_px(&cb[0], tall5, 40) == 15,
          "-12|-18: %d %d", daily_summary_fit(look5, c, 1, 40), daily_summary_fit(bold5, cb, 1, 40));
    // The band 49 px tall with the icons and the weekdays, regular or bold, 6 under Gothic 24's 55.
    CHECK(daily_summary_h(look5) == 49 && daily_summary_h(bold5) == 49 && daily_look_font_h(bold5) == 18,
          "49 px in Gothic 18");
}

static void test_icons(void) {
    // THE ICONS (the owner, 7 Dec: "choose for now the next smaller size of the icon if it does
    // not fit"): a day whose icon doesn't fit beside its numbers takes the same icon a box smaller,
    // 15 then 13, that day alone; the look, its height and the other days' icons stay.
    const DailyLook look3 = 3 | DAILY_LOOK_ICONS;
    CHECK(num_w(45, false, 3) + 3 + num_w(37, false, 3) == 39 && num_w(-12, true, 3) == 26
          && num_w(105, false, 3) == 27,
          "the widths");
    // A row of the table each: 3 days, °F regular, 45|37 (39 px), in a 3-day graph's 64 px columns
    // and in their own 66: the cloud's 26 and 23 px are past it (69, 66 of 63), its 13 px drawing
    // fits (20 + 4 + 39 = 63); the partly cloudy icon 23, 23 and 17; at night 23 then 17 at 15;
    // the sun (19 + 4 + 39 = 62) and the sleet (63) keep 17. Each band takes the most gap its days
    // keep their boxes with.
    static const struct {
        const char *name;
        const uint8_t *icon;
        int px64, gap64, px66, gap66;
    } ROWS[] = {
        { "cloud", CLOUD, 13, 0, 13, 1 },
        { "partly cloudy", SUN_CLOUD, 13, 1, 13, 2 },
        { "partly cloudy at night", MOON_CLOUD, 15, 1, 15, 2 },
        { "sun", SUN, 17, 0, 17, 1 },
        { "sleet", SLEET, 17, 0, 17, 1 },
    };
    for (unsigned r = 0; r < sizeof(ROWS) / sizeof(ROWS[0]); ++r) {
        const DailyWidths w = day_w(3, 45, 37, false, ROWS[r].icon);
        const DailyWidths band[3] = { w, w, w };
        DailyLook fit = daily_summary_fit(look3, band, 3, 64);
        CHECK(fit == (look3 | GAP(ROWS[r].gap64)) && daily_day_icon_px(&w, fit, 64) == ROWS[r].px64,
              "%s in 64 px: look %d, %d px", ROWS[r].name, fit, daily_day_icon_px(&w, fit, 64));
        fit = daily_summary_fit(look3, band, 3, 66);
        CHECK(fit == (look3 | GAP(ROWS[r].gap66)) && daily_day_icon_px(&w, fit, 66) == ROWS[r].px66,
              "%s in 66 px: look %d, %d px", ROWS[r].name, fit, daily_day_icon_px(&w, fit, 66));
        CHECK(daily_look_h(fit) == daily_summary_h(look3), "%s: the band as tall", ROWS[r].name);
    }
    // A mixed band: the sun at 17 px beside the cloud and the partly cloudy icon at 13, centred in
    // the same 17 px row; beside the 3-day graph no gap (the cloud's 63 of 63), alone 1 px.
    DailyWidths mixed[3] = { day_w(3, 45, 37, false, SUN), day_w(3, 43, 30, false, CLOUD), day_w(3, 41, 33, false, SUN_CLOUD) };
    CHECK(daily_summary_fit(look3, mixed, 3, 64) == look3 && !strcmp(boxes(mixed, 3, look3, 64), "17 13 13"),
          "mixed in 64 px: %s", boxes(mixed, 3, look3, 64));
    CHECK(daily_summary_fit(look3, mixed, 3, 66) == (look3 | GAP(1))
          && !strcmp(boxes(mixed, 3, look3 | GAP(1), 66), "17 13 13"), "mixed in 66 px");
    // The gap never costs a box: 2 px would fit the sun only at 15 (16 + 4 + 43 = 63), so 1 px.
    const DailyWidths sun1[1] = { day_w(3, 45, 37, false, SUN) };
    CHECK(daily_summary_fit(look3, sun1, 1, 66) == (look3 | GAP(1))
          && daily_need_at(&sun1[0], look3 | GAP(2), 15) <= 65, "the sun keeps 17 px");
    // °C, 3 days regular: the cloud beside 6|-1 (27 px) and beside -2|-8 (33 px) at 17 px, 57 and 63
    // of 63; beside -12|-18 (51 px) not even at 13 (75): the band drops its icons, keeps its
    // weekdays (35 px of 38).
    DailyWidths c3[3] = { day_w(3, 6, -1, false, CLOUD), day_w(3, -2, -8, false, CLOUD), day_w(3, 4, 0, false, SUN) };
    CHECK(daily_summary_fit(look3, c3, 3, 64) == look3 && !strcmp(boxes(c3, 3, look3, 64), "17 17 17"),
          "°C regular: %s", boxes(c3, 3, look3, 64));
    c3[1] = day_w(3, -12, -18, false, CLOUD);
    CHECK(daily_summary_fit(look3, c3, 3, 64) == (3 | GAP(2)), "°C regular, -12|-18: no icons");
    // °F past two digits: 105|82 (48 px) fits beside none of these icons' 13 px drawings (15 + 4 +
    // 48 = 67 of 63): no icons.
    DailyWidths hot[3] = { day_w(3, 105, 82, false, SUN), mixed[0], mixed[0] };
    CHECK(daily_summary_fit(look3, hot, 3, 64) == (3 | GAP(2)), "105|82: no icons");
    // 3 days bold: the icon beside its high over its low every day, every icon at 17 px, °F
    // (26 + 4 + 20 = 50 of 63) and °C alike: nothing steps down there.
    const DailyLook bold3 = 3 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, tall3 = 3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED;
    DailyWidths b3[3] = { day_w(3, 45, 37, true, CLOUD), day_w(3, 43, 30, true, SUN_CLOUD), day_w(3, 41, 33, true, SUN) };
    CHECK(daily_summary_fit(bold3, b3, 3, 64) == tall3 && !strcmp(boxes(b3, 3, tall3, 64), "17 17 17"),
          "3 days bold °F: %s", boxes(b3, 3, tall3, 64));
    DailyWidths bc[3] = { day_w(3, 9, -1, true, CLOUD), day_w(3, -12, -18, true, SLEET), day_w(3, 2, -3, true, SUN) };
    CHECK(daily_summary_fit(bold3, bc, 3, 66) == tall3 && !strcmp(boxes(bc, 3, tall3, 66), "17 17 17"),
          "3 days bold °C: %s", boxes(bc, 3, tall3, 66));
    CHECK(daily_summary_fit(bold3 | DAILY_LOOK_NO_WD, bc, 3, 66) == (tall3 | DAILY_LOOK_NO_WD),
          "3 days bold, Weekdays off: 35 px");
    // 5 days print in Gothic 18 (THE FONT): two digits are 14 px, bold 16, so every two-digit pair
    // fits under its icon on one line, every icon at 17 px. Bold °F: 36 px, 1 px either side of the
    // '|' (38 of 39); the cloud keeps the band's weekdays. In Gothic 24 (44 px) the same days took
    // the icon beside each high over its low, the sun at 17 px, the sleet 15, the partly cloudy
    // icons 13 and 15, and with the cloud the band dropped its weekdays (test_font).
    const DailyLook look5 = 5 | DAILY_LOOK_ICONS, bold5 = look5 | DAILY_LOOK_BOLD;
    const DailyLook tall5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    DailyWidths f5[5] = { day_w(5, 45, 37, true, SUN), day_w(5, 43, 30, true, SLEET), day_w(5, 41, 33, true, SUN_CLOUD),
                          day_w(5, 44, 36, true, MOON_CLOUD), day_w(5, 40, 31, true, RAIN) };
    CHECK(daily_summary_fit(bold5, f5, 5, 40) == (look5 | GAP(1)) && !strcmp(boxes(f5, 5, look5, 40), "17 17 17 17 17"),
          "5 days bold °F: look %d, %s", daily_summary_fit(bold5, f5, 5, 40), boxes(f5, 5, look5, 40));
    f5[4] = day_w(5, 40, 31, true, CLOUD);
    CHECK(daily_summary_fit(bold5, f5, 5, 40) == (look5 | GAP(1)), "5 days bold °F with a cloud: its weekdays kept");
    // Bold °C: 12|-1 the widest (16 + 4 + 15 = 35 px, Gothic 18 Bold's minus 7 px), 2 px either side
    // (39 of 39); in Gothic 24 (40 px) the band took the icon beside each high over its low.
    DailyWidths c5[5] = { day_w(5, 12, -1, true, SUN), day_w(5, 9, -1, true, CLOUD), day_w(5, 11, 4, true, SUN_CLOUD),
                          day_w(5, 3, -2, true, SLEET), day_w(5, 7, 2, true, RAIN) };
    CHECK(daily_summary_fit(bold5, c5, 5, 40) == (look5 | GAP(2)) && !strcmp(boxes(c5, 5, look5, 40), "17 17 17 17 17"),
          "5 days bold °C: look %d", daily_summary_fit(bold5, c5, 5, 40));
    // Regular °F: 31 px, 2 px either side (35 of 39), where Gothic 24's 39 px left no gap.
    DailyWidths r5[5] = { day_w(5, 45, 37, false, CLOUD), day_w(5, 43, 30, false, SUN_CLOUD), day_w(5, 41, 33, false, SUN),
                          day_w(5, 44, 36, false, SLEET), day_w(5, 40, 31, false, MOON_CLOUD) };
    CHECK(daily_summary_fit(look5, r5, 5, 40) == (look5 | GAP(2))
          && !strcmp(boxes(r5, 5, look5, 40), "17 17 17 17 17"), "5 days regular: 17 px, 2 px either side");
    // Past two digits a day still steps its icon down beside its numbers (THE ICONS): bold °F at
    // 105|82 (24 + 4 + 16 = 44 px, past 39) takes the icon beside each high over its low, each icon
    // in the largest box it fits beside the 24 px digit block: the moon at 17 (15 + 24 = 39), the
    // sun, the sleet and the snow at 13 (15 + 24), the rain at 13 (14 + 24); no gap (the sun's 39).
    DailyWidths h5[5] = { day_w(5, 105, 82, true, SUN), day_w(5, 104, 81, true, MOON), day_w(5, 103, 80, true, SLEET),
                          day_w(5, 102, 79, true, SNOW), day_w(5, 101, 78, true, RAIN) };
    CHECK(daily_summary_fit(bold5, h5, 5, 40) == tall5 && !strcmp(boxes(h5, 5, tall5, 40), "13 17 13 13 13"),
          "5 days bold, three digits: look %d, %s", daily_summary_fit(bold5, h5, 5, 40), boxes(h5, 5, tall5, 40));
    // Beside a short graph the 15 px icons (daily_summary_plot_look) make the look's box 15: a day
    // steps from there, 15 then 13.
    CHECK(!strcmp(boxes(mixed, 3, look3 | DAILY_LOOK_SMALL, 64), "15 13 13"), "the plot's 15 px row");
}

// The cases of test_digits that fit their column: all of them, each look measured in its own font
// (THE FONT). In Gothic 24 at 5 days four didn't, a bold -12 (26 px) or a 105 (27, bold 30) beside
// the icon even at the 13 px rain (14 px wide); in Gothic 18 the widest, a bold 105 (24 px), leaves
// that day 1 px.
#define FITTED 72

static void test_digits(void) {
    // THE DIGITS (the owner, 11 Dec: "the digits should be aligned above each other when there is
    // a - sign before.. currently it centres including the minus sign.. but that looks off"):
    // wherever a high stands over its low, each number stands by its digits, a minus hanging left
    // of them. The owner's 5 days bold °C fit their lines in Gothic 18 now (test_icons); a colder
    // week, whose -5|-12 (15 + 4 + 23 = 42 px) doesn't, takes the icon beside each high over its low
    // for the band: the sun beside -5 over -12 at 15 px, the 12's digits on the block from 24, the 5
    // centred on them from 28, each minus 7 px left of its digits; 12 over -1 beside the rain at 17,
    // the 1 of -1 from 67, where a 1 stands under 12 (63 to 79); 9 over -1 and 3 over -2 each digit
    // straight under the other, the minus to the left.
    const DailyLook tall5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE;
    const DailyWidths c5[5] = { day_w(5, -5, -12, true, SUN), day_w(5, 12, -1, true, RAIN), day_w(5, 9, -1, true, CLOUD),
                                day_w(5, 3, -2, true, SLEET), day_w(5, 7, 2, true, SUN_CLOUD) };
    CHECK(daily_summary_fit(5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD, c5, 5, 40) == tall5
          && !strcmp(boxes(c5, 5, tall5, 40), "15 17 15 17 17"), "a cold week bold: %s", boxes(c5, 5, tall5, 40));
    DailyX x = daily_summary_x(&c5[0], tall5, 0, 40);
    CHECK(x.icon_px == 15 && x.icon == 1 && x.hi == 21 && x.lo == 17, "-5 over -12: %d %d %d %d", x.icon_px, x.icon,
          x.hi, x.lo);
    x = daily_summary_x(&c5[1], tall5, 40, 40);
    CHECK(x.icon_px == 17 && x.icon == 42 && x.hi == 63 && x.lo == 60, "12 over -1: %d %d %d", x.icon, x.hi, x.lo);
    x = daily_summary_x(&c5[2], tall5, 80, 40);
    CHECK(x.icon_px == 15 && x.icon == 81 && x.hi == 111 && x.lo == 104, "9 over -1: %d %d %d", x.icon, x.hi, x.lo);
    x = daily_summary_x(&c5[3], tall5, 120, 40);
    CHECK(x.icon_px == 17 && x.icon == 123 && x.hi == 150 && x.lo == 143, "3 over -2: %d %d %d", x.icon, x.hi, x.lo);
    // Without a minus nothing moves: 7 over 2 straight.
    x = daily_summary_x(&c5[4], tall5, 160, 40);
    CHECK(x.icon_px == 17 && x.icon == 165 && x.hi == 188 && x.lo == 188, "7 over 2: %d %d %d", x.icon, x.hi, x.lo);
    // The owner's days as Gothic 24 Bold measured them on 11 Dec, in the look they took then: the sun
    // beside 12 over -1 at 15 px, the 12's digits from 19 and the 1's 5 px on, its minus 1 px left of
    // the 12; 9 over -1 and 3 over -2 straight. The rule reads widths, whatever font measured them.
    const DailyWidths g24[3] = { day_w(3, 12, -1, true, SUN), day_w(3, 9, -1, true, CLOUD), day_w(3, 3, -2, true, SLEET) };
    x = daily_summary_x(&g24[0], tall5, 0, 40);
    CHECK(x.icon_px == 15 && x.icon == 2 && x.hi == 19 && x.lo == 18, "Gothic 24, 12 over -1: %d %d %d %d", x.icon_px,
          x.icon, x.hi, x.lo);
    x = daily_summary_x(&g24[1], tall5, 40, 40);
    CHECK(x.icon_px == 15 && x.icon == 41 && x.hi == 70 && x.lo == 64, "Gothic 24, 9 over -1: %d %d %d", x.icon, x.hi,
          x.lo);
    x = daily_summary_x(&g24[2], tall5, 120, 40);
    CHECK(x.icon_px == 17 && x.icon == 122 && x.hi == 148 && x.lo == 142, "Gothic 24, 3 over -2: %d %d %d", x.icon,
          x.hi, x.lo);
    // In the column, the icon over them (the fit's every high over its low in the weekday's row),
    // Gothic 18 Bold: the 1 of -1 under the 12 where a 1 would stand, the 5 of -5 over the 12 of -12,
    // each centred by its digits; -12 over -15 and 9 over 0 straight; 105 over 82 as before.
    const DailyLook under5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED;
    const struct { int hi, lo, x_hi, x_lo; } UNDER[] = {
        { 12, -1, 12, 9 }, { -5, -12, 9, 5 }, { 3, -2, 16, 9 }, { -12, -15, 5, 5 }, { 9, 0, 16, 16 }, { 105, 82, 8, 12 },
    };
    for (unsigned k = 0; k < sizeof(UNDER) / sizeof(UNDER[0]); ++k) {
        const DailyWidths w = day_w(5, UNDER[k].hi, UNDER[k].lo, true, CLOUD);
        x = daily_summary_x(&w, under5, 0, 40);
        CHECK(x.hi == UNDER[k].x_hi && x.lo == UNDER[k].x_lo, "%d over %d under the icon: %d %d", UNDER[k].hi,
              UNDER[k].lo, x.hi, x.lo);
    }
    // Every case, bold and regular, in each look a high stands over its low in, measured in that
    // look's font: the icon beside them at 5 days (40 px) and at 3 (a 3-day graph's 64 px and its
    // own 66), the icon over them, and none at 5 and at 3. Wherever the day fits its column, its
    // digits align: they stand centred on one another (twice the centre the same, a px apart where a
    // digit fewer leaves an odd px to split), the minus left of its digits, and the day in its
    // column, clear of its icon.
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
            for (unsigned l = 0; l < sizeof(LOOKS) / sizeof(LOOKS[0]); ++l) {
                const DailyLook look = LOOKS[l].look;
                const int col_w = LOOKS[l].col_w;
                const DailyWidths w = day_w(daily_look_days(look), PAIRS[p][0], PAIRS[p][1], bold, RAIN);
                const int nh = w.hi - w.hi_minus, nl = w.lo - w.lo_minus;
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
    const DailyWidths m = day_w(3, 3, -2, true, RAIN);
    x = daily_summary_x(&m, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED, 0, 64);
    CHECK(x.lo + 6 == x.hi && x.hi >= x.icon + 18 + DAILY_ICON_GAP + 6, "3 over -2: %d %d", x.hi, x.lo);
    // A high|low on one line is centred whole, as it was: -3|-8 at 5 days regular, 29 px from 6.
    const DailyWidths one = day_w(5, -3, -8, false, RAIN);
    x = daily_summary_x(&one, 5 | DAILY_LOOK_ICONS, 0, 40);
    CHECK(x.hi == daily_half(40 - (one.hi + one.bar + one.lo)) && x.hi == 6 && x.bar == x.hi + one.hi
          && x.lo == x.bar + one.bar, "one line: %d %d %d", x.hi, x.bar, x.lo);
    // Where no box leaves the room, the day keeps the box it fits in and the number with the minus
    // shifts right just enough: beside an icon 23 px wide in every box, 12 over -1 in Gothic 18 Bold
    // needs 39 px centred whole (fits) and 42 aligned (doesn't, its minus 3 px past the 12): the -1
    // shifts 3 px, its minus at the 12's left.
    const uint8_t wide23[3] = { 23, 23, 23 };
    const DailyWidths tight = day_w(5, 12, -1, true, wide23);
    CHECK(daily_day_icon_px(&tight, tall5, 40) == 17 && !daily_aligns_at(&tight, tall5, 17, 40)
          && !daily_aligns_at(&tight, tall5, 13, 40) && daily_aligned_need_at(&tight, tall5, 17) == 42, "no box aligns");
    x = daily_summary_x(&tight, tall5, 0, 40);
    CHECK(x.icon == 1 && x.hi == 24 && x.lo == 24, "shifted: %d %d %d", x.icon, x.hi, x.lo);
    // In the column a minus that would reach within 1 px of its left edge, its day line, shifts its
    // number right: a number 36 px wide, its minus 6 (Gothic 24 Bold's -128), in 40 px has its
    // digits centred at 5, its minus at -1. In Gothic 18 Bold, 5 days' font, -128 is 31 px and its
    // minus stands 1 px in, where it is centred by its digits: no number the wire carries shifts.
    const DailyWidths cold = day_w(3, -128, -1, true, RAIN);
    x = daily_summary_x(&cold, 5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED, 40, 40);
    CHECK(x.hi == 41 && x.lo == 40 + 15 - 6, "-128 at the pad: %d %d", x.hi, x.lo);
    const DailyWidths cold18 = day_w(5, -128, -1, true, RAIN);
    x = daily_summary_x(&cold18, 5 | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED, 40, 40);
    CHECK(cold18.hi == 31 && x.hi == 40 + daily_half(40 - 24) - 7 && x.hi == 41 && x.lo == 40 + 16 - 7,
          "-128 in Gothic 18: %d %d", x.hi, x.lo);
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
    // scripts/check-daily-summary-lockstep.js), with Bold values or without; the fitted look keeps
    // no Bold, its gap leaves every day its column, its icon's box and its digits' alignment, 3 days
    // bold with the icons draw each icon beside its high over its low, as tall as counted, every
    // time, and no high over its low leaves its column or runs into its icon (THE DIGITS).
    int cases = 0;
    for (int d = 3; d <= 5; d += 2) {
        for (int icons = 0; icons <= 1; ++icons) {
            for (int wd = 0; wd <= 1; ++wd) {
                for (int bold = 0; bold <= 1; ++bold) {
                    const uint32_t wire = (uint32_t)(1 | (d == 3 ? DAILY_WIRE_3DAYS : 0))
                                          | (icons ? 0 : DAILY_WIRE_ICONS_OFF)
                                          | (wd ? 0 : DAILY_WIRE_WD_OFF) | (bold ? DAILY_WIRE_BOLD : 0);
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
                                if (d == 3 && bold && icons) {
                                    CHECK((fit & DAILY_LOOK_ICONS) && (fit & DAILY_LOOK_STACKED)
                                          && daily_look_h(drawn) == h, "look %d: 3 days bold drawn as %d",
                                          counted, drawn);
                                }
                                ++cases;
                            }
                        }
                    }
                }
            }
        }
    }
    CHECK(cases == 2 * 2 * 2 * 2 * 3 * 6 * 400, "every case: %d", cases);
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
    CHECK(DAILY_WIRE_MASK == 0x3FEFFF, "22 bits, bit 12 aside");
    CHECK((DAILY_LOOK_SET & (DAILY_LOOK_SMALL | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE | DAILY_LOOK_GAP)) == 0
          && (DAILY_LOOK_SET & DAILY_LOOK_BOLD) && (DAILY_LOOK_SET & DAILY_LOOK_NO_WD), "what the setting sets");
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
    // Measured: 5 days bold °F past two digits with a partly cloudy day (Gothic 18 Bold: 105|82 is
    // 44 px, and beside the icon its 17 px drawing and the 24 px block are 41) over a 5-day graph drop
    // the band's weekdays, and the graph keeps its own; with the screen's Weekdays off the same days
    // take each high over its low without the icons, and the graph shows its ticks alone. (Two
    // digits keep their weekdays in Gothic 18: test_icons.)
    const DailyLook bold5 = 5 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD;
    const DailyWidths f5[5] = { day_w(5, 105, 82, true, SUN), day_w(5, 104, 81, true, SLEET),
                                day_w(5, 103, 80, true, SUN_CLOUD), day_w(5, 102, 79, true, MOON_CLOUD),
                                day_w(5, 101, 78, true, CLOUD) };
    const int col5 = daily_summary_col_w(5, 200, 5);
    DailyLook fit = daily_summary_fit(bold5, f5, 5, col5);
    CHECK(col5 == 40 && fit == (5 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED)
          && !daily_summary_ticks_only(bold5, fit, DAILY_JOIN_OVER, 5)
          && !daily_summary_ticks_only(bold5, fit, DAILY_JOIN_UNDER, 5), "°F bold past two digits: look %d", fit);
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
                for (int bold = 0; bold <= 1; ++bold) {
                    const uint32_t wire = (uint32_t)(1 | (d == 3 ? DAILY_WIRE_3DAYS : 0))
                                          | (icons ? 0 : DAILY_WIRE_ICONS_OFF)
                                          | (wd ? 0 : DAILY_WIRE_WD_OFF) | (bold ? DAILY_WIRE_BOLD : 0);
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
    CHECK(cases == 2 * 2 * 2 * 2 * 2 * 400, "every case: %d", cases);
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
    test_font();
    test_icons();
    test_digits();
    test_never_taller();
    test_x();
    test_past();
    test_wire();
    test_join();
    test_weekdays_once();
    if (s_failures) {
        printf("daily_summary_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("daily_summary_test OK\n");
    return 0;
}
