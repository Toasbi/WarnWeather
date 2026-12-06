#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include "status_line.h"
#include "status_row_layout.h"

// Countdown alerts (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md): the entries the
// phone sends in COUNTDOWN_ENTRIES_UINT8, each a window and a text with ADR 0011's time marks
// (time_until.h), which the watch shows in a bar's slots, counts down and takes away by its own
// clock, phone or no phone.
//
// LOCKSTEP: src/pkjs/alerts/domain/countdown-wire.js packs these bytes, and
// test/alerts/domain/countdown-wire.test.js holds it to the layout below.
//
// Pure, with no <pebble.h>, so scripts/test-c.sh host-compiles it (test/c/countdown_test.c). The
// body (countdown.c) sits behind WW_COUNTDOWNS, which only emery defines for now (wscript): the
// feature doesn't fit under the image ceilings of the 64 KB watches, and aplite is frozen.

// The entries, back to back, at most one persist slot's worth; none in an empty or absent tuple.
#define COUNTDOWN_ENTRIES_MAX_BYTES 256
// An entry's head, then its text:
//  - byte 0: the bar (bits 0-2, its StatusLineId), Replace slot text (bit 3), Show seconds
//    (bits 4-5, a CountdownSeconds), Bold (bit 6), and whether it is an event's window while
//    it's on (bit 7, COUNTDOWN_ON), whose `from` is the event's start.
//  - byte 1: the slots in the order ticked, 2 bits each from bits 0-5 (1 left, 2 middle, 3
//    right); 0 ends the list. Bits 6-7: After a flick (a CountdownFlick; 3 is refused).
//  - byte 2: the icon (StatusIconId; STATUS_ICON_PLUGIN_TEXT for the Text look).
//  - bytes 3-6 `from`, 7-10 `until`: seconds since the epoch, UTC, little-endian.
//  - byte 11: the text's length, then the text.
#define COUNTDOWN_HEAD_BYTES 12
#define COUNTDOWN_TEXT_MAX 32
#define COUNTDOWN_REPLACE 0x08
#define COUNTDOWN_BOLD 0x40
#define COUNTDOWN_ON 0x80
#define COUNTDOWN_FLICK_SHIFT 6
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
// The kind a slot's view takes while a countdown stands in for it (Replace slot text, or a slot
// with nothing of its own; status_row.c), its value the entry's bytes, head and text. Never on
// the wire: the line's parser takes no kind past STATUS_SLOT_KIND_MAX, and no ThreshKind is
// this kind's (status_threshold_kind_for_slot answers -1), so the look is the entry's Bold.
#define COUNTDOWN_SLOT_KIND (STATUS_SLOT_KIND_MAX + 1)

// When the countdown counts in seconds (Show seconds).
typedef enum {
    COUNTDOWN_SECONDS_NEVER = 0,
    COUNTDOWN_SECONDS_LAST_MINUTE = 1,   // the last 60 seconds before `until`
    COUNTDOWN_SECONDS_ALWAYS = 2,        // its whole window, from a day before `until`
} CountdownSeconds;

// What a flick does to the countdown (its After a flick; docs/adr/0012-big-alerts-answer-a-
// flick.md). Only a big alert, one whose text takes a lot of room, answers a flick at all.
typedef enum {
    COUNTDOWN_FLICK_NONE = 0,   // not a big alert: a flick only switches screens
    COUNTDOWN_FLICK_KEEP = 1,   // Keep: a flick switches screens, two in a row dismiss it
    COUNTDOWN_FLICK_ICON = 2,   // Icon: a flick shrinks it to its icon, two in a row dismiss it
} CountdownFlick;

typedef struct {
    uint8_t flags;      // byte 0: the bar, Replace slot text, Show seconds, Bold, while it's on
    uint8_t slots;      // byte 1: the slots, then After a flick
    uint8_t icon;
    uint8_t len;
    uint32_t from;
    uint32_t until;
    const char *text;   // into the entries' bytes, NOT NUL-terminated
} CountdownEntry;

// The entry at `*off` of the `len` bytes at `blob`, into `out`, and `*off` moved past it. False
// at the end, and on bytes that make no entry: too few for its head or its text, a text longer
// than COUNTDOWN_TEXT_MAX or no well-formed UTF-8, a Show seconds past Always, a slot list with a
// code after its end or a slot twice, or an After a flick past Icon.
bool countdown_next(const uint8_t *blob, size_t len, size_t *off, CountdownEntry *out);

// Whether the `len` bytes at `blob` are entries, every byte of them: app_message.c's check before
// it stores a tuple. Empty is none.
bool countdown_bytes_ok(const uint8_t *blob, size_t len);

static inline uint8_t countdown_bar(const CountdownEntry *e) { return e->flags & 7u; }

static inline uint8_t countdown_seconds(const CountdownEntry *e) {
    return (uint8_t)((e->flags >> 4) & 3u);
}

// Its After a flick (a CountdownFlick).
static inline uint8_t countdown_flick(const CountdownEntry *e) {
    return (uint8_t)(e->slots >> COUNTDOWN_FLICK_SHIFT);
}

