// Host-compiled pin of emery's hourly forecast grid (docs/adr/0014: the days graph's 3-hour
// step became an argument where the hourly code wrote 3600 s, and today's graphs must stay
// pixel-identical). Every result the hourly graph takes from the step, over a sweep of spans,
// plot widths, start hours, zones and sun-event pairs, folds into one FNV-1a hash per part,
// recorded before the step became an argument: the one slot/time mapping (slot_x.h
// slot_time_x), the hour axis's marks and labels (forecast_grid.c
// forecast_grid_fill_axis_span), and the night bands (forecast_night.h compute_night_segments
// and build_night_bands, over the graph's end forecast_layer.c computes). A change that moves
// any hourly pixel these decide changes a hash.
//
// The unity pattern of forecast_span_test.c: forecast_grid.c and forecast_night.h are
// #included, so <stdio.h> comes first; config_axis_hour and the two sun-event reads
// forecast_night.h calls are defined here over the case's pair.
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "c/appendix/config.h"
int config_axis_hour(int hour) { return hour % 24; }

// The case's sun-event pair (persist.h SUN_EVENTS): two times and the first one's type.
static time_t s_sun[2];
static int s_sun_type;
int persist_get_sun_event_times(time_t *buffer, const size_t buffer_size) {
    const size_t n = buffer_size < 2 ? buffer_size : 2;
    memcpy(buffer, s_sun, n * sizeof(time_t));
    return (int)(n * sizeof(time_t));
}
int persist_get_sun_event_start_type(void) { return s_sun_type; }

#include "c/appendix/forecast_grid.c"
#include "c/layers/forecast_night.h"

static int s_failures = 0;
#define CHECK(cond, ...) do { if (!(cond)) { printf("FAIL %s:%d: ", __FILE__, __LINE__); \
    printf(__VA_ARGS__); printf("\n"); s_failures++; } } while (0)

static uint32_t fnv(uint32_t h, int32_t v) {
    for (int i = 0; i < 4; ++i) {
        h ^= (uint32_t)((v >> (8 * i)) & 0xFF);
        h *= 16777619u;
    }
    return h;
}

#define FNV_START 2166136261u
#define HOUR_S 3600

static void set_zone(const char *tz) {
    setenv("TZ", tz, 1);
    tzset();
}

// The hourly spans the phone sends: 12 h's 14, 24 h's 24 and 26, the long span's feeds.
static const int SPANS[] = { 2, 14, 15, 24, 25, 26, 27, 40, 48, 49, 60, 68 };
#define N_SPANS ((int)(sizeof(SPANS) / sizeof(SPANS[0])))
// The zones: UTC, and one whose clocks jump at 03:00 (forecast_span_test.c's).
static const char *const ZONES[] = { "UTC0", "XST-1XDT,M3.5.0/3,M10.5.0/4" };
// Start times: 2026-06-10 00:00 UTC, then hours on from it, the fall back and the spring
// forward of the second zone.
static const time_t STARTS[] = { 1781049600, 1781049600 + 5 * HOUR_S, 1781049600 + 14 * HOUR_S,
                                 1781049600 + 23 * HOUR_S, 1792879200, 1792879200 - 7 * HOUR_S,
                                 1774738800, 1774738800 - 20 * HOUR_S };
#define N_STARTS ((int)(sizeof(STARTS) / sizeof(STARTS[0])))

static uint32_t hash_mapping(void) {
    uint32_t h = FNV_START;
    for (int p = 3; p <= 16; ++p) {
        for (int32_t secs = 0; secs <= FORECAST_MAX_ENTRIES * HOUR_S; secs += 97) {
            h = fnv(h, slot_time_x(SLOT_X_PITCH_Q(p), secs, 3600));
        }
    }
    return h;
}

static uint32_t hash_axis(void) {
    uint32_t h = FNV_START;
    ChartAxisSlot slots[FORECAST_MAX_ENTRIES];
    memset(slots, 0x55, sizeof(slots));
    for (int z = 0; z < 2; ++z) {
        set_zone(ZONES[z]);
        for (int k = 0; k < N_SPANS; ++k) {
            for (int w = 145; w <= 200; w += 5) {
                const ForecastSpan s = forecast_span(SPANS[k], w);
                for (int t = 0; t < N_STARTS; ++t) {
                    for (int f = 0; f < 4; ++f) {
                        forecast_grid_fill_axis_span(slots, s, STARTS[t], 3600, 200 - w - 2, -2, 197,
                                                     f & 1, (f & 2) != 0);
                        for (int i = 0; i < s.slots; ++i) {
                            h = fnv(h, slots[i].tick);
                            for (const char *c = slots[i].label; *c; ++c) { h = fnv(h, *c); }
                            h = fnv(h, -1);
                        }
                    }
                }
            }
        }
    }
    set_zone("UTC0");
    return h;
}

static uint32_t hash_nights(void) {
    uint32_t h = FNV_START;
    ChartBand bands[FORECAST_NIGHTS_MAX];
    // Sun-event pairs around the first start: a sunset then a sunrise, a sunrise then a
    // sunset, and a polar pair whose far event lies 5 days out (sun-events.js).
    const time_t base = 1781049600;
    const time_t pairs[][2] = { { base + 19 * HOUR_S, base + 29 * HOUR_S },
                                { base + 5 * HOUR_S, base + 21 * HOUR_S },
                                { base + 15 * HOUR_S, base + 15 * HOUR_S + 5 * 24 * HOUR_S },
                                { base - 3 * HOUR_S, base + 9 * HOUR_S } };
    const int types[] = { 1, 0, 1, 1 };
    for (int pr = 0; pr < 4; ++pr) {
        s_sun[0] = pairs[pr][0];
        s_sun[1] = pairs[pr][1];
        s_sun_type = types[pr];
        for (int k = 0; k < N_SPANS; ++k) {
            for (int w = 145; w <= 200; w += 11) {
                const ForecastSpan s = forecast_span(SPANS[k], w);
                const int n = SPANS[k];   // the hours sent (ds->num_entries)
                for (int t = 0; t < 4; ++t) {
                    // forecast_layer.c: the graph ends n - 1 + FORECAST_NIGHT_PAST_LAST hours on.
                    const time_t start = STARTS[t];
                    const time_t end = start + (n - 1 + FORECAST_NIGHT_PAST_LAST) * HOUR_S;
                    const NightSegments seg = compute_night_segments(start, end, FORECAST_NIGHT_LAST_DAY);
                    const int nb = build_night_bands(bands, FORECAST_NIGHTS_MAX, &seg,
                                                     (int16_t)(200 - w - 2), 198,
                                                     forecast_span_pitch_q(s), 3600, start, end);
                    h = fnv(h, nb);
                    for (int i = 0; i < nb; ++i) {
                        h = fnv(h, bands[i].x0);
                        h = fnv(h, bands[i].x1);
                    }
                }
            }
        }
    }
    return h;
}

int main(void) {
    set_zone("UTC0");
    // Recorded on today's hourly code, before the step became an argument (p1-watch 4baa9fb9).
    const uint32_t mapping = hash_mapping(), axis = hash_axis(), nights = hash_nights();
    CHECK(mapping == 0xff780726u, "the slot/time mapping: 0x%08x", (unsigned)mapping);
    CHECK(axis == 0xc21d81b9u, "the hour axis: 0x%08x", (unsigned)axis);
    CHECK(nights == 0x7a1e294du, "the night bands: 0x%08x", (unsigned)nights);
    if (s_failures) {
        printf("forecast_hourly_pin_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("forecast_hourly_pin_test OK\n");
    return 0;
}
