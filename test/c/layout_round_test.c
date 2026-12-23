// Host tests of the round screens' geometry (docs/adr/0019-a-round-screen-seats-the-graph-in-the-middle.md):
// the engine (src/c/windows/layout_round.c), layout.c's round arms (the order a screen stacks its
// bands in, order 12, Daily summary's place and join), a narrow row's type (view_spec.h
// layout_row_tier) and the circle's math (src/c/appendix/round_screen.h). Built through
// scripts/test-c.sh as the Pebble Round 2 is: -DPBL_PLATFORM_EMERY -DPBL_ROUND.
// "dump" prints the goldens' actuals, for updating them deliberately. Every shape's rows and columns
// are held to the phone's by scripts/check-fit-lockstep.js.
#include <stdio.h>
#include <string.h>
#include "c/appendix/daily_summary.h"
#include "c/appendix/forecast_days.h"
#include "c/appendix/round_screen.h"
#include "c/appendix/status_metrics.h"
#include "c/layers/calendar_metrics.h"
#include "c/windows/layout.h"
#include "c/windows/layout_stack.h"

#define D 260   // the Round 2's screen
#define BOUNDS GRect(0, 0, D, D)
// The device's Forecast band and the Roboto digits, as fit_lockstep_dump.c lays every shape out.
#define MET ((LayoutMetrics){ 20, { 2, 46 } })
#define CLOCK_NEED 164   // Roboto's four digits and the colon

static int s_failures = 0;
static int s_dump = 0;

#define CHECK(cond, ...) do { if (!(cond)) { printf("FAIL %s:%d: ", __FILE__, __LINE__); \
    printf(__VA_ARGS__); printf("\n"); s_failures++; } } while (0)

static void check(const char *name, GRect got, int x, int y, int w, int h) {
    if (s_dump) {
        printf("    check(\"%s\", L.%s, %d, %d, %d, %d);\n",
               name, strchr(name, '.') + 1, got.origin.x, got.origin.y, got.size.w, got.size.h);
        return;
    }
    CHECK(got.origin.x == x && got.origin.y == y && got.size.w == w && got.size.h == h,
          "%s: got (%d,%d,%d,%d) want (%d,%d,%d,%d)", name,
          got.origin.x, got.origin.y, got.size.w, got.size.h, x, y, w, h);
}

// A view's packed word (view-cycle.js packSpec), whose top area has codes of its own, and its ext
// word (packExt).
enum { W_NONE = 0, W_CAL = 1, W_RADAR = 2, W_GRAPH = 3 };
static uint16_t pack(int tier, int top, int body, int su, int sl, int clock_off, int strip_off,
                     int order) {
    return (uint16_t)((tier << 8) | (top << 6) | (body << 4) | (su << 2) | sl
                      | (clock_off << 10) | (strip_off << 11) | (order << 12));
}
static uint16_t pack_ext(int body_size, int top_size, int top_kind, int align) {
    return (uint16_t)(body_size | (top_size << 3) | (top_kind << 6) | (align << 7));
}

// The view the words name with radar and health data, as the window resolves it (a graph never shows
// twice), Daily summary at `place` in `look` (0: none), its graph over `days` days.
static ViewSpec view_of(uint16_t wire, uint16_t ext, uint8_t place, uint16_t look, uint8_t days) {
    ViewSpec s = view_spec_unpack(wire);
    view_spec_apply_ext(&s, ext);
    view_spec_place_daily(&s, place, look);
    s = view_spec_resolve(s, true, true);
    s.graph_days = days;
    return s;
}

// The bands a view stacks, a letter each: T the top area, C the clock, A and B the bars, G the graph
// under them in the packed word, the body, D Daily summary.
static const char *letters(const ViewSpec *s) {
    static char out[STK_BANDS + 1];
    uint8_t list[STK_BANDS];
    const int n = layout_stack_list(s, list);
    for (int i = 0; i < n; i++) { out[i] = "TCABGD"[list[i]]; }
    out[n] = '\0';
    return out;
}

// ── The circle ──────────────────────────────────────────────────────────────────────────────────

// Whether pixel (x, y) is whole on a round screen `d` across: its outer edge inside the circle, at
// the row's middle.
static bool on_screen(int d, int x, int y) {
    const int dx = 2 * (2 * x < d ? x : x + 1) - d, dy = 2 * y + 1 - d;
    return dx * dx + dy * dy <= d * d;
}

