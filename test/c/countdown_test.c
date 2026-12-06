// Countdown alerts (src/c/appendix/countdown.c): the entries the phone sends, the slots each takes
// in a bar and how it fits there, and the text it shows, its name shortened or left out and its
// last minute in seconds (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md).
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include "c/appendix/countdown.h"
#include "c/appendix/status_line.h"
#include "c/appendix/time_until.h"

static int s_failures = 0;

static void expect_str(const char *name, const char *got, const char *want) {
    if (strcmp(got, want) != 0) {
        printf("FAIL %s: got \"%s\" want \"%s\"\n", name, got, want);
        s_failures++;
    }
}

static void expect(const char *name, long got, long want) {
    if (got != want) {
        printf("FAIL %s: got %ld want %ld\n", name, got, want);
        s_failures++;
    }
}

// The slot codes of a list ticked in this order: 1 left, 2 middle, 3 right.
static uint8_t ticks(int a, int b, int c) {
    return (uint8_t)(a | (b << 2) | (c << 4));
}

// An entry as the phone packs one, at `p`; returns the byte after it.
static uint8_t *put_entry(uint8_t *p, uint8_t flags, uint8_t slots, uint8_t icon, uint32_t from,
                          uint32_t until, const char *text, size_t len) {
    p[0] = flags;
    p[1] = slots;
    p[2] = icon;
    for (int i = 0; i < 4; i++) {
        p[3 + i] = (uint8_t)(from >> (8 * i));
        p[7 + i] = (uint8_t)(until >> (8 * i));
    }
    p[11] = (uint8_t)len;
    memcpy(p + COUNTDOWN_HEAD_BYTES, text, len);
    return p + COUNTDOWN_HEAD_BYTES + len;
}

// A moment's mark (time_until.h) at `p`: its minute since the epoch in base 95.
static char *put_moment(char *p, int32_t minute) {
    *p++ = (char)TIME_UNTIL_MARK;
    for (int i = TIME_UNTIL_DIGITS - 1; i >= 0; i--) {
        p[i] = (char)(TIME_UNTIL_DIGIT0 + minute % TIME_UNTIL_BASE);
        minute /= TIME_UNTIL_BASE;
    }
    return p + TIME_UNTIL_DIGITS;
}

static char *put_text(char *p, const char *text) {
    size_t n = strlen(text);
    memcpy(p, text, n);
    return p + n;
}

// 2026-11-28 14:00:00 UTC, a whole minute.
#define NOW 1795874400u
#define TODAY 20785

