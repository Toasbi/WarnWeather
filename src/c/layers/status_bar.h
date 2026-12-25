#pragma once

#include <pebble.h>
#include "../appendix/view_spec.h"   // LayoutTier, ViewSpec, MainLayout, LayerVisibility, StatusSource
#include "../appendix/status_line.h"  // StatusLineId

// ── The band status rows ─────────────────────────────────────────────────────
//
// One owner for every status row that rides a LAYOUT BAND: the forecast row, the
// radar row and the health row, and on emery bars 4 to 6. Each is a Layer + StatusRow
// pair; this module owns
// the pair, the per-view facts pushed into it (render tier, full-date, the health
// row's full-mode) and its band frame.
//
// This replaced three near-identical modules — weather_status_layer.c,
// radar_status_layer.c and health_status_layer.c — which differed only in a fixed
// STATUS_LINE_* id, a comment, and (a real bug) a missing uses-live-health
// accessor on the radar copy, which left a live health slot on the radar row
// frozen for an unbounded time. Collapsing them makes that class of drift
// unrepresentable.
//
// THE TOP STRIP IS DELIBERATELY NOT HERE. top_status_layer.c owns two service
// subscriptions, whose handlers also refresh these bars' On demand items
// (status_bar_system_changed); aplite's twin adds three lazily-loaded indicator
// bitmaps and the low-battery override. The strip carves its own content rect
// instead of taking the band's full bounds, has no render tier, no band assignment
// and no visibility toggle, ticks on the minute, and has a full aplite lean twin.
// The abstraction those four rows genuinely share is StatusRow, and that seam is
// already in place.
//
// WHY THE API IS COLLECTIVE. Every entry point acts on ALL bars and takes no bar
// id. That is not stylistic: aplite has neither radar nor health, so
// STATUS_BAR_COUNT is 1 there and every loop below folds to today's single-row
// code — but a per-id API would leave one `movs r0, #0` at each of ~10 aplite call
// sites, roughly +20 B against an image ceiling this watchface sits close to,
// while reclaiming nothing (the radar and health translation units already
// preprocess to empty on aplite). Keeping the loops behind the seam is also the
// deeper module: the window stops knowing how many bars exist.

typedef enum {
    STATUS_BAR_FORECAST = 0,
#if defined(WW_RAIN_RADAR)
    STATUS_BAR_RADAR,
#endif
#if defined(PBL_HEALTH)
    STATUS_BAR_HEALTH,
#endif
#if defined(PBL_PLATFORM_EMERY)
    // emery: bars 4 to 6 (status_line.h STATUS_LINE_BAR4..6), one layer each like the
    // three above; hidden on every view that names none of them.
    STATUS_BAR_4,
    STATUS_BAR_5,
    STATUS_BAR_6,
#endif
    STATUS_BAR_COUNT
} StatusBarId;

// Create every bar as a child of `parent`, each framed to the band its source
// occupies, with tier / full-date / full-mode seeded from `spec` so the FIRST
// paint is already correct.
//
// CALL-ORDER IS LOAD-BEARING: the bands overlap. On the 144 px watches at compact
// tier the calendar band is [15,45) and the upper status band [29,46) — 16 rows —
// and BOTH sides paint opaque fills (the calendar's today/weekend rect, a slot's
// threshold-highlight fill). Pebble draws children in add order, so this group
// must be created BEFORE calendar_layer / time_layer / rain_radar_layer /
// top_status_layer and AFTER the body graphs. Order among the bars themselves is
// provably irrelevant: a bar rides L->status_lower only when it IS the lower
// source, so two VISIBLE bars can never land on the same rect.
void status_bar_create_all(Layer *parent, const ViewSpec *spec, const MainLayout *L);

void status_bar_destroy_all(void);

#if defined(WW_VIEW_CYCLE)
// Which bars the configured views show, as a mask of (1 << StatusSource): the only bars
// ever read. No refresh reaches a bar outside it, so its row stays empty: no persist read,
// no glyph, no layout. It is hidden on every view anyway, and the phone stops sending its
// line too (status-line-catalog.js bakedLines). Call it before status_bar_create_all,
// which then reads the bars in use alone, and whenever the configured views change
// (main_window_apply_top_view), before that change's render: a bar that joins is read at
// once.
// Every bar is in use until the first call and again after status_bar_destroy_all. Absent
// on aplite, whose one bar is the forecast row.
void status_bar_set_in_use(uint8_t sources);
#endif

