#pragma once
// The graph style the view on screen draws and its record (emery only): the forecast layer holds
// one (layers/forecast_layer.c), and main_window lays the view out from the days it draws
// (render_active_view: Daily summary takes a days graph's columns, and the graph drops its
// weekdays beside one of as many days; docs/adr/0015). Read from persist (persist.h
// GRAPH_STYLE_1..3) at every render of a view and at every refresh, never per paint. It calls
// nothing of the SDK but persist.c's accessors, so the host suite runs it over a fake flash
// (test/c/graph_style_view_test.c).
#include <stdbool.h>
#include <stdint.h>
#include "graph_style.h"

#if defined(PBL_PLATFORM_EMERY)
// emery: a style (the view word's ext bits 9-10, layout.h view_ext_graph_style) and its record.
// `len` is 0 while the style has no valid record: the forecast then draws the look the other
// tuples carry over every hour sent, as before graph styles.
typedef struct {
    uint8_t rec[GRAPH_STYLE_MAX_BYTES];
    int len;
    uint8_t k;
} GraphStyleView;

// emery: reads style k's record into `v`, also when `v` already holds style k: one settings
// message can replace the record of the style on screen and lay that view out again before the
// forecast layer refreshes (app_message.c, the config block), and the layout must read the days
// the record stored now draws. True when what `v` holds changed (another style, or its record),
// so the caller re-measures its labels and repaints.
bool graph_style_view_load(GraphStyleView *v, uint8_t k);

// emery: the days the graph of `v` draws (forecast_days.h forecast_days_count): its record's
// hours byte over FORECAST_MAX_ENTRIES makes it a days graph. 0: an hourly graph, or no record.
int graph_style_view_days(const GraphStyleView *v);
#endif
