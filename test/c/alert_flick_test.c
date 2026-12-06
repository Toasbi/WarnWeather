// Host-run tests of the big alerts' flick (emery, docs/adr/0012-big-alerts-answer-a-flick.md):
// the router that turns a flick into a switch, a shrink or a dismissal (layout.h flick_route and
// flick_act),
// whether the watch takes flicks at all (view_flick_wanted), and the store of what a flick left
// of each alert until the next one (appendix/alert_flick.c). Built by scripts/test-c.sh with
// WW_VIEW_CYCLE, WW_ON_DEMAND, WW_COUNTDOWNS and WW_ALERT_FLICK, as emery's build is.
#include <stdio.h>
#include <string.h>
#include "c/appendix/alert_flick.h"
#include "c/windows/layout.h"

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) { printf("FAIL %s: got %d want %d\n", name, got, want); s_failures++; }
}

// t0: an arbitrary point on the 32-bit ms clock.
#define T0 1700000000u
// A flick's gap that keeps it in a row with the one before, and one that doesn't.
#define IN_ROW 700u
#define LATE (VIEW_FLICK_PAIR_MS + 100u)

// One flick of a run: its time after the one before, the alerts as it sees them, and the route.
typedef struct {
    uint32_t gap;
    bool big;
    bool shrink;
    FlickRoute want;
} Flick;

// The flick at `now_ms` through the router, as windows/flick_alerts.c routes it: the big alerts
// on screen, `big` and `shrink`, are read only for a flick that acts, and so is Double flick to
// dismiss (`dismiss`).
static FlickRoute route_as(FlickRouter *r, uint32_t now_ms, bool need_pair, bool big, bool shrink,
                           bool dismiss) {
    const FlickRoute first = flick_route(r, now_ms, need_pair);
    return first == FLICK_SWITCH ? flick_act(r, big, shrink, dismiss) : first;
}

// The flick as route_as routes it with Double flick to dismiss on, as it is by default.
static FlickRoute route(FlickRouter *r, uint32_t now_ms, bool need_pair, bool big, bool shrink) {
    return route_as(r, now_ms, need_pair, big, shrink, true);
}

// Runs `flicks` through a fresh router, the first at T0, with Double flick to dismiss on or off
// (`dismiss`), and checks each route.
static void run(const char *name, bool need_pair, bool dismiss, const Flick *flicks, int n) {
    FlickRouter r = {0};
    uint32_t t = T0;
    for (int i = 0; i < n; i++) {
        t += flicks[i].gap;
        char label[96];
        snprintf(label, sizeof(label), "%s[%d]", name, i);
        expect(label, route_as(&r, t, need_pair, flicks[i].big, flicks[i].shrink, dismiss),
               flicks[i].want);
    }
}
#define RUN(name, need_pair, ...) do { \
        const Flick f_[] = { __VA_ARGS__ }; \
        run(name, need_pair, true, f_, (int)(sizeof(f_) / sizeof(f_[0]))); \
    } while (0)
// The same with Double flick to dismiss off.
#define RUN_NO_DISMISS(name, need_pair, ...) do { \
        const Flick f_[] = { __VA_ARGS__ }; \
        run(name, need_pair, false, f_, (int)(sizeof(f_) / sizeof(f_[0]))); \
    } while (0)

static void case_tests(void) {
    // Single flick, no big alert: every flick switches, as view_flick_accept's.
    RUN("single.none", false,
        { 0, false, false, FLICK_SWITCH }, { IN_ROW, false, false, FLICK_SWITCH },
        { IN_ROW, false, false, FLICK_SWITCH }, { LATE, false, false, FLICK_SWITCH });
    // Keep: the flick switches; the next in a row dismisses (and doesn't switch back); the third
    // starts a new run, which switches.
    RUN("single.keep", false,
        { 0, true, false, FLICK_SWITCH }, { IN_ROW, true, false, FLICK_DISMISS },
        { IN_ROW, false, false, FLICK_SWITCH }, { IN_ROW, false, false, FLICK_SWITCH });
    // Keep, flicked slowly: each flick switches, and none dismisses.
    RUN("single.keep_slow", false,
        { 0, true, false, FLICK_SWITCH }, { LATE, true, false, FLICK_SWITCH },
        { LATE, true, false, FLICK_SWITCH });
    // Icon, in full: the flick shrinks (the screen stays), the next in a row dismisses.
    RUN("single.icon", false,
        { 0, true, true, FLICK_SHRINK }, { IN_ROW, true, false, FLICK_DISMISS });
    // Icon, shrunk: a later flick switches (an icon doesn't shrink), and one in a row after it
    // dismisses.
    RUN("single.icon_later", false,
        { 0, true, true, FLICK_SHRINK }, { LATE, true, false, FLICK_SWITCH },
        { IN_ROW, true, false, FLICK_DISMISS });
    // Double flick, no big alert: arm, switch, re-arm; a burst of six switches three times.
    RUN("double.none", true,
        { 0, false, false, FLICK_NONE }, { IN_ROW, false, false, FLICK_SWITCH },
        { IN_ROW, false, false, FLICK_NONE }, { IN_ROW, false, false, FLICK_SWITCH },
        { IN_ROW, false, false, FLICK_NONE }, { IN_ROW, false, false, FLICK_SWITCH });
    // Double flick, Keep: arm, switch, and the third in a row dismisses.
    RUN("double.keep", true,
        { 0, true, false, FLICK_NONE }, { IN_ROW, true, false, FLICK_SWITCH },
        { IN_ROW, true, false, FLICK_DISMISS }, { IN_ROW, false, false, FLICK_NONE },
        { IN_ROW, false, false, FLICK_SWITCH });
    // Double flick, Icon: arm, shrink, and the third in a row dismisses.
    RUN("double.icon", true,
        { 0, true, true, FLICK_NONE }, { IN_ROW, true, true, FLICK_SHRINK },
        { IN_ROW, true, false, FLICK_DISMISS });
    // A partner past the pair window re-arms; the pair it starts acts.
    RUN("double.late_partner", true,
        { 0, true, false, FLICK_NONE }, { LATE, true, false, FLICK_NONE },
        { IN_ROW, true, false, FLICK_SWITCH });
    // A third flick past the window is a new first, so it dismisses nothing.
    RUN("double.late_third", true,
        { 0, true, false, FLICK_NONE }, { IN_ROW, true, false, FLICK_SWITCH },
        { LATE, true, false, FLICK_NONE }, { IN_ROW, true, false, FLICK_SWITCH },
        { IN_ROW, true, false, FLICK_DISMISS });
    RUN("single.late_second", false,
        { 0, true, false, FLICK_SWITCH }, { LATE, true, false, FLICK_SWITCH });
    // The snapshot decides: big at the action and none at the next flick still dismisses (what
    // showed then goes); none at the action and big at the next is a new action.
    RUN("snapshot.big_then_none", false,
        { 0, true, false, FLICK_SWITCH }, { IN_ROW, false, false, FLICK_DISMISS });
    RUN("snapshot.none_then_big", false,
        { 0, false, false, FLICK_SWITCH }, { IN_ROW, true, true, FLICK_SHRINK },
        { IN_ROW, true, false, FLICK_DISMISS });
    RUN("snapshot.double_none_then_big", true,
        { 0, false, false, FLICK_NONE }, { IN_ROW, false, false, FLICK_SWITCH },
        { IN_ROW, true, false, FLICK_NONE }, { IN_ROW, true, false, FLICK_SWITCH });
}

