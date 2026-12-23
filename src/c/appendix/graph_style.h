#pragma once
// Graph styles (emery only): each screen's forecast graph draws one of up to three graph
// styles, named in its view word (layout.h view_ext_graph_style). A style is everything on
// the settings page's Graphs › Forecast pane that draws the graph: its lines and their
// trends, its colours and line styles, the rain bars' palette, the night shading, the left
// axis, its length and the grid lines. The phone sends one record per shown style while a screen shows a
// style other than the first (CLAY_GRAPH_STYLE_1..3_UINT8, src/pkjs/weather/
// graph-style-wire.js packs them), and empty tuples otherwise, which clear them: then every
// screen draws the look the other Clay tuples carry
// (CLAY_LINE_STYLE_UINT8, CLAY_CURVE_INSET_UINT8, BAR_PALETTE_UINT8, CLAY_DAY_NIGHT_SHADING,
// the left axis's bits of CLAY_LARGE_GRAPH_FONT) over every hour sent, exactly as before
// graph styles. A screen whose style has no record draws that look too.
//
// The records share the weather message's five metric trends (the union of the shown
// styles' lines, at most five): SECOND..FIFTH and the spare trend (series.h SERIES_SPARE),
// which no line of its own draws and the phone sends only while the union needs it. Each
// line reads its trend through the record's map, so a metric only one style draws costs the
// others nothing. The phone sends the most hours a shown style draws (NUM_ENTRIES), and each
// style draws its own number of them.
//
// A record, stored as sent (persist.h GRAPH_STYLE_1..3):
//   [0]      hours: the most hours the style draws of the hours sent; 0 = every hour
//   [1]      flags: bit 0 the day/night shading; bits 1-7 the left axis's options in place
//            (config.h GRAPH_OPT_*, as CLAY_LARGE_GRAPH_FONT carries them)
//   [2]      the trends on the temperature's scale, one bit per map value (bits 1-4: SECOND
//            to FIFTH, bit 5: the spare trend): the feels-like and dew point lines of every
//            shown style, which the phone baked TEMP_MIN / TEMP_MAX over (forecast-series.js
//            applyForecastSeries, jointTempAxisBand). The same byte in every record.
//   [3..6]   the trend each line SECOND..FIFTH reads: 1-4 a SeriesId SECOND..FIFTH,
//            GS_TREND_SPARE the spare trend (forecast_layer.c graph_style_series); 0 = off
//   [7..11]  the curve insets, CLAY_CURVE_INSET_UINT8's five bytes
//   [12..25] the line styling, CLAY_LINE_STYLE_UINT8's first fourteen bytes
//   [26]     the grid lines (docs/adr/0013-grid-lines-ride-the-graph-style.md; temp_grid.h
//            draws them): bit 0 Grid lines on; bits 1-2 Grid line values (GS_GRID_VALUES_*:
//            0 Left, 1 Right, 2 Both, 3 Off); bits 3-5 the metric (0 the temperature; a
//            metric the watch doesn't know draws no grid lines); bit 6 the record ends on the
//            temperature line's colors; bit 7 0, and a record that sets it is refused
//   [27..]   the rain bars' palette, BAR_PALETTE_UINT8's bytes: 3 per stop, 1 to 5 stops;
//            none while the style draws no rain bars (another shown style may: the rain
//            trend is shared)
//   the last three, after the palette: the temperature line's colors, CLAY_LINE_STYLE_UINT8's
//            last three bytes (persist.h TEMP_COLORS), while bit 6 of the grid byte is set. The
//            phone always sends them; a record stored before them is whole without
// A record stored before the grid byte (26 + 3k bytes) fails graph_style_valid under this
// layout and reads as no record until the phone resends it.
// Lockstep with src/pkjs/forecast-graphs/domain/graph-style-wire.js (packRecord), pinned by
// test/forecast-graphs/domain/graph-style-wire.test.js and test/c/graph_style_test.c.
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#if defined(PBL_PLATFORM_EMERY)
#define GRAPH_STYLE_COUNT      3
#define GS_HOURS               0
#define GS_FLAGS               1
#define GS_SCALE               2
#define GS_MAP                 3
#define GS_INSETS              7
#define GS_LINE_STYLE          12
#define GS_GRID                26
#define GS_PALETTE             27
#define GS_MAP_BYTES           4    // one per line, SECOND..FIFTH
#define GS_LINE_STYLE_BYTES    14   // CLAY_LINE_STYLE_UINT8's, short of the temperature's colors
#define GS_TEMP_COLOR_BYTES    3    // and those, at the record's end (GS_GRID_TEMP_COLORS)
#define GS_STOP_BYTES          3    // one palette stop (palette.h)
#define GS_MAX_STOPS           5    // palette.h PALETTE_MAX_STOPS
#define GS_FLAG_NIGHT          0x01
#define GS_FLAG_AXIS_MASK      0xFE // config.h GRAPH_OPT_AXIS_MASK
#define GRAPH_STYLE_MIN_BYTES  GS_PALETTE   // no palette: the style draws no rain bars
#define GRAPH_STYLE_MAX_BYTES  (GS_PALETTE + GS_STOP_BYTES * GS_MAX_STOPS + GS_TEMP_COLOR_BYTES)
#define GS_GRID_ON             0x01
#define GS_GRID_VALUES_SHIFT   1
#define GS_GRID_VALUES_MASK    0x06
#define GS_GRID_VALUES_LEFT    0
#define GS_GRID_VALUES_RIGHT   1
#define GS_GRID_VALUES_BOTH    2
#define GS_GRID_VALUES_OFF     3
#define GS_GRID_METRIC_SHIFT   3
#define GS_GRID_METRIC_MASK    0x38
#define GS_GRID_METRIC_TEMP    0    // the temperature: the one metric with grid lines yet
#define GS_GRID_TEMP_COLORS    0x40 // the record ends on the temperature line's colors
#define GS_GRID_RESERVED       0x80 // must be 0
#define GS_TREND_SPARE         5    // the spare trend (series.h SERIES_SPARE; 5 is SERIES_BARS)
#define GS_TREND_MAX           GS_TREND_SPARE

