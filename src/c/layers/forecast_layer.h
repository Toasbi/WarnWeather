#pragma once

#include <pebble.h>

void forecast_layer_create(Layer *parent_layer, GRect frame);

void forecast_layer_refresh();

void forecast_layer_destroy();

Layer *forecast_layer_get_root(void);

#if defined(PBL_PLATFORM_EMERY)
// emery: frames the forecast layer (`frame`, in the window's coordinates) and the clip around
// it (forecast_layer.c): main_window frames it through this, not layer_set_frame.
void forecast_layer_set_frame(GRect frame);

// emery: the graph style the view on screen draws (layout.h view_ext_graph_style, 0..2;
// graph_style.h): its record's look and hours, or the first style's look over every hour sent
// while it has none. main_window sets it on every render, which reads the record again, the
// same style's too (graph_style_view.h); a change repaints.
void forecast_layer_set_style(uint8_t k);

// emery: the days the graph on screen draws as a days graph (forecast_days.h), 0 for an hourly
// one: its style's record's, as the last forecast_layer_set_style or refresh read it.
int forecast_layer_days(void);

// emery: whether a days graph prints its weekdays under its ticks (true); false right over or
// right under Daily summary of as many days while the summary names them or its screen's Weekdays
// are off (docs/adr/0015, daily_summary_ticks_only): its zero row then stands on its ticks alone.
// main_window sets it on every render.
void forecast_layer_set_weekdays(bool on);

// emery: the colour of the graph's line at midnight, which Daily summary's lines between its
// days take: the night colours of the style on screen.
GColor forecast_layer_day_line_color(void);
#endif