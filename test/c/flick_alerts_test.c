// Host tests of windows/flick_alerts.c (emery, docs/adr/0012-big-alerts-answer-a-flick.md): what
// a flick does once the router routes it, with the bars, the persist slots, the clock and the
// window faked here. Built by scripts/test-c.sh with the macros emery's build has.
#include <stdio.h>
#include <string.h>
#include "c/windows/flick_alerts.h"
#include "c/appendix/alert_flick.h"
#include "c/appendix/config.h"
#include "c/appendix/countdown.h"
#include "c/appendix/status_threshold.h"
#include "c/layers/status_row.h"

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) { printf("FAIL %s: got %d want %d\n", name, got, want); s_failures++; }
}

static void expect_calls(const char *name, const char *got, const char *want) {
    if (strcmp(got, want) != 0) {
        printf("FAIL %s: calls \"%s\" want \"%s\"\n", name, got, want);
        s_failures++;
    }
}

// ── Fakes ──

// The calls the module made, in order, a letter each: P the store saved, B the bars and T the
// strip refreshed, A the countdowns' clock armed, H health read, F the tap service followed.
static char s_calls[64];

static void call(char c) {
    const size_t n = strlen(s_calls);
    if (n + 1 < sizeof(s_calls)) {
        s_calls[n] = c;
        s_calls[n + 1] = '\0';
    }
}

static uint8_t s_blob[COUNTDOWN_ENTRIES_MAX_BYTES];   // the countdown entries persist holds
static size_t s_blob_len;
static int s_blob_reads;
static uint32_t s_shown;   // what the bars on screen report (status_row_flick_shown)
static time_t s_now;
static Config s_config;
// The extra On demand cells persist holds (CLAY_OD_EXTRA_UINT8), where Double flick to dismiss
// rides; s_extra_len 0 for none stored.
static uint8_t s_extra[THRESH_OD_EXTRA_BYTES];
static size_t s_extra_len;
static int s_extra_reads;

int persist_get_countdown_entries(uint8_t *out, size_t cap) {
    s_blob_reads++;
    const size_t n = s_blob_len < cap ? s_blob_len : cap;
    memcpy(out, s_blob, n);
    return (int) n;
}

int persist_get_od_extra_cells(uint8_t *out, size_t cap) {
    s_extra_reads++;
    const size_t n = s_extra_len < cap ? s_extra_len : cap;
    memcpy(out, s_extra, n);
    return (int) n;
}

// Double flick to dismiss, as the phone sends it: off sets its bit in the stored extra cells.
static void set_dismiss(bool on) {
    memset(s_extra, 0, sizeof(s_extra));
    s_extra[THRESH_OD_EXTRA_SWITCH_BYTE] = on ? 0 : THRESH_OD_EXTRA_NO_DISMISS_BIT;
    s_extra_len = sizeof(s_extra);
}

bool persist_set_alert_flick(const AlertFlickStore *s) {
    (void) s;
    call('P');
    return true;
}

uint32_t status_bar_flick_shown(void) { return s_shown; }
uint32_t top_status_layer_flick_shown(void) { return 0; }
void status_bar_refresh_all(void) { call('B'); }
void top_status_layer_refresh(void) { call('T'); }
void countdown_clock_arm(void) { call('A'); }
void main_window_sync_health(void) { call('H'); }
void main_window_flick_follow(void) { call('F'); }
time_t watch_services_now(void) { return s_now; }
const Config *config_get(void) { return &s_config; }

bool rain_countdown_spell(time_t now, uint32_t *start, uint32_t *end) {
    (void) now;
    *start = 0;
    *end = 0;
    return false;
}

// ── Entries ──

// 12:00 UTC on 29 November 2026: an event's start.
#define START 1795874400u
#define HOUR 3600u
// t0: an arbitrary point on the 32-bit ms clock; a flick in a row, and one past the row.
#define T0 1700000000u
#define IN_ROW 700u
#define LATE (VIEW_FLICK_PAIR_MS + 100u)

// One entry's head into s_blob, with no text: the strip's left slot, After a flick `flick`, its
// window before the event, `icon`, from `from` to `until`.
static void put(uint8_t flick, uint8_t icon, uint32_t from, uint32_t until) {
    uint8_t *p = s_blob + s_blob_len;
    memset(p, 0, COUNTDOWN_HEAD_BYTES);
    p[0] = 2u;
    p[1] = (uint8_t)(1u | (flick << COUNTDOWN_FLICK_SHIFT));
    p[2] = icon;
    for (int k = 0; k < 4; k++) {
        p[3 + k] = (uint8_t)(from >> (8 * k));
        p[7 + k] = (uint8_t)(until >> (8 * k));
    }
    s_blob_len += COUNTDOWN_HEAD_BYTES;
}

// A fresh start: an Icon alert in full on the bar on screen (entry 0, which a flick shrinks),
// nothing recorded, and no extra cells stored: Double flick to dismiss on, as before the phone
// sends it.
static void reset(void) {
    s_blob_len = 0;
    put(COUNTDOWN_FLICK_ICON, 9, START - HOUR, START);
    s_shown = 0x1 | STATUS_ROW_FLICK_SHRINKS;
    s_now = START - 600;
    s_config.view_double_flick = false;
    s_extra_len = 0;
    memset(alert_flick_live(), 0, sizeof(AlertFlickStore));
    s_calls[0] = '\0';
}