static void edge_tests(void) {
    FlickRouter r;
    // The debounce: 499 ms after the last accepted callback is the same flick; 500 is the next.
    r = (FlickRouter){0};
    expect("debounce.first", route(&r, T0, false, true, false), FLICK_SWITCH);
    expect("debounce.499_swallowed", route(&r, T0 + 499, false, true, false), FLICK_NONE);
    expect("debounce.500_dismisses", route(&r, T0 + 500, false, true, false), FLICK_DISMISS);
    // An echo keeps the run: the partner after it still dismisses.
    r = (FlickRouter){0};
    expect("echo.action", route(&r, T0, false, true, true), FLICK_SHRINK);
    expect("echo.swallowed", route(&r, T0 + 120, false, true, false), FLICK_NONE);
    expect("echo.keeps_run", route(&r, T0 + 900, false, true, false), FLICK_DISMISS);
    // The row: 2999 ms after the action is in it, 3000 is not.
    r = (FlickRouter){0};
    route(&r, T0, false, true, false);
    expect("row.2999_dismisses", route(&r, T0 + VIEW_FLICK_PAIR_MS - 1, false, true, false),
           FLICK_DISMISS);
    r = (FlickRouter){0};
    route(&r, T0, false, true, false);
    expect("row.3000_switches", route(&r, T0 + VIEW_FLICK_PAIR_MS, false, true, false),
           FLICK_SWITCH);
    // A wall-clock step back reads as long ago: a new run, never a dismissal.
    r = (FlickRouter){0};
    route(&r, T0, false, true, false);
    expect("clock_back.new_run", route(&r, T0 - 5000, false, true, false), FLICK_SWITCH);
    r = (FlickRouter){0};
    route(&r, T0, true, true, false);
    route(&r, T0 + IN_ROW, true, true, false);
    expect("clock_back.double_rearms", route(&r, T0 + IN_ROW - 5000, true, true, false),
           FLICK_NONE);
    // The 32-bit ms clock wraps every 49.7 days: a run across the wrap still dismisses, and an
    // echo across it is still swallowed.
    r = (FlickRouter){0};
    expect("wrap.action", route(&r, 0xFFFFFF00u, false, true, false), FLICK_SWITCH);
    expect("wrap.echo", route(&r, 0x00000010u, false, true, false), FLICK_NONE);
    expect("wrap.dismisses", route(&r, 0x00000300u, false, true, false), FLICK_DISMISS);
    // Double flick toggled mid-run (need_pair is read live): off after an arm acts at once; on
    // after an action needs a new pair, and no dismissal comes of a flick that only arms.
    r = (FlickRouter){0};
    expect("toggle.arm", route(&r, T0, true, true, false), FLICK_NONE);
    expect("toggle.off_acts", route(&r, T0 + IN_ROW, false, true, false), FLICK_SWITCH);
    expect("toggle.off_dismisses", route(&r, T0 + 2 * IN_ROW, false, true, false),
           FLICK_DISMISS);
    r = (FlickRouter){0};
    expect("toggle.single_acts", route(&r, T0, false, false, false), FLICK_SWITCH);
    expect("toggle.on_arms", route(&r, T0 + IN_ROW, true, true, false), FLICK_NONE);
    expect("toggle.on_pairs", route(&r, T0 + 2 * IN_ROW, true, true, false), FLICK_SWITCH);
    // A dismissal ends the run: the router keeps no big alert past it.
    r = (FlickRouter){0};
    route(&r, T0, false, true, false);
    route(&r, T0 + IN_ROW, false, true, false);
    expect("dismiss.clears_big", r.big, false);
    expect("dismiss.clears_arm", r.gate.armed, false);
    // An action with no big alert on screen leaves none for the next flick to dismiss, and
    // neither does a flick that only arms.
    r = (FlickRouter){0};
    route(&r, T0, false, false, false);
    expect("none.keeps_none", r.big, false);
    r = (FlickRouter){0};
    route(&r, T0, true, true, false);
    expect("arm.keeps_none", r.big, false);
}

