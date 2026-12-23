// Host tests for graph_style.h (emery's graph style records): which records are whole, the
// hours a style draws of the hours sent, the trend each line reads (the spare trend among
// them), whether it draws rain bars, its grid byte (grid lines, their numbers' side, the
// metric; a record stored before the grid byte reads as none) and the temperature line's colors
// at its end (a record stored before them has none and stays whole). The record layout is in
// lockstep with src/pkjs/forecast-graphs/domain/graph-style-wire.js packRecord
// (test/forecast-graphs/domain/graph-style-wire.test.js pins the same offsets).
// Build & run via scripts/test-c.sh (-DPBL_PLATFORM_EMERY).
#include <stdio.h>
#include <string.h>
#include "c/appendix/graph_style.h"

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d, want %d\n", name, got, want);
        s_failures++;
    }
}

// A whole record stored before the temperature's colors: hours, flags, scale, the map, the insets,
// the line styling and `stops` palette stops.
static int record(uint8_t *rec, int stops) {
    memset(rec, 0, GRAPH_STYLE_MAX_BYTES);
    rec[GS_HOURS] = 24;
    rec[GS_FLAGS] = GS_FLAG_NIGHT;
    rec[GS_MAP + 0] = 1;   // SECOND reads SECOND
    rec[GS_MAP + 1] = 4;   // THIRD reads FIFTH
    return GS_PALETTE + GS_STOP_BYTES * stops;
}

// The temperature line's colors at the record's end (bit 6 of the grid byte).
static void test_temp_colors(void) {
    uint8_t rec[GRAPH_STYLE_MAX_BYTES + 4];
    expect("colors.bytes", GS_TEMP_COLOR_BYTES, 3);
    expect("colors.bit", GS_GRID_TEMP_COLORS, 0x40);
    for (int stops = 0; stops <= GS_MAX_STOPS; ++stops) {
        // Stored before them: whole, and none to read.
        int len = record(rec, stops);
        expect("colors.old_valid", graph_style_valid(rec, len), 1);
        expect("colors.old_none", graph_style_temp_colors(rec, len) == NULL, 1);
        expect("colors.old_palette", graph_style_palette_bytes(rec, len), GS_STOP_BYTES * stops);
        // With them: three bytes more, read at the end, none of them the palette's.
        rec[GS_GRID] |= GS_GRID_TEMP_COLORS;
        for (int i = 0; i < GS_TEMP_COLOR_BYTES; ++i) { rec[len + i] = (uint8_t) (0xF1 + i); }
        len += GS_TEMP_COLOR_BYTES;
        expect("colors.valid", graph_style_valid(rec, len), 1);
        const uint8_t *const colors = graph_style_temp_colors(rec, len);
        expect("colors.at_the_end", colors == rec + len - 3, 1);
        expect("colors.first", colors[0], 0xF1);
        expect("colors.last", colors[2], 0xF3);
        expect("colors.palette", graph_style_palette_bytes(rec, len), GS_STOP_BYTES * stops);
        expect("colors.bars", graph_style_bars(rec, len), stops > 0);
        // A part of them, or a byte too many: refused whole.
        for (int off = -2; off <= 2; ++off) {
            if (off) { expect("colors.wrong_length", graph_style_valid(rec, len + off), 0); }
        }
        // The other bits of the grid byte read as they do without.
        rec[GS_GRID] |= 0x01 | (GS_GRID_VALUES_BOTH << GS_GRID_VALUES_SHIFT);
        expect("colors.grid_on", graph_style_grid_on(rec), 1);
        expect("colors.grid_values", graph_style_grid_values(rec), GS_GRID_VALUES_BOTH);
        expect("colors.grid_metric", graph_style_grid_metric(rec), GS_GRID_METRIC_TEMP);
        rec[GS_GRID] |= 0x80;   // bit 7, still reserved
        expect("colors.reserved7", graph_style_valid(rec, len), 0);
    }
    // The longest record holds five stops and the colors: without the bit that length is six
    // stops, and with it one stop more is.
    record(rec, 5);
    expect("colors.no_bit", graph_style_valid(rec, GRAPH_STYLE_MAX_BYTES), 0);
    rec[GS_GRID] = GS_GRID_TEMP_COLORS;
    expect("colors.longest", graph_style_valid(rec, GRAPH_STYLE_MAX_BYTES), 1);
    expect("colors.six_stops", graph_style_valid(rec, GRAPH_STYLE_MAX_BYTES + GS_STOP_BYTES), 0);
    // The bit on a record too short for the colors.
    expect("colors.no_colors", graph_style_valid(rec, GS_PALETTE), 0);
}

