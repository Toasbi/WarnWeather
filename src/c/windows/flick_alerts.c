#include "flick_alerts.h"
#include "countdown_clock.h"
#include "main_window.h"
#include "c/appendix/alert_flick.h"
#include "c/appendix/config.h"
#include "c/appendix/countdown.h"
#include "c/appendix/persist.h"
#include "c/appendix/rain_countdown.h"
#include "c/layers/status_bar.h"
#include "c/layers/status_row.h"
#include "c/layers/top_status_layer.h"
#include "c/services/watch_services.h"

// Only the body is guarded, the includes stay above it: waf's dependency scanner does not
// evaluate -D macros (countdown.c). Every watch but emery compiles this file to an empty object.
#if defined(WW_ALERT_FLICK)

// The router, with the big alerts on screen at its last action, which a flick in a row dismisses.
static FlickRouter s_flick_router;
static AlertFlickSnap s_flick_snap;

uint32_t flick_alerts_shown(void) {
    return status_bar_flick_shown() | top_status_layer_flick_shown();
}

void flick_alerts_flush(void) {
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    const int len = persist_get_countdown_entries(blob, sizeof(blob));
    AlertFlickStore *s = alert_flick_live();
    alert_flick_prune(s, blob, len > 0 ? (size_t) len : 0, (uint32_t) watch_services_now());
    persist_set_alert_flick(s);
}

FlickRoute flick_alerts_route(uint32_t now_ms) {
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    const int n = persist_get_countdown_entries(blob, sizeof(blob));
    const size_t len = n > 0 ? (size_t) n : 0;
    const time_t now = watch_services_now();
    const uint32_t shown = flick_alerts_shown();
    AlertFlickStore *s = alert_flick_live();
    AlertFlickSnap snap;
    alert_flick_snap(s, blob, len, shown & ~(STATUS_ROW_FLICK_RAIN | STATUS_ROW_FLICK_RAIN_SHRINKS),
                     &snap);
    snap.rain = (shown & STATUS_ROW_FLICK_RAIN) != 0
        && rain_countdown_spell(now, &snap.rain_start, &snap.rain_end);
    snap.rain_shrinks = snap.rain && (shown & STATUS_ROW_FLICK_RAIN_SHRINKS) != 0;
    const FlickRoute route = flick_route(&s_flick_router, now_ms, config_get()->view_double_flick,
                                         snap.n > 0 || snap.rain, alert_flick_snap_shrinks(&snap));
    if (route == FLICK_NONE) { return route; }
    if (route == FLICK_DISMISS) {
        alert_flick_apply(s, blob, len, (uint32_t) now, &s_flick_snap, ALERT_DISMISSED);
    } else {
        s_flick_snap = snap;   // what the next flick in a row dismisses
        if (route == FLICK_SWITCH) { return route; }
        alert_flick_apply(s, blob, len, (uint32_t) now, &snap, ALERT_ICON);
    }
    persist_set_alert_flick(s);
    status_bar_refresh_all();
    top_status_layer_refresh();
    countdown_clock_arm();   // a shrunk countdown counts no seconds
#if defined(PBL_HEALTH)
    // A slot an alert gave back can show a health reading: read it now, as after every refresh.
    main_window_sync_health();
#endif
    main_window_flick_follow();   // with no big alert left on screen, no more flicks to take
    return route;
}

#endif  // WW_ALERT_FLICK
