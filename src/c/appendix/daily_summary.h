#pragma once
// Daily summary (emery only; docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md): each day's
// weekday, weather icon and high|low, a piece of the screen as the calendar is. Its rules are
// pure and SDK-free here, so the host suite pins every one (test/c/daily_summary_test.c):
// layout.c sizes the piece over the clock with daily_summary_h, the phone's fit check with its
// mirror (view-cycle.js dailySummaryH, held to it by scripts/check-fit-lockstep.js);
// daily_summary.c keeps the data and layers/daily_summary_layer.c draws it.
//
// THE DATA. DAILY_SUMMARY_UINT8 as sent, in a weather category of its own:
//   [0]     n, the days, 1..5
//   [1..4]  the first day's local midnight, uint32 LE epoch seconds
//   [5..]   3 bytes a day: the condition (status_line.h STATUS_ICON_COND_SUN..COND_WIND minus
//           STATUS_ICON_COND_SUN, 0..13), the high and the low, int8 in the display unit
// An empty tuple clears it; a malformed one is refused whole (app_message.c).
//
// THE LOOK. CLAY_DAILY_SUMMARY as sent (bits 0-2 the days, 3 or 5; bit 3 Weather icons), with
// the watch's own bits over it, never on the wire: the 15 px icons, every day's high over its
// low, and no weekdays (right under a days graph that names them).
//
// THE ROWS. A 2 px pad, then each line's Gothic 18 cap (11 rows) and the icon (17 px, or 15),
// 3 px between them, and the 2 px pad again. 5 days: the weekday, the icon under it, the
// high|low under that, each centred in its column. 3 days with the icons: the icon, and 4 px
// right of it the weekday over the high|low, the two centred in the column as one block and
// on each other's middle row. Weather icons off: the weekday over the high|low. Over the clock
// 5 days are 49 px with the icons and 29 px without; under a days graph of as many days,
// without weekdays, 35 px.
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

// emery: where a screen shows it, the view's ext bits 13-14 (view-cycle.js packExt). Over or
// under anything but a forecast graph, and over the clock with a top area, reads as none
// (layout.c spec_normalise_ext).
typedef enum {
    DAILY_PLACE_NONE = 0, DAILY_PLACE_CLOCK = 1, DAILY_PLACE_OVER = 2, DAILY_PLACE_UNDER = 3
} DailyPlace;
#define DAILY_PLACE_SHIFT 13

#define DAILY_LOOK_DAYS     0x07   // the days: 3, else 5
#define DAILY_LOOK_ICONS    0x08   // Weather icons
#define DAILY_LOOK_WIRE     0x0F   // what CLAY_DAILY_SUMMARY carries
#define DAILY_LOOK_SMALL    0x10   // the 15 px icons
#define DAILY_LOOK_STACKED  0x20   // every day's high over its low
#define DAILY_LOOK_NO_WD    0x40   // no weekdays

#define DAILY_FONT_H        18     // Gothic 18, bold with Bold values
#define DAILY_PAD           2
#define DAILY_GAP           3      // between two rows
#define DAILY_ICON_GAP      4      // side by side: between the icon and the text
#define DAILY_ICON_PX       17
#define DAILY_ICON_SMALL_PX 15
#define DAILY_FIT_PAD       2      // a day fits while it leaves its column 2 px
// emery: right under the graph, the graph's bottom pad between the two.
#define DAILY_GRAPH_GAP     4
// emery: the graph's rows under its zero row: its axis and the weekdays or hours under it
// (forecast_layer.c, BOTTOM_VIEW_AXIS_H + BOTTOM_VIEW_BOTTOM_PAD), or its ticks alone.
#define DAILY_GRAPH_FOOT    20
#define DAILY_GRAPH_TICKS   7
// emery: the graph's lines the 17 px icons leave at least; under it the icons are 15 px.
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
 * emery: the look the `n` days fit in: as set while every day fits its column; else first the
 * 15 px icons (they gain width only beside the text, at 3 days), then every day's high over its
 * low. The watch's bits are the fit's own: SMALL and STACKED in `look` are dropped first.
 */
static inline uint8_t daily_summary_fit(uint8_t look, const DailyWidths *w, int n, int col_w) {
    look &= (uint8_t) ~(DAILY_LOOK_SMALL | DAILY_LOOK_STACKED);
    if (daily_summary_fits(w, n, look, col_w)) { return look; }
    if (daily_look_side(look)) {
        look |= DAILY_LOOK_SMALL;
        if (daily_summary_fits(w, n, look, col_w)) { return look; }
    }
    return (uint8_t)(look | DAILY_LOOK_STACKED);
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

/**
 * emery: the look a place starts from, before the fit: CLAY_DAILY_SUMMARY's bits, and no
 * weekdays right under a days graph whose columns it takes (`joined`): its weekdays name them.
 */
static inline uint8_t daily_summary_base_look(uint8_t wire, uint8_t place, bool joined) {
    uint8_t look = (uint8_t)(wire & DAILY_LOOK_WIRE);
    if (place == DAILY_PLACE_UNDER && joined) { look |= DAILY_LOOK_NO_WD; }
    return look;
}

// emery: Daily summary over or under the graph splits the band that holds the forecast
// graph, rows down from its top.
typedef struct {
    int16_t sum_y, sum_h;       // the piece's frame
    int16_t lead;               // rows of it before its content: the graph's pad, under it
    int16_t graph_y, graph_h;   // the forecast graph's frame
    uint8_t look;               // the fitted look, with the 15 px icons where the graph needs them
    bool ticks_only;            // the graph drops its weekdays and keeps its ticks
} DailySplit;

/**
 * emery: a band `band_h` rows tall split for the piece in `look` (fitted) over or under the
 * graph. Right over a days graph whose columns it takes (`joined`) the graph keeps only its
 * ticks under its zero row; under the graph, the graph's 4 px bottom pad stands between the two
 * and is the piece's. With the 17 px icons the graph's lines would be under DAILY_PLOT_MIN
 * rows: the 15 px icons.
 */
static inline DailySplit daily_summary_split(uint8_t place, uint8_t look, int band_h, bool joined) {
    DailySplit s;
    s.ticks_only = place == DAILY_PLACE_OVER && joined;
    const int gap = place == DAILY_PLACE_UNDER ? DAILY_GRAPH_GAP : 0;
    const int foot = s.ticks_only ? DAILY_GRAPH_TICKS : DAILY_GRAPH_FOOT;
    int h = daily_summary_h(look);
    if ((look & DAILY_LOOK_ICONS) && !(look & DAILY_LOOK_SMALL)
            && band_h - h - gap - foot < DAILY_PLOT_MIN) {
        look |= DAILY_LOOK_SMALL;
        h = daily_summary_h(look);
    }
    int graph_h = band_h - h - gap;
    if (graph_h < 0) { graph_h = 0; }
    s.look = look;
    s.lead = (int16_t) gap;
    s.graph_h = (int16_t) graph_h;
    if (place == DAILY_PLACE_UNDER) {
        s.graph_y = 0;
        s.sum_y = (int16_t) graph_h;
    } else {
        s.sum_y = 0;
        s.graph_y = (int16_t)(band_h - graph_h);
    }
    s.sum_h = (int16_t)(band_h - graph_h);
    return s;
}

// emery: the stored summary (daily_summary.c), NULL while there is none.
const uint8_t *daily_summary_get(void);
// emery: keep a valid summary of `len` bytes (0: none). Returns whether it changed; only then
// does it write persist.
bool daily_summary_set(const uint8_t *data, int len);
#endif  // PBL_PLATFORM_EMERY