// Double flick to dismiss off: no flick dismisses. The flick (Double flick's pair) that would
// switch screens still shrinks the big alerts set to Icon that show in full, and every other flick
// is view_flick_accept's, as with no big alert on screen: under Keep a big alert answers no flick.
static void no_dismiss_tests(void) {
    // Keep: every flick switches, in a row or not.
    RUN_NO_DISMISS("off.single.keep", false,
        { 0, true, false, FLICK_SWITCH }, { IN_ROW, true, false, FLICK_SWITCH },
        { IN_ROW, true, false, FLICK_SWITCH }, { LATE, true, false, FLICK_SWITCH });
    // Icon, in full: the flick shrinks (the screen stays), and the next in a row switches.
    RUN_NO_DISMISS("off.single.icon", false,
        { 0, true, true, FLICK_SHRINK }, { IN_ROW, true, false, FLICK_SWITCH },
        { IN_ROW, true, false, FLICK_SWITCH });
    // Double flick, Keep: arm, switch, arm, switch, as with no big alert.
    RUN_NO_DISMISS("off.double.keep", true,
        { 0, true, false, FLICK_NONE }, { IN_ROW, true, false, FLICK_SWITCH },
        { IN_ROW, true, false, FLICK_NONE }, { IN_ROW, true, false, FLICK_SWITCH });
    // Double flick, Icon: arm, shrink, then the next pair switches.
    RUN_NO_DISMISS("off.double.icon", true,
        { 0, true, true, FLICK_NONE }, { IN_ROW, true, true, FLICK_SHRINK },
        { IN_ROW, true, false, FLICK_NONE }, { IN_ROW, true, false, FLICK_SWITCH });
    // The router keeps no big alert for the next flick, after a shrink or a switch alike.
    FlickRouter r = {0};
    expect("off.shrinks", route_as(&r, T0, false, true, true, false), FLICK_SHRINK);
    expect("off.shrink_keeps_none", r.big, false);
    r = (FlickRouter){0};
    route_as(&r, T0, false, true, false, false);
    expect("off.switch_keeps_none", r.big, false);
    // Off at the action and on by the next flick in a row: the action left nothing to dismiss.
    expect("off_then_on.switches", route(&r, T0 + IN_ROW, false, true, false), FLICK_SWITCH);
    // On at the action: the router routes the next flick in a row to a dismissal, as it reads
    // Double flick to dismiss at the action alone, like the alerts on screen; flick_alerts.c reads
    // the switch again before it dismisses anything (flick_alerts_test.c on_then_off).
    r = (FlickRouter){0};
    route(&r, T0, false, true, false);
    expect("on_then_off.dismisses", route_as(&r, T0 + IN_ROW, false, true, false, false),
           FLICK_DISMISS);
}

static uint16_t pack(int tier, int top, int body, int su, int sl) {
    return (uint16_t)(((tier & 3) << 8) | ((top & 3) << 6) | ((body & 3) << 4)
                    | ((su & 3) << 2) | (sl & 3));
}

static void wanted_tests(void) {
    const uint32_t one[3] = { pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 0 };
    const uint32_t two[3] = { pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE),
                              pack(3, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE), 0 };
    // `answers`: a flick does something to a big alert on screen (flick_alerts.c
    // flick_alerts_answer, which flick_alerts_test.c checks with Double flick to dismiss on and
    // off).
    expect("wanted.one_screen", view_flick_wanted(one, false), false);
    expect("wanted.one_screen_answers", view_flick_wanted(one, true), true);
    expect("wanted.two_screens", view_flick_wanted(two, false), true);
    expect("wanted.two_screens_answers", view_flick_wanted(two, true), true);
}

// ── The store ──

// 12:00 UTC on 29 November 2026: an event's start.
#define START 1795874400u
#define HOUR 3600u

// One entry's head into `out` at `*n`, with no text: the strip's left slot, After a flick
// `flick`, its window while it's on where `on`, `icon`, from `from` to `until`.
static void put(uint8_t *out, size_t *n, uint8_t flick, bool on, uint8_t icon, uint32_t from,
                uint32_t until) {
    uint8_t *p = out + *n;
    memset(p, 0, COUNTDOWN_HEAD_BYTES);
    p[0] = (uint8_t)(2u | (on ? COUNTDOWN_ON : 0));
    p[1] = (uint8_t)(1u | (flick << COUNTDOWN_FLICK_SHIFT));
    p[2] = icon;
    for (int k = 0; k < 4; k++) {
        p[3 + k] = (uint8_t)(from >> (8 * k));
        p[7 + k] = (uint8_t)(until >> (8 * k));
    }
    *n += COUNTDOWN_HEAD_BYTES;
}

// One entry as put, with a text: `name` between the ELASTIC bytes, then " 25'".
static void put_named(uint8_t *out, size_t *n, uint8_t flick, bool on, uint8_t icon,
                      uint32_t from, uint32_t until, const char *name) {
    const size_t at = *n;
    put(out, n, flick, on, icon, from, until);
    uint8_t *t = out + *n;
    size_t k = 0;
    t[k++] = COUNTDOWN_ELASTIC;
    for (const char *c = name; *c; c++) { t[k++] = (uint8_t)*c; }
    t[k++] = COUNTDOWN_ELASTIC;
    memcpy(t + k, " 25'", 4);
    k += 4;
    out[at + 11] = (uint8_t)k;
    *n += k;
}

