#include "layout.h"

#if defined(PBL_ROUND)
// The round screens' geometry engine (docs/adr/0019-a-round-screen-seats-the-graph-in-the-middle.md):
// layout_compute_spec and layout_compute_peek on the Pebble Round 2, where layout.c, which decodes,
// resolves and orders every view, leaves its own out.
//
// THE STACK. The bands stand one under the other in the order layout_stack_list gives, the graph in
// the middle, where the circle is widest. Every band has its own height but a filling graph, which
// takes what the others leave. The circle bounds the stack: the first band starts and the last one
// ends on the rows where the screen is as wide as that band needs (round_first_row), so a calendar
// ends lower than a graph does.
//
// THE WIDTHS. Each band then takes the columns the circle leaves on its own outermost inked rows
// (round_inset_box): the middle ones run nearly from edge to edge, the outer ones narrow with the
// screen. Nothing a band draws is bent to the circle.
//
// Mirrored by src/pkjs/page/layout/watch-layout.js roundLayout and view-cycle.js stackNeed, held to
// this by scripts/check-fit-lockstep.js.
#include "layout_stack.h"
#include "c/appendix/round_screen.h"
#include "c/appendix/forecast_days.h"   // a days graph's columns
#include "c/appendix/status_metrics.h"
#include "c/appendix/daily_summary.h"   // Daily summary's height; the graph's rows under its zero row

// The top strip: one line of Gothic 18 (layers/status_row.c row_font), one size under the other
// round lines' Gothic 24. Its caps start on row 15, where the screen is 121 columns wide.
#define ROUND_STRIP_Y      14
#define ROUND_STRIP_FONT_H 18
#define ROUND_STRIP_H      status_min_band_h(ROUND_STRIP_FONT_H)
// A status row's large font (Gothic 24); the squeezed one's is read off the window's band.
#define ROUND_ROW_FONT_H   24
// The clock: its digits' 46 rows (Roboto, the tallest face) and 6 clear rows over and under them.
// Under the strip its slot starts in the rows only the strip's tails reach.
#define ROUND_CLOCK_AIR    6
#define ROUND_CLOCK_H      (46 + 2 * ROUND_CLOCK_AIR)
#define ROUND_CLOCK_UNDER_STRIP (ROUND_STRIP_Y + 13)
// The rows the strip's line and its tails take: a band under the strip starts below them.
#define ROUND_STRIP_INK_H  status_strip_ink_h(ROUND_STRIP_H, ROUND_STRIP_FONT_H)
// The calendar: Gothic 18 digits in rows of 18, in columns as wide as the circle allows.
#define ROUND_CAL_ROW_H    18
#define ROUND_CAL_INK_OVER 3    // a digit's clear rows in its cell (calendar_metrics.h)
#define ROUND_CAL_INK_UNDER 4
#define ROUND_CAL_COL_MAX  28   // emery's column
// A sized radar or graph: emery's row.
#define ROUND_GRAPH_ROW_H  20
// A graph's curve stands clear of its first rows (bottom_view.h BOTTOM_VIEW_PRIMARY_LINE_INSET_Y);
// its hour labels end on its last one.
#define ROUND_PLOT_LINE_OVER 7
#define ROUND_GRAPH_GAP    3    // rows between a graph and the band under it
#define ROUND_GRAPH_X      8    // a graph's columns to the screen's sides, where the circle allows it
// The columns each band needs on its outermost inked rows, wherever it stands first or last.
#define ROUND_NEED_CLOCK   164  // four Roboto digits and the colon
#define ROUND_NEED_CLOCK_LARGE 221   // the larger digits of either face
#define ROUND_NEED_ROW     176
#define ROUND_NEED_CAL     (7 * 22 + 2)   // two 7 px digits and 8 px of air a day, as on emery
#define ROUND_NEED_DAILY   180
#define ROUND_NEED_RADAR   171  // 24 slots of 7 px, the closing tick and a column to each side
#define ROUND_NEED_RADAR_FOOT 195   // its bars' feet: slots of 8 px
#define ROUND_NEED_PLOT    176
#define ROUND_NEED_PLOT_FOOT 200    // its hour labels
// The shortest graph a Quick View peek keeps: under it the clock and the rows take its room.
#define ROUND_PEEK_BODY_MIN 36
// The shortest remainder a graphless view's "No data" overlay is given (loading_layer.c).
#define ROUND_LOADING_MIN_H 42

