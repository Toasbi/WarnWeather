#pragma once
// Daily summary (emery only; docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md): each day's
// weekday, weather icon and high|low, a band of the screen's stack as the calendar is. Its rules are
// pure and SDK-free here, so the host suite pins every one (test/c/daily_summary_test.c):
// layout.c stacks the band at daily_summary_h, the phone's fit check with its mirror
// (view-cycle.js dailySummaryH, held to it by scripts/check-fit-lockstep.js);
// daily_summary.c keeps the data and layers/daily_summary_layer.c draws it.
//
// THE DATA. DAILY_SUMMARY_UINT8 as sent, in a weather category of its own:
//   [0]     n, the days, 1..5
//   [1..4]  the first day's local midnight, uint32 LE epoch seconds
//   [5..]   3 bytes a day: the condition (status_line.h STATUS_ICON_COND_SUN..COND_WIND minus
//           STATUS_ICON_COND_SUN, 0..13), the high and the low, int8 in the display unit
// An empty tuple clears it; a malformed one is refused whole (app_message.c).
//
// THE SETTING. CLAY_DAILY_SUMMARY as sent, 4 bits a screen (screen i at bits 4i to 4i + 3): bits
// 0-2 its place p, 0 none, else p - 1 of the screen's bands, in the order the watch stacks them
// (the body last), stand above it (layout.h view_spec_place_daily); bit 3 set for 3 days, clear
// for 5. Bit 13 + i set: screen i's Weather icons off; bit 16 + i set: its Weekdays off; bit
// 19 + i set: its Bold values on; bit 22 + i set: its Stack high and low on. Bit 12, the first
// builds' Weather icons for every screen, is never read.
//
// THE LOOK. A screen's days, Weather icons, Weekdays, Bold values and Stack high and low
// (daily_wire_look: the height the settings page counts), with the watch's own bits over them
// (daily_summary_fit): every day's high over its low (STACKED: Stack high and low sets it, and
// every look the fit takes keeps it then), the icon beside its high over its low at 5 days too, no
// icons where a day doesn't fit its column with them, and no weekdays only where it doesn't fit
// without the icons either (the icons go before the weekdays: the owner, 12 Dec), the band's gap,
// and the 15 px icons beside a forecast graph the 17 px ones would leave too short
// (daily_summary_plot_look). The watch never draws the band taller than the screen's look. Bold
// values prints the weekday, the high and the low in Gothic 24 Bold; it counts the band with room
// for the icon beside its high over its low (daily_summary_h), which a bold pair needs where it
// doesn't fit its place (5 days: 45|37 is 44 px, a column 40), and which 3 days bold always draw
// (daily_look_first), so their band is as tall every day. 5 days bold draw it too (the owner,
// 12 Dec: "lock stack on with bold at 5 days too"), so with Bold values and the icons a screen's
// Stack high and low has no say: every look the fit takes keeps each high over its low, and the
// height counts none of the icon over it (daily_look_own). Stack high and low with the icons lays
// the band out as Bold values does, the numbers' weight aside: the icon beside its high over its
// low at 5 days as at 3, the same fallbacks and as tall (the owner, 19 Dec, of the icon going over
// the high with Bold values off). The fitted look
// keeps no Bold: what the band draws is the look's own height, and the bold travels beside it
// (daily_summary_bold).
//
// THE FONT. The weekday, the high, the '|' and the low print in Gothic 24, bold with the screen's
// Bold values (daily_summary_layer.h daily_summary_font_key), at 3 days and at 5, whatever the
// numbers, so the font never changes with the weather. 3.6.0 printed 5 days in Gothic 18; the
// owner, 11 Dec, after it shipped: "i dont like that the 5 day forecast has the smaller font size
// now.." (docs/adr/0015, its 2026-12-11 amendment). A line's cap is Gothic 24's digit ink, 14 rows,
// 10 under its box's top (status_metrics.h status_cap_h, status_ink_top); a digit 9 px across
// (bold 10).
//
// THE ICONS. Each day's icon in a box of its own (daily_day_icon_px): the look's, 17 rows (15 with
// SMALL); beside its numbers, where the day doesn't fit its column (or, a high over its low, not
// with its digits aligned: THE DIGITS), the same icon a box smaller, 15 then 13 rows, that day
// alone, centred in the look's icon row, so the band's height never changes. Only a day that
// doesn't fit at 13 either moves the band on to another look.
//
// THE GAP. Each band draws the '|' with extra space on either side: 2 px, else 1, else 0, the most
// that keeps every day of the band in the look the fit took, its icon in the box it takes with no
// gap and its digits aligned where they align with no gap (daily_summary_with_gap): a gap never
// costs an icon, an icon's box, a weekday or a day's digits their alignment. The icon beside its
// high over its low at 5 days stands the same gap from them; at 3 days the icon stands
// DAILY_ICON_GAP from its numbers, high|low or high over low.
//
// THE DIGITS. Wherever a high stands over its low, each number stands by its digits (the owner,
// 11 Dec: "the digits should be aligned above each other when there is a - sign before"): its
// digits centred where the whole number stood centred, in the column, or beside the icon on the
// digit block (daily_block_w: the wider of the two numbers' digits), and its minus, if any, hanging
// left of its digits, outside the block. So 3 over -2 puts the 2 under the 3, and the 1 of -1 under
// 12 stands where a 1 would. Beside the icon the numbers' width counts how far a minus hangs past
// the block (daily_hang): each day takes the largest box its digits align in (THE ICONS); where
// none leaves the room, the day takes the box it fits in and a number whose minus would reach into
// the icon's gap shifts right just enough. In the column a minus that would come within
// DAILY_FIT_PAD of the column's left edge, its day line, shifts its number right just enough
// (daily_column_number_x). The digits never cost a look: the fit takes the looks it took with the
// numbers centred whole, so every height the screen counts stays. A high|low on one line is
// centred whole, as it was.
//
// THE ROWS. A 2 px pad, then each line's Gothic 24 cap (14 rows) and the icon's row (17 px, or 15),
// 3 px between them, and the 2 px pad again. The weekday on top, centred in its column. Under it,
// at 5 days or without the icons, the icon over the high|low, each centred in the column; at 3
// days with the icons, the icon and 4 px right of it the high|low on the icon's middle row, the
// two centred in the column as one. 5 days are 55 px with the icons and 35 px without, 3 days 38
// px and 35 px; Weekdays off takes the weekday's 17 rows off: 38, 18, 21 and 18 px. Every high over
// its low (the fit's) adds a line: 5 days without weekdays and with the icons are 55 px again. The
// icon beside its high over its low (at 3 days, or BESIDE at 5) centres the icon on the two lines:
// 52 px with the weekdays, 35 without, at either count; with Bold values a screen counts its band
// at least that tall (3 days: 52 and 35, of 38 and 21). Stack high and low (the owner, 11 Dec: "can
// we add an option to stack the high low number instead?!") prints every day's high over its low
// beside the icon, at 3 days and at 5 (the owner, 19 Dec), and counts the band as Bold values does
// (5 days: 55 and 38); without the icons the weekday over the high over the low, 52 and 35 at
// either count.
//
// WHERE IT STANDS. Right over a forecast graph (the body's, or a top graph's) it joins the graph
// flush; right under one, DAILY_GRAPH_GAP rows under it, the band's own first rows (layout.h
// layout_daily_join). Anywhere else it stands alone, seated and spaced as a calendar is. Right over
// or right under a days graph of as many days the graph drops its weekdays and keeps its ticks
// (daily_summary_ticks_only) while the band draws its own, so they never show twice, and while the
// screen's Weekdays are off, so none show; where the fit dropped the band's weekdays, the graph
// keeps its own, so the days stay named.
//
// THE COLUMNS. Beside a days graph of as many days the graph's (forecast_days.h: pitch * 8 px a
// day from the screen's left edge); else floor(W / days) from the left edge.
#include <stdbool.h>
#include <stdint.h>
#include "c/appendix/status_metrics.h"
#include "c/appendix/forecast_days.h"