static void test_circle(void) {
    for (int v = 0; v < (1 << 20); v++) {
        const int r = round_isqrt(v);
        CHECK(r * r <= v && (r + 1) * (r + 1) > v, "isqrt(%d) = %d", v, r);
        if (s_failures) { return; }
    }
    // The Round 2's screen and the Pebble Time Round's, a row at a time against the circle's own
    // equation: the inset is the row's first column whole on screen.
    const int ds[] = { 180, D };
    for (int i = 0; i < 2; i++) {
        const int d = ds[i];
        for (int y = 0; y < d; y++) {
            int x = 0;
            while (x < d / 2 && !on_screen(d, x, y)) { x++; }
            CHECK(round_inset(d, y) == x, "%d px, row %d: inset %d, not %d", d, y, round_inset(d, y), x);
            CHECK(round_inset(d, y) == round_inset(d, d - 1 - y), "%d px, row %d: mirrored", d, y);
            CHECK(y == 0 || y >= d / 2 || round_inset(d, y) <= round_inset(d, y - 1),
                  "%d px, row %d: wider to the middle", d, y);
        }
        CHECK(round_inset(d, d / 2) == 1, "%d px: the middle row touches the circle", d);
        CHECK(round_inset(d, -1) == d / 2 && round_inset(d, d) == d / 2, "%d px: off the screen", d);
        // A box is as wide as the narrower of its two ends leaves it.
        CHECK(round_inset_box(d, 20, 40) == round_inset(d, 20), "over the middle: its top row");
        CHECK(round_inset_box(d, d - 40, d - 20) == round_inset(d, d - 20), "under it: its last row");
        CHECK(round_inset_box(d, 10, d - 11) == round_inset(d, 10), "around it: either");
        for (int w = 40; w < d; w++) {
            const int y = round_first_row(d, w);
            CHECK(d - 2 * round_inset(d, y) >= w - 2, "%d px: row %d is %d wide", d, y, w);
            CHECK(y == 0 || d - 2 * round_inset(d, y - 1) <= w, "%d px: and no row before it", d);
        }
    }
    // The AM/PM label: on the digits' last rows over the middle, on their first ones under it.
    CHECK(round_label_low(D, 40, 46) && !round_label_low(D, 180, 46), "nearer the middle");
    CHECK(!round_label_low(D, D / 2 - 23, 46), "right in the middle: the first rows");
}

// ── The order ───────────────────────────────────────────────────────────────────────────────────

// Every order's bands with all five shown and the calendar as the top area.
static const char *const WALK[ORDER_LAST + 1] = {
    "CAGBT",   // 0, the automatic one: every preset's and an untouched screen's
    "TCGAB", "TAGBC", "CTGAB", "CAGTB", "CAGBT", "ATGCB", "ATGBC", "ACGTB", "ACGBT", "ABGTC", "ABGCT",
    "TAGCB",   // 12, a round watch's own
};

