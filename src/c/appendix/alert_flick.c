#include <string.h>
#include "alert_flick.h"

// Only the body is guarded, the includes stay above it: waf's dependency scanner does not
// evaluate -D macros (countdown.c). Every watch but emery compiles this file to an empty object.
#if defined(WW_ALERT_FLICK)

static AlertFlickStore s_live;

AlertFlickStore *alert_flick_live(void) {
    return &s_live;
}

// Whether a stored state holds an alert: a byte past the states (a slot written by a later
// version) reads as none.
static bool held(uint8_t state) {
    return state == ALERT_ICON || state == ALERT_DISMISSED;
}

bool alert_flick_empty(const AlertFlickStore *s) {
    for (int i = 0; i < ALERT_FLICK_COUNTDOWNS; i++) {
        if (held(s->cd[i].state)) { return false; }
    }
    return !held(s->rain_state);
}

// The record of the alert `anchor` and `icon` name, or -1.
static int find(const AlertFlickStore *s, uint32_t anchor, uint8_t icon) {
    for (int i = 0; i < ALERT_FLICK_COUNTDOWNS; i++) {
        const AlertFlickRecord *r = &s->cd[i];
        if (held(r->state) && r->anchor == anchor && r->icon == icon) { return i; }
    }
    return -1;
}

AlertState alert_flick_countdown(const AlertFlickStore *s, const CountdownEntry *e) {
    const uint8_t flick = countdown_flick(e);
    const int i = flick == COUNTDOWN_FLICK_NONE ? -1 : find(s, countdown_anchor(e), e->icon);
    if (i < 0) { return ALERT_FULL; }
    const AlertState state = (AlertState) s->cd[i].state;
    return state == ALERT_ICON && flick != COUNTDOWN_FLICK_ICON ? ALERT_FULL : state;
}

uint32_t alert_flick_skip(const AlertFlickStore *s, const uint8_t *blob, size_t len) {
    uint32_t skip = 0;
    size_t off = 0;
    CountdownEntry e;
    for (int i = 0; i < 32 && countdown_next(blob, len, &off, &e); i++) {
        if (alert_flick_countdown(s, &e) == ALERT_DISMISSED) { skip |= 1u << i; }
    }
    return skip;
}

bool alert_flick_prune(AlertFlickStore *s, const uint8_t *blob, size_t len, uint32_t now) {
    bool changed = false;
    for (int i = 0; i < ALERT_FLICK_COUNTDOWNS; i++) {
        AlertFlickRecord *r = &s->cd[i];
        if (!held(r->state)) { continue; }
        bool shown = false;
        size_t off = 0;
        CountdownEntry e;
        while (!shown && countdown_next(blob, len, &off, &e)) {
            shown = now < e.until && countdown_flick(&e) != COUNTDOWN_FLICK_NONE
                && countdown_anchor(&e) == r->anchor && e.icon == r->icon;
        }
        if (!shown) {
            memset(r, 0, sizeof(*r));
            changed = true;
        }
    }
    return changed;
}

void alert_flick_set(AlertFlickStore *s, const uint8_t *blob, size_t len, uint32_t now,
                     const CountdownEntry *e, AlertState state) {
    alert_flick_prune(s, blob, len, now);
    const uint32_t anchor = countdown_anchor(e);
    int at = find(s, anchor, e->icon);
    if (state == ALERT_FULL) {
        if (at >= 0) { memset(&s->cd[at], 0, sizeof(s->cd[at])); }
        return;
    }
    if (at < 0) {
        // A free record, else the one of the earliest anchor.
        at = 0;
        for (int i = 0; i < ALERT_FLICK_COUNTDOWNS; i++) {
            if (!held(s->cd[i].state)) {
                at = i;
                break;
            }
            if (s->cd[i].anchor < s->cd[at].anchor) { at = i; }
        }
    }
    s->cd[at] = (AlertFlickRecord) { .anchor = anchor, .icon = e->icon, .state = (uint8_t)state };
}

AlertState alert_flick_rain(const AlertFlickStore *s, bool icon) {
    if (s->rain_state == ALERT_DISMISSED) { return ALERT_DISMISSED; }
    return s->rain_state == ALERT_ICON && icon ? ALERT_ICON : ALERT_FULL;
}

static void rain_clear(AlertFlickStore *s) {
    s->rain_until = 0;
    s->rain_state = ALERT_FULL;
    s->rain_rained = 0;
}

void alert_flick_rain_set(AlertFlickStore *s, AlertState state, uint32_t now, uint32_t start,
                          uint32_t end) {
    if (state == ALERT_FULL) {
        rain_clear(s);
        return;
    }
    s->rain_until = end;
    s->rain_state = (uint8_t)state;
    s->rain_rained = now >= start;
}

bool alert_flick_rain_seen(AlertFlickStore *s, uint32_t now, bool valid, uint32_t start,
                           uint32_t end) {
    if (!held(s->rain_state)) { return false; }
    if (!valid) {
        // No rain: the state stays to the spell's end, in case the rain comes back.
        if (now < s->rain_until) { return false; }
    } else if (start < s->rain_until && !(s->rain_rained && now < start)) {
        // The same spell: follow its end, and whether it has rained.
        const uint8_t rained = s->rain_rained || now >= start;
        if (s->rain_until == end && s->rain_rained == rained) { return false; }
        s->rain_until = end;
        s->rain_rained = rained;
        return true;
    }
    rain_clear(s);
    return true;
}

#endif  // WW_ALERT_FLICK
