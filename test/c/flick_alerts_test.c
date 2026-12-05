// Host tests of windows/flick_alerts.c (emery, docs/adr/0012-big-alerts-answer-a-flick.md): what
// a flick does once the router routes it, with the bars, the persist slots, the clock and the
// window faked here. Built by scripts/test-c.sh with the macros emery's build has.
#include <stdio.h>
#include <string.h>
#include "c/windows/flick_alerts.h"
#include "c/appendix/alert_flick.h"
#include "c/appendix/config.h"
#include "c/appendix/countdown.h"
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

int persist_get_countdown_entries(uint8_t *out, size_t cap) {
    s_blob_reads++;
    const size_t n = s_blob_len < cap ? s_blob_len : cap;
    memcpy(out, s_blob, n);
    return (int) n;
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

// A fresh start: an Icon alert on the bar on screen (entry 0), nothing recorded.
static void reset(void) {
    s_blob_len = 0;
    put(COUNTDOWN_FLICK_ICON, 9, START - HOUR, START);
    s_shown = 0x1;
    s_now = START - 600;
    s_config.view_double_flick = false;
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

int main(void) {
    after_tests();
    read_tests();
    if (s_failures) { printf("flick_alerts_test: %d failure(s)\n", s_failures); return 1; }
    printf("flick_alerts_test: ok\n");
    return 0;
}
