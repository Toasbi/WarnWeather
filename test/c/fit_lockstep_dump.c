// Host dump for scripts/check-fit-lockstep.js: what the watch's ONE layout engine
// (layout.c layout_compute_spec) does with every custom shape the editor can size — each laid
// out in all four data states (radar / health present or missing) through the watch's own
// view_spec_resolve — so the phone's fit check (view-cycle.js stackFits: resolveForFit +
// stackNeed) can be compared with it line by line. Built once per screen family by
// scripts/test-c.sh. Line format: "<family> <wire> <ext> <look> <has_radar> <has_health> <kind>
// <v>", <look> Daily summary's (daily_summary.h DAILY_LOOK_*; 0 while the view has none):
//   N <need>  a stack with no fill band that ends above the floor: its exact block height;
//   F <0|1>   a stack with a fill band: whether the fill kept its floor (2 rows, 3 for the
//             forecast) — i.e. whether the view fits;
//   C <need>  a stack with no fill band that reaches the floor: the height it got (a lower
//             bound — it may have been cut).
// Legacy-order (preset-shaped) views get no fit line: they always fit.
// And for every shape — the preset-shaped ones too — in every data state and, for a stack
// nothing fills, every Position, the rows the engine placed each band on, for the settings
// page's pictures of the watch (settings/watch-layout.js stackLayout):
//   R <a> <top> <clock> <upper> <lower> <body>   each band "<y>,<h>", "-" for one the view
//             does not show; <a> the Position it was placed with (its ext word's align).
// On emery Daily summary over the clock (ext bits 13-14, docs/adr/0015) takes the top band's
// seat in every view with no top area, laid out in each of LOOKS' heights; and two kinds more:
//   X <place> every shape's place as the watch normalised it (view-cycle.js extFields);
//   H <h>     every look's height (view-cycle.js dailySummaryH), <wire> and <ext> 0.
#include <stdio.h>
#include "c/windows/layout.h"
#include "c/appendix/daily_summary.h"

#ifdef PBL_PLATFORM_EMERY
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

#ifdef PBL_PLATFORM_EMERY
#define EXT_OF(c) (uint16_t)((c).body_size | ((c).top_size << 3) | ((c).top_kind << 6) \
                             | ((c).align << 7) | ((c).daily << DAILY_PLACE_SHIFT))
#define SET_LOOK(s, look) ((s).daily_look = (look))
// emery: Daily summary's looks over the clock, one of each height the seat can take: 5 days with
// and without icons (49, 29), 3 days stacked beside the 15 px icons (43), 5 days stacked (63).
static const uint8_t LOOKS[] = {
    5 | DAILY_LOOK_ICONS, 5, 3 | DAILY_LOOK_ICONS | DAILY_LOOK_SMALL | DAILY_LOOK_STACKED,
    5 | DAILY_LOOK_ICONS | DAILY_LOOK_STACKED,
};
#else
#define EXT_OF(c) (uint16_t)((c).body_size | ((c).top_size << 3) | ((c).top_kind << 6) \
                             | ((c).align << 7))
#define SET_LOOK(s, look) ((void)(s), (void)(look))
#endif

// One band's placed rows, or "-" when the view does not show it.
static void print_rect(GRect r, bool shown) {
    if (shown) { printf(" %d,%d", r.origin.y, r.size.h); } else { printf(" -"); }
}

// The R lines of one shape: in each data state, placed with each Position the configured
// view keeps (a fill drops it, so a filling view is placed once, with its own).
static void print_rects(uint16_t wire, uint16_t ext0, uint8_t look, LayoutMetrics m) {
    for (int a = ALIGN_CLOCK; a <= ALIGN_BOTTOM; a++) {
        uint16_t ext = (uint16_t)(ext0 | (a << 7));
        ViewSpec c = view_spec_unpack(wire);
        view_spec_apply_ext(&c, ext);
        if (c.align != a) { continue; }
        ext = EXT_OF(c);
        for (int state = 0; state < 4; state++) {
            int hr = state & 1, hh = state >> 1;
            ViewSpec s = view_spec_resolve(c, hr, hh);
            SET_LOOK(s, look);
            MainLayout L = layout_compute_spec(BOUNDS, &s, m);
            bool top = s.top == TOP_BAND_RADAR || s.top == TOP_BAND_GRAPH
                       || (s.top == TOP_BAND_CALENDAR && (s.calendar_rows == 2 || s.calendar_rows == 3));
#ifdef PBL_PLATFORM_EMERY
            top = top || s.daily == DAILY_PLACE_CLOCK;   // emery: Daily summary's seat
#endif
            printf("%d %u %u %u %d %d R %d", FAMILY, wire, ext, look, hr, hh, a);
            print_rect(L.top, top);
            print_rect(L.time, !s.clock_off);
            print_rect(L.status, s.status_upper != STATUS_SRC_NONE);
            print_rect(L.status_lower, s.status_lower != STATUS_SRC_NONE);
            print_rect(L.bottom, s.body != BODY_NONE);
            printf("\n");
        }
    }
}

