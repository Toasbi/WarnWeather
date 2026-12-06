#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include "countdown.h"

// What a flick left of the big alerts (docs/adr/0012-big-alerts-answer-a-flick.md): a big alert,
// one whose text takes a lot of room, shrunk to its icon or dismissed, until the next one. The
// countdowns' big alerts and the rain alert in its Text look are the big alerts; windows/
// flick_alerts.c routes a flick to them (layout.h flick_route), and the bars draw them as this
// store says (status_row.c, status_on_demand.c). Kept through a relaunch in the ALERT_FLICK
// persist slot (persist.h).
//
// Pure, with no <pebble.h>, so scripts/test-c.sh host-compiles it (test/c/alert_flick_test.c).
// The body (alert_flick.c) sits behind WW_ALERT_FLICK, which only emery defines (wscript).

#if defined(WW_ALERT_FLICK) \
    && (!defined(WW_COUNTDOWNS) || !defined(WW_VIEW_CYCLE) || !defined(WW_ON_DEMAND))
#error "WW_ALERT_FLICK needs WW_COUNTDOWNS, WW_VIEW_CYCLE and WW_ON_DEMAND"
#endif

// What a flick left of an alert.
typedef enum {
    ALERT_FULL = 0,        // as it shows without a flick
    ALERT_ICON = 1,        // shrunk to its icon (After a flick: Icon)
    ALERT_DISMISSED = 2,   // left out until the next one
} AlertState;

// The countdown alerts the store holds at once: the bars show few big alerts at a time.
#define ALERT_FLICK_COUNTDOWNS 6

// The bytes of an entry's name (the part of its text between the two COUNTDOWN_ELASTIC bytes) that
// tell one alert from another: the phone fits a long name to each window's card, so an event's
// name keeps fewer bytes while it's on (12 with Time left and Show seconds Always) than before it,
// and its two windows agree only on the name's first bytes.
#define ALERT_FLICK_NAME_BYTES 8

// A countdown alert's state. An alert is its entries' countdown_anchor with their icon and their
// name: the event both its windows show (before it, and while it's on), told from the next one,
// and from another of the same start and icon (two trains that leave at the same minute).
typedef struct {
    uint32_t anchor;   // countdown_anchor of its entries
    uint8_t icon;      // their icon (StatusIconId)
    uint8_t state;     // an AlertState; ALERT_FULL: the record is free
    uint8_t name;      // a checksum of their name's first ALERT_FLICK_NAME_BYTES bytes; 0 for none
    uint8_t pad;
} AlertFlickRecord;

// The store, as the persist slot holds it.
typedef struct {
    AlertFlickRecord cd[ALERT_FLICK_COUNTDOWNS];
    // The rain alert: a spell of rain, told from the next one by its end and whether it had
    // started to rain (alert_flick_rain_seen).
    uint32_t rain_until;   // the end of the spell, as last seen
    uint8_t rain_state;    // an AlertState; ALERT_FULL: none
    uint8_t rain_rained;   // it had rained in the spell when last seen
    uint8_t pad[2];
} AlertFlickStore;
#define ALERT_FLICK_STORE_BYTES 56
_Static_assert(sizeof(AlertFlickRecord) == 8, "a record is 8 bytes, as the persist slot holds it");
_Static_assert(sizeof(AlertFlickStore) == ALERT_FLICK_STORE_BYTES,
               "the store is the persist slot's 56 bytes on the watch and in the host tests");

// The watch's one copy: loaded at launch (persist_get_alert_flick), changed by a flick and by
// what the bars show, and saved after (persist_set_alert_flick).
AlertFlickStore *alert_flick_live(void);

// Whether the store holds a countdown alert's state: a record alert_flick_prune follows.
bool alert_flick_holds_countdowns(const AlertFlickStore *s);

// Whether the store holds nothing: no countdown alert's state, no rain state.
bool alert_flick_empty(const AlertFlickStore *s);

// What a flick left of countdown entry `e`'s alert: ALERT_FULL for no record and for an entry
// that is no big alert (its After a flick none), and for a shrunk alert whose After a flick is
// Keep now. A dismissed one reads ALERT_DISMISSED whatever Double flick to dismiss says: its
// readers below and the bars' read it as in full while that is off.
AlertState alert_flick_countdown(const AlertFlickStore *s, const CountdownEntry *e);

