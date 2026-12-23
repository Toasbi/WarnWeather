#include <stdio.h>
#include "c/appendix/forecast_days.h"

// Dumps forecast_days.h's results for scripts/check-forecast-days-lockstep.js, which recomputes
// every line with the settings page's mirror (src/pkjs/forecast-graphs/domain/days-graph.js) and
// fails on any difference. Built with -DPBL_PLATFORM_EMERY, the only platform with days graphs.
//
// A header line `CONST` with the header's constants, then one line per case:
//   C <hours> = <days>                                       forecast_days_count
//   S <days> <n> <w> = <pitch> <pad> <gap> <slots> <bar_pad> <bar> <tick_w> <day_w>
//                                                            forecast_days_pitch, _pad, _gap, _span,
//                                                            _day_w
//   M <i> <hour> <new_day> = <mark>                          forecast_days_mark
//   W <d> <pitch> <w> = <0|1>                                forecast_days_whole
//   T <now - start> <n> = <past>                             forecast_days_past
//   P <argb> = <argb>                                        forecast_days_past_argb
// and a last line `END <c> <s> <m> <w> <t> <p>`, the cases' counts, so a shrunken loop fails.

static int s_c, s_s, s_m, s_w, s_t, s_p;

int main(void) {
    printf("CONST %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d\n", FORECAST_DAYS_STEP_H,
           (int)FORECAST_DAYS_STEP_S, FORECAST_DAYS_STEPS_PER_DAY, FORECAST_DAYS_STEPS_MAX,
           FORECAST_DAYS_MAX, FORECAST_DAYS_PITCH_MIN, FORECAST_DAYS_TICK_W, FORECAST_DAYS_PAD,
           FORECAST_DAYS_PAD_FROM, FORECAST_DAYS_TICK_H,
           FORECAST_DAYS_NIGHT_LAST_DAY, FORECAST_MAX_ENTRIES, FORECAST_MARK_NONE,
           FORECAST_MARK_TICK, FORECAST_MARK_LABEL);
    for (int hours = 0; hours <= 255; ++hours) {
        printf("C %d = %d\n", hours, forecast_days_count(hours));
        ++s_c;
    }
    // Every days count an hours byte can name, every plot width up to past the screen's, and the
    // series' lengths a days graph can hold.
    for (int days = 0; days <= FORECAST_DAYS_MAX; ++days) {
        for (int n = 2; n <= FORECAST_DAYS_STEPS_MAX; n += 13) {
            for (int w = 0; w <= 260; ++w) {
                const int pitch = forecast_days_pitch(days, w);
                const ForecastSpan s = forecast_days_span(days, n, w);
                printf("S %d %d %d = %d %d %d %d %d %d %d %d\n", days, n, w, pitch,
                       forecast_days_pad(pitch), forecast_days_gap(pitch), s.slots, s.bar_pad,
                       s.bar_w, s.tick_w, forecast_days_day_w(pitch));
                ++s_s;
            }
        }
    }
    for (int i = 0; i <= FORECAST_DAYS_STEPS_MAX; ++i) {
        for (int hour = 0; hour < 24; ++hour) {
            for (int new_day = 0; new_day <= 1; ++new_day) {
                printf("M %d %d %d = %d\n", i, hour, new_day, forecast_days_mark(i, hour, new_day));
                ++s_m;
            }
        }
    }
    for (int d = 0; d <= FORECAST_DAYS_MAX; ++d) {
        for (int pitch = FORECAST_DAYS_PITCH_MIN; pitch <= 30; ++pitch) {
            for (int w = 0; w <= 260; w += 4) {
                printf("W %d %d %d = %d\n", d, pitch, w, forecast_days_whole(d, pitch, w) ? 1 : 0);
                ++s_w;
            }
        }
    }
    // Now from a day before the first step to past the longest series' end, on a step's edges
    // and between them.
    const time_t start = 1765062000;   // a local midnight, any: the rule reads the difference
    static const int ns[] = { 0, 1, 2, 5, 26, 40, FORECAST_DAYS_STEPS_MAX };
    for (int32_t dt = -86400; dt <= 130 * 3600; dt += 900) {
        for (unsigned k = 0; k < sizeof(ns) / sizeof(ns[0]); ++k) {
            printf("T %ld %d = %d\n", (long)dt, ns[k], forecast_days_past(start + dt, start, ns[k]));
            ++s_t;
        }
    }
    // Every opaque color.
    for (int argb = 0xC0; argb <= 0xFF; ++argb) {
        printf("P %d = %d\n", argb, forecast_days_past_argb((uint8_t) argb));
        ++s_p;
    }
    printf("END %d %d %d %d %d %d\n", s_c, s_s, s_m, s_w, s_t, s_p);
    return 0;
}