static void test_orders(void) {
    for (int order = 0; order <= ORDER_LAST; order++) {
        const ViewSpec s = view_of(pack(2, W_CAL, BODY_FORECAST, STATUS_SRC_FORECAST,
                                        STATUS_SRC_HEALTH, 0, 0, order), 0, 0, 0, 0);
        CHECK(s.order == order, "order %d is read as it stands", order);
        CHECK(strcmp(letters(&s), WALK[order]) == 0, "order %d: %s, not %s", order, letters(&s), WALK[order]);
        // Off a band, the others keep their order and leave no gap (the forecast's clock is always on).
        for (int off = 0; off < 5; off++) {
            const uint16_t w = pack(off == 0 ? 1 : 2, off == 0 ? W_NONE : W_CAL,
                                    off == 4 ? BODY_NONE : BODY_FORECAST,
                                    off == 2 ? STATUS_SRC_NONE : STATUS_SRC_FORECAST,
                                    off == 3 ? STATUS_SRC_NONE : STATUS_SRC_HEALTH, off == 1, 0, order);
            const ViewSpec v = view_of(w, 0, 0, 0, 0);
            char want[6];
            int n = 0;
            for (int k = 0; k < 5; k++) {
                if (WALK[order][k] != "TCABG"[off]) { want[n++] = WALK[order][k]; }
            }
            want[n] = '\0';
            // The automatic order stands a lone second bar where the first one would.
            if (order == 0 && off == 2) { strcpy(want, "CBGT"); }
            CHECK(strcmp(letters(&v), want) == 0, "order %d without %c: %s, not %s", order, "TCABG"[off],
                  letters(&v), want);
        }
    }
    // The automatic order: a radar or graph top without a body takes the graph's place, beside a
    // body it stands under it; a calendar always does.
    const struct { int tier, top, body, kind; const char *want; } tops[] = {
        { 3, W_RADAR, BODY_NONE, 0, "CATB" }, { 1, W_GRAPH, BODY_NONE, 1, "CATB" },
        { 1, W_GRAPH, BODY_NONE, 0, "CATB" }, { 3, W_RADAR, BODY_FORECAST, 0, "CAGBT" },
        { 1, W_GRAPH, BODY_RADAR, 1, "CAGBT" }, { 2, W_CAL, BODY_NONE, 0, "CABT" },
    };
    for (unsigned i = 0; i < sizeof(tops) / sizeof(tops[0]); i++) {
        const ViewSpec s = view_of(pack(tops[i].tier, tops[i].top, tops[i].body, STATUS_SRC_FORECAST,
                                        STATUS_SRC_HEALTH, 0, 0, 0), pack_ext(0, 0, tops[i].kind, 0), 0, 0, 0);
        CHECK(strcmp(letters(&s), tops[i].want) == 0, "top %u: %s, not %s", i, letters(&s), tops[i].want);
    }
    // Codes past the last fold to the automatic order.
    for (int code = ORDER_LAST + 1; code < 16; code++) {
        CHECK(view_spec_unpack((uint16_t)(0x244 | (code << 12))).order == 0, "order %d is none", code);
    }
}

// Daily summary stands before the band it is counted to, or after them all, in every order; it
// shares its columns with a forecast graph right under it below the clock, and with none over it.
static void test_daily_place(void) {
    const uint16_t look = 3 | DAILY_LOOK_ICONS;
    for (int order = 0; order <= ORDER_LAST; order++) {
        const uint16_t w = pack(2, W_CAL, BODY_FORECAST, STATUS_SRC_FORECAST,
                                STATUS_SRC_HEALTH, 0, 0, order);
        for (int place = 1; place <= 7; place++) {
            const ViewSpec s = view_of(w, 0, (uint8_t) place, look, 0);
            const int at = place > 6 ? 5 : place - 1;
            char want[7];
            int n = 0;
            for (int k = 0; k <= 5; k++) {
                if (k == at) { want[n++] = 'D'; }
                if (k < 5) { want[n++] = WALK[order][k]; }
            }
            want[n] = '\0';
            CHECK(strcmp(letters(&s), want) == 0, "order %d, place %d: %s, not %s", order, place,
                  letters(&s), want);
            const char *const d = strchr(want, 'D');
            const bool over = d[1] == 'G' && strchr(want, 'C') < d;
            CHECK(layout_daily_join(&s) == (over ? DAILY_JOIN_OVER : DAILY_JOIN_NONE),
                  "%s: join %d", want, layout_daily_join(&s));
        }
        // The order it was placed in stays the automatic one, whatever the view's tier.
        CHECK(view_of(pack(3, W_CAL, BODY_FORECAST, STATUS_SRC_FORECAST, 0, 0, 0, 0), 0, 1,
                      look, 0).order == 0, "a 3-row calendar keeps order 0");
    }
    // Without a clock over it, or over another graph, it keeps columns of its own.
    ViewSpec s = view_of(pack(1, W_NONE, BODY_FORECAST, STATUS_SRC_FORECAST, 0, 1, 0, 0), 0, 2, look, 0);
    CHECK(strcmp(letters(&s), "ADG") == 0 && layout_daily_join(&s) == DAILY_JOIN_NONE, "no clock");
    s = view_of(pack(1, W_NONE, BODY_RADAR, STATUS_SRC_RADAR, 0, 0, 0, 0), 0, 3, look, 0);
    CHECK(strcmp(letters(&s), "CADG") == 0 && layout_daily_join(&s) == DAILY_JOIN_NONE, "over the radar");
}