// Whether a flick shrinks countdown entry `e`'s alert: its After a flick is Icon, and it isn't
// shrunk: in full, or dismissed and shown again while Double flick to dismiss is off (the bars
// place a dismissed one only then). The one rule the snapshot (alert_flick_snap) and the bars'
// report (layers/status_row.h STATUS_ROW_FLICK_SHRINKS) both read.
bool alert_flick_shrinks(const AlertFlickStore *s, const CountdownEntry *e);

// The entries of the `len` bytes at `blob` that a flick dismissed, while two flicks in a row
// dismiss (`dismiss`, Double flick to dismiss): bit i for entry i (the first 32), which
// countdown_place leaves out. None while it is off: a dismissed alert shows again, as an Icon
// record shows in full under Keep.
uint32_t alert_flick_skip(const AlertFlickStore *s, const uint8_t *blob, size_t len, bool dismiss);

// Frees each countdown alert's record that no entry of `blob` that hasn't ended at `now` shows:
// its event has gone, or the phone no longer sends it. Returns whether one went.
bool alert_flick_prune(AlertFlickStore *s, const uint8_t *blob, size_t len, uint32_t now);

// The big alerts on screen when a flick acts (alert_flick_snap), which the next flick in a row
// dismisses, whatever shows by then (windows/layout.h flick_route).
typedef struct {
    struct {
        uint32_t anchor;   // countdown_anchor of its entries
        uint8_t icon;      // their icon
        uint8_t name;      // their name's checksum, as AlertFlickRecord's
        bool shrinks;      // a flick shrinks it: its After a flick Icon, and it isn't shrunk
    } cd[ALERT_FLICK_COUNTDOWNS];
    uint8_t n;             // the countdown alerts in cd, each once
    bool rain;             // the rain alert, of the spell from rain_start to rain_end
    bool rain_shrinks;     // a flick shrinks it
    uint32_t rain_start;
    uint32_t rain_end;
} AlertFlickSnap;

// The countdown alerts of `entries` (bit i for entry i of the `len` bytes at `blob`: the bars on
// screen show it, layers/status_row.h status_row_flick_shown) into `out`, each once, and whether
// a flick shrinks each (alert_flick_shrinks). No rain alert, which the caller adds. Alerts past
// ALERT_FLICK_COUNTDOWNS are left out.
void alert_flick_snap(const AlertFlickStore *s, const uint8_t *blob, size_t len, uint32_t entries,
                      AlertFlickSnap *out);

// Whether a flick shrinks an alert of the snapshot.
bool alert_flick_snap_shrinks(const AlertFlickSnap *snap);

// Records `state`, ALERT_ICON or ALERT_DISMISSED, for the snapshot's alerts that an entry of
// `blob` that hasn't ended at `now` still shows (the entries alert_flick_prune keeps a record
// for), after a prune: ALERT_ICON for those a flick shrinks, ALERT_DISMISSED for every one; the
// rain alert for its spell from rain_start to rain_end, seen at `now`. Where every record is
// taken, the one of the earliest anchor that the snapshot doesn't name gives way.
void alert_flick_apply(AlertFlickStore *s, const uint8_t *blob, size_t len, uint32_t now,
                       const AlertFlickSnap *snap, AlertState state);

// What a flick left of the rain alert, while it is a big alert (its Text look): ICON only while
// its After a flick is Icon (`icon`), and DISMISSED only while two flicks in a row dismiss
// (`dismiss`, Double flick to dismiss), else ALERT_FULL, as for a countdown.
AlertState alert_flick_rain(const AlertFlickStore *s, bool icon, bool dismiss);

// Follows the spell the rain state is for, as the rain countdown sees the rain at `now`: its
// segment from `start` to `end`, or none (`valid` false). The same spell is one that starts
// before the recorded end, unless it had rained and the segment starts later (the rain stopped
// and comes again): its end is followed. Another spell clears the state, and with no rain the
// state stays to the recorded end, then goes. Returns whether the store changed.
bool alert_flick_rain_seen(AlertFlickStore *s, uint32_t now, bool valid, uint32_t start,
                           uint32_t end);
