#include "rain_countdown.h"
#include "c/appendix/alert_flick.h"
#include "c/appendix/persist.h"
#include "c/appendix/rain_tier.h"

#define RC_NUM_SLOTS    24
#define RC_SLOT_SECONDS 300  // 5 minutes per radar slot

// Cache of the current/next rain segment, refreshed only by rain_countdown_refresh.
static bool   s_rc_valid;
static bool   s_rc_snooze;
static time_t s_rc_rain_start;  // epoch the segment's rain begins
static time_t s_rc_rain_end;    // epoch the segment's rain ends (first dry slot)
static uint8_t s_rc_peak_tenths;  // peak intensity (wire tenths) over the cached segment

// The current or next rain segment of the radar's window at `now`, into the cache above.
static void rescan(time_t now) {
    s_rc_valid = false;
    s_rc_rain_start = 0;
    s_rc_rain_end = 0;
    s_rc_peak_tenths = 0;
    s_rc_snooze = persist_get_radar_snooze();

    const time_t start = persist_get_rain_radar_start();
    if (start <= 0) {
        return;  // no radar data yet
    }
    if (now >= start + (time_t) RC_NUM_SLOTS * RC_SLOT_SECONDS) {
        return;  // the whole window is already in the past
    }

    uint8_t exact[RC_NUM_SLOTS] = {0};
    persist_get_rain_radar_trend(exact, RC_NUM_SLOTS);

    int now_slot = (int) ((now - start) / RC_SLOT_SECONDS);
    if (now_slot < 0) {
        now_slot = 0;  // clock skew: clamp to the window start
    }

    // First current-or-next solid (exact) rain slot at/after now_slot.
    int i = now_slot;
    while (i < RC_NUM_SLOTS && exact[i] == 0) {
        i++;
    }
    if (i >= RC_NUM_SLOTS) {
        return;  // no rain in the remaining window
    }
    // Segment end = first dry slot at/after i (or the window end).
    int j = i;
    while (j < RC_NUM_SLOTS && exact[j] != 0) {
        j++;
    }

    s_rc_rain_start = start + (time_t) i * RC_SLOT_SECONDS;
    s_rc_rain_end   = start + (time_t) j * RC_SLOT_SECONDS;

    uint8_t peak = 0;
    for (int k = i; k < j; k++) {
        if (exact[k] > peak) { peak = exact[k]; }
    }
    s_rc_peak_tenths = peak;

    s_rc_valid = true;
}

#if defined(WW_ALERT_FLICK)
// emery: every rescan ends in the rain alert's flick following its spell.
void rain_countdown_refresh(time_t now) {
    rescan(now);
    rain_countdown_follow(now);
}
#else
// The rescan itself, by the name its callers use: an alias, not a call, so these watches' code
// stays byte for byte what it was before the flick.
void rain_countdown_refresh(time_t now) __attribute__((alias("rescan")));
#endif

#if defined(WW_ALERT_FLICK)
bool rain_countdown_spell(time_t now, uint32_t *start, uint32_t *end) {
    *start = (uint32_t) s_rc_rain_start;
    *end = (uint32_t) s_rc_rain_end;
    return s_rc_valid && now < s_rc_rain_end;
}

bool rain_countdown_follow(time_t now) {
    uint32_t start;
    uint32_t end;
    const bool valid = rain_countdown_spell(now, &start, &end);
    return alert_flick_rain_seen(alert_flick_live(), (uint32_t) now, valid, start, end);
}
#endif

bool rain_countdown_get(RainCountdown *rc, time_t now) {
    // Segment-end self-heal: one rescan to chain to the next segment in the
    // same data. After a fresh refresh rain_end > now, so this never loops.
    if (s_rc_valid && now >= s_rc_rain_end) {
        rain_countdown_refresh(now);
    }

    const int horizon = config_get() ? config_get()->rain_countdown_horizon_min : 0;
    if (horizon <= 0 || s_rc_snooze || !s_rc_valid) {
        return false;
    }

    const bool raining = now >= s_rc_rain_start;
    // Upcoming: minutes until rain starts, rounded to nearest. Raining now: minutes
    // until rain stops, rounded up. Min 1 either way.
    int mins = raining ? (int) ((s_rc_rain_end - now + 59) / 60)
                       : (int) ((s_rc_rain_start - now + 30) / 60);
    if (mins < 1) {
        mins = 1;
    }
    if (!raining && mins > horizon) {
        return false;  // beyond the configured look-ahead: no alert yet
    }
    // A cached segment has at least one rain slot, so its tier is never 0; the bucket
    // is clamped all the same, so the drops always draw.
    const int bucket = rain_tier_to_bucket3(rain_tier_of_tenths((int) s_rc_peak_tenths));
    rc->mins = (uint8_t) (mins > RAIN_COUNTDOWN_MINS_MAX ? RAIN_COUNTDOWN_MINS_MAX + 1 : mins);
    rc->raining = raining;
    rc->bucket = (uint8_t) (bucket < 1 ? 1 : bucket);
    return true;
}