// Entry `i` of the `len` bytes at `blob`.
static CountdownEntry entry(const uint8_t *blob, size_t len, int i) {
    CountdownEntry e;
    memset(&e, 0, sizeof(e));
    countdown_at(blob, len, i, &e);
    return e;
}

// A flick on entry `i`'s alert alone, as the watch records one: a snapshot of it
// (alert_flick_snap), then alert_flick_apply at `now`, ALERT_ICON where a flick shrinks it,
// ALERT_DISMISSED in any case.
static void flick_entry(AlertFlickStore *s, const uint8_t *blob, size_t len, uint32_t now, int i,
                        AlertState state) {
    AlertFlickSnap snap;
    alert_flick_snap(s, blob, len, 1u << i, &snap);
    alert_flick_apply(s, blob, len, now, &snap, state);
}

// A flick on the rain alert alone, of the spell from `start` to `end`, set to Icon, at `now`.
static void flick_rain(AlertFlickStore *s, AlertState state, uint32_t now, uint32_t start,
                       uint32_t end) {
    AlertFlickSnap snap;
    memset(&snap, 0, sizeof(snap));
    snap.rain = true;
    snap.rain_shrinks = true;
    snap.rain_start = start;
    snap.rain_end = end;
    alert_flick_apply(s, NULL, 0, now, &snap, state);
}

static void countdown_store_tests(void) {
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    size_t n = 0;
    // An event's two windows (before it, then while it's on) set to Icon, the next event, the
    // same start with another icon, and a timer (no big alert).
    put(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START);
    put(blob, &n, COUNTDOWN_FLICK_ICON, true, 9, START, START + HOUR);
    put(blob, &n, COUNTDOWN_FLICK_KEEP, false, 9, START + HOUR, START + 2 * HOUR);
    put(blob, &n, COUNTDOWN_FLICK_KEEP, false, 10, START - HOUR, START);
    put(blob, &n, COUNTDOWN_FLICK_NONE, false, 9, START - HOUR, START);
    const uint32_t now = START - 600;
    expect("store.size", (int)sizeof(AlertFlickStore), ALERT_FLICK_STORE_BYTES);
    expect("store.live_is_one", alert_flick_live() == alert_flick_live(), 1);
    expect("store.empty", alert_flick_empty(&s), 1);
    CountdownEntry before = entry(blob, n, 0);
    CountdownEntry on = entry(blob, n, 1);
    expect("store.none_full", alert_flick_countdown(&s, &before), ALERT_FULL);
    expect("store.none_skips_none", (int)alert_flick_skip(&s, blob, n, true), 0);
    // Dismissed before the event: both its windows go, nothing else.
    flick_entry(&s, blob, n, now, 0, ALERT_DISMISSED);
    expect("store.not_empty", alert_flick_empty(&s), 0);
    expect("dismiss.before", alert_flick_countdown(&s, &before), ALERT_DISMISSED);
    expect("dismiss.on_joins", alert_flick_countdown(&s, &on), ALERT_DISMISSED);
    CountdownEntry next = entry(blob, n, 2);
    CountdownEntry other_icon = entry(blob, n, 3);
    CountdownEntry timer = entry(blob, n, 4);
    expect("dismiss.next_event_full", alert_flick_countdown(&s, &next), ALERT_FULL);
    expect("dismiss.other_icon_full", alert_flick_countdown(&s, &other_icon), ALERT_FULL);
    expect("dismiss.no_big_alert_full", alert_flick_countdown(&s, &timer), ALERT_FULL);
    expect("dismiss.skip", (int)alert_flick_skip(&s, blob, n, true), 0x3);
    // Shrunk: both windows show their icon, and with Keep (changed since) their text.
    memset(&s, 0, sizeof(s));
    flick_entry(&s, blob, n, now, 0, ALERT_ICON);
    expect("icon.icon_reads_icon", alert_flick_countdown(&s, &before), ALERT_ICON);
    expect("icon.on_joins", alert_flick_countdown(&s, &on), ALERT_ICON);
    CountdownEntry kept = before;
    kept.slots = (uint8_t)(1u | (COUNTDOWN_FLICK_KEEP << COUNTDOWN_FLICK_SHIFT));
    expect("icon.keep_reads_full", alert_flick_countdown(&s, &kept), ALERT_FULL);
    expect("icon.skips_none", (int)alert_flick_skip(&s, blob, n, true), 0);
    // A Keep alert doesn't shrink: a shrinking flick records nothing of it.
    flick_entry(&s, blob, n, now, 3, ALERT_ICON);
    expect("icon.keep_unrecorded", alert_flick_countdown(&s, &other_icon), ALERT_FULL);
    // Then dismissed, by its window while it's on: the same record.
    flick_entry(&s, blob, n, now, 1, ALERT_DISMISSED);
    expect("set.same_record", alert_flick_countdown(&s, &before), ALERT_DISMISSED);
    int used = 0;
    for (int i = 0; i < ALERT_FLICK_COUNTDOWNS; i++) { used += s.cd[i].state != ALERT_FULL; }
    expect("set.one_record", used, 1);
    // Prune: kept while a window of the event hasn't ended, gone after its last one, and gone
    // once the phone sends it no more.
    memset(&s, 0, sizeof(s));
    flick_entry(&s, blob, n, now, 0, ALERT_DISMISSED);
    expect("prune.before_ended_on_shows", alert_flick_prune(&s, blob, n, START + 60), 0);
    expect("prune.kept", alert_flick_countdown(&s, &on), ALERT_DISMISSED);
    expect("prune.all_ended", alert_flick_prune(&s, blob, n, START + HOUR), 1);
    expect("prune.freed", alert_flick_empty(&s), 1);
    flick_entry(&s, blob, n, now, 0, ALERT_DISMISSED);
    expect("prune.not_sent", alert_flick_prune(&s, blob + 2 * COUNTDOWN_HEAD_BYTES,
                                               n - 2 * COUNTDOWN_HEAD_BYTES, now), 1);
    expect("prune.not_sent_freed", alert_flick_empty(&s), 1);
    // ...and once its entries answer no flick (a card of its icon alone).
    flick_entry(&s, blob, n, now, 0, ALERT_DISMISSED);
    uint8_t plain[COUNTDOWN_ENTRIES_MAX_BYTES];
    size_t pn = 0;
    put(plain, &pn, COUNTDOWN_FLICK_NONE, false, 9, START - HOUR, START);
    expect("prune.no_big_alert", alert_flick_prune(&s, plain, pn, now), 1);
    // A state past the states (a later version's slot) reads as none.
    memset(&s, 0, sizeof(s));
    s.cd[2] = (AlertFlickRecord) { .anchor = START, .icon = 9, .state = 7 };
    expect("garbage.empty", alert_flick_empty(&s), 1);
    expect("garbage.full", alert_flick_countdown(&s, &before), ALERT_FULL);
}