#if defined(PBL_PLATFORM_EMERY)
#define DAILY_SUMMARY_HEADER     5
#define DAILY_SUMMARY_DAY_BYTES  3
#define DAILY_SUMMARY_DAYS_MAX   5
// emery: the largest tuple: 5 + 3 * 5 = 20 B (27 B with its AppMessage tuple header).
#define DAILY_SUMMARY_MAX_BYTES  (DAILY_SUMMARY_HEADER + DAILY_SUMMARY_DAY_BYTES * DAILY_SUMMARY_DAYS_MAX)
// emery: the conditions a day names: STATUS_ICON_COND_SUN .. STATUS_ICON_COND_WIND.
#define DAILY_SUMMARY_CONDS      14
#define DAILY_SUMMARY_DAY_S      86400
// emery: a day's noon, clear of a daylight-saving change at either end of it.
#define DAILY_SUMMARY_NOON_S     43200

// emery: CLAY_DAILY_SUMMARY (THE SETTING): a screen's 4 bits, its place in them and its 3 days;
// screen 0's Weather icons off, Weekdays off, Bold values on and Stack high and low on (screen i's
// i bits left of them); and the bits the watch keeps.
#define DAILY_WIRE_BITS      4
#define DAILY_WIRE_PLACE     0x07
#define DAILY_WIRE_3DAYS     0x08
#define DAILY_WIRE_ICONS_OFF 0x2000
#define DAILY_WIRE_WD_OFF    0x10000
#define DAILY_WIRE_BOLD      0x80000
#define DAILY_WIRE_STACKED   0x400000
#define DAILY_WIRE_MASK      0x1FFEFFF

// emery: how the band meets a forecast graph beside it (layout.h layout_daily_join): right over
// it, right under it, or neither.
typedef enum { DAILY_JOIN_NONE = 0, DAILY_JOIN_OVER = 1, DAILY_JOIN_UNDER = 2 } DailyJoin;

// emery: a look (THE LOOK): what a screen's setting sets, and what the fit draws.
typedef uint16_t DailyLook;