// The line styling's bytes in a record, from GS_LINE_STYLE (CLAY_LINE_STYLE_UINT8's layout,
// forecast-graphs/domain/graph-wire.js buildLineStyleBytes; app_message.c handle_line_style stores the
// first style's the same way).
#define GS_LS_SECOND_COLOR     0
#define GS_LS_FILL_COLOR       1
#define GS_LS_THIRD_COLOR      2
#define GS_LS_FLAGS            3    // bit 0: the main metric's area fill; bit 1 (Bold values,
                                    // persist.h LINE_STYLE_FLAG_BOLD_NUMBERS) never set here:
                                    // every style reads the flag CLAY_LINE_STYLE_UINT8 carries
#define GS_LS_NIGHT            4    // the four night colours (persist.h NIGHT_COLOR_BYTES)
#define GS_LS_FOURTH_COLOR     8
#define GS_LS_STYLES           9    // SECOND, THIRD, FOURTH line styles (LINE_STYLES)
#define GS_LS_FIFTH_COLOR      12
#define GS_LS_FIFTH_STYLE      13
#define GS_LS_FILL_ON          0x01

// emery: the bytes of the temperature line's colors a record ends on: 0 in one stored before them.
static inline int graph_style_temp_bytes(const uint8_t *rec) {
    return (rec[GS_GRID] & GS_GRID_TEMP_COLORS) ? GS_TEMP_COLOR_BYTES : 0;
}

// emery: the bytes of the rain bars' palette in a record of `len` bytes, from GS_PALETTE to the
// temperature's colors.
static inline int graph_style_palette_bytes(const uint8_t *rec, int len) {
    return len - GS_PALETTE - graph_style_temp_bytes(rec);
}

// emery: whether `len` bytes are a whole record: the fixed fields, 0 to 5 whole palette stops,
// the temperature's colors when the grid byte says so, each line's trend 1 to GS_TREND_MAX or 0,
// and the grid byte's reserved bit clear. A malformed record is refused whole (app_message.c), so
// the last good one stays.
static inline bool graph_style_valid(const uint8_t *rec, int len) {
    if (len < GRAPH_STYLE_MIN_BYTES || (rec[GS_GRID] & GS_GRID_RESERVED)) { return false; }
    const int palette = graph_style_palette_bytes(rec, len);
    if (palette < 0 || palette > GS_STOP_BYTES * GS_MAX_STOPS || palette % GS_STOP_BYTES != 0) {
        return false;
    }
    for (int i = 0; i < GS_MAP_BYTES; ++i) {
        if (rec[GS_MAP + i] > GS_TREND_MAX) { return false; }
    }
    return true;
}

// emery: the hours a style draws of the `sent` hours: its hours byte caps them, 0 (or as
// many as were sent, or more) draws every hour sent.
static inline int graph_style_shown(int sent, int hours) {
    return (hours > 0 && hours < sent) ? hours : sent;
}

// emery: the trend line `line` (SERIES_SECOND = 1 .. SERIES_FIFTH = 4) reads, as a map value
// (forecast_layer.c graph_style_series names its SeriesId), 0 while the style draws no line
// there.
static inline uint8_t graph_style_trend(const uint8_t *rec, int line) {
    return rec[GS_MAP + line - 1];
}

// emery: whether a whole record of `len` bytes draws rain bars: it carries their palette.
static inline bool graph_style_bars(const uint8_t *rec, int len) {
    return graph_style_palette_bytes(rec, len) > 0;
}

// emery: the temperature line's three colors in a whole record of `len` bytes, NULL in one stored
// before them.
static inline const uint8_t *graph_style_temp_colors(const uint8_t *rec, int len) {
    const int n = graph_style_temp_bytes(rec);
    return n ? rec + len - n : NULL;
}

// emery: whether a whole record's style draws grid lines (its grid byte's bit 0).
static inline bool graph_style_grid_on(const uint8_t *rec) {
    return (rec[GS_GRID] & GS_GRID_ON) != 0;
}

// emery: where the style's grid lines carry their numbers: GS_GRID_VALUES_LEFT, _RIGHT, _BOTH
// or _OFF.
static inline int graph_style_grid_values(const uint8_t *rec) {
    return (rec[GS_GRID] & GS_GRID_VALUES_MASK) >> GS_GRID_VALUES_SHIFT;
}

// emery: the metric the style's grid lines follow: GS_GRID_METRIC_TEMP, or one this watch
// doesn't know yet (it then draws no grid lines).
static inline int graph_style_grid_metric(const uint8_t *rec) {
    return (rec[GS_GRID] & GS_GRID_METRIC_MASK) >> GS_GRID_METRIC_SHIFT;
}
#endif  // PBL_PLATFORM_EMERY
