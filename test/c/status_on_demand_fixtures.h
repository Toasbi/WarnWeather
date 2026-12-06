#pragma once

#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include <pebble.h>
#include "c/layers/status_on_demand_slots.h"

// The fixtures the host tests of the slots' side of a bar's On demand layout
// (layers/status_on_demand_slots.h) share: status_on_demand_test.c (the families, the member a
// slot takes, Today's high and low) and, on emery, status_on_demand_countdown_test.c (the
// countdown alerts, and the countdowns after the slots' texts that give their names up). The text
// is measured in a fake font, CHAR_W px a code point (status_row_text_w below, which the header
// measures with in place of status_row.c's). Each test is one translation unit, so each gets its
// own failure count. Static inline, so a test that uses only some of them compiles without
// unused-function warnings.

static int s_failures = 0;

static inline void expect(const char *name, long got, long want) {
    if (got != want) {
        printf("FAIL %s: got %ld want %ld\n", name, got, want);
        s_failures++;
    }
}

static inline void expect_str(const char *name, const char *got, const char *want) {
    if (strcmp(got, want) != 0) {
        printf("FAIL %s: got \"%s\" want \"%s\"\n", name, got, want);
        s_failures++;
    }
}

// Emery's row: 200 px less the 2 px margins. The engine takes the width as given, so the
// 64 KB build lays the same bars out.
#define ROW_W 196
#define CHAR_W 6
#define ICON_W 14
// The wind arrow's lane (status_row.c measure_slot reserves ARROW_H, 10 px on emery).
#define ARROW_LANE 10

// The fake font: CHAR_W px a code point, whichever of the row's two fonts.
int16_t status_row_text_w(const char *text, GFont font, int16_t content_w, int16_t h) {
    (void)font;
    (void)content_w;
    (void)h;
    int n = 0;
    for (const unsigned char *p = (const unsigned char *)text; *p; p++) {
        if ((*p & 0xC0) != 0x80) { n++; }
    }
    return (int16_t)(n * CHAR_W);
}

static const StatusOnDemandEnv s_env = { .band = { { 0, 0 }, { ROW_W + 4, 24 } }, .bar = 0 };

// Slot `s` showing `text` as a slot of `kind` / `icon`, with nothing else: no short form of its
// own, no wind direction, no merged alert, the regular font, and no countdown.
static inline void slot(StatusRowSlot *s, uint8_t kind, uint8_t icon, const char *text) {
    memset(s, 0, sizeof(*s));
    s->slot.kind = kind;
    s->slot.icon = icon;
    snprintf(s->text, sizeof(s->text), "%s", text);
    s->dir = -1;
    s->merged_item = -1;
#if defined(WW_COUNTDOWNS)
    s->cd_name = COUNTDOWN_NAME_WHOLE;
#endif
}

// Its full measure as status_row.c measure_slot takes it: its icon `icon_w` px wide, its text in
// the fake font, and the wind arrow's lane where it has a direction.
static inline StatusSlotMeasure full(const StatusRowSlot *s, int16_t icon_w) {
    StatusSlotMeasure m = { 0 };
    m.icon_w = icon_w;
    m.text_w = status_row_text_w(s->text, NULL, ROW_W, 0);
    m.present = icon_w > 0 || m.text_w > 0;
    m.suffix_w = s->dir >= 0 ? ARROW_LANE : 0;
    return m;
}

// No items on either side.
static inline void no_items(OdSideIn sides[2]) {
    memset(sides, 0, 2 * sizeof(*sides));
}

// One item `w` px wide on side `d` (0 left, 1 right), at every look, beside what is there.
static inline void add_item(OdSideIn sides[2], int d, uint8_t rank, int16_t w) {
    OdSideIn *s = &sides[d];
    s->rank[s->n] = rank;
    for (int lane = 0; lane < OD_LANES; lane++) { s->w[lane][s->n] = w; }
    s->n++;
}

// The bar laid out as status_on_demand_layout lays it out once a side has an item: the slots'
// families into `f`, then the watch's own status_od_lay_out: the engine's layout into `out` (on
// emery once more where the countdowns after the slots' texts give their names up, kept where that
// gains a slot), and each slot that draws a short member takes it, its text and its measure
// written back over `slots` and `m`. No rain alert takes a slot and no Battery item stands in
// here: the engine's own suites hold those.
static inline void lay_out(StatusRowSlot slots[3], StatusSlotMeasure m[3],
                           const OdSideIn sides[2], bool charging, StatusOdFamilies *f,
                           OdLayout *out) {
    StatusOnDemandPass pass;
    f->charging = charging;
    for (int i = 0; i < 3; i++) { status_od_family(f, i, &slots[i], &m[i], &s_env, ROW_W); }
    memcpy(pass.sides, sides, sizeof(pass.sides));
    const int8_t bleed[2] = { 0, 0 };
    StatusSlotPlace places[3];
    status_od_lay_out(f, &pass, bleed, 0, ROW_W, slots, m, places);
    expect("the places are the layout's", memcmp(places, pass.layout.place, sizeof(places)), 0);
    *out = pass.layout;
}

// Slot i's family alone, as status_od_family measures it.
static inline OdSlotIn family_of(const StatusRowSlot *s, const StatusSlotMeasure *m,
                                 bool charging) {
    StatusOdFamilies f;
    f.charging = charging;
    status_od_family(&f, 0, s, m, &s_env, ROW_W);
    return f.in[0];
}
