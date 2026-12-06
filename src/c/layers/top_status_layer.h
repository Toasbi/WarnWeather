#pragma once

#include <pebble.h>

void top_status_layer_create(Layer* parent_layer, GRect frame);

// No calendar is on screen (layout_full_date in appendix/view_spec.h: a none-tier view,
// a radar or graph top, or a quick-view peek) -> the strip's date slot renders the
// full date. Pushed by the window (tier push). Pre-create
// calls store it for the first paint; changes forward into the row and refresh.
void top_status_layer_set_full_date(bool full_date);

#if defined(WW_VIEW_CYCLE)
// The strip's root layer, for per-view hiding (custom stripless views). Guarded on the
// custom-layout feature so the aplite twin — which can never receive a stripless view
// (the wire bit is masked there) — neither declares nor pays for it.
Layer *top_status_layer_get_root(void);
#endif

void top_status_layer_tick();

#if defined(WW_COUNTDOWNS)
// Whether the strip shows a countdown alert that counts in seconds, as of its last refresh, and is
// on screen (status_row_counts_seconds), as status_bar_counts_seconds asks of the bars.
bool top_status_layer_counts_seconds(void);
#endif

#if defined(WW_ALERT_FLICK)
// The big alerts the strip shows while it is on screen, as of its last refresh
// (status_row_flick_shown), as status_bar_flick_shown asks of the bars.
uint32_t top_status_layer_flick_shown(void);
#endif

void top_status_layer_refresh();

void top_status_layer_destroy();

#if defined(PBL_HEALTH)
// The health readings the strip's active packed line shows (services/health_summary.h
// HEALTH_SUMMARY_*), 0 for none. Health watches only: aplite's lean twin has no health.
uint8_t top_status_layer_live_health(void);
#endif