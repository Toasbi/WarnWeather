#include <stdio.h>
#include "c/appendix/daily_summary.h"

// Dumps daily_summary.h's rules for scripts/check-daily-summary-lockstep.js, which recomputes every
// line with the settings page's mirror (src/pkjs/layout/domain/daily-summary-look.js) and fails on
// any difference. Built with -DPBL_PLATFORM_EMERY, the only platform with Daily summary.
//
// A header line `CONST` with the header's constants, then one line per case:
//   L <look> = <days> <side> <icon_px> <lines> <text_h> <h> <wd> <icon> <hi> <lo>
//                                    daily_look_*, daily_summary_h, daily_summary_rows
//   C <days> <w> <graph_days> = <col_w>                       daily_summary_col_w
//   X <look> <col_x> <col_w> <wd> <hi> <bar> <lo> <icon> <icon_small>
//       = <icon_w> <numbers_w> <need> <x.wd> <x.icon> <x.hi> <x.bar> <x.lo>
//                                    daily_icon_w, daily_numbers_w, daily_summary_need, _x
//   F <look> <col_w> <n> <wd hi bar lo icon icon_small> * n = <fits> <fit>
//                                    daily_summary_fits, daily_summary_fit
//   T <start - today> <n> = <past>                            daily_summary_past
//   K <i> <start - origin> = <column>                         daily_summary_column
//   B <wire> <place> <joined> = <look>                        daily_summary_base_look
//   S <place> <look> <band_h> <joined> = <sum_y> <sum_h> <lead> <graph_y> <graph_h> <look> <ticks>
//                                    daily_summary_split
// and a last line `END <l> <c> <x> <f> <t> <k> <b> <s>`, the cases' counts, so a shrunken loop
// fails.

static int s_l, s_c, s_x, s_f, s_t, s_k, s_b, s_s;
static uint32_t s_seed = 12345;

// A width the watch could measure: 0 to `max` px, from a fixed sequence.
static int16_t next_w(int max) {
    s_seed = s_seed * 1103515245u + 12345u;
    return (int16_t)((s_seed >> 16) % (uint32_t)(max + 1));
}

static DailyWidths widths(void) {
    DailyWidths w;
    w.wd = next_w(40);
    w.hi = next_w(24);
    w.bar = next_w(5);
    w.lo = next_w(24);
    w.icon = (uint8_t) next_w(26);
    w.icon_small = (uint8_t) next_w(23);
    return w;
}

int main(void) {
    printf("CONST %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d\n",
           DAILY_LOOK_DAYS, DAILY_LOOK_ICONS, DAILY_LOOK_WIRE, DAILY_LOOK_SMALL, DAILY_LOOK_STACKED,
           DAILY_LOOK_NO_WD, DAILY_PLACE_NONE, DAILY_PLACE_CLOCK, DAILY_PLACE_OVER, DAILY_PLACE_UNDER,
           DAILY_PLACE_SHIFT, DAILY_FONT_H, DAILY_PAD, DAILY_GAP, DAILY_ICON_GAP, DAILY_ICON_PX,
           DAILY_ICON_SMALL_PX, DAILY_FIT_PAD, DAILY_GRAPH_GAP, DAILY_GRAPH_FOOT, DAILY_GRAPH_TICKS,
           DAILY_PLOT_MIN, DAILY_SUMMARY_DAY_S, DAILY_SUMMARY_NOON_S, status_cap_h(DAILY_FONT_H),
           status_ink_top(DAILY_FONT_H));
    // Every look a byte's low seven bits name.
    for (int look = 0; look < 128; ++look) {
        const DailyRows r = daily_summary_rows((uint8_t) look);
        printf("L %d = %d %d %d %d %d %d %d %d %d %d\n", look, daily_look_days((uint8_t) look),
               daily_look_side((uint8_t) look) ? 1 : 0, daily_look_icon_px((uint8_t) look),
               daily_look_lines((uint8_t) look), daily_look_text_h((uint8_t) look),
               daily_summary_h((uint8_t) look), r.wd, r.icon, r.hi, r.lo);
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
    // Each look over columns of every width the screen gives, with widths of every size.
    for (int look = 0; look < 128; ++look) {
        for (int col_w = 20; col_w <= 70; col_w += 5) {
            for (int k = 0; k < 6; ++k) {
                const DailyWidths w = widths();
                const int col_x = next_w(160);
                const DailyX x = daily_summary_x(&w, (uint8_t) look, col_x, col_w);
                printf("X %d %d %d %d %d %d %d %d %d = %d %d %d %d %d %d %d %d\n", look, col_x, col_w,
                       w.wd, w.hi, w.bar, w.lo, w.icon, w.icon_small, daily_icon_w(&w, (uint8_t) look),
                       daily_numbers_w(&w, (uint8_t) look), daily_summary_need(&w, (uint8_t) look),
                       x.wd, x.icon, x.hi, x.bar, x.lo);
                ++s_x;
            }
        }
    }
    // The fit of 1 to 5 days over the looks the wire and the watch's bits name.
    for (int look = 0; look < 128; ++look) {
        for (int col_w = 24; col_w <= 68; col_w += 4) {
            for (int n = 1; n <= DAILY_SUMMARY_DAYS_MAX; ++n) {
                DailyWidths w[DAILY_SUMMARY_DAYS_MAX];
                printf("F %d %d %d", look, col_w, n);
                for (int i = 0; i < n; ++i) {
                    w[i] = widths();
                    printf(" %d %d %d %d %d %d", w[i].wd, w[i].hi, w[i].bar, w[i].lo, w[i].icon,
                           w[i].icon_small);
                }
                printf(" = %d %d\n", daily_summary_fits(w, n, (uint8_t) look, col_w) ? 1 : 0,
                       daily_summary_fit((uint8_t) look, w, n, col_w));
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
    for (int wire = 0; wire < 256; ++wire) {
        for (int place = 0; place <= 3; ++place) {
            for (int joined = 0; joined <= 1; ++joined) {
                printf("B %d %d %d = %d\n", wire, place, joined,
                       daily_summary_base_look((uint8_t) wire, (uint8_t) place, joined));
                ++s_b;
            }
        }
    }
    for (int place = DAILY_PLACE_OVER; place <= DAILY_PLACE_UNDER; ++place) {
        for (int look = 0; look < 128; ++look) {
            for (int band_h = 0; band_h <= 230; band_h += 3) {
                for (int joined = 0; joined <= 1; ++joined) {
                    const DailySplit s = daily_summary_split((uint8_t) place, (uint8_t) look, band_h, joined);
                    printf("S %d %d %d %d = %d %d %d %d %d %d %d\n", place, look, band_h, joined, s.sum_y,
                           s.sum_h, s.lead, s.graph_y, s.graph_h, s.look, s.ticks_only ? 1 : 0);
                    ++s_s;
                }
            }
        }
    }
    printf("END %d %d %d %d %d %d %d %d\n", s_l, s_c, s_x, s_f, s_t, s_k, s_b, s_s);
    return 0;
}
