// Host dump for scripts/check-fit-lockstep.js: what the watch's ONE layout engine
// (layout.c layout_compute_spec) does with every custom shape the editor can size — each laid
// out in all four data states (radar / health present or missing) through the watch's own
// view_spec_resolve — so the phone's fit check (view-cycle.js stackFits: resolveForFit +
// stackNeed) can be compared with it line by line. Built once per screen family by
// scripts/test-c.sh. Line format: "<family> <wire> <ext> <place> <look> <has_radar> <has_health>
// <kind> <v>", <place> and <look> Daily summary's on the configured view (layout.h
// view_spec_place_daily: CLAY_DAILY_SUMMARY's place and the screen's days, icons, weekdays and Bold
// values; 0 0 while the view has none):
//   N <need>  a stack with no fill band that ends above the floor: its exact block height;
//   F <0|1> <0|1>  a stack with a fill band: whether the fill kept its floor (FILL_ROWS) — i.e.
//             whether the view fits what the user picks — then whether it kept the forecast
//             graph its full 3 rows, the room the page's own choices keep (FC_FULL_ROWS);
//   C <need>  a stack with no fill band that reaches the floor: the height it got (a lower
//             bound — it may have been cut).
// Legacy-order (preset-shaped) views get no fit line: they always fit.
// And for every shape — the preset-shaped ones too — in every data state and, for a stack
// nothing fills, every Position, the rows the engine placed each band on, for the settings
// page's pictures of the watch (settings/watch-layout.js stackLayout):
//   R <a> <top> <clock> <upper> <lower> <body>   each band "<y>,<h>", "-" for one the view
//             does not show; <a> the Position it was placed with (its ext word's align).
// On emery the R lines add Daily summary's band (docs/adr/0015), and after the pass without it
// every shape is laid out again with it at each place, in one of LOOKS' heights (fewer
// Positions); and two kinds more:
//   X <daily> <join>  the walk slot it stands before (ViewSpec.daily) and how it meets the
//             forecast graph (layout_daily_join), in each data state (view-cycle.js placeDaily,
//             dailyJoin);
//   H <h>     every look's height (view-cycle.js dailySummaryH), <wire>, <ext> and <place> 0.
// The round family (the Pebble Round 2) has one more order, prints its bands' columns too, the Watch
// bar's box first ("<x>,<y>,<w>,<h>") and the days its forecast graph draws after the Position (<a>
// is "<align>/<days>": 0, 3 or 5, which cut its band's columns), and gives every stack one fit line:
// F, whether each band kept its rows, the filling graph its floor.
#include <stdio.h>
#include "c/windows/layout.h"
#include "c/appendix/daily_summary.h"
#include "c/windows/layout_stack.h"   // ORDER_LAST
#if defined(PBL_ROUND)
#include "c/appendix/round_screen.h"
#endif

#if defined(PBL_ROUND)
#define FAMILY 2   // round: no start or floor of its own, the circle sets both (print_round_fit)
#define BOUNDS GRect(0, 0, 260, 260)
#define ROW 20
#elif defined(PBL_PLATFORM_EMERY)
#define FAMILY 1
#define BOUNDS GRect(0, 0, 200, 228)
#define START_STRIP 22
#define START_NOSTRIP 2
#define FLOOR 224
#define ROW 20
#else
#define FAMILY 0
#define BOUNDS GRect(0, 0, 144, 168)
#define START_STRIP 13
#define START_NOSTRIP 0
#define FLOOR 168
#define ROW 15
#endif

#define EXT_OF(c) (uint16_t)((c).body_size | ((c).top_size << 3) | ((c).top_kind << 6) \
                             | ((c).align << 7))

