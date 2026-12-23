#include <stdio.h>
#include "c/appendix/daily_summary.h"

// Dumps daily_summary.h's rules for scripts/check-daily-summary-lockstep.js, which recomputes every
// line with the settings page's mirror (src/pkjs/layout/domain/daily-summary-look.js) and fails on
// any difference. Built with -DPBL_PLATFORM_EMERY, the only platform with Daily summary.
//
// A header line `CONST` with the header's constants, then one line per case:
//   L <look> = <days> <side> <icon_px> <wd_h> <num_h> <look_h> <h> <gap> <icon_gap> <gapped>
//              <tall> <start> <bold> <wd> <icon> <hi> <lo>
//                                    daily_look_*, daily_summary_h, daily_summary_bold,
//                                    daily_summary_rows
//   C <days> <w> <graph_days> = <col_w>                       daily_summary_col_w
//   X <look> <col_x> <col_w> <wd> <hi> <bar> <lo> <icon> <icon_small> <icon_smallest> <hi_minus>
//     <lo_minus>
//       = <icon_px> <icon_w> <numbers_w> <need> <x.wd> <x.icon> <x.icon_px> <x.hi> <x.bar> <x.lo>
//         <block> <hang> <aligned_need> <aligns> <hi_col> <lo_col>
//                                    daily_day_icon_px, daily_icon_w_at, daily_numbers_w,
//                                    daily_summary_need, _x, daily_block_w, daily_hang,
//                                    daily_aligned_need_at and daily_aligns_at at the day's box,
//                                    daily_column_number_x of its high and its low
//   F <look> <col_w> <n> <wd hi bar lo icon icon_small icon_smallest hi_minus lo_minus> * n
//       = <fits> <with_gap> <fit> <icon_px> * n
//                                    daily_summary_fits, daily_summary_with_gap,
//                                    daily_summary_fit, and each day's icon box in the fitted
//                                    look (daily_day_icon_px)
//   T <start - today> <n> = <past>                            daily_summary_past
//   K <i> <start - origin> = <column>                         daily_summary_column
//   W <wire> <screen> = <place> <look>                        daily_wire_place, daily_wire_look
//   B <set> <look> <join> <graph_days> = <ticks_only>         daily_summary_ticks_only
//   P <look> <graph_h> <ticks_only> = <look>                  daily_summary_plot_look
//   S <screen> <days> <icons> <weekdays> <bold> <stack> = <look> <bold>
//                                     daily_wire_look of a screen's setting as the phone sends
//                                     it (its Bold values on bit 19 + screen, its Stack high and
//                                     low on bit 22 + screen), the look the settings page's fit
//                                     check counts (view-cycle.js dailyLookOf), and
//                                     daily_summary_bold
// and a last line `END <l> <c> <x> <f> <t> <k> <w> <b> <p> <s>`, the cases' counts, so a shrunken
// loop fails.

static int s_l, s_c, s_x, s_f, s_t, s_k, s_w, s_b, s_p, s_s;
static uint32_t s_seed = 12345;

// A width the watch could measure: 0 to `max` px, from a fixed sequence.
static int16_t next_w(int max) {
    s_seed = s_seed * 1103515245u + 12345u;
    return (int16_t)((s_seed >> 16) % (uint32_t)(max + 1));
}

static DailyWidths widths(void) {
    DailyWidths w;
    w.wd = next_w(40);
    w.hi = next_w(30);
    w.bar = next_w(5);
    w.lo = next_w(30);
    w.icon = (uint8_t) next_w(26);
    w.icon_small = (uint8_t) next_w(23);
    w.icon_smallest = (uint8_t) next_w(20);
    // A minus before about half the numbers, up to 7 px and never wider than its number.
    w.hi_minus = (uint8_t)(next_w(1) ? daily_min(next_w(7), w.hi) : 0);
    w.lo_minus = (uint8_t)(next_w(1) ? daily_min(next_w(7), w.lo) : 0);
    return w;
}

// Every look a DailyLook names: the setting's bits, the watch's and the gap (bits 0 to 10).
#define LOOKS 0x800