// ── The app's own screens ───────────────────────────────────────────────────────────────────────

static MainLayout lay(ViewSpec s) { return layout_compute_spec(BOUNDS, &s, MET); }

static void golden_views(void) {
    MainLayout L;
    // A new install's screen: the Watch bar, the clock, the Forecast bar, the graph, two weeks.
    L = lay(view_of(pack(2, W_CAL, BODY_FORECAST, STATUS_SRC_FORECAST, 0, 0, 0, 0), 0, 0, 0, 0));
    check("default.top_status", L.top_status, 72, 14, 116, 17);
    check("default.time", L.time, 16, 26, 228, 58);
    check("default.status", L.status, 9, 85, 242, 21);
    check("default.bottom", L.bottom, 9, 106, 242, 89);
    check("default.top", L.top, 53, 198, 154, 36);
    check("default.loading", L.loading, 9, 106, 242, 89);
    // Its flicks: the radar and the health graph under the clock and their bars.
    L = lay(view_of(pack(1, W_NONE, BODY_RADAR, 0, STATUS_SRC_RADAR, 0, 0, 0), 0, 0, 0, 0));
    check("radar.time", L.time, 16, 26, 228, 58);
    check("radar.status_lower", L.status_lower, 9, 85, 242, 21);
    check("radar.bottom", L.bottom, 34, 106, 192, 110);
    check("radar.radar", L.radar, 34, 106, 192, 110);
    L = lay(view_of(pack(1, W_NONE, BODY_HEALTH_GRAPH, 0, STATUS_SRC_HEALTH, 0, 0, 0), 0, 0, 0, 0));
    check("health.time", L.time, 16, 26, 228, 58);
    check("health.status_lower", L.status_lower, 9, 85, 242, 21);
    check("health.bottom", L.bottom, 18, 106, 224, 107);
    // Full calendar: three weeks under the graph.
    L = lay(view_of(pack(3, W_CAL, BODY_FORECAST, STATUS_SRC_FORECAST, 0, 0, 0, 0), 0, 0, 0, 0));
    check("weeks3.time", L.time, 16, 27, 228, 58);
    check("weeks3.status", L.status, 8, 85, 244, 20);
    check("weeks3.bottom", L.bottom, 8, 105, 244, 72);
    check("weeks3.top", L.top, 53, 180, 154, 54);
    // Two bars: one over the graph, one under it.
    L = lay(view_of(pack(2, W_CAL, BODY_FORECAST, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST, 0, 0, 0),
                    0, 0, 0, 0));
    check("dense.time", L.time, 16, 27, 228, 58);
    check("dense.status", L.status, 8, 85, 244, 20);
    check("dense.bottom", L.bottom, 8, 105, 244, 70);
    check("dense.status_lower", L.status_lower, 19, 178, 222, 20);
    check("dense.top", L.top, 53, 198, 154, 36);
    // Two graphs: the forecast in the middle, the radar under it.
    L = lay(view_of(pack(3, W_RADAR, BODY_FORECAST, STATUS_SRC_FORECAST, 0, 0, 0, 0), 0, 0, 0, 0));
    check("graphs2.time", L.time, 16, 27, 228, 58);
    check("graphs2.status", L.status, 8, 85, 244, 20);
    check("graphs2.bottom", L.bottom, 8, 105, 244, 48);
    check("graphs2.top", L.top, 34, 156, 192, 60);
    // Daily summary right over the 3-day graph: one frame, a third of it a day.
    L = lay(view_of(pack(1, W_NONE, BODY_FORECAST, STATUS_SRC_FORECAST, 0, 0, 0, 0), 0, 3,
                    3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD, 3));
    check("days3.time", L.time, 16, 26, 228, 58);
    check("days3.status", L.status, 9, 85, 242, 21);
    check("days3.daily", L.daily, 22, 106, 216, 21);
    check("days3.bottom", L.bottom, 22, 127, 216, 86);
    // The clock and the graph alone.
    L = lay(view_of(pack(1, W_NONE, BODY_FORECAST, 0, 0, 0, 0, 0), 0, 0, 0, 0));
    check("alone.time", L.time, 18, 24, 224, 58);
    check("alone.bottom", L.bottom, 18, 85, 224, 128);
    // The graph over the clock, a bar over it and one under it: a round screen's own order.
    L = lay(view_of(pack(1, W_NONE, BODY_FORECAST, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH, 0, 0, 12), 0, 0, 0, 0));
    check("order12.status", L.status, 44, 31, 172, 21);
    check("order12.bottom", L.bottom, 22, 52, 216, 96);
    check("order12.time", L.time, 7, 149, 246, 58);
    check("order12.status_lower", L.status_lower, 44, 209, 172, 21);
    // No graph at all: the clock in the screen's middle.
    L = lay(view_of(pack(1, W_NONE, BODY_NONE, STATUS_SRC_FORECAST, 0, 0, 0, 0), 0, 0, 0, 0));
    check("clock.top_status", L.top_status, 72, 14, 116, 17);
    check("clock.time", L.time, 3, 99, 254, 58);
    check("clock.status", L.status, 10, 158, 240, 21);
    check("clock.loading", L.loading, 8, 179, 244, 51);
}

