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
// for 5. Bit 12: Weather icons.
//
// THE LOOK. A screen's days and Weather icons (daily_wire_look), every high over its low at 5
// days with Bold values (daily_summary_counted_look: the height the settings page counts), with the
// watch's own bits over them: the 15 px icons, every day's high over its low, and no weekdays
// (right under a days graph that names them, or where a day's high|low doesn't fit its column).
// The watch never draws the band taller than the counted look (daily_summary_fit).
//
// THE ROWS. A 2 px pad, then each line's Gothic 24 cap (14 rows) and the icon (17 px, or 15),
// 3 px between them, and the 2 px pad again. 5 days: the weekday, the icon under it, the
// high|low under that, each centred in its column. 3 days with the icons: the icon, and 4 px
// right of it the weekday over the high|low, the two centred in the column as one block and
// on each other's middle row. Weather icons off: the weekday over the high|low. 5 days are 55 px
// with the icons and 35 px without, 72 px with every high over its low; 3 days 35 px; right
// under a days graph of as many days, without weekdays, 5 days are 38 px; without weekdays and
// each high over its low in the weekday's row, as tall as with them: 55 px, 3 days 35 px.
//
// WHERE IT STANDS. Right over a forecast graph (the body's, or a top graph's) it joins the graph
// flush; right under one, DAILY_GRAPH_GAP rows under it, the band's own first rows (layout.h
// layout_daily_join). Anywhere else it stands alone, seated and spaced as a calendar is.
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

// emery: CLAY_DAILY_SUMMARY (THE SETTING): a screen's 4 bits, its place in them, its 3 days, and
// Weather icons for every screen.
#define DAILY_WIRE_BITS     4
#define DAILY_WIRE_PLACE    0x07
#define DAILY_WIRE_3DAYS    0x08
#define DAILY_WIRE_ICONS    0x1000
#define DAILY_WIRE_MASK     0x1FFF

// emery: how the band meets a forecast graph beside it (layout.h layout_daily_join): right over
// it, right under it, or neither.
typedef enum { DAILY_JOIN_NONE = 0, DAILY_JOIN_OVER = 1, DAILY_JOIN_UNDER = 2 } DailyJoin;

#define DAILY_LOOK_DAYS     0x07   // the days: 3, else 5
#define DAILY_LOOK_ICONS    0x08   // Weather icons
#define DAILY_LOOK_SET      0x0F   // what the setting sets (daily_wire_look)
#define DAILY_LOOK_SMALL    0x10   // the 15 px icons
#define DAILY_LOOK_STACKED  0x20   // every day's high over its low
#define DAILY_LOOK_NO_WD    0x40   // no weekdays

#define DAILY_FONT_H        24     // Gothic 24, bold with Bold values
#define DAILY_PAD           2
#define DAILY_GAP           3      // between two rows
#define DAILY_ICON_GAP      4      // side by side: between the icon and the text
#define DAILY_ICON_PX       17
#define DAILY_ICON_SMALL_PX 15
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
static inline int daily_look_days(uint8_t look) {
    return (look & DAILY_LOOK_DAYS) == 3 ? 3 : 5;
}

/** emery: whether a look draws its icons beside the text: 3 days with the icons. */
static inline bool daily_look_side(uint8_t look) {
    return daily_look_days(look) == 3 && (look & DAILY_LOOK_ICONS);
}

/** emery: the rows a look's icon box takes: 17, 15 with the small icons, 0 without icons. */
static inline int daily_look_icon_px(uint8_t look) {
    if (!(look & DAILY_LOOK_ICONS)) { return 0; }
    return (look & DAILY_LOOK_SMALL) ? DAILY_ICON_SMALL_PX : DAILY_ICON_PX;
}

/** emery: a's larger. */
static inline int daily_max(int a, int b) { return a > b ? a : b; }

/** emery: v / 2 rounded half up, the way the canvas rounds Math.round(v / 2), for any sign. */
static inline int daily_half(int v) { return v >= 0 ? (v + 1) / 2 : -((-v) / 2); }

/** emery: the text lines of a look: the weekday, the high|low, and the low under it stacked. */
static inline int daily_look_lines(uint8_t look) {
    return ((look & DAILY_LOOK_NO_WD) ? 0 : 1) + ((look & DAILY_LOOK_STACKED) ? 2 : 1);
}

/** emery: the rows the text block takes: each line's cap, DAILY_GAP between two. */
static inline int daily_look_text_h(uint8_t look) {
    const int lines = daily_look_lines(look);
    return lines * status_cap_h(DAILY_FONT_H) + (lines - 1) * DAILY_GAP;
}