static void wire(void) {
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES + 16];
    uint8_t *end = put_entry(blob, STATUS_LINE_TOP | COUNTDOWN_REPLACE | (1u << 4), ticks(1, 2, 0),
                             STATUS_ICON_PV_CALENDAR, NOW - 60, NOW + 600, "Bern", 4);
    CountdownEntry e;
    size_t off = 0;
    expect("an entry reads", countdown_next(blob, (size_t)(end - blob), &off, &e), 1);
    expect("its length", (long)off, COUNTDOWN_HEAD_BYTES + 4);
    expect("its bar", countdown_bar(&e), STATUS_LINE_TOP);
    expect("Replace slot text", (e.flags & COUNTDOWN_REPLACE) != 0, 1);
    expect("Show seconds", countdown_seconds(&e), COUNTDOWN_SECONDS_LAST_MINUTE);
    expect("its first slot", countdown_slot(e.slots, 0), 0);
    expect("its second", countdown_slot(e.slots, 1), 1);
    expect("no third", countdown_slot(e.slots, 2), -1);
    expect("from", (long)e.from, (long)(NOW - 60));
    expect("until", (long)e.until, (long)(NOW + 600));
    expect("the text", memcmp(e.text, "Bern", 4), 0);
    expect("no After a flick: not a big alert", countdown_flick(&e), COUNTDOWN_FLICK_NONE);
    expect("a window before: it names its event by until", (long)countdown_anchor(&e),
           (long)(NOW + 600));
    expect("at the end", countdown_next(blob, (size_t)(end - blob), &off, &e), 0);
    expect("well-formed", countdown_bytes_ok(blob, (size_t)(end - blob)), 1);
    expect("none is well-formed", countdown_bytes_ok(blob, 0), 1);
    expect("a head cut short", countdown_bytes_ok(blob, 11), 0);
    expect("a text cut short", countdown_bytes_ok(blob, (size_t)(end - blob) - 1), 0);
    expect("a byte after the last", countdown_bytes_ok(blob, (size_t)(end - blob) + 1), 0);

    // An event's window while it's on (bit 7), Keep and Icon: each reads, and names its event by
    // from, the start a window before it counts to.
    struct { uint8_t flags, flick; long anchor; } GOOD[] = {
        { COUNTDOWN_ON, COUNTDOWN_FLICK_KEEP, (long)(NOW - 60) },
        { 0, COUNTDOWN_FLICK_ICON, (long)(NOW + 600) },
        { COUNTDOWN_ON | COUNTDOWN_BOLD, COUNTDOWN_FLICK_ICON, (long)(NOW - 60) },
    };
    for (size_t i = 0; i < sizeof(GOOD) / sizeof(GOOD[0]); i++) {
        end = put_entry(blob, (uint8_t)(7u | GOOD[i].flags),
                        (uint8_t)(ticks(3, 1, 2) | (GOOD[i].flick << COUNTDOWN_FLICK_SHIFT)),
                        STATUS_ICON_MAX, NOW - 60, NOW + 600, "x", 1);
        off = 0;
        expect("a while-on or flick entry reads", countdown_next(blob, (size_t)(end - blob), &off, &e),
               1);
        expect("its After a flick", countdown_flick(&e), GOOD[i].flick);
        expect("its anchor", (long)countdown_anchor(&e), GOOD[i].anchor);
        expect("its bar's three bits, past bit 7", countdown_bar(&e), 7);
        expect("its three slots, past bits 6-7", countdown_slot(e.slots, 2), 1);
        expect("no fourth", countdown_slot(e.slots, 3), -1);
        expect("Bold still", (e.flags & COUNTDOWN_BOLD) != 0, (GOOD[i].flags & COUNTDOWN_BOLD) != 0);
    }

    // Each of these makes no entry.
    struct { const char *why; uint8_t flags, slots, icon; const char *text; size_t len; } BAD[] = {
        { "Show seconds past Always", 3u << 4, ticks(1, 0, 0), 0, "x", 1 },
        { "a slot after the list ends", 0, ticks(1, 0, 2), 0, "x", 1 },
        { "a slot twice", 0, ticks(2, 2, 0), 0, "x", 1 },
        { "an After a flick past Icon", 0, (uint8_t)(ticks(1, 2, 3) | 0xC0), 0, "x", 1 },
        { "one past Icon, on one slot", COUNTDOWN_ON, (uint8_t)(ticks(1, 0, 0) | 0xC0), 0, "x", 1 },
        { "an icon past the last", 0, ticks(1, 0, 0), STATUS_ICON_MAX + 1, "x", 1 },
        { "no UTF-8", 0, ticks(1, 0, 0), 0, "\xC3", 1 },
        { "a text past its cap", 0, ticks(1, 0, 0), 0, "0123456789abcdef0123456789abcdef!", 33 },
    };
    for (size_t i = 0; i < sizeof(BAD) / sizeof(BAD[0]); i++) {
        end = put_entry(blob, BAD[i].flags, BAD[i].slots, BAD[i].icon, NOW, NOW + 60, BAD[i].text,
                        BAD[i].len);
        expect(BAD[i].why, countdown_bytes_ok(blob, (size_t)(end - blob)), 0);
    }
    end = put_entry(blob, 0, ticks(1, 0, 0), 0, NOW, NOW + 60, "0123456789abcdef0123456789abcdef",
                    32);
    expect("a text at its cap", countdown_bytes_ok(blob, (size_t)(end - blob)), 1);
    expect("an entry with no slot ticked", countdown_bytes_ok(blob, (size_t)(put_entry(
        blob, 0, 0, 0, NOW, NOW + 60, "x", 1) - blob)), 1);
    // Past one persist slot, however well-formed.
    end = blob;
    while (end - blob <= COUNTDOWN_ENTRIES_MAX_BYTES - COUNTDOWN_HEAD_BYTES) {
        end = put_entry(end, 0, ticks(1, 0, 0), 0, NOW, NOW + 60, "", 0);
    }
    expect("21 empty entries fit", countdown_bytes_ok(blob, (size_t)(end - blob)), 1);
    end = put_entry(end, 0, ticks(1, 0, 0), 0, NOW, NOW + 60, "", 0);
    expect("past 256 bytes", countdown_bytes_ok(blob, (size_t)(end - blob)), 0);
}

