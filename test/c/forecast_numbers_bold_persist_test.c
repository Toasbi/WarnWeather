// Host tests for the FORECAST_NUMBERS_BOLD persist accessors in appendix/persist.c:
// persist_set_forecast_numbers_bold() and persist_get_forecast_numbers_bold(), the flash side
// of Bold values for the forecast graph's high and low (bit 1 of CLAY_LINE_STYLE_UINT8's flag
// byte, which line_style_decode_test.c pins). Run for real over the RAM map of the
// persistent-storage syscalls (fake_persist.h), to pin:
//   1. the on-flash slot number (70), after ALERT_FLICK's (69): persist.c's `enum key` is
//      append-only because its values ARE the storage slots;
//   2. off is the ABSENT slot: a watch whose Bold values was never on never writes it, and
//      switching it off deletes the slot;
//   3. the change gating (AGENTS.md: "Write persist only when the value changed"): the same
//      value again costs no flash write and reports false, so handle_line_style marks nothing
//      dirty;
//   4. a flag stored before a relaunch reads back on (text_labels_refresh's read).
// Built twice by scripts/test-c.sh with WW_LINE_STYLE, which declares the accessors (every
// platform but aplite): as basalt, diorite and flint store a bool (persist_write_bool), and as
// emery does, through persist_store.c's RAM copy (one byte of persist_write_data).
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "c/appendix/persist.h"
#include "fake_persist.h"

#if !defined(WW_LINE_STYLE)
#error "forecast_numbers_bold_persist_test.c must be built with WW_LINE_STYLE"
#endif

// Pinned by NUMBER on purpose: an insertion above FORECAST_NUMBERS_BOLD in the enum would move
// it onto some other key's slot on every installed watch.
#define NUMBERS_BOLD_SLOT 70u
#define ALERT_FLICK_SLOT 69u

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d want %d\n", name, got, want);
        s_failures++;
    }
}

// The writes that reached flash: a bool on every watch but emery, its byte as data on emery.
static int flash_writes(void) {
    return s_data_writes + s_bool_writes;
}

static void absent_reads_regular(void) {
    flash_reset();
    expect("absent.regular", persist_get_forecast_numbers_bold(), 0);
    // Every Clay message of a watch whose Bold values stays off: nothing to write.
    for (int i = 0; i < 3; i++) {
        expect("absent.off_no_change", persist_set_forecast_numbers_bold(false), 0);
    }
    expect("absent.no_write", flash_writes(), 0);
    expect("absent.no_delete", s_deletes, 0);
    expect("absent.slot", s_present[NUMBERS_BOLD_SLOT], 0);
}

static void on_lands_in_slot_70_alone(void) {
    flash_reset();
    expect("on.changed", persist_set_forecast_numbers_bold(true), 1);
    expect("on.one_write", flash_writes(), 1);
    expect("on.slot", s_present[NUMBERS_BOLD_SLOT], 1);
    expect("on.one_byte", (int) s_len[NUMBERS_BOLD_SLOT], 1);
    expect("on.reads_bold", persist_get_forecast_numbers_bold(), 1);
    int others = 0;
    for (uint32_t k = 0; k < FAKE_KEYS; k++) {
        if (k != NUMBERS_BOLD_SLOT && s_present[k]) { others++; }
    }
    expect("on.no_neighbours_touched", others, 0);
    expect("on.not_on_alert_flick", s_present[ALERT_FLICK_SLOT], 0);
    // The same flag in every later Clay message: no write, nothing dirty.
    for (int i = 0; i < 3; i++) {
        expect("on.again_no_change", persist_set_forecast_numbers_bold(true), 0);
    }
    expect("on.again_no_write", flash_writes(), 1);
}

static void off_deletes_the_slot(void) {
    flash_reset();
    persist_set_forecast_numbers_bold(true);
    expect("off.changed", persist_set_forecast_numbers_bold(false), 1);
    expect("off.deleted", s_present[NUMBERS_BOLD_SLOT], 0);
    expect("off.one_delete", s_deletes, 1);
    expect("off.no_write", flash_writes(), 1);
    expect("off.reads_regular", persist_get_forecast_numbers_bold(), 0);
    expect("off.again_no_change", persist_set_forecast_numbers_bold(false), 0);
    expect("off.again_no_delete", s_deletes, 1);
    // And it can come back.
    expect("off.on_again", persist_set_forecast_numbers_bold(true), 1);
    expect("off.reads_bold_again", persist_get_forecast_numbers_bold(), 1);
}

static void stored_flag_reads_after_a_relaunch(void) {
    flash_reset();
    const uint8_t on = 1;
    flash_seed(NUMBERS_BOLD_SLOT, &on, 1);   // stored before the relaunch: nothing cached
    expect("relaunch.reads_bold", persist_get_forecast_numbers_bold(), 1);
    expect("relaunch.same_no_change", persist_set_forecast_numbers_bold(true), 0);
    expect("relaunch.no_write", flash_writes(), 0);
}

int main(void) {
    absent_reads_regular();
    on_lands_in_slot_70_alone();
    off_deletes_the_slot();
    stored_flag_reads_after_a_relaunch();
    if (s_failures) {
        printf("forecast_numbers_bold_persist_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("forecast_numbers_bold_persist_test OK\n");
    return 0;
}