/** emery: the piece's height: its pads, and its text and icon one under the other or beside. */
static inline int daily_summary_h(uint8_t look) {
    const int text_h = daily_look_text_h(look);
    const int icon_px = daily_look_icon_px(look);
    const int content = daily_look_side(look) ? daily_max(icon_px, text_h)
                        : text_h + (icon_px ? icon_px + DAILY_GAP : 0);
    return 2 * DAILY_PAD + content;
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
static inline DailyRows daily_summary_rows(uint8_t look) {
    const int cap = status_cap_h(DAILY_FONT_H);
    const bool wd = !(look & DAILY_LOOK_NO_WD);
    const int icon_px = daily_look_icon_px(look);
    DailyRows r = { -1, -1, -1, -1 };
    int text = DAILY_PAD;
    if (daily_look_side(look)) {
        const int text_h = daily_look_text_h(look);
        const int block = daily_max(icon_px, text_h);
        text = DAILY_PAD + daily_half(block - text_h);
        r.icon = (int16_t)(DAILY_PAD + daily_half(block - icon_px));
        if (wd) { r.wd = (int16_t) text; text += cap + DAILY_GAP; }
    } else {
        if (wd) { r.wd = (int16_t) text; text += cap + DAILY_GAP; }
        if (icon_px) { r.icon = (int16_t) text; text += icon_px + DAILY_GAP; }
    }
    r.hi = (int16_t) text;
    if (look & DAILY_LOOK_STACKED) { r.lo = (int16_t)(text + cap + DAILY_GAP); }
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
    int16_t hi;    // the high
    int16_t bar;   // the '|' between the two
    int16_t lo;    // the low
    uint8_t icon;  // the icon's box at 17 px
    uint8_t icon_small;   // ...and at 15 px
} DailyWidths;

/** emery: the icon's width a look draws for day `w`: 0 without icons. */
static inline int daily_icon_w(const DailyWidths *w, uint8_t look) {
    if (!(look & DAILY_LOOK_ICONS)) { return 0; }
    return (look & DAILY_LOOK_SMALL) ? w->icon_small : w->icon;
}

/** emery: the width of the high|low row, or of the wider of the high and the low stacked. */
static inline int daily_numbers_w(const DailyWidths *w, uint8_t look) {
    return (look & DAILY_LOOK_STACKED) ? daily_max(w->hi, w->lo) : w->hi + w->bar + w->lo;
}

/**
 * emery: the px day `w` needs across: its numbers, or beside its icon (the icon, DAILY_ICON_GAP
 * and the wider of its weekday and numbers).
 */
static inline int daily_summary_need(const DailyWidths *w, uint8_t look) {
    const int num = daily_numbers_w(w, look);
    if (!daily_look_side(look)) { return num; }
    const int wd = (look & DAILY_LOOK_NO_WD) ? 0 : w->wd;
    return daily_icon_w(w, look) + DAILY_ICON_GAP + daily_max(wd, num);
}

/** emery: whether every one of the `n` days fits a column `col_w` px wide in look. */
static inline bool daily_summary_fits(const DailyWidths *w, int n, uint8_t look, int col_w) {
    for (int i = 0; i < n; ++i) {
        if (daily_summary_need(&w[i], look) > col_w - DAILY_FIT_PAD) { return false; }
    }
    return true;
}

/**
 * emery: the look the `n` days fit in, never taller than `look` (the height the band is laid out
 * at and the settings page's fit check counts: daily_summary_counted_look): `look` while every
 * day fits its column; else the first of these that fits and is no taller: the 15 px icons
 * (beside the text, at 3 days); every day's high over its low in the weekday's row, the weekdays
 * dropped (the columns stay in the days' order); without the icons; without them, each high over
 * its low. When none fits, the last of them no taller. SMALL in `look` is the fit's own: dropped
 * first.
 */
static inline uint8_t daily_summary_fit(uint8_t look, const DailyWidths *w, int n, int col_w) {
    look &= (uint8_t) ~DAILY_LOOK_SMALL;
    const int h = daily_summary_h(look);
    const uint8_t bare = (uint8_t)(look & ~DAILY_LOOK_ICONS);
    const uint8_t tries[5] = {
        look,
        (uint8_t)(look | DAILY_LOOK_SMALL),
        (uint8_t)(look | DAILY_LOOK_NO_WD | DAILY_LOOK_STACKED),
        bare,
        (uint8_t)(bare | DAILY_LOOK_STACKED),
    };
    uint8_t last = look;
    for (int i = 0; i < 5; ++i) {
        if ((i == 1 && !daily_look_side(look)) || daily_summary_h(tries[i]) > h) { continue; }
        if (daily_summary_fits(w, n, tries[i], col_w)) { return tries[i]; }
        last = tries[i];
    }
    return last;
}

// emery: where a day's parts stand across, from the piece's left edge (each line's left).
typedef struct {
    int16_t wd;
    int16_t icon;
    int16_t hi;
    int16_t bar;   // -1 stacked: no '|'
    int16_t lo;
} DailyX;

/**
 * emery: a day's parts across in its column [col_x, col_x + col_w) (THE ROWS): each centred in
 * the column, or beside the icon centred in the text block, the icon and the block centred in
 * the column as one.
 */
static inline DailyX daily_summary_x(const DailyWidths *w, uint8_t look, int col_x, int col_w) {
    const int iw = daily_icon_w(w, look);
    const bool stacked = (look & DAILY_LOOK_STACKED) != 0;
    const int num = daily_numbers_w(w, look);
    DailyX x;
    int tx = col_x, tw = col_w;
    if (daily_look_side(look)) {
        tw = daily_max((look & DAILY_LOOK_NO_WD) ? 0 : w->wd, num);
        const int left = col_x + daily_half(col_w - iw - DAILY_ICON_GAP - tw);
        x.icon = (int16_t) left;
        tx = left + iw + DAILY_ICON_GAP;
    } else {
        x.icon = (int16_t)(col_x + daily_half(col_w - iw));
    }
    x.wd = (int16_t)(tx + daily_half(tw - w->wd));
    if (stacked) {
        x.hi = (int16_t)(tx + daily_half(tw - w->hi));
        x.bar = -1;
        x.lo = (int16_t)(tx + daily_half(tw - w->lo));
    } else {
        x.hi = (int16_t)(tx + daily_half(tw - num));
        x.bar = (int16_t)(x.hi + w->hi);
        x.lo = (int16_t)(x.bar + w->bar);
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
static inline uint8_t daily_wire_place(uint16_t wire, int i) {
    return (uint8_t)((wire >> (DAILY_WIRE_BITS * i)) & DAILY_WIRE_PLACE);
}

/** emery: the look screen i's setting sets (DAILY_LOOK_SET): its days, 3 or 5, and the icons. */
static inline uint8_t daily_wire_look(uint16_t wire, int i) {
    const bool three = ((wire >> (DAILY_WIRE_BITS * i)) & DAILY_WIRE_3DAYS) != 0;
    return (uint8_t)((three ? 3 : 5) | ((wire & DAILY_WIRE_ICONS) ? DAILY_LOOK_ICONS : 0));
}

/**
 * emery: the look a screen's setting (`set`, daily_wire_look) draws at most, the height the
 * settings page's fit check counts (view-cycle.js dailyLookOf): its days and icons, and with Bold
 * values (`bold`) at 5 days every high over its low, since a pair of two-digit numbers in Gothic
 * 24 Bold (44 px) doesn't fit a 5-day column. daily_summary_fit never draws it taller.
 */
static inline uint8_t daily_summary_counted_look(uint8_t set, bool bold) {
    uint8_t look = (uint8_t)(set & DAILY_LOOK_SET);
    if (bold && daily_look_days(look) == 5) { look |= DAILY_LOOK_STACKED; }
    return look;
}

/**
 * emery: the look the band starts from, before the fit: the counted one (`set`,
 * daily_summary_counted_look), and no weekdays right under a days graph of as many days (`join`
 * DAILY_JOIN_UNDER beside `graph_days` days, 0 for an hourly graph or none), whose weekdays name
 * its columns.
 */
static inline uint8_t daily_summary_base_look(uint8_t set, uint8_t join, int graph_days) {
    uint8_t look = (uint8_t)(set & (DAILY_LOOK_SET | DAILY_LOOK_STACKED));
    if (join == DAILY_JOIN_UNDER && graph_days == daily_look_days(look)) { look |= DAILY_LOOK_NO_WD; }
    return look;
}

/**
 * emery: whether the forecast graph right under the band, beside it in its days (`join`
 * DAILY_JOIN_OVER, `graph_days` the graph's), drops its weekdays and keeps its ticks: the band's
 * weekdays name its columns.
 */
static inline bool daily_summary_ticks_only(uint8_t look, uint8_t join, int graph_days) {
    return join == DAILY_JOIN_OVER && graph_days == daily_look_days(look);
}

/**
 * emery: the look with the 15 px icons where the 17 px ones leave the screen's forecast graph,
 * `graph_h` rows tall (its ticks alone under its zero row: `ticks_only`), under DAILY_PLOT_MIN
 * lines; else `look` as it is.
 */
static inline uint8_t daily_summary_plot_look(uint8_t look, int graph_h, bool ticks_only) {
    const int foot = ticks_only ? DAILY_GRAPH_TICKS : DAILY_GRAPH_FOOT;
    if ((look & DAILY_LOOK_ICONS) && !(look & DAILY_LOOK_SMALL) && graph_h - foot < DAILY_PLOT_MIN) {
        return (uint8_t)(look | DAILY_LOOK_SMALL);
    }
    return look;
}

// emery: the stored summary (daily_summary.c), NULL while there is none.
const uint8_t *daily_summary_get(void);
// emery: keep a valid summary of `len` bytes (0: none). Returns whether it changed; only then
// does it write persist.
bool daily_summary_set(const uint8_t *data, int len);
#endif  // PBL_PLATFORM_EMERY