typedef enum { KIND_CLOCK, KIND_ROW, KIND_CALENDAR, KIND_RADAR, KIND_PLOT, KIND_DAILY } BandKind;

typedef struct {
    uint8_t id;      // STK_*
    uint8_t kind;    // BandKind
    int y;
    int h;
    int gap;         // clear rows before the next band
    int over;        // clear rows over its first wide ink
    int under;       // and under its last
    int need;        // the columns it needs on its first wide ink row
    int need_foot;   // and on its last
} RoundBand;

static BandKind kind_of(const ViewSpec *s, uint8_t b) {
    switch (b) {
        case STK_CLOCK: return KIND_CLOCK;
        case STK_A:
        case STK_B:     return KIND_ROW;
        case STK_DAILY: return KIND_DAILY;
        case STK_TOP:   return s->top == TOP_BAND_CALENDAR ? KIND_CALENDAR
                             : s->top == TOP_BAND_RADAR ? KIND_RADAR : KIND_PLOT;
        default:        return s->body == BODY_RADAR ? KIND_RADAR : KIND_PLOT;
    }
}

static bool is_graph(uint8_t kind) { return kind == KIND_RADAR || kind == KIND_PLOT; }

// The rows a radar or graph takes, 0 while it fills.
static int graph_rows(const ViewSpec *s, uint8_t b) {
    return b == STK_TOP
        ? band_rows(s->top_size, 3, s->top == TOP_BAND_GRAPH && s->top_kind == TOP_GRAPH_FORECAST)
        : band_rows(s->body_size, 0, s->body == BODY_FORECAST);
}

// Band `b` at its own height; a filling graph's comes once the others' are known. `large`: the
// clock draws its larger digits.
static RoundBand band_of(const ViewSpec *s, uint8_t b, LayoutMetrics m, bool large) {
    RoundBand r = { .id = b, .kind = (uint8_t) kind_of(s, b) };
    switch (r.kind) {
        case KIND_CLOCK:
            r.h = large ? m.clock_large.ink_h + 2 * ROUND_CLOCK_AIR : ROUND_CLOCK_H;
            r.over = r.under = ROUND_CLOCK_AIR;
            r.need = r.need_foot = large ? ROUND_NEED_CLOCK_LARGE : ROUND_NEED_CLOCK;
            break;
        case KIND_ROW: {
            const bool squeezed = s->status_tier == LAYOUT_TIER_FULL;
            const int ch = squeezed ? m.fc_band_h - 2 * STATUS_FORECAST_CLEARANCE : ROUND_ROW_FONT_H;
            r.h = squeezed ? m.fc_band_h : status_min_band_h(ROUND_ROW_FONT_H);
            r.over = status_band_ink_top(0, r.h, ch);
            r.under = r.h - r.over - status_cap_h(ch);
            r.need = r.need_foot = ROUND_NEED_ROW;
            break;
        }
        case KIND_CALENDAR:
            r.h = s->calendar_rows * ROUND_CAL_ROW_H;
            r.need = r.need_foot = ROUND_NEED_CAL;   // today's box fills its cell
            break;
        case KIND_DAILY:
            r.h = daily_summary_h(s->daily_look);
            r.gap = STATUS_FORECAST_CLEARANCE;
            r.over = r.under = DAILY_PAD;
            r.need = r.need_foot = ROUND_NEED_DAILY;
            break;
        case KIND_RADAR:
            r.h = graph_rows(s, b) * ROUND_GRAPH_ROW_H;
            r.gap = ROUND_GRAPH_GAP;
            r.need = ROUND_NEED_RADAR;
            r.need_foot = ROUND_NEED_RADAR_FOOT;
            break;
        default:
            r.h = graph_rows(s, b) * ROUND_GRAPH_ROW_H;
            r.gap = ROUND_GRAPH_GAP;
            r.over = ROUND_PLOT_LINE_OVER;
            r.need = ROUND_NEED_PLOT;
            r.need_foot = ROUND_NEED_PLOT_FOOT;
    }
    return r;
}

