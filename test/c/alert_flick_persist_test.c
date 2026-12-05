// Host tests for the ALERT_FLICK persist accessors in appendix/persist.c (emery,
// docs/adr/0012-big-alerts-answer-a-flick.md): persist_set_alert_flick() and
// persist_get_alert_flick(), which keep what a flick left of the big alerts through a relaunch.
// Run for real over the RAM map of the persistent-storage syscalls (fake_persist.h), to pin:
//   1. the on-flash slot number (69), after the countdown entries' (68): persist.c's `enum key`
//      is append-only because its values ARE the storage slots;
//   2. the store reads back as written, and a slot of another size (a later version's, or a
//      truncated one) reads as nothing left;
//   3. the change gating (AGENTS.md: "Write persist only when the value changed"): the same
//      store again costs no flash write and reports false;
//   4. nothing left is the ABSENT slot: an empty store writes nothing, and emptying the store
//      deletes the slot.
// Built for emery with the macros its build has (WW_ALERT_FLICK and what it needs).
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "c/appendix/persist.h"
#include "fake_persist.h"

// Pinned by NUMBER on purpose: an insertion above ALERT_FLICK in the enum would move it onto
// some other key's slot on every installed watch.
#define ALERT_FLICK_SLOT 69u
#define COUNTDOWN_ENTRIES_SLOT 68u

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d want %d\n", name, got, want);
        s_failures++;
    }
}

// A store with a dismissed countdown alert and a shrunk rain alert.
static AlertFlickStore some_store(void) {
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    s.cd[1] = (AlertFlickRecord) { .anchor = 1795874400u, .icon = 9, .state = ALERT_DISMISSED };
    s.rain_until = 1795875000u;
    s.rain_state = ALERT_ICON;
    s.rain_rained = 1;
    return s;
}

static void round_trip(void) {
    flash_reset();
    AlertFlickStore out;
    memset(&out, 0xA5, sizeof(out));
    expect("absent.reads_false", persist_get_alert_flick(&out), 0);
    expect("absent.reads_empty", alert_flick_empty(&out), 1);
    expect("absent.zeroed", out.rain_until == 0 && out.cd[1].anchor == 0, 1);
    AlertFlickStore s = some_store();
    expect("write.changed", persist_set_alert_flick(&s), 1);
    expect("write.slot", s_present[ALERT_FLICK_SLOT], 1);
    expect("write.size", (int)s_len[ALERT_FLICK_SLOT], ALERT_FLICK_STORE_BYTES);
    expect("write.not_on_countdowns", s_present[COUNTDOWN_ENTRIES_SLOT], 0);
    expect("read.true", persist_get_alert_flick(&out), 1);
    expect("read.same", memcmp(&out, &s, sizeof(s)), 0);
    const int writes = s_data_writes;
    expect("same.no_change", persist_set_alert_flick(&s), 0);
    expect("same.no_write", s_data_writes, writes);
    s.cd[1].state = ALERT_ICON;
    expect("other.changed", persist_set_alert_flick(&s), 1);
    expect("other.wrote", s_data_writes, writes + 1);
}

static void empty_is_absent(void) {
    flash_reset();
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    expect("empty.no_change", persist_set_alert_flick(&s), 0);
    expect("empty.no_write", s_data_writes, 0);
    expect("empty.absent", s_present[ALERT_FLICK_SLOT], 0);
    AlertFlickStore some = some_store();
    persist_set_alert_flick(&some);
    expect("emptied.changed", persist_set_alert_flick(&s), 1);
    expect("emptied.deleted", s_present[ALERT_FLICK_SLOT], 0);
    // A store of states past the states (a later version's) is empty too.
    s.rain_state = 5;
    expect("garbage.no_write", persist_set_alert_flick(&s), 0);
}

static void other_size_reads_empty(void) {
    AlertFlickStore some = some_store();
    uint8_t bytes[ALERT_FLICK_STORE_BYTES + 8];
    memset(bytes, 0, sizeof(bytes));
    memcpy(bytes, &some, sizeof(some));
    AlertFlickStore out;
    const size_t sizes[] = { ALERT_FLICK_STORE_BYTES - 8, ALERT_FLICK_STORE_BYTES + 8, 1 };
    for (unsigned i = 0; i < sizeof(sizes) / sizeof(sizes[0]); i++) {
        flash_reset();
        flash_seed(ALERT_FLICK_SLOT, bytes, sizes[i]);
        memset(&out, 0xA5, sizeof(out));
        expect("size.reads_false", persist_get_alert_flick(&out), 0);
        expect("size.reads_empty", alert_flick_empty(&out), 1);
    }
}

int main(void) {
    round_trip();
    empty_is_absent();
    other_size_reads_empty();
    if (s_failures) { printf("alert_flick_persist_test: %d failure(s)\n", s_failures); return 1; }
    printf("alert_flick_persist_test OK\n");
    return 0;
}