// The fit lines of one shape (a legacy-order view gets none: it always fits) and its R lines.
static void dump_shape(uint16_t wire, uint16_t ext, uint8_t look, int flags, LayoutMetrics m) {
    ViewSpec c = view_spec_unpack(wire);
    view_spec_apply_ext(&c, ext);
    print_rects(wire, (uint16_t)(ext & ~(3u << 7)), look, m);
    if (!c.stacked) { return; }   // legacy order: always fits
    // Print the ext word as the watch normalised it (a fill drops the alignment) — what the
    // phone compiler sends.
    ext = EXT_OF(c);
    for (int state = 0; state < 4; state++) {
        int hr = state & 1, hh = state >> 1;
        ViewSpec s = view_spec_resolve(c, hr, hh);
        SET_LOOK(s, look);
        // Measure the block where it starts: alignment moves a stack nothing fills without
        // changing its height.
        s.align = ALIGN_TOP;
        MainLayout L = layout_compute_spec(BOUNDS, &s, m);
        int start = (flags >> 1) ? START_NOSTRIP : START_STRIP;
        bool top_fill = (s.top == TOP_BAND_RADAR || s.top == TOP_BAND_GRAPH)
                        && s.top_size == BAND_SIZE_FILL;
        bool body_fill = s.body != BODY_NONE && s.body_size == BAND_SIZE_DEFAULT;
        printf("%d %u %u %u %d %d ", FAMILY, wire, ext, look, hr, hh);
        if (top_fill || body_fill) {
            bool fc = top_fill ? (s.top == TOP_BAND_GRAPH && s.top_kind == TOP_GRAPH_FORECAST)
                               : (s.body == BODY_FORECAST);
            int fill_h = top_fill ? L.top.size.h : L.bottom.size.h;
            printf("F %d\n", fill_h >= (fc ? 3 : 2) * ROW);
        } else {
            int end = (s.body != BODY_NONE) ? L.bottom.origin.y + L.bottom.size.h : L.bottom.origin.y;
            printf("%c %d\n", end >= FLOOR ? 'C' : 'N', end - start);
        }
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
    // emery: pass 0 the views without Daily summary, then one pass a look over the clock.
    const unsigned passes = 1 + sizeof(LOOKS) / sizeof(LOOKS[0]);
#else
    const unsigned passes = 1;
#endif
    for (unsigned p = 0; p < passes; p++) {
#ifdef PBL_PLATFORM_EMERY
        const uint8_t look = p ? LOOKS[p - 1] : 0;
        const uint16_t daily = p ? (uint16_t)(DAILY_PLACE_CLOCK << DAILY_PLACE_SHIFT) : 0;
#else
        const uint8_t look = 0;
        const uint16_t daily = 0;
#endif
        for (unsigned t = 0; t < sizeof(tops) / sizeof(tops[0]); t++) {
            if (p && tops[t].top != 0) { continue; }   // over the clock: no top area
            bool sized = tops[t].top >= 2;
            for (unsigned ts = 0; ts < (sized ? 4u : 1u); ts++) {
                for (int bi = -1; bi < 3; bi++) {
                    for (unsigned bs = 0; bs < (bi < 0 ? 1u : 4u); bs++) {
                        for (unsigned r = 0; r < 4; r++) {
                            for (int order = 0; order < 12; order++) {
                                for (int flags = 0; flags < 4; flags++) {
                                    int body = bi < 0 ? BODY_NONE : bodies[bi];
                                    uint16_t wire = (uint16_t)((tops[t].tier << 8) | (tops[t].top << 6)
                                        | (body << 4) | (rows[r][0] << 2) | rows[r][1]
                                        | ((flags & 1) << 10) | ((flags >> 1) << 11) | (order << 12));
                                    uint16_t ext = (uint16_t)((bi < 0 ? 0 : body_sizes[bs])
                                        | ((sized ? top_sizes[ts] : 0) << 3)
                                        | (tops[t].kind << 6) | (ALIGN_TOP << 7) | daily);
                                    dump_shape(wire, ext, look, flags, m);
#ifdef PBL_PLATFORM_EMERY
                                    // emery: every place's normalisation, once a shape.
                                    for (int place = 1; !p && order == 0 && flags == 0 && place <= 3;
                                         place++) {
                                        const uint16_t px = (uint16_t)(ext | (place << DAILY_PLACE_SHIFT));
                                        ViewSpec c = view_spec_unpack(wire);
                                        view_spec_apply_ext(&c, px);
                                        printf("%d %u %u 0 0 0 X %d\n", FAMILY, wire, px, c.daily);
                                    }
#endif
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
    for (int look = 0; look < 128; look++) {
        printf("%d 0 0 %d 0 0 H %d\n", FAMILY, look, daily_summary_h((uint8_t) look));
    }
#endif
    return 0;
}
