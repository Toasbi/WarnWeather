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

bool alert_flick_holds_countdowns(const AlertFlickStore *s) {
    for (int i = 0; i < ALERT_FLICK_COUNTDOWNS; i++) {
        if (held(s->cd[i].state)) { return true; }
    }
    return false;
}

bool alert_flick_empty(const AlertFlickStore *s) {
    return !alert_flick_holds_countdowns(s) && !held(s->rain_state);
}

// The checksum of the first ALERT_FLICK_NAME_BYTES bytes of `e`'s name, the part of its text
// between the two COUNTDOWN_ELASTIC bytes: 0 for a text without one. A time mark's digits and a
// UTF-8 character's bytes are never COUNTDOWN_ELASTIC, so the bytes are read one by one.
static uint8_t name_of(const CountdownEntry *e) {
    uint8_t sum = 0;
    int taken = -1;   // the name's bytes read, -1 before the name
    for (size_t i = 0; i < e->len && taken < ALERT_FLICK_NAME_BYTES; i++) {
        const uint8_t b = (uint8_t)e->text[i];
        if (b == COUNTDOWN_ELASTIC) {
            if (taken >= 0) { break; }
            taken = 0;
        } else if (taken >= 0) {
            sum = (uint8_t)(sum * 31u + b);
            taken++;
        }
    }
    return sum;
}

// The record of the alert `anchor`, `icon` and `name` name, or -1.
static int find(const AlertFlickStore *s, uint32_t anchor, uint8_t icon, uint8_t name) {
    for (int i = 0; i < ALERT_FLICK_COUNTDOWNS; i++) {
        const AlertFlickRecord *r = &s->cd[i];
        if (held(r->state) && r->anchor == anchor && r->icon == icon && r->name == name) {
            return i;
        }
    }
    return -1;
}

AlertState alert_flick_countdown(const AlertFlickStore *s, const CountdownEntry *e) {
    const uint8_t flick = countdown_flick(e);
    const int i = flick == COUNTDOWN_FLICK_NONE ? -1
        : find(s, countdown_anchor(e), e->icon, name_of(e));
    if (i < 0) { return ALERT_FULL; }
    const AlertState state = (AlertState) s->cd[i].state;
    return state == ALERT_ICON && flick != COUNTDOWN_FLICK_ICON ? ALERT_FULL : state;
}

uint32_t alert_flick_skip(const AlertFlickStore *s, const uint8_t *blob, size_t len, bool dismiss) {
    if (!dismiss) { return 0; }
    uint32_t skip = 0;
    size_t off = 0;
    CountdownEntry e;
    for (int i = 0; i < 32 && countdown_next(blob, len, &off, &e); i++) {
        if (alert_flick_countdown(s, &e) == ALERT_DISMISSED) { skip |= 1u << i; }
    }
    return skip;
}

// Whether an entry of `blob` that hasn't ended at `now` is a big alert's of the alert `anchor`,
// `icon` and `name` name: the entries a record is kept for.
static bool sent(const uint8_t *blob, size_t len, uint32_t now, uint32_t anchor, uint8_t icon,
                 uint8_t name) {
    size_t off = 0;
    CountdownEntry e;
    while (countdown_next(blob, len, &off, &e)) {
        if (now < e.until && countdown_flick(&e) != COUNTDOWN_FLICK_NONE
                && countdown_anchor(&e) == anchor && e.icon == icon && name_of(&e) == name) {
            return true;
        }
    }
    return false;
}

bool alert_flick_prune(AlertFlickStore *s, const uint8_t *blob, size_t len, uint32_t now) {
    bool changed = false;
    for (int i = 0; i < ALERT_FLICK_COUNTDOWNS; i++) {
        AlertFlickRecord *r = &s->cd[i];
        if (held(r->state) && !sent(blob, len, now, r->anchor, r->icon, r->name)) {
            memset(r, 0, sizeof(*r));
            changed = true;
        }
    }
    return changed;
}

// Whether the snapshot names the alert of record `r`.
static bool named(const AlertFlickSnap *snap, const AlertFlickRecord *r) {
    for (int k = 0; k < snap->n; k++) {
        if (snap->cd[k].anchor == r->anchor && snap->cd[k].icon == r->icon
                && snap->cd[k].name == r->name) {
            return true;
        }
    }
    return false;
}