// ── Every shape ─────────────────────────────────────────────────────────────────────────────────

typedef struct { GRect r; int first, last; } Ink;   // a band's frame, its first and last inked row

static GRect rect_of(const MainLayout *L, uint8_t band) {
    switch (band) {
        case STK_TOP:   return L->top;
        case STK_CLOCK: return L->time;
        case STK_A:     return L->status;
        case STK_B:     return L->status_lower;
        case STK_BODY:  return L->bottom;
        default:        return L->daily;
    }
}

static bool is_graph_band(const ViewSpec *s, uint8_t band) {
    return band == STK_BODY || (band == STK_TOP && s->top != TOP_BAND_CALENDAR);
}

// The rows band `band` asks for, 0 for a graph that fills.
static int rows_of(const ViewSpec *s, uint8_t band) {
    const bool top = band == STK_TOP;
    if (band == STK_CLOCK) { return 58; }
    if (band == STK_DAILY) { return daily_summary_h(s->daily_look); }
    if (band == STK_A || band == STK_B) { return s->status_tier == LAYOUT_TIER_FULL ? 20 : 21; }
    if (top && s->top == TOP_BAND_CALENDAR) { return s->calendar_rows * 18; }
    return 20 * (top ? band_rows(s->top_size, 3, s->top == TOP_BAND_GRAPH && s->top_kind == TOP_GRAPH_FORECAST)
                     : band_rows(s->body_size, 0, s->body == BODY_FORECAST));
}

// The rows band `band` draws on, read off the metrics the layers draw with.
static Ink ink_of(const ViewSpec *s, const MainLayout *L, uint8_t band) {
    const GRect r = rect_of(L, band);
    const int y = r.origin.y, end = y + r.size.h - 1;
    if (band == STK_CLOCK) {
        const int top = y + clock_ink_top_in_band(r.size.h, MET.clock);
        return (Ink){ r, top, top + MET.clock.ink_h - 1 };
    }
    if (band == STK_A || band == STK_B) {
        const int ch = s->status_tier == LAYOUT_TIER_FULL ? 18 : 24;
        const int top = status_band_ink_top(y, r.size.h, ch);
        return (Ink){ r, top, top + status_cap_h(ch) - 1 };
    }
    if (band == STK_TOP && s->top == TOP_BAND_CALENDAR) {
        // The first week's digits to the last one's.
        const int cell = r.size.h / s->calendar_rows;
        const int top = calendar_text_top(y, cell, 18) + status_ink_top(18);
        return (Ink){ r, top, top + (s->calendar_rows - 1) * cell + status_cap_h(18) - 1 };
    }
    if (band == STK_DAILY) { return (Ink){ r, y + DAILY_PAD, end - DAILY_PAD }; }
    return (Ink){ r, y, end };   // a graph
}

// Columns x0 to x1 of row y are on the screen.
static bool row_on(int x0, int x1, int y) { return on_screen(D, x0, y) && on_screen(D, x1, y); }

static long s_shapes, s_whole;

