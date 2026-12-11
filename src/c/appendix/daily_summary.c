// pebble.h first: the SDK build predefines _TIME_H_, so daily_summary.h's forecast_days.h takes
// localtime and strftime from it.
#include <pebble.h>
#include "daily_summary.h"

#if defined(PBL_PLATFORM_EMERY)
// emery: Daily summary's days (daily_summary.h THE DATA; docs/adr/0015), kept in RAM as sent and
// in persist (persist.h persist_get_daily_summary), so the summary shows after a restart. Read
// from persist once, at the first ask; written there only when it changed. Every other watch
// never receives the tuple and links none of this (--gc-sections).
#include <string.h>
#include "persist.h"

static uint8_t s_daily[DAILY_SUMMARY_MAX_BYTES];
static int s_daily_len;
static bool s_daily_loaded;

const uint8_t *daily_summary_get(void) {
    if (!s_daily_loaded) {
        s_daily_loaded = true;
        const int n = persist_get_daily_summary(s_daily, sizeof(s_daily));
        s_daily_len = daily_summary_valid(s_daily, n) ? n : 0;
    }
    return s_daily_len ? s_daily : NULL;
}

bool daily_summary_set(const uint8_t *data, int len) {
    daily_summary_get();   // the stored summary, to compare with
    if (len == s_daily_len && (len == 0 || memcmp(s_daily, data, (size_t) len) == 0)) {
        return false;
    }
    if (len) { memcpy(s_daily, data, (size_t) len); }
    s_daily_len = len;
    persist_set_daily_summary(data, (size_t) len);
    return true;
}
#endif  // PBL_PLATFORM_EMERY
