#include <pebble.h>
#include "countdown_clock.h"
#include "main_window.h"
#include "c/appendix/countdown.h"
#include "c/appendix/persist.h"
#include "c/layers/status_bar.h"
#include "c/layers/top_status_layer.h"

// Only the body is guarded, the includes stay above it: waf's dependency scanner does not
// evaluate -D macros (countdown.c).
#if defined(WW_COUNTDOWNS)

static AppTimer *s_timer;
static bool s_focused = true;

static void cancel(void) {
    if (s_timer) {
        app_timer_cancel(s_timer);
        s_timer = NULL;
    }
}

// The bars that tick, re-read at this second, then the next wake.
static void tick_and_arm(void) {
    status_bar_tick();
    top_status_layer_tick();
    countdown_clock_arm();
#if defined(PBL_HEALTH)
    // A countdown that starts or ends at this second takes a health reading's slot or gives it
    // back: read it now, as after every refresh of the rows.
    main_window_sync_health();
#endif
#if defined(WW_ALERT_FLICK)
    // emery: a big alert that starts or ends at this second takes flicks, or gives them back.
    main_window_flick_follow();
#endif
}

static void fire(void *data) {
    (void)data;
    s_timer = NULL;   // elapsed: nothing to cancel
    tick_and_arm();
}

void countdown_clock_arm(void) {
    cancel();
    // A fixture build's clock stands still (watch_services.c), so none of its countdowns moves.
#if !defined(WW_FIXTURE_NOW_YEAR)
    if (!s_focused) { return; }
    time_t now;
    uint16_t ms;
    time_ms(&now, &ms);
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    const int len = persist_get_countdown_entries(blob, sizeof(blob));
    const uint8_t in = countdown_wake_in(blob, len > 0 ? (size_t)len : 0, (uint32_t)now,
                                         status_bar_counts_seconds()
                                         || top_status_layer_counts_seconds());
    // Just past the second it changes at, so the bars read that second.
    if (in) { s_timer = app_timer_register(in * 1000u - ms + 5u, fire, NULL); }
#endif
}

void countdown_clock_focus(bool in_focus) {
    s_focused = in_focus;
    if (in_focus) {
        tick_and_arm();
    } else {
        cancel();
    }
}

void countdown_clock_stop(void) {
    cancel();
    s_focused = true;
}

#endif  // WW_COUNTDOWNS
