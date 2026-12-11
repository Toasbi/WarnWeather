// Host tests for Daily summary's storage (emery; docs/adr/0015): appendix/daily_summary.c over
// the DAILY_SUMMARY persist accessors in appendix/persist.c, run for real over the RAM map of
// the persistent-storage syscalls (fake_persist.h), to pin:
//   1. the on-flash slot number (73), after DAYS_SERIES_TAIL's (72): persist.c's `enum key` is
//      append-only because its values ARE the storage slots;
//   2. a summary stored before a relaunch reads back at the first ask, and one that isn't a
//      whole summary reads as none;
//   3. the change gating (AGENTS.md: "Write persist only when the value changed"): the same
//      bytes again cost no flash write and report false, so handle_daily_summary marks nothing
//      dirty;
//   4. none is the ABSENT slot: an empty tuple deletes it.
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "c/appendix/daily_summary.h"
#include "c/appendix/persist.h"
#include "fake_persist.h"

// Pinned by NUMBER on purpose: an insertion above DAILY_SUMMARY in the enum would move it onto
// some other key's slot on every installed watch.
#define DAILY_SUMMARY_SLOT 73u
#define DAYS_SERIES_TAIL_SLOT 72u

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d want %d\n", name, got, want);
        s_failures++;
    }
}

static const uint8_t TWO_DAYS[] = { 2, 0x00, 0x2E, 0x55, 0x69, 0, 12, (uint8_t) -3, 13, 9, 1 };

static void stored_summary_reads_after_a_relaunch(void) {
    flash_reset();
    flash_seed(DAILY_SUMMARY_SLOT, TWO_DAYS, sizeof(TWO_DAYS));
    const uint8_t *d = daily_summary_get();   // the first ask reads persist
    expect("relaunch.reads", d != NULL, 1);
    expect("relaunch.bytes", d && memcmp(d, TWO_DAYS, sizeof(TWO_DAYS)) == 0, 1);
    expect("relaunch.same_no_change", daily_summary_set(TWO_DAYS, sizeof(TWO_DAYS)), 0);
    expect("relaunch.no_write", s_data_writes, 0);
}

static void a_new_summary_lands_in_slot_73_alone(void) {
    flash_reset();
    uint8_t five[20] = { 5, 0x80, 0x37, 0x55, 0x69 };
    for (int i = 0; i < 5; ++i) { five[5 + 3 * i] = (uint8_t) i; five[6 + 3 * i] = 20; }
    expect("five.changed", daily_summary_set(five, sizeof(five)), 1);
    expect("five.one_write", s_data_writes, 1);
    expect("five.slot", s_present[DAILY_SUMMARY_SLOT], 1);
    expect("five.bytes", (int) s_len[DAILY_SUMMARY_SLOT], 20);
    int others = 0;
    for (uint32_t k = 0; k < FAKE_KEYS; k++) {
        if (k != DAILY_SUMMARY_SLOT && s_present[k]) { others++; }
    }
    expect("five.no_neighbours_touched", others, 0);
    expect("five.not_on_the_days_series", s_present[DAYS_SERIES_TAIL_SLOT], 0);
    for (int i = 0; i < 3; i++) {
        expect("five.again_no_change", daily_summary_set(five, sizeof(five)), 0);
    }
    expect("five.again_no_write", s_data_writes, 1);
    five[7] = 1;   // day 0's low
    expect("five.a_low_changed", daily_summary_set(five, sizeof(five)), 1);
    expect("five.second_write", s_data_writes, 2);
    expect("five.reads_it", daily_summary_get()[7], 1);
}

static void none_deletes_the_slot(void) {
    expect("none.changed", daily_summary_set(NULL, 0), 1);
    expect("none.deleted", s_present[DAILY_SUMMARY_SLOT], 0);
    expect("none.reads_none", daily_summary_get() == NULL, 1);
    expect("none.again_no_change", daily_summary_set(NULL, 0), 0);
    expect("none.one_delete", s_deletes, 1);
}

int main(void) {
    stored_summary_reads_after_a_relaunch();   // first: daily_summary.c reads persist once
    a_new_summary_lands_in_slot_73_alone();
    none_deletes_the_slot();
    // A stored blob that isn't a whole summary (a truncated write) reads as none.
    flash_reset();
    expect("persist.short_read", persist_get_daily_summary((uint8_t[20]){ 0 }, 20), 0);
    flash_seed(DAILY_SUMMARY_SLOT, TWO_DAYS, 7);
    uint8_t buf[DAILY_SUMMARY_MAX_BYTES];
    const int n = persist_get_daily_summary(buf, sizeof(buf));
    expect("persist.truncated_is_not_valid", daily_summary_valid(buf, n), 0);
    if (s_failures) {
        printf("daily_summary_persist_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("daily_summary_persist_test OK\n");
    return 0;
}