static void placement(void) {
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES];
    uint8_t *p = blob;
    // In the Alerts tab's order: Timer (left, then middle), Calendar (left, then middle), a
    // train on the Watch bar's right that has not started, Pomodoro (left only), and a
    // countdown on the Forecast bar.
    p = put_entry(p, STATUS_LINE_TOP, ticks(1, 2, 0), 0, NOW - 60, NOW + 600, "", 0);
    p = put_entry(p, STATUS_LINE_TOP, ticks(1, 2, 0), 0, NOW, NOW + 600, "\x1F" "Dentist" "\x1F",
                  9);
    p = put_entry(p, STATUS_LINE_TOP, ticks(3, 0, 0), 0, NOW + 1, NOW + 600, "", 0);
    p = put_entry(p, STATUS_LINE_TOP, ticks(1, 0, 0), 0, NOW - 60, NOW + 600, "", 0);
    p = put_entry(p, STATUS_LINE_FORECAST, ticks(3, 1, 0), 0, NOW - 60, NOW + 1, "", 0);
    const size_t len = (size_t)(p - blob);
    CountdownRow row;
    countdown_place(blob, len, STATUS_LINE_TOP, NOW, 0, &row);
    expect("Timer takes the left", row.held[0], 1);
    expect("Calendar takes its next free slot, the middle", row.held[1], 2);
    expect("with the slots it is ticked for", row.slots[1], ticks(1, 2, 0));
    expect("and its name's characters", row.chars[1], 7);
    expect("a train before its window holds nothing", row.held[2], 0);
    expect("nor its slots", row.slots[2] + row.chars[2], 0);
    countdown_place(blob, len, STATUS_LINE_TOP, NOW + 1, 0, &row);
    expect("the train in its window", row.held[2], 3);
    countdown_place(blob, len, STATUS_LINE_FORECAST, NOW, 0, &row);
    expect("another bar's countdown, in its first slot", row.held[2], 5);
    expect("and nothing else there", row.held[0] + row.held[1], 0);
    countdown_place(blob, len, STATUS_LINE_FORECAST, NOW + 1, 0, &row);
    expect("gone at until", row.held[0] + row.held[1] + row.held[2], 0);
    countdown_place(blob, len, STATUS_LINE_TOP, NOW + 600, 0, &row);
    expect("all gone at until", row.held[0] + row.held[1] + row.held[2], 0);
    // Pomodoro waits while the left is taken, and shows once Timer has gone.
    p = blob;
    p = put_entry(p, STATUS_LINE_TOP, ticks(1, 0, 0), 0, NOW - 60, NOW + 60, "", 0);
    p = put_entry(p, STATUS_LINE_TOP, ticks(1, 0, 0), 0, NOW - 60, NOW + 600, "", 0);
    countdown_place(blob, (size_t)(p - blob), STATUS_LINE_TOP, NOW, 0, &row);
    expect("the second waits", row.held[0], 1);
    countdown_place(blob, (size_t)(p - blob), STATUS_LINE_TOP, NOW + 60, 0, &row);
    expect("and shows once the first has gone", row.held[0], 2);
    // A flick dismissed the first (`skip`, bit 0 for the first entry): the second, which waited,
    // shows in its place. Both dismissed, the slot shows its own text.
    countdown_place(blob, (size_t)(p - blob), STATUS_LINE_TOP, NOW, 1u, &row);
    expect("a dismissed entry is left out, and the waiting one shows", row.held[0], 2);
    countdown_place(blob, (size_t)(p - blob), STATUS_LINE_TOP, NOW, 3u, &row);
    expect("both dismissed: the slot is free", row.held[0], 0);
#if defined(WW_ALERT_FLICK)
    expect("none shrunk: status_row.c shrinks them", row.shrunk, 0);
#endif
    countdown_place(blob, (size_t)(p - blob), STATUS_LINE_TOP, NOW, 2u, &row);
    expect("the second dismissed: the first shows as before", row.held[0], 1);
    CountdownEntry e;
    expect("the second entry by its index", countdown_at(blob, (size_t)(p - blob), 1, &e), 1);
    expect("is the second", (long)e.until, (long)(NOW + 600));
    expect("no third", countdown_at(blob, (size_t)(p - blob), 2, &e), 0);
}