static void countdown_store_full_tests(void) {
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    size_t n = 0;
    // Seven events, each before its start; the store holds six.
    for (uint32_t i = 0; i <= ALERT_FLICK_COUNTDOWNS; i++) {
        put(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START + i * 60);
    }
    // Dismissed from the latest down, so the earliest anchor is not the first record.
    for (int i = ALERT_FLICK_COUNTDOWNS - 1; i >= 0; i--) {
        flick_entry(&s, blob, n, START - 600, i, ALERT_DISMISSED);
    }
    expect("full.six_held", (int)alert_flick_skip(&s, blob, n, true), 0x3F);
    CountdownEntry last = entry(blob, n, ALERT_FLICK_COUNTDOWNS);
    flick_entry(&s, blob, n, START - 600, ALERT_FLICK_COUNTDOWNS, ALERT_ICON);
    expect("full.earliest_gives_way", (int)alert_flick_skip(&s, blob, n, true), 0x3E);
    expect("full.seventh_held", alert_flick_countdown(&s, &last), ALERT_ICON);
    // Bit i is entry i: the seventh's bit once it is dismissed.
    flick_entry(&s, blob, n, START - 600, ALERT_FLICK_COUNTDOWNS, ALERT_DISMISSED);
    expect("skip.bit_per_entry", (int)alert_flick_skip(&s, blob, n, true), 0x7E);
}

// What a dismissal records where the store is short of room, or the snapshot's alert has gone.
static void countdown_store_room_tests(void) {
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    size_t n = 0;
    // Two events on screen, then five later ones that a flick dismissed before.
    put(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START);
    put(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START + 60);
    for (uint32_t i = 0; i < 5; i++) {
        put(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START + HOUR + i * 60);
    }
    const uint32_t now = START - 600;
    for (int i = 2; i < 7; i++) { flick_entry(&s, blob, n, now, i, ALERT_DISMISSED); }
    // The dismissal of both: the second takes no record from the first, its own snapshot's.
    AlertFlickSnap snap;
    alert_flick_snap(&s, blob, n, 0x3, &snap);
    alert_flick_apply(&s, blob, n, now, &snap, ALERT_DISMISSED);
    CountdownEntry first = entry(blob, n, 0);
    CountdownEntry second = entry(blob, n, 1);
    expect("room.first_kept", alert_flick_countdown(&s, &first), ALERT_DISMISSED);
    expect("room.second_kept", alert_flick_countdown(&s, &second), ALERT_DISMISSED);
    expect("room.earliest_other_gave_way", (int)alert_flick_skip(&s, blob, n, true), 0x7B);
    // An alert whose entries have ended by the dismissal takes no record, from none.
    memset(&s, 0, sizeof(s));
    for (int i = 2; i < 7; i++) { flick_entry(&s, blob, n, now, i, ALERT_DISMISSED); }
    flick_entry(&s, blob, n, now, 1, ALERT_DISMISSED);
    alert_flick_snap(&s, blob, n, 0x1, &snap);
    alert_flick_apply(&s, blob, n, START, &snap, ALERT_DISMISSED);
    expect("ended.unrecorded", alert_flick_countdown(&s, &first), ALERT_FULL);
    expect("ended.others_kept", (int)alert_flick_skip(&s, blob, n, true), 0x7E);
    memset(&s, 0, sizeof(s));
    alert_flick_apply(&s, blob, n, START, &snap, ALERT_ICON);
    expect("ended.icon_unrecorded", alert_flick_empty(&s), 1);
    // ...and one the phone no longer sends.
    alert_flick_apply(&s, blob + COUNTDOWN_HEAD_BYTES, n - COUNTDOWN_HEAD_BYTES, now, &snap,
                      ALERT_DISMISSED);
    expect("unsent.unrecorded", alert_flick_empty(&s), 1);
}

