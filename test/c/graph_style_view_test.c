// Host tests for the graph style on screen and its record (emery; appendix/graph_style_view.c),
// run over persist.c's GRAPH_STYLE accessors and the fake flash (fake_persist.h), as the forecast
// layer holds it: main_window lays a view out from the days its graph style's record draws
// (render_active_view: Daily summary takes a days graph's columns, and the graph drops its
// weekdays beside a summary of as many days; docs/adr/0015). Pins:
//   1. a load reads the record stored now, also for the style already held: one settings message
//      stores a style's new record (app_message.c handle_graph_styles) and lays the view on
//      screen out again before the forecast layer refreshes, so a load that kept the record of
//      the same style read the days before the change (the Pebble Time 2 showed the weekdays
//      twice, under the graph and in Daily summary, until the next flick);
//   2. it reports a change only when the style or its record changed, the temperature line's
//      colors at the record's end among it, so the forecast layer repaints for nothing else;
//   3. a style with no record, or a record that isn't whole, holds none: 0 days.
// Build & run via scripts/test-c.sh (-DPBL_PLATFORM_EMERY).
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "c/appendix/graph_style_view.h"
#include "c/appendix/persist.h"
#include "fake_persist.h"

// persist.c's GRAPH_STYLE_2 (59 is GRAPH_STYLE_1): a broken record is seeded there directly.
#define GRAPH_STYLE_2_SLOT 60u

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d want %d\n", name, got, want);
        s_failures++;
    }
}

// A whole record of `hours` with no rain bars: 72 draws 3 days, 120 draws 5, 24 is hourly.
static int record(uint8_t *rec, uint8_t hours) {
    memset(rec, 0, GRAPH_STYLE_MAX_BYTES);
    rec[GS_HOURS] = hours;
    rec[GS_FLAGS] = GS_FLAG_NIGHT;
    rec[GS_MAP + 0] = 1;
    return GRAPH_STYLE_MIN_BYTES;
}

// What the phone sends for style k, stored as handle_graph_styles stores it.
static void phone_sends(uint8_t k, uint8_t hours) {
    uint8_t rec[GRAPH_STYLE_MAX_BYTES];
    const int len = record(rec, hours);
    expect("phone_sends.stored", persist_set_graph_style(k, rec, (size_t) len), 1);
}

// The owner's case: a screen's 5-day graph turned into a 3-day one under its 3-day Daily summary,
// in one save. The view on screen keeps its style (slot 0) and its record changes under it.
static void same_style_new_record(void) {
    flash_reset();
    GraphStyleView v;
    memset(&v, 0, sizeof(v));
    phone_sends(0, 120);
    phone_sends(1, 24);
    graph_style_view_load(&v, 1);   // the watch shows the other screen's hourly graph
    expect("five.load_changed", graph_style_view_load(&v, 0), 1);   // a flick to the 5-day one
    expect("five.days", graph_style_view_days(&v), 5);
    expect("five.again_no_change", graph_style_view_load(&v, 0), 0);
    expect("five.again_days", graph_style_view_days(&v), 5);

    phone_sends(0, 72);   // the save: the same style, now 3 days
    expect("three.load_changed", graph_style_view_load(&v, 0), 1);
    expect("three.days", graph_style_view_days(&v), 3);
    expect("three.style", v.k, 0);
    expect("three.again_no_change", graph_style_view_load(&v, 0), 0);

    phone_sends(0, 24);   // back to an hourly graph
    expect("hourly.load_changed", graph_style_view_load(&v, 0), 1);
    expect("hourly.days", graph_style_view_days(&v), 0);
    expect("hourly.has_record", v.len, GRAPH_STYLE_MIN_BYTES);

    uint8_t rec[GRAPH_STYLE_MAX_BYTES];
    const int len = record(rec, 24);
    rec[GS_FLAGS] = 0;   // only Day / night shading off: same days, another look
    persist_set_graph_style(0, rec, (size_t) len);
    expect("look.load_changed", graph_style_view_load(&v, 0), 1);
    expect("look.reads_it", v.rec[GS_FLAGS], 0);
}