static void ahead(void) {
    uint8_t blob[64];
    uint8_t *p = put_entry(blob, STATUS_LINE_TOP, ticks(1, 0, 0), 0, NOW + 600, NOW + 1200, "", 0);
    const size_t len = (size_t)(p - blob);
    expect("an entry still to come", countdown_ahead(blob, len, STATUS_LINE_TOP, NOW), 1);
    expect("an entry that shows", countdown_ahead(blob, len, STATUS_LINE_TOP, NOW + 600), 1);
    expect("none at until", countdown_ahead(blob, len, STATUS_LINE_TOP, NOW + 1200), 0);
    expect("none on another bar", countdown_ahead(blob, len, STATUS_LINE_FORECAST, NOW), 0);
    expect("none without entries", countdown_ahead(blob, 0, STATUS_LINE_TOP, NOW), 0);
}

// The fit's measures, faked (status_row.c cd_set_name measures with the SDK): a name character is
// 6 px, its "…" 4 px, the rest of the text (its count) `rest` px, and the name and the rest 3 px
// apart. A countdown stands in for its slot, its text the slot's text; one `beside` the slot's own
// text sits at the end of the slot's suffix lane.
typedef struct {
    const CountdownRow *row;
    int16_t rest[3];
    bool beside[3];
    int name[3];   // what each slot's countdown was set to last
} FakeFit;

static int16_t fake_w(const FakeFit *f, int slot, int name) {
    if (name == 0) { return f->rest[slot]; }
    return (int16_t)(f->rest[slot] + 3 + 6 * name + (name < f->row->chars[slot] ? 4 : 0));
}

static void fake_set_name(void *ctx, int slot, int name, StatusSlotMeasure *m) {
    FakeFit *f = ctx;
    f->name[slot] = name;
    if (f->beside[slot]) {
        m->suffix_w = fake_w(f, slot, name);
    } else {
        m->text_w = fake_w(f, slot, name);
        m->present = true;
    }
}

// A slot of text only, `w` px.
static StatusSlotMeasure plain(int16_t w) {
    return (StatusSlotMeasure) { true, 0, w, 0 };
}

// A row 180 px wide, the slots 6 px apart (status_row_layout.h): a countdown's whole name, 6 px a
// character, takes the room it needs where its slot has less.
#define ROW_W 180