int main(void) {
    uint8_t rec[GRAPH_STYLE_MAX_BYTES + 4];

    // The layout: the fixed fields, then the palette (graph-style-wire.js packRecord).
    expect("layout.map", GS_MAP, 3);
    expect("layout.insets", GS_INSETS, GS_MAP + GS_MAP_BYTES);
    expect("layout.line_style", GS_LINE_STYLE, GS_INSETS + 5);
    expect("layout.grid", GS_GRID, GS_LINE_STYLE + GS_LINE_STYLE_BYTES);
    expect("layout.palette", GS_PALETTE, GS_GRID + 1);
    expect("layout.min", GRAPH_STYLE_MIN_BYTES, 27);
    expect("layout.max", GRAPH_STYLE_MAX_BYTES, 45);

    // Whole records: 0 to 5 stops; with none the style draws no rain bars.
    for (int stops = 0; stops <= GS_MAX_STOPS; ++stops) {
        const int len = record(rec, stops);
        expect("valid.stops", graph_style_valid(rec, len), 1);
        expect("bars.stops", graph_style_bars(rec, len), stops > 0);
    }
    int len = record(rec, 5);
    expect("valid.empty", graph_style_valid(rec, 0), 0);
    expect("valid.short", graph_style_valid(rec, GS_PALETTE - 1), 0);
    expect("valid.part_stop", graph_style_valid(rec, len - 1), 0);
    expect("valid.six_stops", graph_style_valid(rec, len + GS_STOP_BYTES), 0);
    rec[GS_MAP + 3] = GS_TREND_SPARE;   // the spare trend: the fifth row a line can read
    expect("valid.spare_trend", graph_style_valid(rec, len), 1);
    expect("layout.spare", GS_TREND_SPARE, 5);
    rec[GS_MAP + 3] = GS_TREND_SPARE + 1;   // past the spare
    expect("valid.bad_trend", graph_style_valid(rec, len), 0);
    rec[GS_MAP + 3] = 0;   // off
    expect("valid.off_trend", graph_style_valid(rec, len), 1);

    // The grid byte: bit 0 on, bits 1-2 the values' side, bits 3-5 the metric, bit 6 the
    // temperature's colors (test_temp_colors), bit 7 0.
    len = record(rec, 2);
    rec[GS_MAP + 3] = 0;
    expect("grid.off", graph_style_grid_on(rec), 0);
    expect("grid.values_left", graph_style_grid_values(rec), GS_GRID_VALUES_LEFT);
    expect("grid.metric_temp", graph_style_grid_metric(rec), GS_GRID_METRIC_TEMP);
    rec[GS_GRID] = 0x01 | (1 << 1);
    expect("grid.on", graph_style_grid_on(rec), 1);
    expect("grid.values_right", graph_style_grid_values(rec), GS_GRID_VALUES_RIGHT);
    rec[GS_GRID] = 0x01 | (2 << 1);
    expect("grid.values_both", graph_style_grid_values(rec), GS_GRID_VALUES_BOTH);
    rec[GS_GRID] = 0x01 | (3 << 1) | (5 << 3);
    expect("grid.values_off", graph_style_grid_values(rec), GS_GRID_VALUES_OFF);
    expect("grid.metric_unknown", graph_style_grid_metric(rec), 5);
    expect("grid.valid_metric", graph_style_valid(rec, len), 1);
    rec[GS_GRID] = 0x3F;   // every bit of the grid lines
    expect("grid.valid_all", graph_style_valid(rec, len), 1);
    rec[GS_GRID] = 0x81;   // bit 7
    expect("grid.reserved7", graph_style_valid(rec, len), 0);
    rec[GS_GRID] = 0;

    test_temp_colors();

    // A record stored by 3.5.0, before the grid byte: 26 fixed bytes and 0 to 5 stops. None
    // is a whole record now, so the watch reads no record until the phone resends it.
    for (int stops = 0; stops <= GS_MAX_STOPS; ++stops) {
        record(rec, stops);
        expect("old.refused", graph_style_valid(rec, 26 + GS_STOP_BYTES * stops), 0);
    }

    // The hours a style draws of the hours sent.
    expect("shown.cap", graph_style_shown(68, 24), 24);
    expect("shown.cap_no_axis", graph_style_shown(68, 26), 26);
    expect("shown.all", graph_style_shown(68, 0), 68);
    expect("shown.equal", graph_style_shown(24, 24), 24);
    expect("shown.fewer_sent", graph_style_shown(14, 24), 14);
    expect("shown.none_sent", graph_style_shown(0, 24), 0);

    // Each line's trend.
    expect("trend.second", graph_style_trend(rec, 1), 1);
    expect("trend.third", graph_style_trend(rec, 2), 4);
    expect("trend.fourth_off", graph_style_trend(rec, 3), 0);
    rec[GS_MAP + 2] = GS_TREND_SPARE;
    expect("trend.fourth_spare", graph_style_trend(rec, 3), GS_TREND_SPARE);

    if (s_failures) { printf("%d graph style failure(s)\n", s_failures); return 1; }
    printf("graph style records OK\n");
    return 0;
}