static void check_shape(uint16_t wire, uint16_t ext, uint8_t place, uint16_t look, uint8_t days) {
    const ViewSpec s = view_of(wire, ext, place, look, days);
    const MainLayout L = layout_compute_spec(BOUNDS, &s, MET);
    uint8_t list[STK_BANDS];
    const int n = layout_stack_list(&s, list);
    char at[96];
    snprintf(at, sizeof(at), "wire 0x%04x ext 0x%03x daily %u/0x%x days %u (%s)", wire, ext, place, look,
             days, letters(&s));
    s_shapes++;

    // The Watch bar: the same line over every screen that has it, whole on the circle.
    CHECK(L.top_status.origin.y == 14 && L.top_status.size.h == (s.strip_off ? 0 : 17), "%s: the strip", at);
    CHECK(row_on(L.top_status.origin.x, L.top_status.origin.x + L.top_status.size.w - 1, 15), "%s: its caps", at);

    // A stack too tall for the screen loses its last rows; the phone sends none (view-cycle.js
    // stackFits). The rest is about the whole ones: a graph with its 2 rows, a last clock whose
    // digits stand on the circle.
    Ink ink[STK_BANDS];
    bool whole = true;
    for (int i = 0; i < n; i++) {
        ink[i] = ink_of(&s, &L, list[i]);
        whole &= ink[i].r.size.h == rows_of(&s, list[i]) || (rows_of(&s, list[i]) == 0 && ink[i].r.size.h >= 40);
    }
    if (n > 0 && list[n - 1] == STK_CLOCK) {
        whole &= ink[n - 1].last < D - round_first_row(D, CLOCK_NEED);
    }
    if (!whole) { return; }
    s_whole++;

    for (int i = 0; i < n; i++) {
        const uint8_t band = list[i];
        const GRect r = ink[i].r;
        const int x0 = r.origin.x, x1 = x0 + r.size.w - 1;
        CHECK(r.origin.y >= 0 && r.origin.y + r.size.h <= D, "%s: band %d off the screen", at, i);
        // Centred, a column to a side more where they divide unevenly.
        CHECK(D - 1 - x1 - x0 == 0 || D - 1 - x1 - x0 == 1, "%s: band %d on %d to %d", at, i, x0, x1);
        // In the order the view stacks them, none in another's rows.
        if (i > 0) {
            CHECK(ink[i].first > ink[i - 1].last, "%s: bands %d and %d meet", at, i - 1, i);
            if (band != STK_CLOCK && list[i - 1] != STK_CLOCK) {
                CHECK(r.origin.y >= ink[i - 1].r.origin.y + ink[i - 1].r.size.h, "%s: %d over %d", at, i - 1, i);
            }
        }
        // Its ink is on the circle from its first row to its last. A forecast or health graph's
        // curve starts 7 rows down, and its hour labels keep to the circle by themselves
        // (forecast_layer.c); a graph's zero row is its axis'.
        if (band == STK_CLOCK) {
            CHECK((D - CLOCK_NEED) / 2 >= round_inset(D, ink[i].first)
                  && (D - CLOCK_NEED) / 2 >= round_inset(D, ink[i].last), "%s: the digits on rows %d to %d", at,
                  ink[i].first, ink[i].last);
        } else if (is_graph_band(&s, band)) {
            const bool radar = band == STK_TOP ? s.top == TOP_BAND_RADAR : s.body == BODY_RADAR;
            CHECK(row_on(x0, x1, r.origin.y + (radar ? 0 : 7)), "%s: the graph's first row", at);
            CHECK(row_on(x0, x1, r.origin.y + r.size.h - 1 - (radar ? 0 : DAILY_GRAPH_FOOT)), "%s: its axis", at);
            CHECK(r.size.w <= D - 16, "%s: 8 columns off the screen's sides", at);
        } else {
            CHECK(row_on(x0, x1, ink[i].first) && row_on(x0, x1, ink[i].last), "%s: band %d, %d to %d on %d to %d",
                  at, i, x0, x1, ink[i].first, ink[i].last);
        }
        // The Watch bar is the clock's neighbour while a graph fills the screen; else the bands move
        // without it (test_position).
        const bool fills = s.body != BODY_NONE && s.body_size == BAND_SIZE_DEFAULT;
        if (band == STK_CLOCK && (i > 0 || (!s.strip_off && fills)) && i + 1 < n) {
            // Halfway between the ink over it and the ink under it (a graph's frame, a band's caps).
            const int over = ink[i].first - 1 - (i > 0 ? ink[i - 1].last
                : 14 + status_strip_seat_y(17, 18) + 17);
            const int under = ink[i + 1].first - 1 - ink[i].last;
            CHECK(over - under <= 1 && under - over <= 1, "%s: %d rows over the digits, %d under", at, over, under);
        }
    }
    // A days graph ends with its last day, whole pixels a step, and Daily summary right over it
    // stands on its columns.
    const GRect *const forecast = s.body == BODY_FORECAST ? &L.bottom
        : s.top == TOP_BAND_GRAPH && s.top_kind == TOP_GRAPH_FORECAST ? &L.top : NULL;
    if (forecast) {
        if (days) {
            CHECK(forecast->size.w % (days * FORECAST_DAYS_STEPS_PER_DAY) == 0, "%s: %d columns, %u days", at,
                  forecast->size.w, days);
        }
        if (layout_daily_join(&s) == DAILY_JOIN_OVER) {
            CHECK(L.daily.origin.x == forecast->origin.x && L.daily.size.w == forecast->size.w, "%s: the days", at);
        }
        CHECK(memcmp(&L.loading, forecast, sizeof(GRect)) == 0, "%s: No data covers the forecast", at);
    }
    // The bands the view leaves out have no rows.
    if (s.body == BODY_NONE) { CHECK(L.bottom.size.h == 0, "%s: no body", at); }
    if (!s.daily) { CHECK(L.daily.size.h == 0, "%s: no Daily summary", at); }
}

