#include "days_series.h"

#if defined(PBL_PLATFORM_EMERY)
// emery: the days series a days graph draws (days_series.h; docs/adr/0014), kept in RAM as
// sent and in persist (persist.h persist_get_days_series), so the graph shows after a
// restart. Read from persist once, at the first ask; written there only when it changed.
// Every other watch never receives the tuple and links none of this (--gc-sections).
#include <string.h>
#include "persist.h"

static uint8_t s_days[DAYS_SERIES_MAX_BYTES];
static int s_days_len;
static bool s_days_loaded;

const uint8_t *days_series_get(void) {
    if (!s_days_loaded) {
        s_days_loaded = true;
        const int n = persist_get_days_series(s_days, sizeof(s_days));
        s_days_len = days_series_valid(s_days, n) ? n : 0;
    }
    return s_days_len ? s_days : NULL;
}

bool days_series_set(const uint8_t *data, int len) {
    days_series_get();   // the stored series, to compare with
    if (len == s_days_len && (len == 0 || memcmp(s_days, data, (size_t) len) == 0)) {
        return false;
    }
    if (len) { memcpy(s_days, data, (size_t) len); }
    s_days_len = len;
    persist_set_days_series(data, (size_t) len);
    return true;
}
#endif  // PBL_PLATFORM_EMERY