// The rows a filling band keeps at least (the phone counts it at them: view-cycle.js FIT_PX): 2;
// the forecast graph 3 on the 144 px watches, whose high and low collide below that, and 2 on
// emery, which draws it cleanly there (temp_axis_pad.h SHORT GRAPHS). The choices the page makes
// by itself keep the forecast graph its full 3 rows (docs/adr/0015, its 2026-12-12 amendment).
#ifdef PBL_PLATFORM_EMERY
#define FC_FILL_ROWS 2   // emery: the forecast graph draws cleanly at 2 rows
#else
#define FC_FILL_ROWS 3
#endif
#define FILL_ROWS(fc) ((fc) ? FC_FILL_ROWS : 2)
#define FC_FULL_ROWS(fc) ((fc) ? 3 : 2)
#ifdef PBL_PLATFORM_EMERY
#define PLACE_DAILY(c, place, look) view_spec_place_daily(&(c), (place), (look))
// emery: Daily summary's looks, one of each height a screen's setting gives its band: 5 days with
// and without icons (55, 35), 3 days with icons (38), and Weekdays off: 3 days with icons (21), 5
// days without them (18); with Bold values, 3 days with icons (52) and Weekdays off (35), and the
// icon beside its high over its low the fit draws at 5 days (52); with Stack high and low, 5 days
// with icons, each day's icon over its high over its low (72).
static const uint16_t LOOKS[] = {
    5 | DAILY_LOOK_ICONS, 5, 3 | DAILY_LOOK_ICONS, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD,
    5 | DAILY_LOOK_NO_WD, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_BOLD,
    3 | DAILY_LOOK_ICONS | DAILY_LOOK_NO_WD | DAILY_LOOK_BOLD,
    5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED | DAILY_LOOK_BESIDE,
    5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED,
};
#define NLOOKS (sizeof(LOOKS) / sizeof(LOOKS[0]))
#else
#define PLACE_DAILY(c, place, look) ((void)(c), (void)(place), (void)(look))
#endif

// One band's placed rows (round: its columns too), or "-" when the view does not show it.
static void print_rect(GRect r, bool shown) {
    if (!shown) { printf(" -"); return; }
#if defined(PBL_ROUND)
    printf(" %d,%d,%d,%d", r.origin.x, r.origin.y, r.size.w, r.size.h);
#else
    printf(" %d,%d", r.origin.y, r.size.h);
#endif
}

#if defined(PBL_ROUND)
// round: whether every band of the view has the rows it asks for, a filling graph `fc_rows` rows as
// the forecast and 2 as another.
static bool keeps_rows(const ViewSpec *s, const MainLayout *L, int fc_rows, int centre_off) {
    const bool fc_top = s->top == TOP_BAND_GRAPH && s->top_kind == TOP_GRAPH_FORECAST;
    bool ok = true;
    if (s->top == TOP_BAND_CALENDAR && s->calendar_rows >= 2) { ok &= L->top.size.h == s->calendar_rows * 18; }
    if (s->top == TOP_BAND_RADAR || s->top == TOP_BAND_GRAPH) {
        const int rows = band_rows(s->top_size, 3, fc_top);
        ok &= rows ? L->top.size.h == rows * ROW : L->top.size.h >= (fc_top ? fc_rows : 2) * ROW;
    }
    if (s->body != BODY_NONE) {
        const bool fc = s->body == BODY_FORECAST;
        const int rows = band_rows(s->body_size, 0, fc);
        ok &= rows ? L->bottom.size.h == rows * ROW : L->bottom.size.h >= (fc ? fc_rows : 2) * ROW;
    }
    const int row_h = s->status_tier == LAYOUT_TIER_FULL ? 20 : 21;
    if (s->status_upper != STATUS_SRC_NONE) { ok &= L->status.size.h == row_h; }
    if (s->status_lower != STATUS_SRC_NONE) { ok &= L->status_lower.size.h == row_h; }
    if (s->daily) { ok &= L->daily.size.h == daily_summary_h(s->daily_look); }
    // The clock's frame is always whole: as the last band its slot ends where the circle is as wide as
    // its digits (164 columns, 6 clear rows under them), or it is too low.
    uint8_t list[STK_BANDS];
    const int n = layout_stack_list(s, list);
    if (n > 0 && list[n - 1] == STK_CLOCK) {
        ok &= L->time.origin.y + centre_off + L->time.size.h <= 260 - round_first_row(260, 164) + 6;
    }
    return ok;
}
#endif

