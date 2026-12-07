#pragma once

#include <pebble.h>

// Daily summary (emery only; docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md): each day's
// weekday, weather icon and high|low, a piece of the screen. One layer for every place a screen
// gives it, framed by main_window: over the clock in the top band's seat, or over or under the
// graph in the rows the forecast layer gives up. Its rules are daily_summary.h's. Every other
// watch builds none of it (--gc-sections).
#if defined(PBL_PLATFORM_EMERY)
void daily_summary_layer_create(Layer *parent_layer);

void daily_summary_layer_destroy(void);

// emery: repaint (the days, the font or the colours changed).
void daily_summary_layer_refresh(void);

// emery: the look the stored days fit in (daily_summary.h daily_summary_fit) from `base` (the
// setting's days and icons, and no weekdays right under a days graph that names them), measured
// in the font they draw in: on a screen `w` px wide beside a days graph of `graph_days` days (0
// for none or an hourly graph).
uint8_t daily_summary_layer_fit(uint8_t base, int graph_days, int w);

// emery: show the piece in `frame` (the window's coordinates, the screen's width) at `place`
// (daily_summary.h DailyPlace) in `look`, beside a days graph of `graph_days` days, its content
// `lead` rows down (the graph's pad under the graph); DAILY_PLACE_NONE hides it.
void daily_summary_layer_place(GRect frame, uint8_t place, uint8_t look, int graph_days, int lead);
#endif
