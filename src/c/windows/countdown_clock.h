#pragma once
#include <stdbool.h>

// The countdown alerts' clock between the minute ticks (docs/adr/0010, Show seconds): a one-shot
// app timer for the next second at which a countdown starts, ends or counts in seconds
// (countdown.h countdown_wake_in). It ticks the bars then (status_bar_tick,
// top_status_layer_tick) and arms itself again, so it runs each second only while a countdown
// the bars show counts in seconds, and never while the watchface is out of focus. Never
// SECOND_UNIT, which would wake the watch each second all day.
//
// emery only for now: with WW_COUNTDOWNS undefined nothing here is declared, and
// countdown_clock.c compiles to an empty object.
#if defined(WW_COUNTDOWNS)
// Arm the timer for the countdowns' next change, after the bars refreshed: the minute tick, a
// countdown or settings message, a flick. None while out of focus.
void countdown_clock_arm(void);

// The watchface came into focus (the bars tick at once: their seconds stood still while it was
// covered) or went out of it (the timer stops).
void countdown_clock_focus(bool in_focus);

// Stop the timer, as the window unloads.
void countdown_clock_stop(void);
#endif