// The R lines of one shape: in each data state, placed with each Position in `aligns` (a bit
// each) the configured view keeps (a fill drops it, so a filling view is placed once, with its
// own).
static void print_rects(uint16_t wire, uint16_t ext0, uint8_t place, uint16_t look, int aligns,
                        LayoutMetrics m) {
    for (int a = ALIGN_CLOCK; a <= ALIGN_BOTTOM; a++) {
        uint16_t ext = (uint16_t)(ext0 | (a << 7));
        ViewSpec c = view_spec_unpack(wire);
        view_spec_apply_ext(&c, ext);
        PLACE_DAILY(c, place, look);
        if (c.align != a || !(aligns & (1 << a))) { continue; }
        ext = EXT_OF(c);
        for (int state = 0; state < 4; state++) {
            int hr = state & 1, hh = state >> 1;
            ViewSpec s = view_spec_resolve(c, hr, hh);
#if defined(PBL_ROUND)
            // round: an hourly graph, a 3-day and a 5-day one by turns.
            const uint8_t days[] = { 0, 3, 5 };
            s.graph_days = days[(wire + ext0 + a + state) % 3];
#endif
            MainLayout L = layout_compute_spec(BOUNDS, &s, m);
            bool top = s.top == TOP_BAND_RADAR || s.top == TOP_BAND_GRAPH
                       || (s.top == TOP_BAND_CALENDAR && (s.calendar_rows == 2 || s.calendar_rows == 3));
            printf("%d %u %u %u %u %d %d R %d", FAMILY, wire, ext, place, look, hr, hh, a);
#if defined(PBL_ROUND)
            printf("/%d", s.graph_days);
            print_rect(L.top_status, true);
#endif
            print_rect(L.top, top);
            print_rect(L.time, !s.clock_off);
            print_rect(L.status, s.status_upper != STATUS_SRC_NONE);
            print_rect(L.status_lower, s.status_lower != STATUS_SRC_NONE);
            print_rect(L.bottom, s.body != BODY_NONE);
#ifdef PBL_PLATFORM_EMERY
            print_rect(L.daily, s.daily != 0);   // emery: Daily summary's band
#endif
            printf("\n");
        }
    }
}

// The fit lines of one shape (a legacy-order view gets none: it always fits) and its R lines.
static void dump_shape(uint16_t wire, uint16_t ext, uint8_t place, uint16_t look, int aligns,
                       int flags, LayoutMetrics m) {
    ViewSpec c = view_spec_unpack(wire);
    view_spec_apply_ext(&c, ext);
    PLACE_DAILY(c, place, look);
    print_rects(wire, (uint16_t)(ext & ~(3u << 7)), place, look, aligns, m);
#ifdef PBL_PLATFORM_EMERY
    // emery: where Daily summary stands and how it meets the graph, in each data state.
    for (int state = 0; place && state < 4; state++) {
        const ViewSpec s = view_spec_resolve(c, state & 1, state >> 1);
        printf("%d %u %u %u %u %d %d X %d %d\n", FAMILY, wire, (unsigned) EXT_OF(c), place, look,
               state & 1, state >> 1, s.daily, layout_daily_join(&s));
    }
#endif
    if (!c.stacked) { return; }   // legacy order: always fits
    // Print the ext word as the watch normalised it (a fill drops the alignment) — what the
    // phone compiler sends.
    ext = EXT_OF(c);
    for (int state = 0; state < 4; state++) {
        int hr = state & 1, hh = state >> 1;
        ViewSpec s = view_spec_resolve(c, hr, hh);
        // Measure the block where it starts: alignment moves a stack nothing fills without
        // changing its height.
        s.align = ALIGN_TOP;
        MainLayout L = layout_compute_spec(BOUNDS, &s, m);
#if defined(PBL_ROUND)
        (void) flags;
        printf("%d %u %u %u %u %d %d F %d %d\n", FAMILY, wire, ext, place, look, hr, hh,
               keeps_rows(&s, &L, FC_FILL_ROWS, m.clock.centre_off),
               keeps_rows(&s, &L, 3, m.clock.centre_off));
#else
        int start = (flags >> 1) ? START_NOSTRIP : START_STRIP;
        bool top_fill = (s.top == TOP_BAND_RADAR || s.top == TOP_BAND_GRAPH)
                        && s.top_size == BAND_SIZE_FILL;
        bool body_fill = s.body != BODY_NONE && s.body_size == BAND_SIZE_DEFAULT;
        printf("%d %u %u %u %u %d %d ", FAMILY, wire, ext, place, look, hr, hh);
        if (top_fill || body_fill) {
            bool fc = top_fill ? (s.top == TOP_BAND_GRAPH && s.top_kind == TOP_GRAPH_FORECAST)
                               : (s.body == BODY_FORECAST);
            int fill_h = top_fill ? L.top.size.h : L.bottom.size.h;
            printf("F %d %d\n", fill_h >= FILL_ROWS(fc) * ROW, fill_h >= FC_FULL_ROWS(fc) * ROW);
        } else {
            int end = (s.body != BODY_NONE) ? L.bottom.origin.y + L.bottom.size.h : L.bottom.origin.y;
#ifdef PBL_PLATFORM_EMERY
            // emery: Daily summary after the body ends the block.
            if (s.daily && L.daily.origin.y + L.daily.size.h > end) {
                end = L.daily.origin.y + L.daily.size.h;
            }
#endif
            printf("%c %d\n", end >= FLOOR ? 'C' : 'N', end - start);
        }
#endif
    }
}