// The first and the last row the clock is centred against in band `r`: its ink.
static int ink_first(const RoundBand *r) {
    return r->y + (r->kind == KIND_CALENDAR ? ROUND_CAL_INK_OVER : is_graph(r->kind) ? 0 : r->over);
}
static int ink_last(const RoundBand *r) {
    return r->y + r->h - 1 - (r->kind == KIND_CALENDAR ? ROUND_CAL_INK_UNDER : r->under);
}

// Band `r`'s frame: its rows, and the columns the circle leaves it.
static GRect frame_of(int d, const RoundBand *r) {
    const int end = r->y + r->h - 1;
    int x;
    switch (r->kind) {
        case KIND_CALENDAR: {
            // Seven whole columns, one width for every row, centred.
            int col = (d - 2 * round_inset_box(d, r->y, end)) / 7;
            if (col > ROUND_CAL_COL_MAX) { col = ROUND_CAL_COL_MAX; }
            return GRect((d - 7 * col) / 2, r->y, 7 * col, r->h);
        }
        case KIND_RADAR:
            x = round_inset_box(d, r->y, end) + 1;
            break;
        case KIND_PLOT:
            // The curve's highest row and the zero row; the hour labels under it give way to the
            // circle one by one (forecast_layer.c, health_graph_layer.c).
            x = round_inset_box(d, r->y + r->over, end - DAILY_GRAPH_FOOT) + 1;
            break;
        default:   // a status row, Daily summary
            x = round_inset_box(d, r->y + r->over - 1, end - r->under + 1) + 1;
    }
    if (is_graph(r->kind) && x < ROUND_GRAPH_X) { x = ROUND_GRAPH_X; }
    return GRect(x, r->y, d - 2 * x, r->h);
}

// The clock's frame at row `y`: as wide as the screen is beside its AM/PM label, which stands on
// the digits' edge nearer the screen's middle (round_screen.h round_label_low, time_layer.c).
static GRect clock_frame(int d, int y, int h, ClockInk ink) {
    const int top = y + clock_ink_top_in_band(h, ink);
    const int end = top + ink.ink_h - 1;
    const int cap = status_cap_h(18) - 1;
    const int x = 1 + (round_label_low(d, top, ink.ink_h) ? round_inset_box(d, end - cap, end)
                                                          : round_inset_box(d, top, top + cap));
    return GRect(x, y, d - 2 * x, h);
}

