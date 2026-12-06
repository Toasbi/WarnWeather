#include "flick_alerts.h"
#include "countdown_clock.h"
#include "main_window.h"
#include "c/appendix/alert_flick.h"
#include "c/appendix/config.h"
#include "c/appendix/countdown.h"
#include "c/appendix/persist.h"
#include "c/appendix/rain_countdown.h"
#include "c/appendix/status_threshold.h"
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

// The big alerts the visible bars and the strip show, as of their last refresh
// (layers/status_row.h status_row_flick_shown).
static uint32_t flick_alerts_shown(void) {
    return status_bar_flick_shown() | top_status_layer_flick_shown();
}

// Whether two flicks in a row dismiss a big alert (Double flick to dismiss): on, unless the phone
// set its bit in the extra On demand cells (status_threshold.h THRESH_OD_EXTRA_NO_DISMISS_BIT),
// which persist keeps as it keeps the cells.
static bool dismisses(void) {
    uint8_t extra[THRESH_OD_EXTRA_BYTES] = { 0 };
    persist_get_od_extra_cells(extra, sizeof(extra));
    return status_threshold_flick_dismisses(extra);
}

// Whether a flick does something to the big alerts on screen (`shown`, flick_alerts_shown): it
// shrinks one set to Icon that shows in full, or, while Double flick to dismiss is on, it
// dismisses any that shows. The switch is read only where it decides: not while nothing shows,
// nor while one a flick shrinks shows.
static bool answers(uint32_t shown) {
    return (shown & (STATUS_ROW_FLICK_SHRINKS | STATUS_ROW_FLICK_RAIN_SHRINKS)) != 0
        || (shown != 0 && dismisses());
}

bool flick_alerts_answer(void) {
    return answers(flick_alerts_shown());
}

// The countdown entries persist holds (COUNTDOWN_ENTRIES_UINT8, 256 B at most) into `blob`, of
// COUNTDOWN_ENTRIES_MAX_BYTES: how many bytes they take, 0 for none.
static size_t read_entries(uint8_t *blob) {
    const int n = persist_get_countdown_entries(blob, COUNTDOWN_ENTRIES_MAX_BYTES);
    return n > 0 ? (size_t) n : 0;
}

void flick_alerts_flush(void) {
    AlertFlickStore *s = alert_flick_live();
    // Only a countdown's record follows the entries: with none held, there is nothing to read.
    if (alert_flick_holds_countdowns(s)) {
        uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
        alert_flick_prune(s, blob, read_entries(blob), (uint32_t) watch_services_now());
    }
    persist_set_alert_flick(s);   // and the rain state, which follows the radar in RAM
}

FlickRoute flick_alerts_route(uint32_t now_ms) {
    FlickRoute route = flick_route(&s_flick_router, now_ms, config_get()->view_double_flick);
    const uint32_t shown = route == FLICK_SWITCH ? flick_alerts_shown() : 0;
    // An echo, Double flick's first, or a flick that acts with no big alert on screen that it does
    // something to (none, or with Double flick to dismiss off none it shrinks): nothing to read,
    // and the screen is the caller's.
    if (route == FLICK_NONE || (route == FLICK_SWITCH && !answers(shown))) {
        return route;
    }
    // Double flick to dismiss was read at the action (flick_act's `big`, below): settings that
    // turned it off since leave the flick in a row nothing to dismiss, and the router starts afresh
    // after it.
    if (route == FLICK_DISMISS && !dismisses()) { return FLICK_NONE; }
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    const size_t len = read_entries(blob);   // a dismissal's prune reads them too
    const time_t now = watch_services_now();
    AlertFlickStore *s = alert_flick_live();
    if (route == FLICK_DISMISS) {
        alert_flick_apply(s, blob, len, (uint32_t) now, &s_flick_snap, ALERT_DISMISSED);
    } else {
        // The flick acts: the big alerts on screen decide between a shrink and a switch, and the
        // next flick in a row dismisses them while Double flick to dismiss is on.
        AlertFlickSnap *snap = &s_flick_snap;
        alert_flick_snap(s, blob, len, shown & STATUS_ROW_FLICK_ENTRIES, snap);
        snap->rain = (shown & STATUS_ROW_FLICK_RAIN) != 0
            && rain_countdown_spell(now, &snap->rain_start, &snap->rain_end);
        snap->rain_shrinks = snap->rain && (shown & STATUS_ROW_FLICK_RAIN_SHRINKS) != 0;
        route = flick_act(&s_flick_router, (snap->n > 0 || snap->rain) && dismisses(),
                          alert_flick_snap_shrinks(snap));
        if (route == FLICK_SWITCH) { return route; }
        alert_flick_apply(s, blob, len, (uint32_t) now, snap, ALERT_ICON);
    }
    persist_set_alert_flick(s);
    status_bar_refresh_all();
    top_status_layer_refresh();
    countdown_clock_arm();   // a shrunk countdown counts no seconds
#if defined(PBL_HEALTH)
    // A slot an alert gave back can show a health reading: read it now, as after every refresh.
    main_window_sync_health();
#endif
    // With no big alert left on screen that a flick does something to, no more flicks to take.
    main_window_flick_follow();
    return route;
}

#endif  // WW_ALERT_FLICK