// An alert is its entries' anchor, their icon and their name's first bytes.
static void identity_tests(void) {
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    size_t n = 0;
    // Two trains that leave at the same minute with the same icon (Swiss Trains' and
    // StroyCommute's), then an event's two windows: the phone cuts its long name shorter while
    // it's on (Time left, Show seconds Always).
    put_named(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START, "Bern");
    const size_t first = n;
    put_named(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START, "S12");
    put_named(blob, &n, COUNTDOWN_FLICK_ICON, false, 10, START, START + HOUR,
              "Quarterly plannin\xE2\x80\xA6");
    put_named(blob, &n, COUNTDOWN_FLICK_ICON, true, 10, START + HOUR, START + 2 * HOUR,
              "Quarterly pl\xE2\x80\xA6");
    const uint32_t now = START - 600;
    CountdownEntry bern = entry(blob, n, 0);
    CountdownEntry s12 = entry(blob, n, 1);
    CountdownEntry on = entry(blob, n, 3);
    AlertFlickSnap snap;
    alert_flick_snap(&s, blob, n, 0x3, &snap);
    expect("name.snap_two_trains", snap.n, 2);
    alert_flick_snap(&s, blob, n, 0xC, &snap);
    expect("name.snap_one_event", snap.n, 1);
    flick_entry(&s, blob, n, now, 0, ALERT_DISMISSED);
    expect("name.dismissed", alert_flick_countdown(&s, &bern), ALERT_DISMISSED);
    expect("name.other_train_full", alert_flick_countdown(&s, &s12), ALERT_FULL);
    expect("name.skip", (int)alert_flick_skip(&s, blob, n, true), 0x1);
    // Dismissed before it starts, the event stays away while it's on.
    flick_entry(&s, blob, n, now, 2, ALERT_DISMISSED);
    expect("name.windows_one_alert", alert_flick_countdown(&s, &on), ALERT_DISMISSED);
    expect("name.skip_event", (int)alert_flick_skip(&s, blob, n, true), 0xD);
    // A record goes once no entry of its name is sent, though another of its anchor and icon is.
    expect("name.prune_kept", alert_flick_prune(&s, blob, n, now), 0);
    expect("name.prune_other_name", alert_flick_prune(&s, blob + first, n - first, now), 1);
    expect("name.pruned", (int)alert_flick_skip(&s, blob, n, true), 0xC);
}

static void rain_store_tests(void) {
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    expect("rain.none", alert_flick_rain(&s, true, true), ALERT_FULL);
    flick_rain(&s, ALERT_DISMISSED, 100, 300, 600);
    expect("rain.dismissed", alert_flick_rain(&s, false, true), ALERT_DISMISSED);
    expect("rain.dismissed_icon", alert_flick_rain(&s, true, true), ALERT_DISMISSED);
    expect("rain.not_empty", alert_flick_empty(&s), 0);
    flick_rain(&s, ALERT_ICON, 100, 300, 600);
    expect("rain.icon", alert_flick_rain(&s, true, true), ALERT_ICON);
    expect("rain.icon_under_keep", alert_flick_rain(&s, false, true), ALERT_FULL);
    memset(&s, 0, sizeof(s));
    expect("rain.none_seen", alert_flick_rain_seen(&s, 100, true, 300, 600), 0);
    // A longer spell is followed: raining at the flick, the end moves on.
    flick_rain(&s, ALERT_DISMISSED, 100, 0, 400);
    expect("follow.longer", alert_flick_rain_seen(&s, 200, true, 0, 700), 1);
    expect("follow.until", (int)s.rain_until, 700);
    expect("follow.same_again", alert_flick_rain_seen(&s, 260, true, 0, 700), 0);
    expect("follow.kept", alert_flick_rain(&s, false, true), ALERT_DISMISSED);
    // It stops early and comes again 5 minutes later: a new spell, which shows.
    expect("follow.restart_new", alert_flick_rain_seen(&s, 300, true, 600, 900), 1);
    expect("follow.restart_shows", alert_flick_rain(&s, false, true), ALERT_FULL);
    // Not yet started, moved later but still before the recorded end: the same spell, which
    // rains once its start has come.
    flick_rain(&s, ALERT_ICON, 100, 300, 600);
    expect("shift.rained_no", s.rain_rained, 0);
    expect("shift.later_same", alert_flick_rain_seen(&s, 150, true, 500, 800), 1);
    expect("shift.kept", alert_flick_rain(&s, true, true), ALERT_ICON);
    expect("shift.rains", alert_flick_rain_seen(&s, 500, true, 500, 800), 1);
    expect("shift.rained", s.rain_rained, 1);
    // Moved entirely past its end: a new spell, which shows (the safe failure).
    flick_rain(&s, ALERT_DISMISSED, 100, 300, 600);
    expect("shift.past_new", alert_flick_rain_seen(&s, 150, true, 600, 900), 1);
    expect("shift.past_shows", alert_flick_rain(&s, false, true), ALERT_FULL);
    // The forecast drops the rain: kept to the spell's end, in case it comes back; then gone.
    flick_rain(&s, ALERT_DISMISSED, 100, 300, 600);
    expect("dropped.kept", alert_flick_rain_seen(&s, 450, false, 0, 0), 0);
    expect("dropped.back_same", alert_flick_rain_seen(&s, 500, true, 550, 700), 1);
    expect("dropped.again_kept", alert_flick_rain_seen(&s, 699, false, 0, 0), 0);
    expect("dropped.at_end", alert_flick_rain_seen(&s, 700, false, 0, 0), 1);
    expect("dropped.gone", alert_flick_empty(&s), 1);
    // After a relaunch the stored spell meets the rain as it is now: another spell shows; one
    // that outran the stored end while the watchface was closed shows too.
    flick_rain(&s, ALERT_DISMISSED, 100, 0, 400);
    expect("relaunch.new", alert_flick_rain_seen(&s, 5000, true, 5300, 5600), 1);
    flick_rain(&s, ALERT_DISMISSED, 100, 0, 400);
    expect("relaunch.outran", alert_flick_rain_seen(&s, 450, true, 450, 700), 1);
    expect("relaunch.outran_shows", alert_flick_rain(&s, false, true), ALERT_FULL);
    // A state past the states reads as none, and nothing follows it.
    memset(&s, 0, sizeof(s));
    s.rain_state = 5;
    s.rain_until = 600;
    expect("rain.garbage_full", alert_flick_rain(&s, true, true), ALERT_FULL);
    expect("rain.garbage_empty", alert_flick_empty(&s), 1);
    expect("rain.garbage_unseen", alert_flick_rain_seen(&s, 100, false, 0, 0), 0);
}