// Records `state` (ALERT_ICON or ALERT_DISMISSED) for the snapshot's alert `k`, in a store
// already pruned: in its own record, else a free one, else the one of the earliest anchor that
// the snapshot doesn't name.
static void record(AlertFlickStore *s, const AlertFlickSnap *snap, int k, AlertState state) {
    const uint32_t anchor = snap->cd[k].anchor;
    const uint8_t icon = snap->cd[k].icon;
    const uint8_t name = snap->cd[k].name;
    int at = find(s, anchor, icon, name);
    if (at < 0) {
        for (int i = 0; i < ALERT_FLICK_COUNTDOWNS; i++) {
            const AlertFlickRecord *r = &s->cd[i];
            if (!held(r->state)) {
                at = i;
                break;
            }
            if (!named(snap, r) && (at < 0 || r->anchor < s->cd[at].anchor)) { at = i; }
        }
    }
    // Every record the snapshot's, which only a stored record twice leaves: none gives way.
    if (at < 0) { return; }
    s->cd[at] = (AlertFlickRecord) {
        .anchor = anchor, .icon = icon, .state = (uint8_t)state, .name = name };
}

// Records `state` (ALERT_ICON or ALERT_DISMISSED) for the rain alert of the spell from `start` to
// `end` (seconds since the epoch, UTC), seen at `now`.
static void rain_set(AlertFlickStore *s, AlertState state, uint32_t now, uint32_t start,
                     uint32_t end) {
    s->rain_until = end;
    s->rain_state = (uint8_t)state;
    s->rain_rained = now >= start;
}

void alert_flick_snap(const AlertFlickStore *s, const uint8_t *blob, size_t len, uint32_t entries,
                      AlertFlickSnap *out) {
    memset(out, 0, sizeof(*out));
    size_t off = 0;
    CountdownEntry e;
    for (int i = 0; i < 32 && countdown_next(blob, len, &off, &e); i++) {
        const uint8_t flick = countdown_flick(&e);
        if (!((entries >> i) & 1u) || flick == COUNTDOWN_FLICK_NONE) { continue; }
        const uint32_t anchor = countdown_anchor(&e);
        const uint8_t name = name_of(&e);
        int k = 0;
        while (k < out->n && !(out->cd[k].anchor == anchor && out->cd[k].icon == e.icon
                               && out->cd[k].name == name)) {
            k++;
        }
        if (k == out->n) {
            if (k == ALERT_FLICK_COUNTDOWNS) { continue; }
            out->cd[k].anchor = anchor;
            out->cd[k].icon = e.icon;
            out->cd[k].name = name;
            out->n++;
        }
        // Not shrunk: in full, or dismissed and shown again while Double flick to dismiss is off
        // (the bars place a dismissed one only then).
        out->cd[k].shrinks = out->cd[k].shrinks
            || (flick == COUNTDOWN_FLICK_ICON && alert_flick_countdown(s, &e) != ALERT_ICON);
    }
}

bool alert_flick_snap_shrinks(const AlertFlickSnap *snap) {
    for (int k = 0; k < snap->n; k++) {
        if (snap->cd[k].shrinks) { return true; }
    }
    return snap->rain && snap->rain_shrinks;
}

void alert_flick_apply(AlertFlickStore *s, const uint8_t *blob, size_t len, uint32_t now,
                       const AlertFlickSnap *snap, AlertState state) {
    alert_flick_prune(s, blob, len, now);
    const bool all = state == ALERT_DISMISSED;
    for (int k = 0; k < snap->n; k++) {
        // Only an alert still sent: a record the next prune would free takes none's place.
        if ((all || snap->cd[k].shrinks)
                && sent(blob, len, now, snap->cd[k].anchor, snap->cd[k].icon, snap->cd[k].name)) {
            record(s, snap, k, state);
        }
    }
    if (snap->rain && (all || snap->rain_shrinks)) {
        rain_set(s, state, now, snap->rain_start, snap->rain_end);
    }
}

AlertState alert_flick_rain(const AlertFlickStore *s, bool icon, bool dismiss) {
    if (s->rain_state == ALERT_DISMISSED) { return dismiss ? ALERT_DISMISSED : ALERT_FULL; }
    return s->rain_state == ALERT_ICON && icon ? ALERT_ICON : ALERT_FULL;
}

static void rain_clear(AlertFlickStore *s) {
    s->rain_until = 0;
    s->rain_state = ALERT_FULL;
    s->rain_rained = 0;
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