// A shrink or a dismissal saves the store, redraws the bars, arms the clock, reads the health a
// freed slot can show, and follows the tap service; a switch leaves all that to the window.
static void after_tests(void) {
    reset();
    uint32_t t = T0;
    expect("shrink.route", flick_alerts_route(t), FLICK_SHRINK);
    expect_calls("shrink.calls", s_calls, "PBTAHF");
    s_calls[0] = '\0';
    t += IN_ROW;
    expect("dismiss.route", flick_alerts_route(t), FLICK_DISMISS);
    expect_calls("dismiss.calls", s_calls, "PBTAHF");
    CountdownEntry e;
    countdown_at(s_blob, s_blob_len, 0, &e);
    expect("dismiss.recorded", alert_flick_countdown(alert_flick_live(), &e), ALERT_DISMISSED);
    s_calls[0] = '\0';
    s_shown = 0;
    t += LATE;
    expect("switch.route", flick_alerts_route(t), FLICK_SWITCH);
    expect_calls("switch.calls", s_calls, "");
}

// A flick reads the countdown entries only where it needs them: never for an echo, Double flick's
// first or a flick that acts with no big alert on screen. The flush reads them only while a
// countdown's record is held, and saves the store in any case (the rain state follows the radar).
static void read_tests(void) {
    reset();
    s_config.view_double_flick = true;
    uint32_t t = T0 + 100000u;   // past every flick of the tests before
    int reads = s_blob_reads;
    expect("arm.route", flick_alerts_route(t), FLICK_NONE);
    expect("arm.reads_nothing", s_blob_reads - reads, 0);
    expect("echo.route", flick_alerts_route(t + 120), FLICK_NONE);
    expect("echo.reads_nothing", s_blob_reads - reads, 0);
    t += IN_ROW;
    expect("pair.route", flick_alerts_route(t), FLICK_SHRINK);
    expect("pair.reads_once", s_blob_reads - reads, 1);
    t += IN_ROW;
    expect("dismiss.route", flick_alerts_route(t), FLICK_DISMISS);
    expect("dismiss.reads_once", s_blob_reads - reads, 2);
    s_config.view_double_flick = false;
    s_shown = 0;
    reads = s_blob_reads;
    t += LATE;
    expect("none_shown.route", flick_alerts_route(t), FLICK_SWITCH);
    expect("none_shown.reads_nothing", s_blob_reads - reads, 0);
    // The dismissal's record is held: the flush reads the entries, and frees it once the phone
    // sends them no more.
    s_calls[0] = '\0';
    flick_alerts_flush();
    expect("flush.held_reads", s_blob_reads - reads, 1);
    expect_calls("flush.held_saves", s_calls, "P");
    expect("flush.held_kept", alert_flick_holds_countdowns(alert_flick_live()), 1);
    s_blob_len = 0;
    flick_alerts_flush();
    expect("flush.unsent_reads", s_blob_reads - reads, 2);
    expect("flush.unsent_freed", alert_flick_holds_countdowns(alert_flick_live()), 0);
    // No countdown record: nothing to read, and the store still saved.
    s_calls[0] = '\0';
    flick_alerts_flush();
    expect("flush.none_reads_nothing", s_blob_reads - reads, 2);
    expect_calls("flush.none_saves", s_calls, "P");
}