#define DAILY_LOOK_DAYS     0x07   // the days: 3, else 5
#define DAILY_LOOK_ICONS    0x08   // Weather icons
#define DAILY_LOOK_SET      0x16F  // what the setting sets (daily_wire_look): STACKED, NO_WD, BOLD
#define DAILY_LOOK_SMALL    0x10   // the 15 px icons
#define DAILY_LOOK_STACKED  0x20   // every day's high over its low (Stack high and low, or the fit)
#define DAILY_LOOK_NO_WD    0x40   // no weekdays
#define DAILY_LOOK_BESIDE   0x80   // the icon beside the numbers at 5 days too (at 3 it always is)
#define DAILY_LOOK_BOLD     0x100  // Bold values: a screen's setting, never a fitted look's
#define DAILY_LOOK_GAP      0x600  // the fit's: the band's gap, 0 to DAILY_GAP_MAX px (THE GAP)
#define DAILY_LOOK_GAP_SHIFT 9
#define DAILY_GAP_MAX       2

#define DAILY_FONT_H        24     // Gothic 24, bold with Bold values (THE FONT)
#define DAILY_PAD           2
#define DAILY_GAP           3      // between two rows
#define DAILY_ICON_GAP      4      // side by side: between the icon and the numbers
#define DAILY_ICON_PX       17
#define DAILY_ICON_SMALL_PX 15
// emery: the smallest box a day's icon takes beside its numbers (THE ICONS), and the rows from one
// box to the next smaller: 17, 15, 13, emery's drawings (status_icon_size.h).
#define DAILY_ICON_SMALLEST_PX 13
#define DAILY_ICON_STEP     2
// emery: a day fits while it leaves its column 1 px: 45|37 (39 px) fits a 5-day column of 40.
#define DAILY_FIT_PAD       1
// emery: right under a forecast graph, the rows between the two: the band's first rows.
#define DAILY_GRAPH_GAP     4
// emery: the graph's rows under its zero row: its axis and the weekdays or hours under it
// (forecast_layer.c, BOTTOM_VIEW_AXIS_H + BOTTOM_VIEW_BOTTOM_PAD), or its ticks alone.
#define DAILY_GRAPH_FOOT    20
#define DAILY_GRAPH_TICKS   7
// emery: the screen's forecast graph's lines the 17 px icons leave at least; under it 15 px.
#define DAILY_PLOT_MIN      20

/** emery: whether `len` bytes are a whole summary: n 1..5, 3 bytes a day, each condition known. */
static inline bool daily_summary_valid(const uint8_t *d, int len) {
    if (!d || len < DAILY_SUMMARY_HEADER) { return false; }
    const int n = d[0];
    if (n < 1 || n > DAILY_SUMMARY_DAYS_MAX
            || len != DAILY_SUMMARY_HEADER + n * DAILY_SUMMARY_DAY_BYTES) {
        return false;
    }
    for (int i = 0; i < n; ++i) {
        if (d[DAILY_SUMMARY_HEADER + i * DAILY_SUMMARY_DAY_BYTES] >= DAILY_SUMMARY_CONDS) {
            return false;
        }
    }
    return true;
}

/** emery: the days of a valid summary. */
static inline int daily_summary_n(const uint8_t *d) { return d[0]; }

/** emery: the first day's local midnight, epoch seconds. */
static inline uint32_t daily_summary_start(const uint8_t *d) {
    return (uint32_t)d[1] | ((uint32_t)d[2] << 8) | ((uint32_t)d[3] << 16)
           | ((uint32_t)d[4] << 24);
}

/** emery: day i's condition, 0..13 (add STATUS_ICON_COND_SUN for its icon id). */
static inline int daily_summary_cond(const uint8_t *d, int i) {
    return d[DAILY_SUMMARY_HEADER + i * DAILY_SUMMARY_DAY_BYTES];
}

/** emery: day i's high, in the display unit. */
static inline int daily_summary_high(const uint8_t *d, int i) {
    return (int8_t) d[DAILY_SUMMARY_HEADER + i * DAILY_SUMMARY_DAY_BYTES + 1];
}

/** emery: day i's low, in the display unit. */
static inline int daily_summary_low(const uint8_t *d, int i) {
    return (int8_t) d[DAILY_SUMMARY_HEADER + i * DAILY_SUMMARY_DAY_BYTES + 2];
}

/** emery: the days a look shows: 3, else 5. */
static inline int daily_look_days(DailyLook look) {
    return (look & DAILY_LOOK_DAYS) == 3 ? 3 : 5;
}

/**
 * emery: whether a look draws its icons beside the numbers: with the icons, at 3 days, or at 5
 * with BESIDE (the icon beside its high over its low).
 */
static inline bool daily_look_side(DailyLook look) {
    return (look & DAILY_LOOK_ICONS) && (daily_look_days(look) == 3 || (look & DAILY_LOOK_BESIDE));
}

/** emery: the rows a look's icon box takes: 17, 15 with the small icons, 0 without icons. */
static inline int daily_look_icon_px(DailyLook look) {
    if (!(look & DAILY_LOOK_ICONS)) { return 0; }
    return (look & DAILY_LOOK_SMALL) ? DAILY_ICON_SMALL_PX : DAILY_ICON_PX;
}

/** emery: the band's gap a look draws (THE GAP), px: 0 to 3, the fit's 0 to DAILY_GAP_MAX. */
static inline int daily_look_gap(DailyLook look) {
    return (look & DAILY_LOOK_GAP) >> DAILY_LOOK_GAP_SHIFT;
}