int main(void) {
    const struct { int tier, top, kind; } tops[] = {
        { 2, 1, 0 }, { 3, 1, 0 }, { 1, 0, 0 }, { 3, 2, 0 }, { 1, 3, 0 }, { 1, 3, 1 },
    };
    const int top_sizes[] = { 0, BAND_SIZE_2, BAND_SIZE_4, BAND_SIZE_FILL };
    const int bodies[] = { BODY_FORECAST, BODY_HEALTH_GRAPH, BODY_RADAR };
    const int body_sizes[] = { 0, BAND_SIZE_2, BAND_SIZE_3, BAND_SIZE_4 };   // 0 = fill
    const int rows[][2] = { { 0, 0 }, { 1, 0 }, { 0, 2 }, { 3, 2 } };
    LayoutMetrics m = {
        20,   // the DEVICE fc_band_h on both families (the fit table's statusFull)
#ifdef PBL_PLATFORM_EMERY
        { 2, 46 }
#else
        { 0, 35 }
#endif
    };
#ifdef PBL_PLATFORM_EMERY
    // emery: pass 0 the views without Daily summary, then one pass a place: before each of the
    // bands a view can show and after them all.
    const unsigned passes = 7;
#else
    const unsigned passes = 1;
#endif
    for (unsigned p = 0; p < passes; p++) {
        // Pass 0 places every band with every Position; the passes with Daily summary take fewer
        // shapes (two sizes a seat, the clock and the strip not both off) and two Positions.
        const bool all = p == 0;
        const int aligns = all ? 0xF : (1 << ALIGN_CLOCK) | (1 << ALIGN_BOTTOM);
        for (unsigned t = 0; t < sizeof(tops) / sizeof(tops[0]); t++) {
            bool sized = tops[t].top >= 2;
            for (unsigned ts = 0; ts < (sized ? 4u : 1u); ts++) {
                if (!all && ts != 0 && ts != 3) { continue; }
                for (int bi = -1; bi < 3; bi++) {
                    for (unsigned bs = 0; bs < (bi < 0 ? 1u : 4u); bs++) {
                        if (!all && bs != 0 && bs != 2) { continue; }
                        for (unsigned r = 0; r < 4; r++) {
                            for (int order = 0; order <= ORDER_LAST; order++) {
                                for (int flags = 0; flags < (all ? 4 : 3); flags++) {
                                    int body = bi < 0 ? BODY_NONE : bodies[bi];
                                    uint16_t wire = (uint16_t)((tops[t].tier << 8) | (tops[t].top << 6)
                                        | (body << 4) | (rows[r][0] << 2) | rows[r][1]
                                        | ((flags & 1) << 10) | ((flags >> 1) << 11) | (order << 12));
                                    uint16_t ext = (uint16_t)((bi < 0 ? 0 : body_sizes[bs])
                                        | ((sized ? top_sizes[ts] : 0) << 3)
                                        | (tops[t].kind << 6) | (ALIGN_TOP << 7));
#ifdef PBL_PLATFORM_EMERY
                                    const uint16_t look = p ? LOOKS[(p + order + r) % NLOOKS] : 0;
#else
                                    const uint16_t look = 0;
#endif
                                    dump_shape(wire, ext, (uint8_t) p, look, aligns, flags, m);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
#ifdef PBL_PLATFORM_EMERY
    // emery: every look's height.
    for (int look = 0; look < 0x800; look++) {
        printf("%d 0 0 0 %d 0 0 H %d\n", FAMILY, look, daily_summary_h((DailyLook) look));
    }
#endif
    return 0;
}