// Double flick to dismiss off: what a flick dismissed before shows again, read as in full, the way
// an Icon record shows in full under Keep, while the record stays; a flick under Icon shrinks it.
static void no_dismiss_store_tests(void) {
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    size_t n = 0;
    // An Icon alert's two windows, and a Keep alert.
    put(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START);
    put(blob, &n, COUNTDOWN_FLICK_ICON, true, 9, START, START + HOUR);
    put(blob, &n, COUNTDOWN_FLICK_KEEP, false, 10, START - HOUR, START + 600);
    const uint32_t now = START - 600;
    AlertFlickSnap snap;
    alert_flick_snap(&s, blob, n, 0x5, &snap);
    alert_flick_apply(&s, blob, n, now, &snap, ALERT_DISMISSED);
    expect("off.dismissed_skipped_on", (int)alert_flick_skip(&s, blob, n, true), 0x7);
    expect("off.none_skipped", (int)alert_flick_skip(&s, blob, n, false), 0);
    CountdownEntry icon = entry(blob, n, 0);
    expect("off.record_kept", alert_flick_countdown(&s, &icon), ALERT_DISMISSED);
    // Shown again, the Icon alert shrinks at a flick, and the Keep one doesn't.
    AlertFlickSnap again;
    alert_flick_snap(&s, blob, n, 0x5, &again);
    expect("off.snap_both", again.n, 2);
    expect("off.dismissed_icon_shrinks", again.cd[0].shrinks, 1);
    expect("off.dismissed_keep_doesnt", again.cd[1].shrinks, 0);
    alert_flick_apply(&s, blob, n, now, &again, ALERT_ICON);
    expect("off.shrunk", alert_flick_countdown(&s, &icon), ALERT_ICON);
    expect("off.shrunk_skips_none", (int)alert_flick_skip(&s, blob, n, true), 0x4);
    // The rain alert: dismissed, it shows in full while Double flick to dismiss is off, its icon
    // where a flick shrank it.
    memset(&s, 0, sizeof(s));
    flick_rain(&s, ALERT_DISMISSED, 100, 300, 600);
    expect("off.rain_shows", alert_flick_rain(&s, false, false), ALERT_FULL);
    expect("off.rain_shows_icon_set", alert_flick_rain(&s, true, false), ALERT_FULL);
    expect("off.rain_dismissed_on", alert_flick_rain(&s, true, true), ALERT_DISMISSED);
    flick_rain(&s, ALERT_ICON, 100, 300, 600);
    expect("off.rain_shrunk", alert_flick_rain(&s, true, false), ALERT_ICON);
    expect("off.rain_shrunk_keep", alert_flick_rain(&s, false, false), ALERT_FULL);
}

