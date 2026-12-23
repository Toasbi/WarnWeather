// Host tests for the temperature line's three colors as persist.c stores them (color watches
// only): bytes [14..16] of CLAY_LINE_STYLE_UINT8, kept as sent (app_message.c handle_line_style).
// Run for real over the RAM map of the persistent-storage syscalls (fake_persist.h), to pin:
//   1. the on-flash slot number: persist.c's `enum key` is append-only because its values ARE
//      the storage slots;
//   2. an absent slot's defaults, the phone's own (a watch that updated before the phone sent
//      its settings again): the theme's foreground below freezing, red, and the hot color;
//   3. a slot with fewer bytes reads as those defaults whole, never half of each;
//   4. the change gating (AGENTS.md: "Write persist only when the value changed"): the same
//      colors again cost no flash write and report false, so handle_line_style marks nothing
//      dirty.
// Built twice by scripts/test-c.sh with the watches' theme (theme.c, over the config below): as
// basalt, and as emery, through persist_store.c's RAM copy.
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "c/appendix/config.h"
#include "c/appendix/persist.h"
#include "fake_persist.h"

#if !defined(PBL_COLOR) || !defined(WW_THEME_POLARITY)
#error "temp_colors_persist_test.c must be built with PBL_COLOR and WW_THEME_POLARITY"
#endif

// Pinned by NUMBER on purpose: an insertion above it in the enum would move it onto some other
// key's slot on every installed watch.
#define TEMP_COLORS_SLOT 74u

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d want %d\n", name, got, want);
        s_failures++;
    }
}

static Config s_config;
const Config *config_get(void) {
    return &s_config;
}

// What the getter fills in, over bytes it must not leave.
static void expect_colors(const char *name, uint8_t cold, uint8_t normal, uint8_t hot) {
    uint8_t got[TEMP_COLOR_BYTES + 1];
    memset(got, 0x55, sizeof(got));
    persist_get_temp_colors(got);
    if (got[0] != cold || got[1] != normal || got[2] != hot || got[3] != 0x55) {
        printf("FAIL %s: got %02X %02X %02X (then %02X), want %02X %02X %02X (then 55)\n", name,
               got[0], got[1], got[2], got[3], cold, normal, hot);
        s_failures++;
    }
}

static void expect_defaults(const char *name) {
    // The four themes: dark, light, Black & White and its light one. The foreground is white
    // on black, black on white.
    static const uint8_t FG[] = { 0xFF, 0xC0, 0xFF, 0xC0 };
    for (uint8_t theme = 0; theme < 4; ++theme) {
        s_config.theme = theme;
        expect_colors(name, FG[theme], 0xF0, 0xF2);
    }
    s_config.theme = 0;
}

static void absent_and_short(void) {
    flash_reset();
    expect("bytes", TEMP_COLOR_BYTES, 3);
    expect_defaults("absent");
    // Fewer bytes: one, and two.
    static const uint8_t OLD[] = { 0x01, 0xC3 };
    for (size_t len = 1; len <= sizeof(OLD); ++len) {
        flash_seed(TEMP_COLORS_SLOT, OLD, len);
        expect_defaults("short");
    }
    expect("read.no_write", s_data_writes + s_deletes, 0);
}

static void stored(void) {
    flash_reset();
    static const uint8_t SENT[] = { 0xC7, 0xF8, 0xE2 };
    expect("set.changed", persist_set_temp_colors(SENT), 1);
    expect("set.one_write", s_data_writes, 1);
    expect("set.slot", s_present[TEMP_COLORS_SLOT], 1);
    expect("set.bytes", (int) s_len[TEMP_COLORS_SLOT], TEMP_COLOR_BYTES);
    expect("set.as_sent", memcmp(s_blob[TEMP_COLORS_SLOT], SENT, sizeof(SENT)), 0);
    int others = 0;
    for (uint32_t k = 0; k < FAKE_KEYS; k++) {
        if (k != TEMP_COLORS_SLOT && s_present[k]) { others++; }
    }
    expect("set.no_neighbors_touched", others, 0);
    expect_colors("set.reads", 0xC7, 0xF8, 0xE2);
    // The theme moves the defaults alone.
    s_config.theme = 1;
    expect_colors("set.reads_on_light", 0xC7, 0xF8, 0xE2);
    s_config.theme = 0;
    // The same colors in every later Clay message: no write, nothing dirty.
    for (int i = 0; i < 3; i++) { expect("set.again_no_change", persist_set_temp_colors(SENT), 0); }
    expect("set.again_no_write", s_data_writes, 1);
    // One color of the three is a change.
    for (int i = 0; i < TEMP_COLOR_BYTES; ++i) {
        uint8_t next[TEMP_COLOR_BYTES];
        memcpy(next, SENT, sizeof(next));
        next[i] = 0xCC;
        persist_set_temp_colors(SENT);
        expect("set.one_color_changed", persist_set_temp_colors(next), 1);
        expect_colors("set.one_color_reads", next[0], next[1], next[2]);
    }
}

static void after_a_relaunch(void) {
    flash_reset();
    static const uint8_t SENT[] = { 0xC7, 0xF8, 0xE2 };
    flash_seed(TEMP_COLORS_SLOT, SENT, sizeof(SENT));   // stored before it: nothing cached
    expect_colors("relaunch.reads", 0xC7, 0xF8, 0xE2);
    expect("relaunch.same_no_change", persist_set_temp_colors(SENT), 0);
    expect("relaunch.no_write", s_data_writes, 0);
}

int main(void) {
    absent_and_short();
    stored();
    after_a_relaunch();
    if (s_failures) {
        printf("temp_colors_persist_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("temp_colors_persist_test OK\n");
    return 0;
}