static void every_shape(void) {
    const struct { int tier, top, kind; } tops[] = {
        { 2, W_CAL, 0 }, { 3, W_CAL, 0 }, { 1, W_NONE, 0 }, { 3, W_RADAR, 0 }, { 1, W_GRAPH, 0 }, { 1, W_GRAPH, 1 },
    };
    const int sizes[] = { 0, BAND_SIZE_2, BAND_SIZE_3, BAND_SIZE_4 };
    const int rows[][2] = { { 0, 0 }, { 1, 0 }, { 0, 2 }, { 3, 2 } };
    const uint16_t looks[] = { 5 | DAILY_LOOK_ICONS, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD,
                               5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED };
    unsigned turn = 0;
    for (unsigned t = 0; t < 6; t++) for (int bi = -1; bi < 3; bi++) for (int bs = 0; bs < (bi < 0 ? 1 : 4); bs++)
    for (int r = 0; r < 4; r++) for (int order = 0; order <= ORDER_LAST; order++)
    for (int flags = 0; flags < 4; flags++) for (int align = 0; align < 4; align++)
    for (int place = 0; place <= 6; place++) {
        const uint16_t wire = pack(tops[t].tier, tops[t].top, bi < 0 ? BODY_NONE : bi, rows[r][0], rows[r][1],
                                   flags & 1, flags >> 1, order);
        const uint16_t ext = pack_ext(sizes[bs], 0, tops[t].kind, align);
        turn++;
        check_shape(wire, ext, (uint8_t) place, place ? looks[turn % 3] : 0, (uint8_t)((turn % 5) == 0 ? 3
                    : (turn % 5) == 1 ? 5 : 0));
    }
    CHECK(s_shapes > 200000 && s_whole > s_shapes / 3, "%ld shapes, %ld of them whole", s_shapes, s_whole);
}

// The Position of a screen nothing fills: its block moves, the Watch bar stays.
static void test_position(void) {
    const uint16_t w = pack(1, W_NONE, BODY_NONE, STATUS_SRC_FORECAST, 0, 0, 0, 0);
    const MainLayout top = lay(view_of(w, pack_ext(0, 0, 0, ALIGN_TOP), 0, 0, 0));
    const MainLayout mid = lay(view_of(w, pack_ext(0, 0, 0, ALIGN_CLOCK), 0, 0, 0));
    const MainLayout low = lay(view_of(w, pack_ext(0, 0, 0, ALIGN_BOTTOM), 0, 0, 0));
    CHECK(top.time.origin.y < mid.time.origin.y && mid.time.origin.y < low.time.origin.y, "each lower");
    CHECK(top.status.origin.y - top.time.origin.y == low.status.origin.y - low.time.origin.y, "in one block");
    CHECK(top.top_status.origin.y == low.top_status.origin.y, "the Watch bar stays");
    // By itself the clock's digits stand in the screen's middle.
    const int first = mid.time.origin.y + clock_ink_top_in_band(mid.time.size.h, MET.clock);
    const int off = 2 * first + MET.clock.ink_h - D;
    CHECK(off >= -1 && off <= 1, "the digits' middle on the screen's");
}

