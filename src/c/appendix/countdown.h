#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

// Countdown alerts (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md): the entries the
// phone sends in COUNTDOWN_ENTRIES_UINT8, each a window and a text with ADR 0009's time marks
// (time_until.h), which the watch shows in a bar's slots, counts down and takes away by its own
// clock, phone or no phone.
//
// LOCKSTEP: src/pkjs/alerts/domain/countdown-wire.js packs these bytes, and
// test/alerts/domain/countdown-wire.test.js holds it to the layout below.
//
// Pure, with no <pebble.h>, so scripts/test-c.sh host-compiles it (test/c/countdown_test.c). The
// body (countdown.c) sits behind WW_COUNTDOWNS, which only emery, diorite and flint define
// (wscript): basalt has no room under its image ceiling and aplite is frozen.

// The entries, back to back, at most one persist slot's worth; none in an empty or absent tuple.
#define COUNTDOWN_ENTRIES_MAX_BYTES 256
// An entry's head, then its text:
//  - byte 0: the bar (bits 0-2, its StatusLineId), Replace slot text (bit 3), Show seconds
//    (bits 4-5, a CountdownSeconds), Bold (bit 6). Bit 7 is 0.
//  - byte 1: the slots in the order ticked, 2 bits each from bit 0 (1 left, 2 middle, 3 right);
//    0 ends the list.
//  - byte 2: the icon (StatusIconId; STATUS_ICON_PLUGIN_TEXT for the Text look).
//  - bytes 3-6 `from`, 7-10 `until`: seconds since the epoch, UTC, little-endian.
//  - byte 11: the text's length, then the text.
#define COUNTDOWN_HEAD_BYTES 12
#define COUNTDOWN_TEXT_MAX 32
#define COUNTDOWN_REPLACE 0x08u
#define COUNTDOWN_BOLD 0x40u
// The text is UTF-8 with time marks. Its elastic part, a value's Name, sits between two of these
// bytes: it gives way first where the text needs more room than it has ("Dentist appo… 25'"),
// and goes, with the space beside it, where even its first letter does not fit ("25'").
#define COUNTDOWN_ELASTIC 0x1F
// The longest text an entry shows, without its NUL: the phone keeps the text, each mark counted
// at its widest text, to COUNTDOWN_TEXT_MAX bytes, and a shortened name adds "…" (3 bytes) in
// place of at least one character.
#define COUNTDOWN_SHOWN_MAX (COUNTDOWN_TEXT_MAX + 2)
// Its count in seconds, at most "23h59'59s".
#define COUNTDOWN_SECONDS_TEXT_MAX 9
// countdown_text's `name`: the elastic part whole.
#define COUNTDOWN_NAME_WHOLE (-1)

// When the countdown counts in seconds (Show seconds).
typedef enum {
    COUNTDOWN_SECONDS_NEVER = 0,
    COUNTDOWN_SECONDS_LAST_MINUTE = 1,   // the last 60 seconds before `until`
    COUNTDOWN_SECONDS_ALWAYS = 2,        // its whole window, from a day before `until`
} CountdownSeconds;

typedef struct {
    uint8_t flags;      // byte 0: the bar, Replace slot text, Show seconds, Bold
    uint8_t slots;      // byte 1
    uint8_t icon;
    uint8_t len;
    uint32_t from;
    uint32_t until;
    const char *text;   // into the entries' bytes, NOT NUL-terminated
} CountdownEntry;

// The entry at `*off` of the `len` bytes at `blob`, into `out`, and `*off` moved past it. False
// at the end, and on bytes that make no entry: too few for its head or its text, a text longer
// than COUNTDOWN_TEXT_MAX or no well-formed UTF-8, bit 7 of byte 0 set, a Show seconds past
// Always, or a slot list with a code after its end or a slot twice.
bool countdown_next(const uint8_t *blob, size_t len, size_t *off, CountdownEntry *out);

// Whether the `len` bytes at `blob` are entries, every byte of them: app_message.c's check before
// it stores a tuple. Empty is none.
bool countdown_bytes_ok(const uint8_t *blob, size_t len);

static inline uint8_t countdown_bar(const CountdownEntry *e) { return e->flags & 7u; }

static inline uint8_t countdown_seconds(const CountdownEntry *e) {
    return (uint8_t)((e->flags >> 4) & 3u);
}

// The slot (0 left, 1 middle, 2 right) ticked `k`-th for `e`, or -1 past the last.
static inline int countdown_slot(const CountdownEntry *e, int k) {
    const int code = k < 3 ? (e->slots >> (2 * k)) & 3 : 0;
    return code - 1;
}

// Whether `e` shows at `now` (seconds since the epoch, UTC): from `from` to just before `until`.
static inline bool countdown_shows(const CountdownEntry *e, uint32_t now) {
    return e->from <= now && now < e->until;
}

// The countdowns bar `bar` shows at `now`, slot by slot, into `held`: 1 + the index of the entry
// each of its three slots holds, 0 for none. An entry takes the first of its ticked slots that no
// earlier entry holds (the entries come in the Alerts tab's order), and waits while none is free.
void countdown_place(const uint8_t *blob, size_t len, uint8_t bar, uint32_t now,
                     uint8_t held[3]);

// Entry `index` (0 for the first) of the `len` bytes at `blob`, into `out`; false past the last.
bool countdown_at(const uint8_t *blob, size_t len, int index, CountdownEntry *out);

// Whether `e` counts in seconds at `now`: its Show seconds, and the time left. With Always, a day
// or more away it counts in days, as without.
bool countdown_in_seconds(const CountdownEntry *e, uint32_t now);

// The time left in seconds, `secs` (1 or more), into `out` (COUNTDOWN_SECONDS_TEXT_MAX + 1
// bytes): "42s", "24'30s", "1h40'12s".
void countdown_seconds_text(char *out, uint32_t secs);

// How many characters the elastic part of `e`'s text has: 0 for a text without one.
int countdown_name_chars(const CountdownEntry *e);

// `e`'s text as it shows at `now` on `today` (time_until.h time_until_day_of), into `buf` (`cap`
// bytes, with its NUL): each mark written as its countdown (time_until_mark_text), and the mark of
// `until`'s minute as the seconds left while `e` counts in seconds. Its elastic part as `name`
// says: COUNTDOWN_NAME_WHOLE whole, 0 left out with a space beside it, else its first `name`
// characters and "…" (whole where it has no more). The text stops before the first character or
// mark text that does not fit whole.
void countdown_text(char *buf, size_t cap, const CountdownEntry *e, uint32_t now, int32_t today,
                    int name);