// The temperature line's colors at a record's end: a record stored before them loads as it is, and
// a new color alone is a change.
static void colors_at_the_end(void) {
    flash_reset();
    GraphStyleView v;
    memset(&v, 0, sizeof(v));
    phone_sends(0, 24);   // stored before the colors
    graph_style_view_load(&v, 0);
    expect("colors.old_len", v.len, GRAPH_STYLE_MIN_BYTES);
    expect("colors.old_none", graph_style_temp_colors(v.rec, v.len) == NULL, 1);

    uint8_t rec[GRAPH_STYLE_MAX_BYTES];
    const int len = record(rec, 24) + GS_TEMP_COLOR_BYTES;
    rec[GS_GRID] = GS_GRID_TEMP_COLORS;
    memset(&rec[len - GS_TEMP_COLOR_BYTES], 0xF0, GS_TEMP_COLOR_BYTES);
    persist_set_graph_style(0, rec, (size_t) len);
    expect("colors.load_changed", graph_style_view_load(&v, 0), 1);
    expect("colors.len", v.len, GRAPH_STYLE_MIN_BYTES + GS_TEMP_COLOR_BYTES);
    expect("colors.no_change", graph_style_view_load(&v, 0), 0);
    rec[len - 1] = 0xF2;   // the last byte: the hot color
    persist_set_graph_style(0, rec, (size_t) len);
    expect("colors.new_color_changed", graph_style_view_load(&v, 0), 1);
    expect("colors.reads_it", graph_style_temp_colors(v.rec, v.len)[2], 0xF2);
}

// The longest record there is (five palette stops and the colors) through the store.
static void longest_record(void) {
    flash_reset();
    GraphStyleView v;
    memset(&v, 0, sizeof(v));
    uint8_t rec[GRAPH_STYLE_MAX_BYTES];
    record(rec, 24);
    rec[GS_GRID] = GS_GRID_TEMP_COLORS;
    for (int i = GS_PALETTE; i < GRAPH_STYLE_MAX_BYTES; ++i) { rec[i] = (uint8_t) i; }
    expect("longest.stored", persist_set_graph_style(2, rec, sizeof(rec)), 1);
    expect("longest.same_no_change", persist_set_graph_style(2, rec, sizeof(rec)), 0);
    expect("longest.load_changed", graph_style_view_load(&v, 2), 1);
    expect("longest.len", v.len, GRAPH_STYLE_MAX_BYTES);
    expect("longest.whole", memcmp(v.rec, rec, sizeof(rec)), 0);
}

// A fresh install: the forecast layer loads the first style before the first settings message,
// which stores its record and lays the view out.
static void first_record_after_none(void) {
    flash_reset();
    GraphStyleView v;
    memset(&v, 0, sizeof(v));
    expect("none.no_change", graph_style_view_load(&v, 0), 0);
    expect("none.days", graph_style_view_days(&v), 0);
    expect("none.len", v.len, 0);
    phone_sends(0, 72);
    expect("first.load_changed", graph_style_view_load(&v, 0), 1);
    expect("first.days", graph_style_view_days(&v), 3);
}

// Another style is a change even with the same bytes; a deleted or broken record holds none.
static void other_style_and_no_record(void) {
    flash_reset();
    GraphStyleView v;
    memset(&v, 0, sizeof(v));
    phone_sends(0, 72);
    phone_sends(1, 72);
    graph_style_view_load(&v, 0);
    expect("other.load_changed", graph_style_view_load(&v, 1), 1);
    expect("other.style", v.k, 1);
    expect("other.days", graph_style_view_days(&v), 3);

    expect("deleted.stored", persist_set_graph_style(1, NULL, 0), 1);   // an empty tuple
    expect("deleted.load_changed", graph_style_view_load(&v, 1), 1);
    expect("deleted.len", v.len, 0);
    expect("deleted.days", graph_style_view_days(&v), 0);

    uint8_t rec[GRAPH_STYLE_MAX_BYTES];
    record(rec, 120);
    flash_seed(GRAPH_STYLE_2_SLOT, rec, GRAPH_STYLE_MIN_BYTES - 1);   // stored before the grid byte
    expect("broken.no_change", graph_style_view_load(&v, 1), 0);
    expect("broken.days", graph_style_view_days(&v), 0);
}

int main(void) {
    same_style_new_record();
    colors_at_the_end();
    longest_record();
    first_record_after_none();
    other_style_and_no_record();
    if (s_failures) {
        printf("graph_style_view_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("graph_style_view_test OK\n");
    return 0;
}