// ── A Quick View over the screen's foot ─────────────────────────────────────────────────────────

static void test_peek(void) {
    const uint16_t views[] = {
        pack(2, W_CAL, BODY_FORECAST, STATUS_SRC_FORECAST, 0, 0, 0, 0),
        pack(2, W_CAL, BODY_FORECAST, STATUS_SRC_HEALTH, STATUS_SRC_FORECAST, 0, 0, 0),
        pack(1, W_NONE, BODY_RADAR, 0, STATUS_SRC_RADAR, 0, 0, 0),
    };
    for (unsigned v = 0; v < 3; v++) {
        bool graph = false;
        for (int h = 140; h <= D; h++) {
            ViewSpec s = view_of(views[v], 0, 0, 0, 0);
            layout_peek_spec(&s);
            const MainLayout L = layout_compute_peek(GRect(0, 0, D, h), &s, MET);
            // The Watch bar, the clock and the bars stay whole over the banner.
            const Ink clock = ink_of(&s, &L, STK_CLOCK);
            CHECK(L.top_status.size.h == 17 && clock.first > 27 && clock.last < h, "%u at %d: the clock", v, h);
            if (s.status_upper != STATUS_SRC_NONE) {
                CHECK(L.status.size.h > 0 && L.status.origin.y + L.status.size.h <= h, "%u at %d: a bar", v, h);
            }
            if (s.status_lower != STATUS_SRC_NONE) {
                CHECK(L.status_lower.size.h > 0 && L.status_lower.origin.y + L.status_lower.size.h <= h,
                      "%u at %d: the other", v, h);
            }
            // The graph keeps at least 36 rows and ends on the banner, or gives the rows up.
            if (s.body != BODY_NONE) {
                CHECK(L.bottom.size.h >= 34 && L.bottom.origin.y + L.bottom.size.h <= h, "%u at %d: %d rows", v, h,
                      L.bottom.size.h);
                CHECK(L.bottom.size.w >= 176, "%u at %d: %d columns", v, h, L.bottom.size.w);
            } else {
                CHECK(L.bottom.size.h == 0 && !graph, "%u at %d: no graph", v, h);
            }
            graph = s.body != BODY_NONE;
        }
        CHECK(graph, "%u: on the whole screen the graph stays", v);
    }
}

// ── A narrow row ────────────────────────────────────────────────────────────────────────────────

static void test_row_type(void) {
    CHECK(layout_row_tier(LAYOUT_TIER_COMPACT, 195) == LAYOUT_TIER_FULL, "under 196 columns: the smaller type");
    CHECK(layout_row_tier(LAYOUT_TIER_COMPACT, 196) == LAYOUT_TIER_COMPACT, "from 196 on its view's");
    CHECK(layout_row_tier(LAYOUT_TIER_FULL, 240) == LAYOUT_TIER_FULL, "a squeezed row stays small");
    // The bar over the graph is wide enough for the larger type, the screen's lowest one is not.
    const MainLayout L = lay(view_of(pack(1, W_NONE, BODY_FORECAST, STATUS_SRC_FORECAST, STATUS_SRC_HEALTH, 0, 0, 4), 0,
                                     0, 0, 0));
    CHECK(L.status.size.w >= 196 && L.status_lower.size.w < 196, "%d and %d columns", L.status.size.w,
          L.status_lower.size.w);
}

int main(int argc, char **argv) {
    s_dump = argc > 1 && strcmp(argv[1], "dump") == 0;
    golden_views();
    if (s_dump) { return 0; }
    test_circle();
    test_orders();
    test_daily_place();
    test_position();
    test_peek();
    test_row_type();
    every_shape();
    if (s_failures) { printf("%d failure(s)\n", s_failures); return 1; }
    printf("layout_round_test: ok (%ld shapes, %ld whole)\n", s_shapes, s_whole);
    return 0;
}
