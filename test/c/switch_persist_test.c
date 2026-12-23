// Host tests for the switches persist.c stores as one bool whose usual side is the absent slot,
// both bits of CLAY_LINE_STYLE_UINT8's flag byte (line_style_decode_test.c pins them):
//   Bold values for the forecast graph's high and low (bit 1), slot 70;
//   Blue below freezing switched off (bit 2, color watches only), slot 74.
// Run for real over the RAM map of the persistent-storage syscalls (fake_persist.h), to pin of
// each:
//   1. the on-flash slot number: persist.c's `enum key` is append-only because its values ARE
//      the storage slots;
//   2. the usual side is the ABSENT slot: a watch that never left it never writes it, and
//      going back to it deletes the slot;
//   3. the change gating (AGENTS.md: "Write persist only when the value changed"): the same
//      value again costs no flash write and reports false, so handle_line_style marks nothing
//      dirty;
//   4. a flag stored before a relaunch reads back.
// Built twice by scripts/test-c.sh with WW_LINE_STYLE and PBL_COLOR, which declare the
// accessors: as basalt stores a bool (persist_write_bool; diorite and flint, too, which have
// Bold values alone), and as emery does, through persist_store.c's RAM copy (one byte of
// persist_write_data).
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "c/appendix/persist.h"
#include "fake_persist.h"

#if !defined(WW_LINE_STYLE) || !defined(PBL_COLOR)
#error "switch_persist_test.c must be built with WW_LINE_STYLE and PBL_COLOR"
#endif

// The slots pinned by NUMBER on purpose: an insertion above one in the enum would move it onto
// some other key's slot on every installed watch.
typedef struct {
    const char *name;
    uint32_t slot;
    bool (*get)(void);
    bool (*set)(bool);
} Switch;
static const Switch SWITCHES[] = {
    { "numbers_bold", 70, persist_get_forecast_numbers_bold, persist_set_forecast_numbers_bold },
    { "temp_one_color", 74, persist_get_temp_one_color, persist_set_temp_one_color },
};

static int s_failures = 0;

static void expect(const Switch *w, const char *what, int got, int want) {
    if (got != want) {
        printf("FAIL %s.%s: got %d want %d\n", w->name, what, got, want);
        s_failures++;
    }
}

// The writes that reached flash: a bool on every watch but emery, its byte as data on emery.
static int flash_writes(void) {
    return s_data_writes + s_bool_writes;
}

static void absent_reads_off(const Switch *w) {
    flash_reset();
    expect(w, "absent.off", w->get(), 0);
    // Every Clay message of a watch that never left the usual side: nothing to write.
    for (int i = 0; i < 3; i++) { expect(w, "absent.no_change", w->set(false), 0); }
    expect(w, "absent.no_write", flash_writes(), 0);
    expect(w, "absent.no_delete", s_deletes, 0);
    expect(w, "absent.slot", s_present[w->slot], 0);
}

static void on_lands_in_its_slot_alone(const Switch *w) {
    flash_reset();
    expect(w, "on.changed", w->set(true), 1);
    expect(w, "on.one_write", flash_writes(), 1);
    expect(w, "on.slot", s_present[w->slot], 1);
    expect(w, "on.one_byte", (int) s_len[w->slot], 1);
    expect(w, "on.reads", w->get(), 1);
    int others = 0;
    for (uint32_t k = 0; k < FAKE_KEYS; k++) {
        if (k != w->slot && s_present[k]) { others++; }
    }
    expect(w, "on.no_neighbours_touched", others, 0);
    // The same flag in every later Clay message: no write, nothing dirty.
    for (int i = 0; i < 3; i++) { expect(w, "on.again_no_change", w->set(true), 0); }
    expect(w, "on.again_no_write", flash_writes(), 1);
}

static void off_deletes_the_slot(const Switch *w) {
    flash_reset();
    w->set(true);
    expect(w, "off.changed", w->set(false), 1);
    expect(w, "off.deleted", s_present[w->slot], 0);
    expect(w, "off.one_delete", s_deletes, 1);
    expect(w, "off.no_write", flash_writes(), 1);
    expect(w, "off.reads", w->get(), 0);
    expect(w, "off.again_no_change", w->set(false), 0);
    expect(w, "off.again_no_delete", s_deletes, 1);
    // And it can come back.
    expect(w, "off.on_again", w->set(true), 1);
    expect(w, "off.reads_again", w->get(), 1);
}

static void stored_flag_reads_after_a_relaunch(const Switch *w) {
    flash_reset();
    const uint8_t on = 1;
    flash_seed(w->slot, &on, 1);   // stored before the relaunch: nothing cached
    expect(w, "relaunch.reads", w->get(), 1);
    expect(w, "relaunch.same_no_change", w->set(true), 0);
    expect(w, "relaunch.no_write", flash_writes(), 0);
}

int main(void) {
    for (size_t i = 0; i < sizeof(SWITCHES) / sizeof(SWITCHES[0]); i++) {
        absent_reads_off(&SWITCHES[i]);
        on_lands_in_its_slot_alone(&SWITCHES[i]);
        off_deletes_the_slot(&SWITCHES[i]);
        stored_flag_reads_after_a_relaunch(&SWITCHES[i]);
    }
    if (s_failures) {
        printf("switch_persist_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("switch_persist_test OK\n");
    return 0;
}