// The view's `n` bands, `list`, on a screen `d` px across whose rows from `bottom` on are covered
// (d: none are), into L. `align` places a stack nothing fills.
static void stack_round(MainLayout *L, int d, int bottom, const ViewSpec *spec,
                        const uint8_t *list, int n, uint8_t align, LayoutMetrics m) {
    const bool strip = spec->strip_off == 0;
    const uint8_t join = layout_daily_join(spec);
    RoundBand band[STK_BANDS];
    int fill, used, start, floor;
    // A view without a graph is its clock's: the larger digits, while the stack fits with them.
    bool large = m.clock_large.ink_h > 0 && spec->clock_off == 0;
    for (int i = 0; i < n; i++) { large = large && !is_graph(kind_of(spec, list[i])); }
    for (;; large = false) {
        fill = -1;
        used = 0;
        for (int i = 0; i < n; i++) {
            band[i] = band_of(spec, list[i], m, large);
            if (is_graph(band[i].kind) && band[i].h == 0) { fill = i; }
            if (i + 1 == n || (band[i].kind == KIND_DAILY
                               && (list[i + 1] == STK_CLOCK || join == DAILY_JOIN_OVER))) {
                band[i].gap = 0;
            }
            used += band[i].h + band[i].gap;
        }
        start = ROUND_STRIP_Y;
        floor = bottom;
        if (n > 0) {
            start = round_first_row(d, band[0].need) - band[0].over;
            if (strip) {
                const int under = band[0].kind == KIND_CLOCK ? ROUND_CLOCK_UNDER_STRIP
                                                             : ROUND_STRIP_Y + ROUND_STRIP_INK_H;
                if (start < under) { start = under; }
            }
            const RoundBand *const last = &band[n - 1];
            const int foot = d - round_first_row(d, last->need_foot) + last->under;
            if (floor > foot) { floor = foot; }
        }
        if (!large || used <= floor - start) { break; }
    }
    const ClockInk ink = large ? m.clock_large : m.clock;
    if (fill >= 0) {
        const int h = floor - start - used;
        band[fill].h = h > 0 ? h : 0;
    }

    // Place them; a stack too tall for the screen loses its last rows.
    int y = start;
    int clock_at = -1;
    for (int i = 0; i < n; i++) {
        if (y > floor) { y = floor; }
        if (band[i].h > floor - y) { band[i].h = floor - y; }
        band[i].y = y;
        y += band[i].h + band[i].gap;
        if (band[i].kind == KIND_CLOCK) { clock_at = i; }
    }
    const int block_end = n > 0 ? band[n - 1].y + band[n - 1].h : start;

    // The clock's digits stand halfway between the ink over them and the ink under them; without
    // either, in the middle of its slot. The strip over a leading clock counts only while the stack
    // stays under it: a stack nothing fills moves away from it below.
    int clock_y = 0;
    if (clock_at >= 0) {
        const RoundBand *const c = &band[clock_at];
        const bool over = clock_at > 0 || (strip && fill >= 0);
        const bool under = clock_at + 1 < n;
        const int above = clock_at > 0 ? ink_last(&band[clock_at - 1])
            : ROUND_STRIP_Y + status_strip_seat_y(ROUND_STRIP_H, ROUND_STRIP_FONT_H)
              + ROUND_STRIP_FONT_H - 1;
        clock_y = over && under
            ? clock_seat_y(c->h, ink, above, ink_first(&band[clock_at + 1]))
            : c->y - ink.centre_off;
    }

    // A stack nothing fills has free rows; the strip stays.
    if (fill < 0) {
        const int slack = floor - block_end;
        const int off = slack <= 0 ? 0
            : stack_align_offset(align, slack, clock_at >= 0, clock_y,
                                 clock_at < 0 ? 0 : d / 2 - band[clock_at].h / 2 - ink.centre_off);
        for (int i = 0; i < n; i++) { band[i].y += off; }
        clock_y += off;
        y = block_end + off;
    } else {
        y = block_end;
    }

    // An absent band parks a zero-height frame under the last one (layout.h's contracts).
    const GRect parked = GRect(ROUND_GRAPH_X, y, d - 2 * ROUND_GRAPH_X, 0);
    GRect rect[STK_BANDS];
    for (int b = 0; b < STK_BANDS; b++) { rect[b] = parked; }
    for (int i = 0; i < n; i++) {
        rect[band[i].id] = i == clock_at ? clock_frame(d, clock_y, band[i].h, ink)
                                         : frame_of(d, &band[i]);
    }

    // The strip's line: the columns on its caps' first row, less one for an icon that rises over it.
    // It holds the date, so it stands right over a calendar that leads the stack, wherever that is.
    int strip_y = ROUND_STRIP_Y;
    if (n > 0 && band[0].kind == KIND_CALENDAR && band[0].y - ROUND_STRIP_INK_H > strip_y) {
        strip_y = band[0].y - ROUND_STRIP_INK_H;
    }
    const int cap_y = strip_y + status_strip_seat_y(ROUND_STRIP_H, ROUND_STRIP_FONT_H)
                      + status_ink_top(ROUND_STRIP_FONT_H);
    const int strip_x = round_inset(d, cap_y - 1) + 1;
    L->top_status = GRect(strip_x, strip_y, d - 2 * strip_x, strip ? ROUND_STRIP_H : 0);
    L->clock_large = large;
    L->top = rect[STK_TOP];
    L->time = rect[STK_CLOCK];
    L->status = rect[STK_A];
    L->status_lower = spec->status_lower != STATUS_SRC_NONE ? rect[STK_B] : L->status;
    L->bottom = rect[STK_BODY];
    L->daily = rect[STK_DAILY];

    // Daily summary right over a forecast graph and that graph share their columns, so the narrower
    // of the two frames' width. A days graph draws its days in whole pixels a step, so the frame
    // ends with the last one, in the middle of the columns the circle leaves it.
    GRect *const forecast = spec->body == BODY_FORECAST ? &L->bottom
        : spec->top == TOP_BAND_GRAPH && spec->top_kind == TOP_GRAPH_FORECAST ? &L->top : NULL;
    if (forecast) {
        const bool over = join == DAILY_JOIN_OVER && L->daily.size.h > 0;
        int x = forecast->origin.x;
        if (over && L->daily.origin.x > x) { x = L->daily.origin.x; }
        const int days = spec->graph_days;
        if (days > 0) {
            const int w = days * forecast_days_day_w(forecast_days_pitch(days, d - 2 * x));
            if (w < d - 2 * x) { x = (d - w) / 2; }
        }
        forecast->origin.x = x;
        forecast->size.w = d - 2 * x;
        if (over) {
            L->daily.origin.x = x;
            L->daily.size.w = d - 2 * x;
        }
    }

    // The "No data" overlay covers the forecast it stands in for, else the graph; a view without
    // one leaves it the rows under its bands.
    if (spec->body != BODY_NONE || forecast) {
        L->loading = layout_forecast_frame(spec, L);
    } else {
        const int h = floor - y;
        L->loading = GRect(ROUND_GRAPH_X, y, d - 2 * ROUND_GRAPH_X, h >= ROUND_LOADING_MIN_H ? h : 0);
    }
    L->radar = (spec->top == TOP_BAND_RADAR
                || (spec->body != BODY_RADAR && spec->top == TOP_BAND_CALENDAR
                    && spec->calendar_rows > 0)) ? L->top : L->bottom;
}