/**
 * emery: the px between the icon and the numbers beside it: DAILY_ICON_GAP at 3 days, the band's
 * gap at 5 (THE GAP).
 */
static inline int daily_look_icon_gap(DailyLook look) {
    return daily_look_days(look) == 3 ? DAILY_ICON_GAP : daily_look_gap(look);
}

/**
 * emery: whether a look draws the band's gap: around the '|' of a high|low, or between the icon
 * and its high over its low at 5 days. A high over its low with the icon over it, or none, has no
 * '|' and nothing beside it.
 */
static inline bool daily_look_gapped(DailyLook look) {
    return !(look & DAILY_LOOK_STACKED) || (daily_look_side(look) && daily_look_days(look) == 5);
}

/** emery: a's larger. */
static inline int daily_max(int a, int b) { return a > b ? a : b; }

/** emery: a's smaller. */
static inline int daily_min(int a, int b) { return a < b ? a : b; }

/** emery: v / 2 rounded half up, the way the canvas rounds Math.round(v / 2), for any sign. */
static inline int daily_half(int v) { return v >= 0 ? (v + 1) / 2 : -((-v) / 2); }

/** emery: the rows the weekday's line takes with the gap under it: 0 without weekdays. */
static inline int daily_look_wd_h(DailyLook look) {
    return (look & DAILY_LOOK_NO_WD) ? 0 : status_cap_h(DAILY_FONT_H) + DAILY_GAP;
}

/** emery: the rows the numbers take: the high|low's cap, or the high over the low. */
static inline int daily_look_num_h(DailyLook look) {
    const int cap = status_cap_h(DAILY_FONT_H);
    return (look & DAILY_LOOK_STACKED) ? 2 * cap + DAILY_GAP : cap;
}

/** emery: the rows a look draws: its pads, the weekday, and the icon over or beside the numbers. */
static inline int daily_look_h(DailyLook look) {
    const int num_h = daily_look_num_h(look);
    const int icon_px = daily_look_icon_px(look);
    const int under = daily_look_side(look) ? daily_max(icon_px, num_h)
                      : (icon_px ? icon_px + DAILY_GAP : 0) + num_h;
    return 2 * DAILY_PAD + daily_look_wd_h(look) + under;
}

/**
 * emery: `look` with the icon beside its high over its low (THE ROWS): STACKED, and BESIDE at 5
 * days (at 3 the icon stands beside the numbers anyway).
 */
static inline DailyLook daily_look_tall(DailyLook look) {
    const DailyLook beside = daily_look_days(look) == 3 ? 0 : DAILY_LOOK_BESIDE;
    return (DailyLook)(look | DAILY_LOOK_STACKED | beside);
}

/**
 * emery: a screen's look as its fit reads it (THE LOOK): with Bold values and the icons without
 * its Stack high and low, which has no say there (each high is over its low beside the icon anyway,
 * daily_look_first, and in every look the fit takes); else as it is.
 */
static inline DailyLook daily_look_own(DailyLook look) {
    if ((look & DAILY_LOOK_BOLD) && (look & DAILY_LOOK_ICONS)) {
        return (DailyLook)(look & ~DAILY_LOOK_STACKED);
    }
    return look;
}

/**
 * emery: the band's height in a screen's setting (daily_wire_look): the rows it draws; with Bold
 * values or Stack high and low, and the icons, the taller of the icon beside its high over its low,
 * which that setting draws, and the icon over its high|low, as tall as the icon over each high
 * over its low without the weekdays, which its fallbacks may take (THE LOOK). The height the band
 * is laid out at (layout.c) and the settings page counts (view-cycle.js dailySummaryH). A fitted
 * look's is the rows it draws (daily_look_h).
 */
static inline int daily_summary_h(DailyLook look) {
    if ((look & (DAILY_LOOK_BOLD | DAILY_LOOK_STACKED)) && (look & DAILY_LOOK_ICONS)) {
        const DailyLook flat = (DailyLook)(look & ~DAILY_LOOK_STACKED);
        return daily_max(daily_look_h(flat), daily_look_h(daily_look_tall(flat)));
    }
    return daily_look_h(look);
}

// emery: where a day's parts stand in the piece, rows down from its content's top (the
// piece's top, or the gap above it under the graph): each line's cap's first row, the icon
// box's first row; -1 for a part the look doesn't draw.
typedef struct {
    int16_t wd;
    int16_t icon;
    int16_t hi;   // the high|low, or the high over the low
    int16_t lo;   // stacked: the low under the high
} DailyRows;

/** emery: a look's rows (THE ROWS). */
static inline DailyRows daily_summary_rows(DailyLook look) {
    const int icon_px = daily_look_icon_px(look);
    DailyRows r = { -1, -1, -1, -1 };
    int y = DAILY_PAD;
    if (!(look & DAILY_LOOK_NO_WD)) { r.wd = (int16_t) y; y += daily_look_wd_h(look); }
    int num = y;
    if (daily_look_side(look)) {
        const int num_h = daily_look_num_h(look);
        const int row = daily_max(icon_px, num_h);
        r.icon = (int16_t)(y + daily_half(row - icon_px));
        num = y + daily_half(row - num_h);
    } else if (icon_px) {
        r.icon = (int16_t) y;
        num = y + icon_px + DAILY_GAP;
    }
    r.hi = (int16_t) num;
    if (look & DAILY_LOOK_STACKED) { r.lo = (int16_t)(num + status_cap_h(DAILY_FONT_H) + DAILY_GAP); }
    return r;
}