// Re-push the per-view facts to every bar, reseat it in its band, and set its
// visibility. Replaces the window's per-source fan-outs for render tier,
// full-date, the health full-mode, band assignment and hiding. Hidden bars are
// framed too, so a later un-hide lands correctly. status_bar_refresh_moved follows it.
void status_bar_apply_view(const ViewSpec *spec, const MainLayout *L);

// Read the bars that moved or took other view facts in status_bar_apply_view. A call of its own,
// so that the caller's ViewSpec and MainLayout have left the stack by then: a row's text is the
// deepest path a message takes. Absent on aplite, which reads them in status_bar_apply_view.
#if !defined(PBL_PLATFORM_APLITE)
void status_bar_refresh_moved(void);
#endif

// Re-resolve and repaint every bar — the settings / weather / flick checkpoint.
void status_bar_refresh_all(void);

#if defined(PBL_HEALTH)
// The health readings the VISIBLE bars (those not hidden: status_bar_apply_view set the
// flag from the view on screen) show, as services/health_summary.h's HEALTH_SUMMARY_*
// mask: 0 when none shows any. Gates the minute handler's health work, reading by
// reading — visibility matters: the health bar's default line is all live-health
// slots, so an any-bar scan would be ~always true for every health-enabled user and put
// HealthService reads on every minute tick even with no health content on screen. A
// hidden bar can't show a stale value, and every path that unhides one
// (status_bar_apply_view is the only visibility writer, and each of its callers pairs
// it with main_window_refresh() -> status_bar_refresh_all()) re-resolves the row then.
// Absent on aplite, which has no health.
uint8_t status_bar_visible_live_health(void);

// Repaint the VISIBLE bars whose packed line holds a live health slot
// (status_row_live_health). Hidden bars are skipped on purpose — refreshing one spends
// persist + threshold flash reads on a row nobody can see, and the refresh_all that
// accompanies every visibility change re-resolves it before it comes back on screen;
// main_window_sync_health, which ends that refresh, then reads what it shows.
void status_bar_refresh_live_health(void);
#endif

#if defined(WW_ON_DEMAND)
// Re-resolve the VISIBLE bars that tick (status_row_ticks): those with On demand items
// that tick and those whose Plugin value counts down. Quiet time has no event, the rain
// alert is derived from the radar cache on every refresh and a countdown's text from the
// clock, so only a refresh notices that one moved on. Called on the minute tick (beside
// top_status_layer_tick) and after a radar rescan (app_message's radar_dirty block), so
// a band bar keeps pace with the strip. Visible is the bar's layer not hidden, as
// status_bar_apply_view last set it for the view on screen, so no caller passes a
// ViewSpec. Hidden bars are skipped for the live-health reason above: the
// refresh_all that unhides one re-resolves it. Absent on aplite (no On demand).
void status_bar_tick(void);

// A Bluetooth or battery change (the strip's event handlers, top_status_layer.c): re-resolve
// every visible bar, those with On demand items and those whose slots show a battery, the
// watch's or the phone's, which follow the charge and the link. These events are rare and a
// row repaints only when its signature moved, so a bar the change does not touch costs one
// refresh. Absent on aplite, like the tick: its twin keeps the watch battery in the strip.
void status_bar_system_changed(void);
#endif

#if defined(WW_COUNTDOWNS)
// Whether a VISIBLE bar shows a countdown alert that counts in seconds, as of its last refresh
// (status_row_counts_seconds): windows/countdown_clock.c then ticks the bars each second.
bool status_bar_counts_seconds(void);
#endif

#if defined(WW_ALERT_FLICK)
// The big alerts the VISIBLE bars show, as of their last refresh (status_row_flick_shown): what a
// flick shrinks or dismisses (windows/flick_alerts.c).
uint32_t status_bar_flick_shown(void);
#endif
