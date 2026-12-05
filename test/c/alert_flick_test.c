// Host-run tests of the big alerts' flick (emery, docs/adr/0012-big-alerts-answer-a-flick.md):
// the router that turns a flick into a switch, a shrink or a dismissal (layout.h flick_route),
// and whether the watch takes flicks at all (view_flick_wanted). Built by scripts/test-c.sh
// with WW_VIEW_CYCLE and WW_ALERT_FLICK, as emery's build is.
#include <stdio.h>
#include <string.h>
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

// Runs `flicks` through a fresh router, the first at T0, and checks each route.
static void run(const char *name, bool need_pair, const Flick *flicks, int n) {
    FlickRouter r = {0};
    uint32_t t = T0;
    for (int i = 0; i < n; i++) {
        t += flicks[i].gap;
        char label[96];
        snprintf(label, sizeof(label), "%s[%d]", name, i);
        expect(label, flick_route(&r, t, need_pair, flicks[i].big, flicks[i].shrink), flicks[i].want);
    }
}
#define RUN(name, need_pair, ...) do { \
        const Flick f_[] = { __VA_ARGS__ }; \
        run(name, need_pair, f_, (int)(sizeof(f_) / sizeof(f_[0]))); \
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
    expect("debounce.first", flick_route(&r, T0, false, true, false), FLICK_SWITCH);
    expect("debounce.499_swallowed", flick_route(&r, T0 + 499, false, true, false), FLICK_NONE);
    expect("debounce.500_dismisses", flick_route(&r, T0 + 500, false, true, false), FLICK_DISMISS);
    // An echo keeps the run: the partner after it still dismisses.
    r = (FlickRouter){0};
    expect("echo.action", flick_route(&r, T0, false, true, true), FLICK_SHRINK);
    expect("echo.swallowed", flick_route(&r, T0 + 120, false, true, false), FLICK_NONE);
    expect("echo.keeps_run", flick_route(&r, T0 + 900, false, true, false), FLICK_DISMISS);
    // The row: 2999 ms after the action is in it, 3000 is not.
    r = (FlickRouter){0};
    flick_route(&r, T0, false, true, false);
    expect("row.2999_dismisses", flick_route(&r, T0 + VIEW_FLICK_PAIR_MS - 1, false, true, false),
           FLICK_DISMISS);
    r = (FlickRouter){0};
    flick_route(&r, T0, false, true, false);
    expect("row.3000_switches", flick_route(&r, T0 + VIEW_FLICK_PAIR_MS, false, true, false),
           FLICK_SWITCH);
    // A wall-clock step back reads as long ago: a new run, never a dismissal.
    r = (FlickRouter){0};
    flick_route(&r, T0, false, true, false);
    expect("clock_back.new_run", flick_route(&r, T0 - 5000, false, true, false), FLICK_SWITCH);
    r = (FlickRouter){0};
    flick_route(&r, T0, true, true, false);
    flick_route(&r, T0 + IN_ROW, true, true, false);
    expect("clock_back.double_rearms", flick_route(&r, T0 + IN_ROW - 5000, true, true, false),
           FLICK_NONE);
    // The 32-bit ms clock wraps every 49.7 days: a run across the wrap still dismisses, and an
    // echo across it is still swallowed.
    r = (FlickRouter){0};
    expect("wrap.action", flick_route(&r, 0xFFFFFF00u, false, true, false), FLICK_SWITCH);
    expect("wrap.echo", flick_route(&r, 0x00000010u, false, true, false), FLICK_NONE);
    expect("wrap.dismisses", flick_route(&r, 0x00000300u, false, true, false), FLICK_DISMISS);
    // Double flick toggled mid-run (need_pair is read live): off after an arm acts at once; on
    // after an action needs a new pair, and no dismissal comes of a flick that only arms.
    r = (FlickRouter){0};
    expect("toggle.arm", flick_route(&r, T0, true, true, false), FLICK_NONE);
    expect("toggle.off_acts", flick_route(&r, T0 + IN_ROW, false, true, false), FLICK_SWITCH);
    expect("toggle.off_dismisses", flick_route(&r, T0 + 2 * IN_ROW, false, true, false),
           FLICK_DISMISS);
    r = (FlickRouter){0};
    expect("toggle.single_acts", flick_route(&r, T0, false, false, false), FLICK_SWITCH);
    expect("toggle.on_arms", flick_route(&r, T0 + IN_ROW, true, true, false), FLICK_NONE);
    expect("toggle.on_pairs", flick_route(&r, T0 + 2 * IN_ROW, true, true, false), FLICK_SWITCH);
    // A dismissal ends the run: the router keeps no big alert past it.
    r = (FlickRouter){0};
    flick_route(&r, T0, false, true, false);
    flick_route(&r, T0 + IN_ROW, false, true, false);
    expect("dismiss.clears_big", r.big, false);
    expect("dismiss.clears_step", r.step, 0);
}

// With no big alert the router is the gate: the same callbacks, the same switches, whatever the
// gaps and the Double flick toggles (a seeded generator, the same on every run).
static void drift_tests(void) {
    uint32_t seed = 0xF11C4u;
    int switches = 0;
    for (int run_i = 0; run_i < 200; run_i++) {
        ViewFlickGate gate = {0};
        FlickRouter r = {0};
        uint32_t t = T0 + (uint32_t)run_i * 7919u;
        for (int i = 0; i < 60; i++) {
            seed = seed * 1103515245u + 12345u;
            const uint32_t pick = (seed >> 16) % 8;
            // Echoes, quick and slow partners, the edges and a step back.
            static const int32_t GAPS[8] = { 120, 499, 500, 700, 2999, 3000, 9000, -4000 };
            t += (uint32_t)GAPS[pick];
            const bool need_pair = ((seed >> 8) & 7) != 0;   // mostly Double flick, toggled now and then
            const bool fired = view_flick_accept(&gate, t, need_pair);
            const FlickRoute route = flick_route(&r, t, need_pair, false, false);
            switches += fired;
            if (fired != (route == FLICK_SWITCH) || (!fired && route != FLICK_NONE)) {
                printf("FAIL drift run %d flick %d: gate %d route %d\n", run_i, i, fired, route);
                s_failures++;
                return;
            }
        }
    }
    expect("drift.switched_some", switches > 1000, true);
}

static uint16_t pack(int tier, int top, int body, int su, int sl) {
    return (uint16_t)(((tier & 3) << 8) | ((top & 3) << 6) | ((body & 3) << 4)
                    | ((su & 3) << 2) | (sl & 3));
}

static void wanted_tests(void) {
    const uint32_t one[3] = { pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE), 0, 0 };
    const uint32_t two[3] = { pack(3, 1, 0, STATUS_SRC_FORECAST, STATUS_SRC_NONE),
                              pack(3, 1, 2, STATUS_SRC_RADAR, STATUS_SRC_NONE), 0 };
    expect("wanted.one_screen", view_flick_wanted(one, false), false);
    expect("wanted.one_screen_big", view_flick_wanted(one, true), true);
    expect("wanted.two_screens", view_flick_wanted(two, false), true);
    expect("wanted.two_screens_big", view_flick_wanted(two, true), true);
}

int main(void) {
    case_tests();
    edge_tests();
    drift_tests();
    wanted_tests();
    if (s_failures) { printf("alert_flick_test: %d failure(s)\n", s_failures); return 1; }
    printf("alert_flick_test: ok\n");
    return 0;
}