/**
 * emery: a day column's width on a piece `w` px wide: the days graph's day (pitch * 8) beside
 * a days graph of as many days (`graph_days`, 0 for none or an hourly graph), else w / days.
 */
static inline int daily_summary_col_w(int days, int w, int graph_days) {
    if (days <= 0) { return 0; }
    return graph_days == days ? forecast_days_day_w(forecast_days_pitch(days, w)) : w / days;
}

// emery: what a day's texts and icon measure (the layer measures them in the look's font), px.
typedef struct {
    int16_t wd;    // the weekday
    int16_t hi;    // the high, its minus with it
    int16_t bar;   // the '|' between the two
    int16_t lo;    // the low, its minus with it
    uint8_t icon;  // the icon's box at 17 px
    uint8_t icon_small;      // ...at 15 px
    uint8_t icon_smallest;   // ...and at 13 px
    uint8_t hi_minus;   // the high's minus, the first px of `hi`: 0 for none (THE DIGITS)
    uint8_t lo_minus;   // the low's
} DailyWidths;

/** emery: day `w`'s icon's width in the box `px` rows (THE ICONS): 17, 15 or 13; 0 for none. */
static inline int daily_icon_w_at(const DailyWidths *w, int px) {
    if (px <= 0) { return 0; }
    return px >= DAILY_ICON_PX ? w->icon
           : px >= DAILY_ICON_SMALL_PX ? w->icon_small : w->icon_smallest;
}

/**
 * emery: the width of the high|low row, the band's gap either side of its '|' (THE GAP), or of the
 * wider of the high and the low stacked.
 */
static inline int daily_numbers_w(const DailyWidths *w, DailyLook look) {
    return (look & DAILY_LOOK_STACKED) ? daily_max(w->hi, w->lo)
           : w->hi + w->bar + w->lo + 2 * daily_look_gap(look);
}

/**
 * emery: the px day `w` needs across in `look` with its icon in the box `px` rows: its numbers,
 * beside the icon at 3 days or BESIDE at 5 (the icon, its gap and the numbers). The weekday stands
 * on a row of its own.
 */
static inline int daily_need_at(const DailyWidths *w, DailyLook look, int px) {
    const int num = daily_numbers_w(w, look);
    return daily_look_side(look) ? daily_icon_w_at(w, px) + daily_look_icon_gap(look) + num : num;
}

/**
 * emery: the digit block of day `w`'s high over its low (THE DIGITS): the wider of the two
 * numbers' digits, each number's width without its minus.
 */
static inline int daily_block_w(const DailyWidths *w) {
    return daily_max(w->hi - w->hi_minus, w->lo - w->lo_minus);
}

/**
 * emery: where the digits of a number `w` px wide, its minus the first `minus` of them, stand on a
 * digit block `block` px wide (THE DIGITS), px from the block's left: centred on it, as a number
 * of as many digits stands.
 */
static inline int daily_digits_at(int w, int minus, int block) {
    return daily_half(block - (w - minus));
}

/**
 * emery: how far day `w`'s high's or low's minus hangs left of their digit block (THE DIGITS), the
 * more of the two; 0 where neither does.
 */
static inline int daily_hang(const DailyWidths *w) {
    const int block = daily_block_w(w);
    return daily_max(0, daily_max(w->hi_minus - daily_digits_at(w->hi, w->hi_minus, block),
                                  w->lo_minus - daily_digits_at(w->lo, w->lo_minus, block)));
}

/**
 * emery: the px day `w` needs across in `look` with its icon in the box `px` rows and its digits
 * aligned (THE DIGITS): beside the icon, a high over its low takes its digit block and the minus
 * hanging left of it; anywhere else what daily_need_at counts (in the column a minus with no room
 * shifts its number, which takes nothing more across).
 */
static inline int daily_aligned_need_at(const DailyWidths *w, DailyLook look, int px) {
    if (!(look & DAILY_LOOK_STACKED) || !daily_look_side(look)) { return daily_need_at(w, look, px); }
    return daily_icon_w_at(w, px) + daily_look_icon_gap(look) + daily_block_w(w) + daily_hang(w);
}

/**
 * emery: whether day `w`'s digits align in `look` with its icon in the box `px` rows, in a column
 * `col_w` px wide (THE DIGITS): the day fits its column with them aligned.
 */
static inline bool daily_aligns_at(const DailyWidths *w, DailyLook look, int px, int col_w) {
    return daily_aligned_need_at(w, look, px) <= col_w - DAILY_FIT_PAD;
}

/**
 * emery: the box day `w`'s icon takes in `look`, in a column `col_w` px wide (THE ICONS): over
 * the numbers, the look's (17, 15 with SMALL); beside them the largest from the look's down, 15
 * then 13, that day alone, the day fits its column in with its digits aligned (THE DIGITS); where
 * none does, the largest it fits in at all; 13 where none fits. 0 without icons.
 */