static void fit(void) {
    int16_t w[3];
    // No countdown: nothing is measured again.
    CountdownRow row = { .held = { 0 }, .slots = { 0 }, .chars = { 0 } };
    FakeFit f = { .row = &row, .name = { -9, -9, -9 } };
    StatusSlotMeasure m[3] = { plain(20), plain(40), plain(30) };
    expect("no countdown takes no room", countdown_fit(&row, ROW_W, m, fake_set_name, &f), 0);
    expect("and sets no name", f.name[0] + f.name[1] + f.name[2], -27);

    // A middle countdown ticked for the middle, then the left: "Dentist appointment 25'" is 135
    // px, and the middle has 118 beside the left's 20 and the right's 30. It takes the left's
    // room and shows its name whole.
    row = (CountdownRow) { .held = { 0, 1, 0 }, .slots = { 0, ticks(2, 1, 0), 0 },
                           .chars = { 0, 19, 0 } };
    f = (FakeFit) { .row = &row, .rest = { 0, 18, 0 } };
    m[0] = plain(20); m[1] = plain(0); m[2] = plain(30);
    expect("it takes the left's room", countdown_fit(&row, ROW_W, m, fake_set_name, &f), 1);
    expect("its name whole", f.name[1], 19);
    expect("the left shows nothing", m[0].present, 0);
    status_row_widths(ROW_W, m, w);
    expect("the middle gets its width", w[1], 135);
    expect("the right keeps its own", w[2], 30);

    // Ticked for the middle only, it shortens its name instead: 15 characters and "…" (115 px).
    row.slots[1] = ticks(2, 0, 0);
    m[0] = plain(20); m[1] = plain(0); m[2] = plain(30);
    expect("only its own slot: it takes none", countdown_fit(&row, ROW_W, m, fake_set_name, &f), 0);
    expect("its name shortened", f.name[1], 15);
    expect("its text", m[1].text_w, 115);
    status_row_widths(ROW_W, m, w);
    expect("the left keeps its own", w[0], 20);
    expect("the right too", w[2], 30);

    // Its name so long that the whole bar is too short (189 px): it takes both edges' room and
    // shortens its name to the bar's width, 25 characters (175 px).
    row = (CountdownRow) { .held = { 0, 1, 0 }, .slots = { 0, ticks(2, 1, 3), 0 },
                           .chars = { 0, 28, 0 } };
    m[0] = plain(20); m[1] = plain(0); m[2] = plain(30);
    expect("it takes both edges' room", countdown_fit(&row, ROW_W, m, fake_set_name, &f), 5);
    expect("its name to the bar's width", f.name[1], 25);
    // With a name of 25 (171 px) it fits whole once the edges give it their room.
    row.chars[1] = 25;
    m[0] = plain(20); m[1] = plain(0); m[2] = plain(30);
    expect("both edges again", countdown_fit(&row, ROW_W, m, fake_set_name, &f), 5);
    expect("its name whole in the whole bar", f.name[1], 25);
    // Where the left's room is enough, the right keeps its text.
    row.chars[1] = 20;
    m[0] = plain(20); m[1] = plain(0); m[2] = plain(30);
    expect("the left's room is enough", countdown_fit(&row, ROW_W, m, fake_set_name, &f), 1);
    expect("whole again", f.name[1], 20);
    expect("the right keeps its text", m[2].present, 1);

    // Timer on the left and Calendar in the middle, each ticked for both: Calendar can't take the
    // left, which Timer holds, so it shortens its name to the 81 px beside Timer's whole text.
    row = (CountdownRow) { .held = { 1, 2, 0 }, .slots = { ticks(1, 2, 0), ticks(1, 2, 0), 0 },
                           .chars = { 5, 19, 0 } };
    f = (FakeFit) { .row = &row, .rest = { 24, 18, 0 } };
    m[0] = plain(0); m[1] = plain(0); m[2] = plain(30);
    expect("no room taken from a countdown", countdown_fit(&row, ROW_W, m, fake_set_name, &f), 0);
    expect("Timer whole", f.name[0], 5);
    expect("Calendar beside it", f.name[1], 9);
    status_row_widths(ROW_W, m, w);
    expect("Timer's width", w[0], 57);
    expect("Calendar's", w[1], 79);

    // An edge countdown gives way to the middle's text: the left's whole name (135 px) would
    // leave the middle's 40 px 3, so the name shortens to 12 characters (97 px), which leave 41.
    row = (CountdownRow) { .held = { 1, 0, 0 }, .slots = { ticks(1, 0, 0), 0, 0 },
                           .chars = { 19, 0, 0 } };
    f = (FakeFit) { .row = &row, .rest = { 18, 0, 0 } };
    m[0] = plain(0); m[1] = plain(40); m[2] = plain(30);
    countdown_fit(&row, ROW_W, m, fake_set_name, &f);
    expect("an edge's name gives way to the middle", f.name[0], 12);
    status_row_widths(ROW_W, m, w);
    expect("the middle whole", w[1], 40);

    // The first entry first: the middle's (the first) shortens to 15 characters beside the left's
    // count, and the left's (the second) then has no room for even a letter of its name.
    row = (CountdownRow) { .held = { 2, 1, 0 }, .slots = { ticks(1, 0, 0), ticks(2, 0, 0), 0 },
                           .chars = { 10, 19, 0 } };
    f = (FakeFit) { .row = &row, .rest = { 18, 18, 0 } };
    m[0] = plain(0); m[1] = plain(0); m[2] = plain(30);
    countdown_fit(&row, ROW_W, m, fake_set_name, &f);
    expect("the first entry's name", f.name[1], 15);
    expect("the second's left out", f.name[0], 0);
    expect("the second's count", m[0].text_w, 18);

    // Beside the slot's own text (its "12°", 20 px), at the end of its suffix lane: in a 150 px
    // row, Timer's whole "Pasta 9'30" would cut the middle's 40 px to 28, so its name shortens
    // to 2 characters (43 px), and the slot's own text stays whole.
    row = (CountdownRow) { .held = { 1, 0, 0 }, .slots = { ticks(1, 0, 0), 0, 0 },
                           .chars = { 5, 0, 0 } };
    f = (FakeFit) { .row = &row, .rest = { 24, 0, 0 }, .beside = { true, false, false } };
    m[0] = plain(20); m[1] = plain(40); m[2] = plain(30);
    expect("beside: no room taken", countdown_fit(&row, 150, m, fake_set_name, &f), 0);
    expect("beside: the name shortened", f.name[0], 2);
    expect("beside: the countdown's lane", m[0].suffix_w, 43);
    expect("beside: the slot's own text", m[0].text_w, 20);
    status_row_widths(150, m, w);
    expect("beside: the middle whole", w[1], 40);

#if defined(WW_ALERT_FLICK)
    // emery: a countdown a flick shrank to its icon (row.shrunk) is set at no characters and fits
    // no further. "Dentist appointment 25'" on the left, ticked for the middle too, would take the
    // middle's room in full; shrunk, it takes none, and the middle keeps its text.
    row = (CountdownRow) { .held = { 1, 0, 0 }, .slots = { ticks(1, 2, 0), 0, 0 },
                           .chars = { 19, 0, 0 }, .shrunk = 1 };
    f = (FakeFit) { .row = &row, .rest = { 18, 0, 0 }, .name = { -9, -9, -9 } };
    m[0] = plain(0); m[1] = plain(40); m[2] = plain(30);
    const CountdownRow full = { .held = { 1, 0, 0 }, .slots = { ticks(1, 2, 0), 0, 0 },
                                .chars = { 19, 0, 0 } };
    expect("in full it takes the middle's room", countdown_fit(&full, ROW_W, m, fake_set_name, &f),
           2);
    m[0] = plain(0); m[1] = plain(40); m[2] = plain(30);
    expect("shrunk: no room taken", countdown_fit(&row, ROW_W, m, fake_set_name, &f), 0);
    expect("shrunk: set at no characters", f.name[0], 0);
    expect("shrunk: the middle keeps its text", m[1].present && m[1].text_w == 40, 1);
    // Calendar in the middle, ticked for the left too, beside a shrunk Timer on the left: the
    // shrunk one keeps its slot, so Calendar shortens its name beside it instead.
    row = (CountdownRow) { .held = { 1, 2, 0 }, .slots = { ticks(1, 0, 0), ticks(2, 1, 0), 0 },
                           .chars = { 5, 19, 0 }, .shrunk = 1 };
    f = (FakeFit) { .row = &row, .rest = { 24, 18, 0 }, .name = { -9, -9, -9 } };
    m[0] = plain(0); m[1] = plain(0); m[2] = plain(30);
    expect("beside a shrunk one: no room taken", countdown_fit(&row, ROW_W, m, fake_set_name, &f),
           0);
    expect("the shrunk one keeps its slot", m[0].present, 1);
    expect("and its measure", m[0].text_w, 24);
    expect("Calendar shortened beside it", f.name[1] > 0 && f.name[1] < 19, 1);
#endif
}