// A flick's snapshot of the big alerts on screen (alert_flick_snap), and what a shrink or the
// dismissal after it records of it (alert_flick_apply).
static void snapshot_tests(void) {
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    size_t n = 0;
    // An Icon alert's two windows, a Keep alert, a timer (no big alert), and an Icon alert no
    // bar on screen shows.
    put(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START);
    put(blob, &n, COUNTDOWN_FLICK_ICON, true, 9, START, START + HOUR);
    put(blob, &n, COUNTDOWN_FLICK_KEEP, false, 10, START - HOUR, START + 600);
    put(blob, &n, COUNTDOWN_FLICK_NONE, false, 11, START - HOUR, START);
    put(blob, &n, COUNTDOWN_FLICK_ICON, false, 12, START - HOUR, START + 900);
    const uint32_t now = START - 600;
    AlertFlickSnap snap;
    alert_flick_snap(&s, blob, n, 0xF, &snap);
    expect("snap.each_alert_once", snap.n, 2);
    expect("snap.icon_shrinks", snap.cd[0].shrinks, 1);
    expect("snap.keep_doesnt", snap.cd[1].shrinks, 0);
    expect("snap.no_rain", snap.rain, 0);
    expect("snap.shrinks", alert_flick_snap_shrinks(&snap), 1);
    // A shrink records Icon for those it shrinks, and nothing for the rest.
    alert_flick_apply(&s, blob, n, now, &snap, ALERT_ICON);
    CountdownEntry icon = entry(blob, n, 0);
    CountdownEntry keep = entry(blob, n, 2);
    CountdownEntry away = entry(blob, n, 4);
    expect("shrink.icon", alert_flick_countdown(&s, &icon), ALERT_ICON);
    expect("shrink.keep_untouched", alert_flick_countdown(&s, &keep), ALERT_FULL);
    expect("shrink.off_screen_untouched", alert_flick_countdown(&s, &away), ALERT_FULL);
    // Shrunk, it shrinks no more (a later flick switches), and it is still a big alert.
    AlertFlickSnap later;
    alert_flick_snap(&s, blob, n, 0xF, &later);
    expect("shrunk.no_shrink", alert_flick_snap_shrinks(&later), 0);
    expect("shrunk.still_big", later.n, 2);
    // The next flick in a row dismisses every alert of the action's snapshot, the Keep one too.
    alert_flick_apply(&s, blob, n, now, &snap, ALERT_DISMISSED);
    expect("dismiss.shrunk_one", alert_flick_countdown(&s, &icon), ALERT_DISMISSED);
    expect("dismiss.keep_one", alert_flick_countdown(&s, &keep), ALERT_DISMISSED);
    expect("dismiss.off_screen_shows", alert_flick_countdown(&s, &away), ALERT_FULL);
    expect("dismiss.skip", (int)alert_flick_skip(&s, blob, n, true), 0x7);
    // The rain alert: shrunk where a flick shrinks it, dismissed with the rest.
    memset(&s, 0, sizeof(s));
    AlertFlickSnap rain;
    memset(&rain, 0, sizeof(rain));
    rain.rain = true;
    rain.rain_shrinks = true;
    rain.rain_start = START - 300;
    rain.rain_end = START + 1200;
    expect("rain.snap_shrinks", alert_flick_snap_shrinks(&rain), 1);
    alert_flick_apply(&s, blob, n, now, &rain, ALERT_ICON);
    expect("rain.shrunk", alert_flick_rain(&s, true, true), ALERT_ICON);
    expect("rain.its_spell", (int)s.rain_until, (int)(START + 1200));
    rain.rain_shrinks = false;
    expect("rain.keep_no_shrink", alert_flick_snap_shrinks(&rain), 0);
    memset(&s, 0, sizeof(s));
    alert_flick_apply(&s, blob, n, now, &rain, ALERT_ICON);
    expect("rain.keep_untouched", alert_flick_empty(&s), 1);
    alert_flick_apply(&s, blob, n, now, &rain, ALERT_DISMISSED);
    expect("rain.dismissed", alert_flick_rain(&s, false, true), ALERT_DISMISSED);
    // Past six alerts the rest are left out.
    n = 0;
    for (uint32_t i = 0; i <= ALERT_FLICK_COUNTDOWNS; i++) {
        put(blob, &n, COUNTDOWN_FLICK_KEEP, false, 9, START - HOUR, START + i * 60);
    }
    alert_flick_snap(&s, blob, n, 0x7F, &snap);
    expect("snap.capped", snap.n, ALERT_FLICK_COUNTDOWNS);
}

// Whether a flick shrinks a countdown's alert (alert_flick_shrinks), the one rule the snapshot and
// the bars' report (status_row.c, STATUS_ROW_FLICK_SHRINKS) read: set to Icon and not shrunk, in
// full or dismissed and shown again (Double flick to dismiss off). Never under Keep, nor a
// countdown that is no big alert.
static void shrinks_tests(void) {
    AlertFlickStore s;
    memset(&s, 0, sizeof(s));
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    size_t n = 0;
    // An Icon alert, a Keep alert and a timer (no big alert).
    put(blob, &n, COUNTDOWN_FLICK_ICON, false, 9, START - HOUR, START);
    put(blob, &n, COUNTDOWN_FLICK_KEEP, false, 10, START - HOUR, START + 600);
    put(blob, &n, COUNTDOWN_FLICK_NONE, false, 11, START - HOUR, START);
    const uint32_t now = START - 600;
    CountdownEntry icon = entry(blob, n, 0);
    CountdownEntry keep = entry(blob, n, 1);
    CountdownEntry timer = entry(blob, n, 2);
    expect("shrinks.icon_full", alert_flick_shrinks(&s, &icon), 1);
    expect("shrinks.keep_full", alert_flick_shrinks(&s, &keep), 0);
    expect("shrinks.no_big_alert", alert_flick_shrinks(&s, &timer), 0);
    // Shrunk, it shrinks no more; its Icon record under Keep (changed since) reads in full, which
    // a flick doesn't shrink either.
    flick_entry(&s, blob, n, now, 0, ALERT_ICON);
    expect("shrinks.shrunk", alert_flick_shrinks(&s, &icon), 0);
    CountdownEntry kept = icon;
    kept.slots = (uint8_t)(1u | (COUNTDOWN_FLICK_KEEP << COUNTDOWN_FLICK_SHIFT));
    expect("shrinks.icon_record_under_keep", alert_flick_shrinks(&s, &kept), 0);
    // Dismissed: it shows again in full while Double flick to dismiss is off, and a flick shrinks
    // it; the Keep one, dismissed with it, still doesn't shrink.
    AlertFlickSnap snap;
    alert_flick_snap(&s, blob, n, 0x7, &snap);
    alert_flick_apply(&s, blob, n, now, &snap, ALERT_DISMISSED);
    expect("shrinks.dismissed_premise", alert_flick_countdown(&s, &icon), ALERT_DISMISSED);
    expect("shrinks.dismissed", alert_flick_shrinks(&s, &icon), 1);
    expect("shrinks.dismissed_keep", alert_flick_shrinks(&s, &keep), 0);
}

int main(void) {
    case_tests();
    edge_tests();
    no_dismiss_tests();
    wanted_tests();
    countdown_store_tests();
    countdown_store_full_tests();
    countdown_store_room_tests();
    identity_tests();
    rain_store_tests();
    no_dismiss_store_tests();
    snapshot_tests();
    shrinks_tests();
    if (s_failures) { printf("alert_flick_test: %d failure(s)\n", s_failures); return 1; }
    printf("alert_flick_test: ok\n");
    return 0;
}
