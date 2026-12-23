#pragma once
#include <pebble.h>
#include "c/appendix/chart.h"
#include "c/appendix/series.h"
#include "c/appendix/palette.h"
#include "c/appendix/radar_sky.h"
#include "c/appendix/countdown.h"
#include "c/appendix/status_line.h"
#include "c/appendix/status_threshold.h"
#include "c/services/health.h"
#include "rain_radar_layer.h"
#include "status_on_demand.h"
#if defined(PBL_PLATFORM_EMERY)
#include "c/appendix/temp_axis_pad.h"   // emery: the curve's fit, which the grid lines read
#include "c/appendix/temp_grid.h"       // emery: the grid lines
#endif

// The paint scratch: the per-draw buffers of the update procs, in one block of .bss
// they share. Each member is one proc's (or one pass's) working set, too big for the
// app stack (aplite's overflows: PC=0/LR=0), and dead between its uses. Pebble runs
// update procs and event handlers one at a time and never nests them, and every user
// fills its member at the start of its pass before reading it, so the members can
// overlay: the block is as big as the largest one, the forecast's, not their sum.
// Never keep a pointer into it past the pass that filled it. The health service's
// hourly reads are such a pass too, in an event handler: the window lends them the
// block for their minute records (services/health.h health_set_minute_scratch), which
// they fill and consume within one call.
//
// The member types live here, with their owners named, so the union sees them all.
// aplite links only the forecast's (its status row is the twin, it has no health
// graph and no radar), so there the block is the forecast's buffers alone.

// forecast_layer.c's per-redraw dataset: every series, reloaded at the top of each
// paint (load_dataset).
typedef struct {
    int    num_entries;          // clamped to FORECAST_MAX_ENTRIES (forecast_span.h)
#if defined(PBL_PLATFORM_EMERY)
    int    fit_entries;          // emery: the hours the scale and the labels cover (on screen)
    int    sent_entries;         // emery: the hours sent; num_entries is the hours the graph
                                 // style draws of them (graph_style.h), at most as many
    uint8_t scale_undrawn;       // emery: the trends on the temperature's scale (graph_style.h
                                 // GS_SCALE bits) this style draws no line of
    TempAxisFit  fit;            // emery: the temperature's fit (fit_temp_axis), and with grid
    TempGridFit  grid;           // lines on their band and range (temp_grid.h temp_grid_fit)
    int32_t step_s;              // emery: a slot's seconds: an hour, or a days graph's 3 hours
    uint8_t days;                // emery: a days graph's days (forecast_days.h), 0: hourly
#endif
#if defined(PBL_COLOR)
    ChartLineSteps temp_steps;   // the temperature line's colors under its hot one: normal and
                                 // below freezing (load_dataset), and their rows (fit_temp_axis)
#endif
    time_t forecast_start;
    Series series[SERIES_COUNT];
} ForecastDataset;

// The hours the scale and the labels cover: `n`, every hour sent (the caller's
// ds->num_entries), off emery.
#if defined(PBL_PLATFORM_EMERY)
#define FORECAST_FIT_N(ds, n) ((ds)->fit_entries)   // emery: the hours on screen
#define FORECAST_STEP_S(ds) ((ds)->step_s)          // emery: an hour, or a days graph's step
#else
#define FORECAST_FIT_N(ds, n) (n)
#define FORECAST_STEP_S(ds) BOTTOM_VIEW_STEP_SECONDS
#endif

// forecast_update_proc: the chart layer it builds and draws in turn (the plot's, then each
// stripe band's), the dataset, the lines' vertices and the area fill's contour (one
// buffer: chart.h ChartLineLayer.points), the hour axis, the night bands and the rain
// bars' palette rescaled to the wire range.
typedef struct {
    ChartLayer      layer;   // first: its fields are stored one by one, in the short encodings
    ForecastDataset ds;
    GPoint          area_pts[FORECAST_MAX_ENTRIES + 2];
    ChartAxisSlot   axis_slots[FORECAST_MAX_ENTRIES];
    ChartBand       night_bands[FORECAST_NIGHTS_MAX];   // forecast_night.h NightSegments' cap
    ChartColorStop  scaled_bar_stops[PALETTE_MAX_STOPS];
#if defined(PBL_PLATFORM_EMERY)
    ChartColorStop  style_bar_stops[PALETTE_MAX_STOPS];   // emery: a graph style's own palette
    TempGridLine    grid_lines[TEMP_GRID_MAX_LINES];      // emery: the grid lines (temp_grid.h;
                                                          // temp_grid_fit's scratch before them)
    TempGridInkBox  hilo_ink[2];                          // emery: the high's and low's ink On graph
#endif
} ForecastPaint;

// health_graph_update_proc: the chart layer it builds and draws in turn (sleep,
// gridlines, bars, HR, clamp dots, frame, axis), the HR line's vertices, the hour axis
// and the bars' one colour stop.
typedef struct {
    ChartLayer     layer;
    GPoint         hr_pts[MAX_BOTTOM_VIEW_ENTRIES];
    ChartAxisSlot  axis_slots[MAX_BOTTOM_VIEW_ENTRIES];
    ChartColorStop step_stops[1];
} HealthPaint;

// radar_update_proc: the sky rows' blob, the exact bars in permille, the top axis and
// the chart layer it builds and draws in turn (the axis, the nearby area, the bars).
typedef struct {
    ChartLayer    layer;
    uint8_t       sky[RADAR_SKY_MAX_BYTES];
    int16_t       exact_pm[RADAR_NUM_SLOTS];
    ChartAxisSlot axis_slots[RADAR_NUM_SLOTS];
} RadarPaint;

// status_row.c's refresh and draw passes: the line's packed blob and the thresholds
// settings blob (load_pass; on emery bars 4 to 6's On demand cells behind it), the countdown
// alerts' entries, a draw's On demand pass, and on emery the copy of Today's high and low that
// a draw shortens to measure its steps (swap_in_short_forms).
typedef struct {
    uint8_t            blob[STATUS_LINE_MAX_BYTES];
    uint8_t            thresh[THRESH_SCRATCH_BYTES];
#if defined(WW_COUNTDOWNS)
    uint8_t            countdowns[COUNTDOWN_ENTRIES_MAX_BYTES];
#endif
    StatusOnDemandPass od;
#if defined(WW_HIGH_LOW)
    char               step_text[STATUS_TEXT_MID_MAX + 1];   // emery
#endif
} StatusRowPass;

typedef union {
    ForecastPaint forecast;
    HealthPaint   health;
    RadarPaint    radar;
    StatusRowPass row;
#if defined(PBL_HEALTH)
    HealthMinuteData health_minutes[HEALTH_MINUTE_RECORDS];   // services/health.c's reads
#endif
} PaintScratch;

extern PaintScratch g_paint_scratch;