// On demand shortened a stand-in's text: its name shortens to the width it got.
static void fit_room(void) {
    CountdownRow row = { .held = { 0, 1, 0 }, .slots = { 0, ticks(2, 0, 0), 0 },
                         .chars = { 0, 19, 0 } };
    FakeFit f = { .row = &row, .rest = { 0, 18, 0 } };
    StatusSlotMeasure m[3] = { plain(20), plain(135), plain(30) };
    countdown_fit_room(1, 19, 60, m, fake_set_name, &f);
    expect("the name to the room", f.name[1], 5);
    expect("its width", m[1].text_w, 55);
    countdown_fit_room(1, 19, 20, m, fake_set_name, &f);
    expect("no room for a letter: the name left out", f.name[1], 0);
    countdown_fit_room(1, 6, 200, m, fake_set_name, &f);
    expect("always shorter than it was", f.name[1], 5);
}

static void seconds(void) {
    static const struct { uint32_t secs; const char *text; } TEXTS[] = {
        { 42, "42s" }, { 1, "1s" }, { 59, "59s" }, { 60, "1'00s" }, { 5 * 60 + 7, "5'07s" },
        { 24 * 60 + 30, "24'30s" }, { 3600 + 40 * 60 + 12, "1h40'12s" }, { 86399, "23h59'59s" },
    };
    char out[COUNTDOWN_SECONDS_TEXT_MAX + 1];
    for (size_t i = 0; i < sizeof(TEXTS) / sizeof(TEXTS[0]); i++) {
        countdown_seconds_text(out, TEXTS[i].secs);
        expect_str(TEXTS[i].text, out, TEXTS[i].text);
    }
    CountdownEntry e = { .flags = COUNTDOWN_SECONDS_LAST_MINUTE << 4, .from = NOW - 600,
                         .until = NOW + 60 };
    expect("Last minute, 60 s left", countdown_in_seconds(&e, NOW), 0);
    expect("Last minute, 59 s left", countdown_in_seconds(&e, NOW + 1), 1);
    expect("Last minute, at until", countdown_in_seconds(&e, NOW + 60), 0);
    e.flags = COUNTDOWN_SECONDS_ALWAYS << 4;
    e.until = NOW + 86400;
    expect("Always, a day left", countdown_in_seconds(&e, NOW), 0);
    expect("Always, under a day", countdown_in_seconds(&e, NOW + 1), 1);
    e.flags = COUNTDOWN_SECONDS_NEVER << 4;
    e.until = NOW + 30;
    expect("Never", countdown_in_seconds(&e, NOW), 0);
}

