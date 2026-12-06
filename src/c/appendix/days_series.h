#pragma once
// The days series (emery only; docs/adr/0014-the-days-graph-has-a-series-of-its-own.md, "The
// days series on the wire"): the 3-hourly forecast a days graph draws, DAYS_SERIES_UINT8 as
// sent. The layout's readers are pure and SDK-free, so the host suite pins them
// (test/c/days_series_test.c); days_series.c keeps the series in RAM and in persist.
//
//   [0]      n, the values per trend, DAYS_SERIES_N_MIN .. DAYS_SERIES_N_MAX
//   [1]      the step in hours: DAYS_SERIES_STEP_H
//   [2]      the trends sent, one bit each: bit 0 the temperature, 1 SECOND, 2 THIRD,
//            3 FOURTH, 4 FIFTH, 5 the spare trend, 6 the rain bars. Bits 0 to 5 are the
//            graph style record's map values (graph_style.h: 1-4 SECOND..FIFTH, 5 spare)
//   [3..6]   the first value's time: today's local midnight, uint32 LE epoch seconds
//   [7..8]   the lowest temperature over the series, int16 LE, °F (as TEMP_MIN)
//   [9..10]  the highest, int16 LE, °F (as TEMP_MAX)
//   [11..]   n bytes for each trend sent, in bit order, 0..250 as the hourly trends
//
// An empty tuple clears the series; a malformed one is refused whole (app_message.c), so the
// last good one stays.
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#if defined(PBL_PLATFORM_EMERY)
#define DAYS_SERIES_HEADER    11
#define DAYS_SERIES_N_MIN     2
#define DAYS_SERIES_N_MAX     41    // forecast_days.h FORECAST_DAYS_STEPS_MAX
#define DAYS_SERIES_STEP_H    3     // forecast_days.h FORECAST_DAYS_STEP_H
#define DAYS_SERIES_TRENDS    7
#define DAYS_SERIES_MASK_ALL  0x7F
#define DAYS_SERIES_BIT_TEMP  0
#define DAYS_SERIES_BIT_BARS  6
// emery: the largest tuple: 11 + 7 * 41 = 298 B.
#define DAYS_SERIES_MAX_BYTES (DAYS_SERIES_HEADER + DAYS_SERIES_TRENDS * DAYS_SERIES_N_MAX)

/** emery: the set bits of `mask` (7 at most). */
static inline int days_series_bits(uint8_t mask) {
    int k = 0;
    for (; mask; mask &= (uint8_t)(mask - 1)) { ++k; }
    return k;
}

/**
 * emery: whether `len` bytes are a whole days series: n 2..41, the step 3, the trend bits 0..6
 * only, and exactly n bytes for each trend sent after the header. An empty tuple (len 0) is
 * not a series: it clears it (the caller's).
 */
static inline bool days_series_valid(const uint8_t *d, int len) {
    if (!d || len < DAYS_SERIES_HEADER) { return false; }
    const int n = d[0];
    if (n < DAYS_SERIES_N_MIN || n > DAYS_SERIES_N_MAX || d[1] != DAYS_SERIES_STEP_H
            || (d[2] & ~DAYS_SERIES_MASK_ALL)) {
        return false;
    }
    return len == DAYS_SERIES_HEADER + n * days_series_bits(d[2]);
}

/** emery: the values per trend of a valid series. */
static inline int days_series_n(const uint8_t *d) {
    return d[0];
}

/** emery: the first value's time, epoch seconds. */
static inline uint32_t days_series_start(const uint8_t *d) {
    return (uint32_t)d[3] | ((uint32_t)d[4] << 8) | ((uint32_t)d[5] << 16)
           | ((uint32_t)d[6] << 24);
}

/** emery: the lowest temperature over the series, °F. */
static inline int days_series_temp_min(const uint8_t *d) {
    return (int16_t)(uint16_t)(d[7] | (d[8] << 8));
}

/** emery: the highest, °F. */
static inline int days_series_temp_max(const uint8_t *d) {
    return (int16_t)(uint16_t)(d[9] | (d[10] << 8));
}

/**
 * emery: the n bytes of trend `bit` (DAYS_SERIES_BIT_TEMP .. DAYS_SERIES_BIT_BARS) of a valid
 * series, or NULL while it was not sent.
 */
static inline const uint8_t *days_series_trend(const uint8_t *d, int bit) {
    const uint8_t mask = d[2];
    if (bit < 0 || bit >= DAYS_SERIES_TRENDS || !(mask & (1u << bit))) { return NULL; }
    const int before = days_series_bits((uint8_t)(mask & ((1u << bit) - 1u)));
    return d + DAYS_SERIES_HEADER + before * d[0];
}

// emery: the stored series (days_series.c), NULL while there is none.
const uint8_t *days_series_get(void);
// emery: keep a valid series of `len` bytes (0: none). Returns whether it changed; only then
// does it write persist.
bool days_series_set(const uint8_t *data, int len);
#endif  // PBL_PLATFORM_EMERY