static inline int daily_day_icon_px(const DailyWidths *w, DailyLook look, int col_w) {
    const int top = daily_look_icon_px(look);
    if (!daily_look_side(look)) { return top; }
    int px = top;
    while (px > DAILY_ICON_SMALLEST_PX && !daily_aligns_at(w, look, px, col_w)) { px -= DAILY_ICON_STEP; }
    if (daily_aligns_at(w, look, px, col_w)) { return px; }
    px = top;
    while (px > DAILY_ICON_SMALLEST_PX && daily_need_at(w, look, px) > col_w - DAILY_FIT_PAD) {
        px -= DAILY_ICON_STEP;
    }
    return px;
}

/**
 * emery: the px day `w` needs across in `look` in a column `col_w` px wide, its icon in the box it
 * takes there (daily_day_icon_px).
 */
static inline int daily_summary_need(const DailyWidths *w, DailyLook look, int col_w) {
    return daily_need_at(w, look, daily_day_icon_px(w, look, col_w));
}

/**
 * emery: whether every one of the `n` days fits a column `col_w` px wide in look, each with its
 * icon in the box it takes (THE ICONS).
 */
static inline bool daily_summary_fits(const DailyWidths *w, int n, DailyLook look, int col_w) {
    for (int i = 0; i < n; ++i) {
        if (daily_summary_need(&w[i], look, col_w) > col_w - DAILY_FIT_PAD) { return false; }
    }
    return true;
}

/**
 * emery: `look` with the band's gap (THE GAP): the most of DAILY_GAP_MAX px down to 1 that keeps
 * every one of the `n` days in it with its icon in the box it takes without a gap, its digits
 * aligned where they align without one (THE DIGITS), else none (a gap never costs a day its icon's
 * box or its digits' alignment); a look that draws no gap keeps none. A gap in `look` is picked
 * again.
 */
static inline DailyLook daily_summary_with_gap(DailyLook look, const DailyWidths *w, int n,
                                               int col_w) {
    look &= (DailyLook) ~DAILY_LOOK_GAP;
    if (!daily_look_gapped(look)) { return look; }
    for (int g = DAILY_GAP_MAX; g > 0; --g) {
        const DailyLook gapped = (DailyLook)(look | (g << DAILY_LOOK_GAP_SHIFT));
        bool keeps = true;
        for (int i = 0; i < n && keeps; ++i) {
            const int px = daily_day_icon_px(&w[i], look, col_w);
            keeps = daily_aligns_at(&w[i], look, px, col_w) ? daily_aligns_at(&w[i], gapped, px, col_w)
                    : daily_need_at(&w[i], gapped, px) <= col_w - DAILY_FIT_PAD;
        }
        if (keeps) { return gapped; }
    }
    return look;
}

/**
 * emery: the look a screen's setting draws while its days fit (THE LOOK): its own without the
 * Bold; with Bold values or Stack high and low, and the icons, the icon beside its high over its
 * low, every day, at 3 days and at 5 (docs/adr/0015: as tall every day, nothing jumps; the owner,
 * 12 Dec, for 5 days bold, and 19 Dec, of the icon going over the high with Bold values off).
 */
static inline DailyLook daily_look_first(DailyLook look) {
    const DailyLook base = (DailyLook)(look & ~DAILY_LOOK_BOLD);
    if ((look & (DAILY_LOOK_BOLD | DAILY_LOOK_STACKED)) && (look & DAILY_LOOK_ICONS)) {
        return daily_look_tall(base);
    }
    return base;
}

/**
 * emery: the look the `n` days fit in, never taller than `look` (the height the band is laid out
 * at and the settings page's fit check counts: daily_wire_look), with its gap (THE GAP, picked
 * after the look and each day's icon box: a gap never costs an icon, its box, a weekday or a
 * day's digits their alignment). The look the setting draws (daily_look_first) while every day
 * fits its column, a day's icon a box or two smaller where it must (THE ICONS, THE DIGITS); else
 * the first of these that fits and is no taller, in this order: the icon beside its high over its
 * low (the weekdays, the icons and the numbers' weight kept; with Bold values the setting counts
 * the room); without the icons; without the icons, each high over its low; every day's high over
 * its low in the weekday's row, the weekdays dropped (the columns stay in the days' order). So the
 * icons go before the weekdays (the owner, 12 Dec: "leave out all icons before the weekdays"): the
 * weekdays go only where the days don't fit without the icons either, or the band has no room for
 * them over a day's high over its low (Weather icons off). With the screen's Weekdays off there
 * are none to keep, and each high over its low keeps its icon before the icons go. When none fits,
 * the last of them no taller, without a gap. SMALL and a gap in `look` are the fit's own: dropped
 * first; its STACKED (Stack high and low) stays in every look it tries, so a screen that stacks its
 * numbers draws them stacked whatever the days measure. With Bold values and the icons its STACKED
 * has no say (daily_look_own) and the fit takes only the looks with each high over its low, in the
 * same order. The fitted look keeps no Bold (daily_summary_bold reads it first).
 */