// The moment that names the event an entry shows, the same for its two windows: the start an
// event's window before it counts to (`until`), and the start its window while it's on begins at
// (`from`). With the icon, it tells one alert from the next (alert_flick.h).
static inline uint32_t countdown_anchor(const CountdownEntry *e) {
    return (e->flags & COUNTDOWN_ON) ? e->from : e->until;
}

// The slot (0 left, 1 middle, 2 right) ticked `k`-th in an entry's `slots` (its byte 1), or -1
// past the last.
static inline int countdown_slot(uint8_t slots, int k) {
    const int code = k < 3 ? (slots >> (2 * k)) & 3 : 0;
    return code - 1;
}

// Whether `e` shows at `now` (seconds since the epoch, UTC): from `from` to just before `until`.
static inline bool countdown_shows(const CountdownEntry *e, uint32_t now) {
    return e->from <= now && now < e->until;
}

// The countdowns a bar shows, slot by slot (0 left, 1 middle, 2 right).
typedef struct {
    uint8_t held[3];    // 1 + the index of the entry the slot holds, 0 for none
    uint8_t slots[3];   // the slots that entry is ticked for, in order (its byte 1)
    uint8_t chars[3];   // the characters of its name (countdown_name_chars)
#if defined(WW_ALERT_FLICK)
    uint8_t shrunk;     // emery: bit i: slot i's countdown shows its icon alone, as a flick left
                        // it (alert_flick.h; status_row.c sets it), so it takes no room to fit
#endif
} CountdownRow;

// Whether slot `i`'s countdown of `row` shows its icon alone, as a flick left it: never where the
// watch takes no flick (WW_ALERT_FLICK, emery only).
static inline bool countdown_shrunk(const CountdownRow *row, int i) {
#if defined(WW_ALERT_FLICK)
    return (row->shrunk >> i) & 1u;
#else
    (void)row;
    (void)i;
    return false;
#endif
}

// The countdowns bar `bar` shows at `now`, into `out`, none shrunk. An entry takes the first of
// its ticked slots that no earlier entry holds (the entries come in the Alerts tab's order), and
// waits while none is free. An entry in `skip` (bit i for entry i: one a flick dismissed,
// alert_flick_skip) is left out, so its slot shows its own text or a waiting entry.
void countdown_place(const uint8_t *blob, size_t len, uint8_t bar, uint32_t now, uint32_t skip,
                     CountdownRow *out);

// Writes slot `slot`'s countdown at `name` characters of its name (countdown_text's `name`) into
// the slot's measure `m`: the text width of a countdown that stands in for the slot, or the suffix
// lane of one beside the slot's own text. status_row.c's, which measures with the SDK.
typedef void (*CountdownSetName)(void *ctx, int slot, int name, StatusSlotMeasure *m);

// Fit the countdowns of `row` into the plain status row (status_row_layout), `m` its slots'
// measures, in `content_w` px (ADR 0010, Where it shows): the first entry first, beside the
// others at their shortest. Where its whole text needs more room than its slot has, a countdown
// takes the room of the next slots ticked for it that no countdown holds, which then show
// nothing, and then shortens its name, with "…" and then without it, until it gets its whole
// width and leaves every other slot the width it has beside the countdown's shortest text
// (status_row_widths). A shrunk countdown (countdown_shrunk) is set at no characters and fits no
// further: it takes no slot's room, and no other countdown takes its slot's. Returns the slots
// it took the room of, bit i for slot i.
uint8_t countdown_fit(const CountdownRow *row, int16_t content_w, StatusSlotMeasure m[3],
                      CountdownSetName set_name, void *ctx);

// Slot `slot`'s countdown, at `most` characters of its name, shortened to the most characters
// below `most` at which its text is no wider than `room`; without its name where even one is too
// many. For a countdown standing in for a slot that On demand shortened (status_on_demand.c).
void countdown_fit_room(int slot, int most, int16_t room, StatusSlotMeasure m[3],
                        CountdownSetName set_name, void *ctx);

// Whether bar `bar` has an entry that hasn't ended at `now`, shown or still to come: its row
// ticks while it does (status_row.c status_row_ticks), so an entry shows from its first minute.
bool countdown_ahead(const uint8_t *blob, size_t len, uint8_t bar, uint32_t now);

// Entry `index` (0 for the first) of the `len` bytes at `blob`, into `out`; false past the last.
bool countdown_at(const uint8_t *blob, size_t len, int index, CountdownEntry *out);

// Whether `e` counts in seconds at `now`: its Show seconds, and the time left. With Always, a day
// or more away it counts in days, as without.
bool countdown_in_seconds(const CountdownEntry *e, uint32_t now);

// The seconds from `now` to the next change of the countdowns that the minute tick doesn't bring
// (ADR 0010, Show seconds), 1 to 59, or 0 for none before the next whole minute, the tick's own:
// the next second while a countdown the bars show counts in seconds (`seconds`), else the next
// second at which an entry starts, ends or starts to count in seconds, whichever bar it is for.
// windows/countdown_clock.c arms its timer by it.
uint8_t countdown_wake_in(const uint8_t *blob, size_t len, uint32_t now, bool seconds);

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