MainLayout layout_compute_spec(GRect bounds, const ViewSpec *spec, LayoutMetrics m) {
    MainLayout L;
    uint8_t list[STK_BANDS];
    const int n = layout_stack_list(spec, list);
    stack_round(&L, bounds.size.w, bounds.size.h, spec, list, n, spec->align, m);
    return L;
}

#if defined(WW_QUICK_VIEW)
// Under a Timeline Quick View banner the screen's upper rows stay: the strip, the clock, the status
// rows and the graph, its own bottom edge on the banner's. `bounds` is as wide as the screen, whose
// circle it keeps, and as tall as the rows left.
MainLayout layout_compute_peek(GRect bounds, ViewSpec *spec, LayoutMetrics m) {
    MainLayout L;
    uint8_t list[STK_BANDS];
    int n = 0;
    list[n++] = STK_CLOCK;
    if (spec->status_upper != STATUS_SRC_NONE) { list[n++] = STK_A; }
    if (spec->status_lower != STATUS_SRC_NONE) { list[n++] = STK_B; }
    const int rows = n - 1;
    const int body_h = bounds.size.h - ROUND_CLOCK_UNDER_STRIP - ROUND_CLOCK_H - rows * m.fc_band_h;
    if (body_h < ROUND_PEEK_BODY_MIN) { spec->body = BODY_NONE; }
    if (spec->body != BODY_NONE) { list[n++] = STK_BODY; }
    stack_round(&L, bounds.size.w, bounds.size.h, spec, list, n, ALIGN_CENTRE, m);
    return L;
}
#endif
#endif   // PBL_ROUND