static inline DailyLook daily_summary_fit(DailyLook look, const DailyWidths *w, int n, int col_w) {
    look &= (DailyLook) ~(DAILY_LOOK_SMALL | DAILY_LOOK_GAP);
    const int h = daily_summary_h(look);
    // With Bold values and the icons every look keeps each high over its low (the owner, 12 Dec).
    const bool stacks = (look & DAILY_LOOK_BOLD) && (look & DAILY_LOOK_ICONS);
    look = daily_look_own(look);
    const DailyLook base = (DailyLook)(look & ~DAILY_LOOK_BOLD);
    const DailyLook bare = (DailyLook)(base & ~DAILY_LOOK_ICONS);
    // The icons go before the weekdays (the owner, 12 Dec): while the screen shows its weekdays,
    // every look without the icons that keeps them comes before the one that drops them.
    const bool wd = !(base & DAILY_LOOK_NO_WD);
    const DailyLook bare_stacked = (DailyLook)(bare | DAILY_LOOK_STACKED);
    const DailyLook no_wd = (DailyLook)(base | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED);
    const DailyLook tries[5] = {
        daily_look_first(look),
        daily_look_tall(base),
        bare,
        wd ? bare_stacked : no_wd,
        wd ? no_wd : bare_stacked,
    };
    DailyLook last = tries[0];
    for (int i = 0; i < 5; ++i) {
        // The icon beside its high over its low needs the icons, and is the first look already
        // with Bold values.
        if ((i == 1 && (!(base & DAILY_LOOK_ICONS) || tries[1] == tries[0]))
                || daily_look_h(tries[i]) > h || (stacks && !(tries[i] & DAILY_LOOK_STACKED))) {
            continue;
        }
        if (daily_summary_fits(w, n, tries[i], col_w)) {
            return daily_summary_with_gap(tries[i], w, n, col_w);
        }
        last = tries[i];
    }
    return last;
}

// emery: where a day's parts stand across, from the piece's left edge (each line's left), and the
// box its icon takes (THE ICONS).
typedef struct {
    int16_t wd;
    int16_t icon;
    int16_t icon_px;   // daily_day_icon_px: 17, 15 or 13 rows, 0 without icons
    int16_t hi;
    int16_t bar;   // -1 stacked: no '|'
    int16_t lo;
} DailyX;

/**
 * emery: the left of a number `w` px wide, its minus the first `minus` of them, in a column
 * [col_x, col_x + col_w) with nothing beside it (THE DIGITS): its digits centred in the column and
 * its minus hanging left of them; where the minus would come within DAILY_FIT_PAD of the column's
 * left edge, the number shifted right just enough, never past where it stood centred whole.
 */
static inline int daily_column_number_x(int w, int minus, int col_x, int col_w) {
    const int whole = col_x + daily_half(col_w - w);
    const int aligned = col_x + daily_half(col_w - (w - minus)) - minus;
    return daily_max(aligned, daily_min(col_x + DAILY_FIT_PAD, whole));
}

/**
 * emery: a day's parts across in its column [col_x, col_x + col_w) (THE ROWS): each centred in
 * the column, or with the icon beside the numbers (3 days with the icons, BESIDE at 5) the icon
 * and the numbers centred in the column as one, the weekday over them centred in the column; the
 * band's gap either side of the '|'. A high over its low by their digits (THE DIGITS): beside the
 * icon on their digit block, the numbers as wide as the block and the minus hanging past it where
 * the column has the room (else what room it has, a number shifted right where it must), in the
 * column each by its own (daily_column_number_x). The icon as wide as its drawing in the box it
 * takes (THE ICONS).
 */
static inline DailyX daily_summary_x(const DailyWidths *w, DailyLook look, int col_x, int col_w) {
    const int px = daily_day_icon_px(w, look, col_w);
    const int iw = daily_icon_w_at(w, px);
    const bool stacked = (look & DAILY_LOOK_STACKED) != 0;
    const bool side = daily_look_side(look);
    const int num = daily_numbers_w(w, look);
    const int gap = daily_look_gap(look);
    DailyX x;
    x.icon_px = (int16_t) px;
    int tx = col_x, tw = col_w;
    if (side) {
        const int icon_gap = daily_look_icon_gap(look);
        tw = stacked ? daily_max(num, daily_min(daily_block_w(w) + daily_hang(w),
                                                col_w - DAILY_FIT_PAD - iw - icon_gap))
             : num;
        const int left = col_x + daily_half(col_w - iw - icon_gap - tw);
        x.icon = (int16_t) left;
        tx = left + iw + icon_gap;
    } else {
        x.icon = (int16_t)(col_x + daily_half(col_w - iw));
    }
    x.wd = (int16_t)(col_x + daily_half(col_w - w->wd));
    if (stacked && side) {
        // The digit block at the right of the numbers' room, a minus hanging left of it into the
        // rest, a number shifted right where the room is short of it.
        const int block = daily_block_w(w);
        const int bx = tx + tw - block;
        x.hi = (int16_t) daily_max(tx, bx + daily_digits_at(w->hi, w->hi_minus, block) - w->hi_minus);
        x.bar = -1;
        x.lo = (int16_t) daily_max(tx, bx + daily_digits_at(w->lo, w->lo_minus, block) - w->lo_minus);
    } else if (stacked) {
        x.hi = (int16_t) daily_column_number_x(w->hi, w->hi_minus, col_x, col_w);
        x.bar = -1;
        x.lo = (int16_t) daily_column_number_x(w->lo, w->lo_minus, col_x, col_w);
    } else {
        x.hi = (int16_t)(tx + daily_half(tw - num));
        x.bar = (int16_t)(x.hi + w->hi + gap);
        x.lo = (int16_t)(x.bar + w->bar + gap);
    }
    return x;
}