// When the watch wakes between the minute ticks: NOW is a whole minute, the next tick 60 s on.
static void wakes(void) {
    uint8_t blob[COUNTDOWN_ENTRIES_MAX_BYTES] = { 0 };
    expect("no countdowns, no wake", countdown_wake_in(blob, 0, NOW + 20, false), 0);
    expect("in seconds: the next second", countdown_wake_in(blob, 0, NOW + 20, true), 1);
    expect("but not at the minute tick", countdown_wake_in(blob, 0, NOW + 59, true), 0);
    struct { const char *why; uint8_t secs; uint32_t from, until, now; long in; } CASES[] = {
        { "it starts mid-minute", 0, NOW + 30, NOW + 600, NOW, 30 },
        { "it starts on the tick", 0, NOW + 60, NOW + 600, NOW, 0 },
        { "it ends mid-minute", 0, NOW - 60, NOW + 45, NOW + 10, 35 },
        { "it ends on the tick", 0, NOW - 60, NOW + 120, NOW + 10, 0 },
        { "Last minute: its 59 s left", 1, NOW - 60, NOW + 600 + 30, NOW + 9 * 60, 31 },
        { "Last minute: not this minute", 1, NOW - 60, NOW + 600 + 30, NOW, 0 },
        { "Always: its last day", 2, NOW - 60, NOW + 86400 + 30, NOW, 31 },
        { "Always: from its start, a day or less away", 2, NOW + 10, NOW + 40, NOW, 10 },
        { "Last minute: not before its start", 1, NOW + 40, NOW + 80, NOW, 40 },
        { "Never: only its edges", 0, NOW - 60, NOW + 600 + 30, NOW + 9 * 60, 0 },
        { "a window that never shows", 1, NOW + 40, NOW + 40, NOW, 0 },
        { "one that ended", 1, NOW - 60, NOW + 5, NOW + 5, 0 },
    };
    for (size_t i = 0; i < sizeof(CASES) / sizeof(CASES[0]); i++) {
        uint8_t *end = put_entry(blob, (uint8_t)(STATUS_LINE_TOP | (CASES[i].secs << 4)),
                                 ticks(1, 0, 0), 0, CASES[i].from, CASES[i].until, "", 0);
        expect(CASES[i].why, countdown_wake_in(blob, (size_t)(end - blob), CASES[i].now, false),
               CASES[i].in);
    }
    // The earliest of the entries', on any bar.
    uint8_t *p = put_entry(blob, STATUS_LINE_TOP, ticks(1, 0, 0), 0, NOW + 40, NOW + 600, "", 0);
    p = put_entry(p, STATUS_LINE_FORECAST, ticks(3, 0, 0), 0, NOW - 60, NOW + 25, "", 0);
    expect("the earliest edge", countdown_wake_in(blob, (size_t)(p - blob), NOW, false), 25);
    expect("the next second before it", countdown_wake_in(blob, (size_t)(p - blob), NOW, true), 1);
}

// A countdown with `text`'s bytes (len), showing until `until` with Show seconds `secs`.
static CountdownEntry entry(const char *text, size_t len, uint32_t until, uint8_t secs) {
    return (CountdownEntry) { .flags = (uint8_t)(secs << 4), .from = NOW - 3600, .until = until,
                              .len = (uint8_t)len, .text = text };
}

