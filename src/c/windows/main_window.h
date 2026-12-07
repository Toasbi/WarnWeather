#pragma once

#include <pebble.h>

void main_window_create();

void main_window_refresh();

// Re-evaluate which top view (calendar vs rain radar) is shown. Downgrades to
// the calendar when radar data is unavailable; does not auto-switch to radar.
void main_window_apply_top_view();

// Re-apply the window background color for the current theme. Called at load
// and again whenever a settings change may have flipped the theme (config_dirty
// in app_message.c) so the background repaints immediately, not just on the
// next full redraw.
void main_window_apply_theme(void);

// Radar data present (a stored window, or the radar limit notice to show in its
// place)? — the ONE availability predicate the ViewSpec resolves
// against (view_spec_resolve / view_slot_available), exported so app_message.c's
// availability-flip bracket can never drift from the definition the view
// actually uses. Constant-false on aplite (radar is compiled out).
bool main_window_radar_has_data(void);

#if defined(PBL_HEALTH)
// Read the health readings the status rows on screen show that this minute has not read
// yet (services/health_summary.h health_summary_sync), and repaint the rows a changed
// reading feeds. Call after the rows are refreshed: a line that newly shows a reading (a
// settings change adds a Heart rate slot, which a status send delivers after the settings)
// gets its value at once instead of at the next minute tick.
void main_window_sync_health(void);

// Re-derive the health graph from the cache + repaint. Call after a settings save
// that can change the graph's compute (e.g. the HR scale or the label font) so it
// re-derives instead of rendering stale statics until the next minute tick. Runs
// whenever the graph is REACHABLE (health renderable AND a graph view in the
// configured cycle) — hidden view included, on purpose: the compute also
// re-measures the graph's own left-axis strip (bottom_view.h), and the repaint
// half is free while hidden (a mark_dirty on a hidden layer is a no-op).
void main_window_refresh_health_graph(void);
#endif

#if defined(WW_COUNTDOWNS)
// The bars changed: app_message.c's status block, after it refreshed them, a countdown message
// among its causes (and on emery its radar block, for the rain alert), the minute tick and the
// window's own refreshes. The window arms the countdowns' clock again for their next change
// (countdown_clock.h), and on emery saves what a flick left of the big alerts the bars still
// show (appendix/alert_flick.h) and takes flicks while one shows.
void main_window_bars_changed(void);
#endif

#if defined(WW_ALERT_FLICK)
// emery: the countdowns' clock ticked the bars (countdown_clock.c), or a flick shrank or dismissed
// big alerts (flick_alerts.c): the window takes flicks while a big alert shows on screen, as
// main_window_bars_changed has it, without its flash reads.
void main_window_flick_follow(void);
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: Daily summary's days changed (app_message.c), or what its columns and look follow (the
// days graph's series or style, the day): the view on screen lays the summary out again when it
// shows it, and the summary repaints (docs/adr/0015).
void main_window_daily_changed(void);
#endif

void main_window_destroy();