/**
 * emery: the days of `n` from `start` (each day's local midnight start + i days) that lie
 * before `today`'s local midnight: those whose noon is before it. They drop out.
 */
static inline int daily_summary_past(uint32_t start, int n, uint32_t today) {
    int k = 0;
    while (k < n && start + (uint32_t) k * DAILY_SUMMARY_DAY_S + DAILY_SUMMARY_NOON_S < today) {
        ++k;
    }
    return k;
}

/**
 * emery: the column day i of a summary from `start` stands in, the first column's day starting
 * at `origin` (a local midnight): its noon's whole days past origin, -1 before it.
 */
static inline int daily_summary_column(uint32_t start, int i, uint32_t origin) {
    const int32_t d = (int32_t)(start + (uint32_t) i * DAILY_SUMMARY_DAY_S + DAILY_SUMMARY_NOON_S
                                - origin);
    return d < 0 ? -1 : (int)(d / DAILY_SUMMARY_DAY_S);
}

/** emery: screen i's place in CLAY_DAILY_SUMMARY (THE SETTING): 0 none, else 1 + the bands above. */
static inline uint8_t daily_wire_place(uint32_t wire, int i) {
    return (uint8_t)((wire >> (DAILY_WIRE_BITS * i)) & DAILY_WIRE_PLACE);
}

/**
 * emery: the look screen i's setting sets (DAILY_LOOK_SET), the height the settings page's fit
 * check counts (view-cycle.js dailyLookOf): its days, 3 or 5, its Weather icons, its Weekdays, its
 * Bold values and its Stack high and low (STACKED). daily_summary_fit never draws it taller.
 */
static inline DailyLook daily_wire_look(uint32_t wire, int i) {
    const bool three = ((wire >> (DAILY_WIRE_BITS * i)) & DAILY_WIRE_3DAYS) != 0;
    const bool icons = (wire & ((uint32_t) DAILY_WIRE_ICONS_OFF << i)) == 0;
    const bool wd = (wire & ((uint32_t) DAILY_WIRE_WD_OFF << i)) == 0;
    const bool bold = (wire & ((uint32_t) DAILY_WIRE_BOLD << i)) != 0;
    const bool stacked = (wire & ((uint32_t) DAILY_WIRE_STACKED << i)) != 0;
    return (DailyLook)((three ? 3 : 5) | (icons ? DAILY_LOOK_ICONS : 0)
                       | (wd ? 0 : DAILY_LOOK_NO_WD) | (bold ? DAILY_LOOK_BOLD : 0)
                       | (stacked ? DAILY_LOOK_STACKED : 0));
}

/**
 * emery: whether a screen's look (daily_wire_look) prints its weekdays, highs and lows bold: its
 * Bold values, at 3 days and at 5 (docs/adr/0015). Read before the fit, which keeps no Bold.
 */
static inline bool daily_summary_bold(DailyLook look) {
    return (look & DAILY_LOOK_BOLD) != 0;
}

/**
 * emery: whether the forecast graph right over or right under the band (`join`), beside it in its
 * days (`graph_days` the graph's), drops its weekdays and keeps its ticks: while the fitted `look`
 * draws the band's weekdays, which name its columns (the weekdays never show twice), and while the
 * screen's own look `set` (daily_wire_look, before the fit) has its Weekdays off (the owner, 11 Dec:
 * "When weekdays are disabled and it's sitting above/below the graph, then the weekdays of the graph
 * should not be shown"). Where the fit dropped the band's weekdays, the screen's Weekdays on, the
 * graph keeps its own: the days stay named. The fit keeps the screen's NO_WD, so only `set` tells
 * the two apart.
 */
static inline bool daily_summary_ticks_only(DailyLook set, DailyLook look, uint8_t join,
                                            int graph_days) {
    return join != DAILY_JOIN_NONE && graph_days == daily_look_days(look)
           && (!(look & DAILY_LOOK_NO_WD) || (set & DAILY_LOOK_NO_WD));
}

/**
 * emery: the look with the 15 px icons where the 17 px ones leave the screen's forecast graph,
 * `graph_h` rows tall (its ticks alone under its zero row: `ticks_only`), under DAILY_PLOT_MIN
 * lines; else `look` as it is.
 */
static inline DailyLook daily_summary_plot_look(DailyLook look, int graph_h, bool ticks_only) {
    const int foot = ticks_only ? DAILY_GRAPH_TICKS : DAILY_GRAPH_FOOT;
    if ((look & DAILY_LOOK_ICONS) && !(look & DAILY_LOOK_SMALL) && graph_h - foot < DAILY_PLOT_MIN) {
        return (DailyLook)(look | DAILY_LOOK_SMALL);
    }
    return look;
}

// emery: the stored summary (daily_summary.c), NULL while there is none.
const uint8_t *daily_summary_get(void);
// emery: keep a valid summary of `len` bytes (0: none). Returns whether it changed; only then
// does it write persist.
bool daily_summary_set(const uint8_t *data, int len);
#endif  // PBL_PLATFORM_EMERY