// Double flick to dismiss off (its bit in the extra cells): the flick that would switch screens
// still shrinks the Icon alert in full, and the next flick in a row switches screens, dismissing
// nothing and reading nothing. A Keep alert answers no flick: nothing to read, the screen the
// caller's. Turned off between an action and the next flick in a row, it dismisses nothing either.
static void no_dismiss_tests(void) {
    reset();
    set_dismiss(false);
    uint32_t t = T0 + 200000u;   // past every flick of the tests before
    int reads = s_blob_reads;
    expect("off.shrink.route", flick_alerts_route(t), FLICK_SHRINK);
    expect_calls("off.shrink.calls", s_calls, "PBTAHF");
    CountdownEntry e;
    countdown_at(s_blob, s_blob_len, 0, &e);
    expect("off.shrink.recorded", alert_flick_countdown(alert_flick_live(), &e), ALERT_ICON);
    // Shrunk now: the bars report it, but no longer as one a flick shrinks.
    s_shown = 0x1;
    s_calls[0] = '\0';
    reads = s_blob_reads;
    t += IN_ROW;
    expect("off.in_row.route", flick_alerts_route(t), FLICK_SWITCH);
    expect_calls("off.in_row.calls", s_calls, "");
    expect("off.in_row.reads_nothing", s_blob_reads - reads, 0);
    expect("off.in_row.kept_icon", alert_flick_countdown(alert_flick_live(), &e), ALERT_ICON);
    // A Keep alert in full: every flick switches, with nothing read.
    reset();
    set_dismiss(false);
    s_blob_len = 0;
    put(COUNTDOWN_FLICK_KEEP, 9, START - HOUR, START);
    s_shown = 0x1;
    reads = s_blob_reads;
    t += LATE;
    expect("off.keep.route", flick_alerts_route(t), FLICK_SWITCH);
    t += IN_ROW;
    expect("off.keep.in_row", flick_alerts_route(t), FLICK_SWITCH);
    expect("off.keep.reads_nothing", s_blob_reads - reads, 0);
    expect("off.keep.nothing_recorded", alert_flick_empty(alert_flick_live()), 1);
    // The same with Double flick to dismiss on: the second flick in a row dismisses it.
    set_dismiss(true);
    t += LATE;
    expect("on.keep.route", flick_alerts_route(t), FLICK_SWITCH);
    t += IN_ROW;
    expect("on.keep.in_row", flick_alerts_route(t), FLICK_DISMISS);
    // On at the action and off by the next flick in a row (settings saved between the two): the
    // router routes that flick to a dismissal, which finds the switch off and dismisses nothing.
    reset();
    s_blob_len = 0;
    put(COUNTDOWN_FLICK_KEEP, 9, START - HOUR, START);
    s_shown = 0x1;
    set_dismiss(true);
    t += LATE;
    expect("on_then_off.action", flick_alerts_route(t), FLICK_SWITCH);
    set_dismiss(false);
    s_calls[0] = '\0';
    reads = s_blob_reads;
    t += IN_ROW;
    expect("on_then_off.in_row", flick_alerts_route(t), FLICK_NONE);
    expect_calls("on_then_off.calls", s_calls, "");
    expect("on_then_off.reads_nothing", s_blob_reads - reads, 0);
    expect("on_then_off.nothing_recorded", alert_flick_empty(alert_flick_live()), 1);
    // ... and the router starts afresh: the flick after it switches screens.
    t += LATE;
    expect("on_then_off.after", flick_alerts_route(t), FLICK_SWITCH);
}

// Whether a flick does something to the big alerts on screen (flick_alerts_answer), which the
// window holds the tap service for: with Double flick to dismiss on, any big alert; off, one a
// flick shrinks alone, so a face of one screen takes no flick for a Keep or a shrunk alert.
static void answer_tests(void) {
    reset();
    s_shown = 0;
    expect("answer.none", flick_alerts_answer(), 0);
    set_dismiss(false);
    expect("answer.none_off", flick_alerts_answer(), 0);
    // A Keep or a shrunk countdown, and the rain alert in full set to Keep.
    const uint32_t still[] = { 0x1, 0x4, STATUS_ROW_FLICK_RAIN };
    for (int i = 0; i < 3; i++) {
        s_shown = still[i];
        set_dismiss(true);
        expect("answer.big_on", flick_alerts_answer(), 1);
        set_dismiss(false);
        expect("answer.big_off", flick_alerts_answer(), 0);
    }
    // One a flick shrinks: a countdown, or the rain alert, set to Icon and in full.
    const uint32_t shrinks[] = { 0x1 | STATUS_ROW_FLICK_SHRINKS,
                                 STATUS_ROW_FLICK_RAIN | STATUS_ROW_FLICK_RAIN_SHRINKS };
    for (int i = 0; i < 2; i++) {
        s_shown = shrinks[i];
        set_dismiss(false);
        expect("answer.shrinks_off", flick_alerts_answer(), 1);
        set_dismiss(true);
        expect("answer.shrinks_on", flick_alerts_answer(), 1);
    }
    // No extra cells stored (before the phone's first settings): dismissing is on.
    s_shown = 0x1;
    s_extra_len = 0;
    expect("answer.none_stored_on", flick_alerts_answer(), 1);
    // Only its own bit turns it off: every other bit of the cells leaves it on.
    memset(s_extra, 0xFF, sizeof(s_extra));
    s_extra[THRESH_OD_EXTRA_SWITCH_BYTE] = (uint8_t) ~THRESH_OD_EXTRA_NO_DISMISS_BIT;
    s_extra_len = sizeof(s_extra);
    expect("answer.other_bits_on", flick_alerts_answer(), 1);
    // The switch is read from persist only where it decides: not while nothing shows, nor while
    // one a flick shrinks shows, which the tap service follows every minute.
    set_dismiss(false);
    const int reads = s_extra_reads;
    s_shown = 0;
    flick_alerts_answer();
    expect("answer.none_reads_nothing", s_extra_reads - reads, 0);
    for (int i = 0; i < 2; i++) {
        s_shown = shrinks[i];
        flick_alerts_answer();
    }
    expect("answer.shrinks_read_nothing", s_extra_reads - reads, 0);
    s_shown = 0x1;
    flick_alerts_answer();
    expect("answer.big_reads_once", s_extra_reads - reads, 1);
}

int main(void) {
    after_tests();
    read_tests();
    no_dismiss_tests();
    answer_tests();
    if (s_failures) { printf("flick_alerts_test: %d failure(s)\n", s_failures); return 1; }
    printf("flick_alerts_test: ok\n");
    return 0;
}
