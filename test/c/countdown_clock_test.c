// Host tests of windows/countdown_clock.c (emery, docs/adr/0010-countdown-alerts-show-by-the-
// watch-clock.md): what follows the bars it ticks at a countdown's second, with the bars, the
// timer, the clock and the window faked here. Built by scripts/test-c.sh with the macros emery's
// build has.
#include <pebble.h>   // the host stub: the timer and the clock
#include <stdio.h>
#include <string.h>
#include "c/windows/countdown_clock.h"
#include "c/appendix/countdown.h"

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

// The calls the clock made, in order, a letter each: B the bars and T the strip ticked, R a timer
// registered, H health read, F the tap service followed.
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
static time_t s_now;
static AppTimerCallback s_timer_cb;
static int s_timer_token;

int persist_get_countdown_entries(uint8_t *out, size_t cap) {
    const size_t n = s_blob_len < cap ? s_blob_len : cap;
    memcpy(out, s_blob, n);
    return (int) n;
}

void status_bar_tick(void) { call('B'); }
void top_status_layer_tick(void) { call('T'); }
bool status_bar_counts_seconds(void) { return false; }
bool top_status_layer_counts_seconds(void) { return false; }
void main_window_sync_health(void) { call('H'); }
void main_window_flick_follow(void) { call('F'); }

uint16_t time_ms(time_t *t_utc, uint16_t *out_ms) {
    if (t_utc) { *t_utc = s_now; }
    if (out_ms) { *out_ms = 0; }
    return 0;
}

AppTimer *app_timer_register(uint32_t timeout_ms, AppTimerCallback callback, void *callback_data) {
    (void) timeout_ms;
    (void) callback_data;
    s_timer_cb = callback;
    call('R');
    return (AppTimer *) &s_timer_token;
}

void app_timer_cancel(AppTimer *timer_handle) {
    (void) timer_handle;
    s_timer_cb = NULL;
}

// 12:00 UTC on 29 November 2026.
#define START 1795874400u

// One entry's head into s_blob, with no text: the strip's left slot, from `from` to `until`.
static void put(uint32_t from, uint32_t until) {
    uint8_t *p = s_blob + s_blob_len;
    memset(p, 0, COUNTDOWN_HEAD_BYTES);
    p[0] = 2u;
    p[1] = 1u;
    p[2] = 9;
    for (int k = 0; k < 4; k++) {
        p[3 + k] = (uint8_t)(from >> (8 * k));
        p[7 + k] = (uint8_t)(until >> (8 * k));
    }
    s_blob_len += COUNTDOWN_HEAD_BYTES;
}

// The bars ticked at a countdown's second are read for health and for flicks, as after every
// refresh of the rows: when the face comes back into focus, and when the timer fires.
static void tick_tests(void) {
    s_now = START;
    s_blob_len = 0;
    s_calls[0] = '\0';
    countdown_clock_focus(true);
    expect_calls("focus.calls", s_calls, "BTHF");
    // An entry that starts 10 s from now: the timer wakes the bars then.
    put(START + 10, START + 600);
    s_calls[0] = '\0';
    countdown_clock_arm();
    expect_calls("arm.registers", s_calls, "R");
    expect("arm.timer", s_timer_cb != NULL, 1);
    s_now = START + 10;
    s_calls[0] = '\0';
    AppTimerCallback fire = s_timer_cb;
    fire(NULL);
    expect_calls("fire.calls", s_calls, "BTHF");
    countdown_clock_stop();
}

int main(void) {
    tick_tests();
    if (s_failures) { printf("countdown_clock_test: %d failure(s)\n", s_failures); return 1; }
    printf("countdown_clock_test: ok\n");
    return 0;
}