static void texts(void) {
    char raw[64];
    char out[COUNTDOWN_SHOWN_MAX + 1];
    const int32_t in_25 = (int32_t)(NOW / 60) + 25;
    // The name first, as Calendar's "Name and time left" packs it.
    char *p = put_text(raw, "\x1F" "Dentist appointment" "\x1F" " ");
    p = put_moment(p, in_25);
    CountdownEntry e = entry(raw, (size_t)(p - raw), (uint32_t)in_25 * 60, 1);
    expect("the name's characters", countdown_name_chars(&e), 19);
    countdown_text(out, sizeof(out), &e, NOW, TODAY, COUNTDOWN_NAME_WHOLE);
    expect_str("the name whole", out, "Dentist appointment 25'");
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 12);
    expect_str("the name shortened", out, "Dentist appo\xE2\x80\xA6 25'");
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 8);
    expect_str("a cut that ends on a space drops it", out, "Dentist\xE2\x80\xA6 25'");
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 19);
    expect_str("as many as it has: whole, without the …", out, "Dentist appointment 25'");
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 0);
    expect_str("the name left out, with the space after it", out, "25'");
    countdown_text(out, 8, &e, NOW, TODAY, 0);
    expect_str("within its cap", out, "25'");
    countdown_text(out, 8, &e, NOW, TODAY, COUNTDOWN_NAME_WHOLE);
    expect_str("stops before what does not fit", out, "Dentist");
    // Only the name's own spaces go at a cut: the text's space before the name stays.
    p = put_text(raw, "Go " "\x1F" " Big day" "\x1F");
    CountdownEntry g = entry(raw, (size_t)(p - raw), (uint32_t)in_25 * 60, 1);
    countdown_text(out, sizeof(out), &g, NOW, TODAY, 1);
    expect_str("the space before the name stays", out, "Go \xE2\x80\xA6");
    // The last minute in seconds: the mark of until's minute.
    const uint32_t until = NOW + 600 + 30;   // 14:10:30
    p = put_text(raw, "\x1F" "Tea" "\x1F" " ");
    p = put_moment(p, (int32_t)(until / 60));
    p = put_text(p, " ");
    p = put_moment(p, in_25);
    e = entry(raw, (size_t)(p - raw), until, COUNTDOWN_SECONDS_LAST_MINUTE);
    countdown_text(out, sizeof(out), &e, until - 42, TODAY, COUNTDOWN_NAME_WHOLE);
    expect_str("its own mark in seconds, another in minutes", out, "Tea 42s 16'");
    countdown_text(out, sizeof(out), &e, until - 61, TODAY, COUNTDOWN_NAME_WHOLE);
    expect_str("in minutes before its last minute", out, "Tea 1' 16'");
    e.flags = COUNTDOWN_SECONDS_NEVER << 4;
    countdown_text(out, sizeof(out), &e, until - 20, TODAY, COUNTDOWN_NAME_WHOLE);
    expect_str("Never: now in its own minute", out, "Tea now 15'");
    e.flags = COUNTDOWN_SECONDS_ALWAYS << 4;
    countdown_text(out, sizeof(out), &e, until - (24 * 60 + 30), TODAY, 0);
    expect_str("Always: minutes and seconds", out, "24'30s 39'");
    // The name last, and in the middle.
    p = put_moment(raw, in_25);
    p = put_text(p, " " "\x1F" "Z\xC3\xBCrich" "\x1F");
    e = entry(raw, (size_t)(p - raw), (uint32_t)in_25 * 60, 0);
    expect("UTF-8 characters, not bytes", countdown_name_chars(&e), 6);
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 0);
    expect_str("a name left out at the end takes the space before it", out, "25'");
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 2);
    expect_str("a name shortened by characters", out, "25' Z\xC3\xBC\xE2\x80\xA6");
    p = put_text(raw, "LX318 " "\x1F" "Zurich" "\x1F" " ");
    p = put_moment(p, in_25);
    e = entry(raw, (size_t)(p - raw), (uint32_t)in_25 * 60, 0);
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 0);
    expect_str("a name left out in the middle", out, "LX318 25'");
    // A text with no name.
    p = put_moment(raw, in_25);
    e = entry(raw, (size_t)(p - raw), (uint32_t)in_25 * 60, 0);
    expect("no name", countdown_name_chars(&e), 0);
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 0);
    expect_str("its text as it is", out, "25'");
}

int main(void) {
    wire();
    placement();
    ahead();
    fit();
    fit_room();
    seconds();
    wakes();
    texts();
    if (s_failures) {
        printf("countdown_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("countdown_test: ok\n");
    return 0;
}