int main(void) {
    printf("CONST %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d"
           " %d %d %d %d %d %d %d %d %d %d %d %d\n",
           DAILY_LOOK_DAYS, DAILY_LOOK_ICONS, DAILY_LOOK_SET, DAILY_LOOK_SMALL, DAILY_LOOK_STACKED,
           DAILY_LOOK_NO_WD, DAILY_LOOK_BESIDE, DAILY_LOOK_BOLD, DAILY_LOOK_GAP, DAILY_LOOK_GAP_SHIFT,
           DAILY_GAP_MAX, DAILY_WIRE_BITS, DAILY_WIRE_PLACE, DAILY_WIRE_3DAYS, DAILY_WIRE_ICONS_OFF,
           DAILY_WIRE_WD_OFF, DAILY_WIRE_BOLD, DAILY_WIRE_STACKED, DAILY_WIRE_MASK, DAILY_JOIN_NONE,
           DAILY_JOIN_OVER,
           DAILY_JOIN_UNDER, DAILY_FONT_H,
           DAILY_PAD, DAILY_GAP, DAILY_ICON_GAP, DAILY_ICON_PX, DAILY_ICON_SMALL_PX,
           DAILY_ICON_SMALLEST_PX, DAILY_ICON_STEP, DAILY_FIT_PAD,
           DAILY_GRAPH_GAP, DAILY_GRAPH_FOOT, DAILY_GRAPH_TICKS, DAILY_PLOT_MIN, DAILY_SUMMARY_DAY_S,
           DAILY_SUMMARY_NOON_S, status_cap_h(DAILY_FONT_H), status_ink_top(DAILY_FONT_H));
    // Every look.
    for (int look = 0; look < LOOKS; ++look) {
        const DailyLook k = (DailyLook) look;
        const DailyRows r = daily_summary_rows(k);
        printf("L %d = %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d\n", look, daily_look_days(k),
               daily_look_side(k) ? 1 : 0, daily_look_icon_px(k), daily_look_wd_h(k), daily_look_num_h(k),
               daily_look_h(k), daily_summary_h(k), daily_look_gap(k), daily_look_icon_gap(k),
               daily_look_gapped(k) ? 1 : 0, daily_look_tall(k), daily_look_first(k),
               daily_summary_bold(k) ? 1 : 0, r.wd, r.icon, r.hi, r.lo);
        ++s_l;
    }
    // Every days count, piece width up to past the screen's, and graph beside it.
    for (int days = 0; days <= 6; ++days) {
        for (int w = 0; w <= 260; ++w) {
            for (int g = 0; g <= 6; ++g) {
                printf("C %d %d %d = %d\n", days, w, g, daily_summary_col_w(days, w, g));
                ++s_c;
            }
        }
    }
    // Each look over columns of every width a screen gives (81 px a day: 3 days on the Pebble Round
    // 2), with widths of every size.
    for (int look = 0; look < LOOKS; ++look) {
        const DailyLook k = (DailyLook) look;
        for (int col_w = 20; col_w <= 85; col_w += 5) {
            for (int j = 0; j < 2; ++j) {
                const DailyWidths w = widths();
                const int col_x = next_w(160);
                const DailyX x = daily_summary_x(&w, k, col_x, col_w);
                const int px = daily_day_icon_px(&w, k, col_w);
                printf("X %d %d %d %d %d %d %d %d %d %d %d %d = %d %d %d %d %d %d %d %d %d %d %d %d %d %d"
                       " %d %d\n", look, col_x, col_w, w.wd, w.hi, w.bar, w.lo, w.icon, w.icon_small,
                       w.icon_smallest, w.hi_minus, w.lo_minus, px, daily_icon_w_at(&w, px),
                       daily_numbers_w(&w, k), daily_summary_need(&w, k, col_w), x.wd, x.icon, x.icon_px,
                       x.hi, x.bar, x.lo, daily_block_w(&w), daily_hang(&w), daily_aligned_need_at(&w, k, px),
                       daily_aligns_at(&w, k, px, col_w) ? 1 : 0,
                       daily_column_number_x(w.hi, w.hi_minus, col_x, col_w),
                       daily_column_number_x(w.lo, w.lo_minus, col_x, col_w));
                ++s_x;
            }
        }
    }
    // The fit of 1 to 5 days over the looks the wire and the watch's bits name: every look without
    // a gap, and every seventh with one (the fit drops it first).
    for (int look = 0; look < LOOKS; look += look < 0x200 ? 1 : 7) {
        const DailyLook k = (DailyLook) look;
        for (int col_w = 24; col_w <= 84; col_w += 4) {
            for (int n = 1; n <= DAILY_SUMMARY_DAYS_MAX; ++n) {
                DailyWidths w[DAILY_SUMMARY_DAYS_MAX];
                printf("F %d %d %d", look, col_w, n);
                for (int i = 0; i < n; ++i) {
                    w[i] = widths();
                    printf(" %d %d %d %d %d %d %d %d %d", w[i].wd, w[i].hi, w[i].bar, w[i].lo, w[i].icon,
                           w[i].icon_small, w[i].icon_smallest, w[i].hi_minus, w[i].lo_minus);
                }
                const DailyLook fit = daily_summary_fit(k, w, n, col_w);
                printf(" = %d %d %d", daily_summary_fits(w, n, k, col_w) ? 1 : 0,
                       daily_summary_with_gap(k, w, n, col_w), fit);
                for (int i = 0; i < n; ++i) { printf(" %d", daily_day_icon_px(&w[i], fit, col_w)); }
                printf("\n");
                ++s_f;
            }
        }
    }
    // Today from two days before the first day to past the last, on and between the hours.
    const uint32_t start = 1765062000;   // a local midnight, any: the rules read the differences
    for (int32_t dt = -2 * 86400; dt <= 7 * 86400; dt += 1800) {
        for (int n = 0; n <= DAILY_SUMMARY_DAYS_MAX; ++n) {
            printf("T %ld %d = %d\n", (long) dt, n, daily_summary_past(start, n, (uint32_t)(start - dt)));
            ++s_t;
        }
    }
    for (int i = 0; i < DAILY_SUMMARY_DAYS_MAX; ++i) {
        for (int32_t dt = -3 * 86400; dt <= 3 * 86400; dt += 1800) {
            printf("K %d %ld = %d\n", i, (long) dt, daily_summary_column(start, i, (uint32_t)(start - dt)));
            ++s_k;
        }
    }
    // Every screen's 4 bits beside the screens' icons, weekdays, bold and stacked bits, the retired
    // bit 12 and the bits above them; then the whole word, past it and every bit.
    static const uint32_t EDGES[] = { 0x1000, 0x7EFFF, 0x7FFFF, 0x80000, 0x3FEFFF, 0x3FFFFF, 0x400000,
                                      0x800000, 0x1000000, 0x1FFEFFF, 0x1FFFFFF, 0x2000000,
                                      0xFFFFFFFFu };
    const int n_edges = (int)(sizeof(EDGES) / sizeof(EDGES[0]));
    for (int k = -n_edges; k < 0x2000000; k = k < 0 ? k + 1 : k + 1447) {
        const uint32_t word = k < 0 ? EDGES[k + n_edges] : (uint32_t) k;
        for (int screen = 0; screen < 3; ++screen) {
            printf("W %lu %d = %d %d\n", (unsigned long) word, screen, daily_wire_place(word, screen),
                   daily_wire_look(word, screen));
            ++s_w;
        }
    }
    // Every look beside every graph, the screen's look (`set`) the setting's bits of it, with its
    // Weekdays on and off, at 5 days and at 3.
    for (int look = 0; look < LOOKS; ++look) {
        for (int s = 0; s < 4; ++s) {
            const int set = (look & DAILY_LOOK_SET & ~(DAILY_LOOK_DAYS | DAILY_LOOK_NO_WD))
                            | ((s & 1) ? DAILY_LOOK_NO_WD : 0) | ((s & 2) ? 3 : 5);
            for (int join = DAILY_JOIN_NONE; join <= DAILY_JOIN_UNDER; ++join) {
                for (int g = 0; g <= 6; ++g) {
                    printf("B %d %d %d %d = %d\n", set, look, join, g,
                           daily_summary_ticks_only((DailyLook) set, (DailyLook) look, (uint8_t) join, g)
                           ? 1 : 0);
                    ++s_b;
                }
            }
        }
    }
    // Every look of the low seven bits over every graph height; with the bits above them (the
    // icon beside, Bold values, the gap), over the heights round the threshold.
    static const int HIGH[] = { 0, 0x80, 0x100, 0x200, 0x480, 0x780 };
    for (unsigned hb = 0; hb < sizeof(HIGH) / sizeof(HIGH[0]); ++hb) {
        for (int low = 0; low < 128; ++low) {
            const int look = HIGH[hb] | low;
            for (int graph_h = 0; graph_h <= (hb ? 60 : 230); ++graph_h) {
                for (int ticks = 0; ticks <= 1; ++ticks) {
                    printf("P %d %d %d = %d\n", look, graph_h, ticks,
                           daily_summary_plot_look((DailyLook) look, graph_h, ticks));
                    ++s_p;
                }
            }
        }
    }
    // Each screen's setting as the phone sends it (layout/domain/daily-summary.js clayWord), in
    // place 1: its days, its Weather icons and Weekdays (their bits set for off), and its Bold
    // values and Stack high and low (their bits set for on).
    for (int screen = 0; screen < 3; ++screen) {
        for (int days = 3; days <= 5; days += 2) {
            for (int icons = 0; icons <= 1; ++icons) {
                for (int wd = 0; wd <= 1; ++wd) {
                    for (int bold = 0; bold <= 1; ++bold) {
                        for (int stack = 0; stack <= 1; ++stack) {
                            const uint32_t wire =
                                ((uint32_t)(1 | (days == 3 ? DAILY_WIRE_3DAYS : 0)) << (DAILY_WIRE_BITS * screen))
                                | (icons ? 0 : (uint32_t) DAILY_WIRE_ICONS_OFF << screen)
                                | (wd ? 0 : (uint32_t) DAILY_WIRE_WD_OFF << screen)
                                | (bold ? (uint32_t) DAILY_WIRE_BOLD << screen : 0)
                                | (stack ? (uint32_t) DAILY_WIRE_STACKED << screen : 0);
                            const DailyLook look = daily_wire_look(wire, screen);
                            printf("S %d %d %d %d %d %d = %d %d\n", screen, days, icons, wd, bold, stack, look,
                                   daily_summary_bold(look) ? 1 : 0);
                            ++s_s;
                        }
                    }
                }
            }
        }
    }
    printf("END %d %d %d %d %d %d %d %d %d %d\n", s_l, s_c, s_x, s_f, s_t, s_k, s_w, s_b, s_p, s_s);
    return 0;
}
