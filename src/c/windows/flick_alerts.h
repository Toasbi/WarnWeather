#pragma once
#include <stdint.h>
#include "layout.h"   // FlickRoute

// emery: the big alerts' answer to a wrist flick (docs/adr/0012-big-alerts-answer-a-flick.md),
// between the window's tap handler (main_window.c), the router (layout.h flick_route), the store
// of what a flick left (appendix/alert_flick.h) and the bars that draw it. The router and the big
// alerts on screen at its last action live here, in RAM only: a relaunch starts with no flick
// pending. The body sits behind WW_ALERT_FLICK, which only emery defines (wscript).
#if defined(WW_ALERT_FLICK)

// The big alerts the visible bars and the strip show, as of their last refresh
// (layers/status_row.h status_row_flick_shown).
uint32_t flick_alerts_shown(void);

// What a flick left of alerts no longer sent or ended goes (alert_flick_prune), and the store is
// saved where it changed.
void flick_alerts_flush(void);

// The flick at `now_ms` (the 32-bit ms clock view_flick_accept reads) with the big alerts on
// screen (layout.h flick_route). It shrinks those whose After a flick is Icon, or, in a row
// after that action, dismisses every alert that showed at it, saved and drawn at once;
// FLICK_SWITCH leaves the screen to the caller.
FlickRoute flick_alerts_route(uint32_t now_ms);

#endif  // WW_ALERT_FLICK
