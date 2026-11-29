// Countdown alerts (src/c/appendix/countdown.c): the entries the phone sends, the slots each takes
// in a bar, and the text it shows, its name shortened or left out and its last minute in seconds
// (docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md).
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
    expect("its first slot", countdown_slot(&e, 0), 0);
    expect("its second", countdown_slot(&e, 1), 1);
    expect("no third", countdown_slot(&e, 2), -1);
    expect("from", (long)e.from, (long)(NOW - 60));
    expect("until", (long)e.until, (long)(NOW + 600));
    expect("the text", memcmp(e.text, "Bern", 4), 0);
    expect("at the end", countdown_next(blob, (size_t)(end - blob), &off, &e), 0);
    expect("well-formed", countdown_bytes_ok(blob, (size_t)(end - blob)), 1);
    expect("none is well-formed", countdown_bytes_ok(blob, 0), 1);
    expect("a head cut short", countdown_bytes_ok(blob, 11), 0);
    expect("a text cut short", countdown_bytes_ok(blob, (size_t)(end - blob) - 1), 0);
    expect("a byte after the last", countdown_bytes_ok(blob, (size_t)(end - blob) + 1), 0);

    // Each of these makes no entry.
    struct { const char *why; uint8_t flags, slots, icon; const char *text; size_t len; } BAD[] = {
        { "bit 7", 0x80, ticks(1, 0, 0), 0, "x", 1 },
        { "Show seconds past Always", 3u << 4, ticks(1, 0, 0), 0, "x", 1 },
        { "a slot after the list ends", 0, ticks(1, 0, 2), 0, "x", 1 },
        { "a slot twice", 0, ticks(2, 2, 0), 0, "x", 1 },
        { "a fourth slot", 0, (uint8_t)(ticks(1, 2, 3) | 0xC0), 0, "x", 1 },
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
    p = put_entry(p, STATUS_LINE_TOP, ticks(1, 2, 0), 0, NOW, NOW + 600, "", 0);
    p = put_entry(p, STATUS_LINE_TOP, ticks(3, 0, 0), 0, NOW + 1, NOW + 600, "", 0);
    p = put_entry(p, STATUS_LINE_TOP, ticks(1, 0, 0), 0, NOW - 60, NOW + 600, "", 0);
    p = put_entry(p, STATUS_LINE_FORECAST, ticks(3, 1, 0), 0, NOW - 60, NOW + 1, "", 0);
    const size_t len = (size_t)(p - blob);
    uint8_t held[3];
    countdown_place(blob, len, STATUS_LINE_TOP, NOW, held);
    expect("Timer takes the left", held[0], 1);
    expect("Calendar takes its next free slot, the middle", held[1], 2);
    expect("a train before its window holds nothing", held[2], 0);
    countdown_place(blob, len, STATUS_LINE_TOP, NOW + 1, held);
    expect("the train in its window", held[2], 3);
    countdown_place(blob, len, STATUS_LINE_FORECAST, NOW, held);
    expect("another bar's countdown, in its first slot", held[2], 5);
    expect("and nothing else there", held[0] + held[1], 0);
    countdown_place(blob, len, STATUS_LINE_FORECAST, NOW + 1, held);
    expect("gone at until", held[0] + held[1] + held[2], 0);
    countdown_place(blob, len, STATUS_LINE_TOP, NOW + 600, held);
    expect("all gone at until", held[0] + held[1] + held[2], 0);
    // Pomodoro waits while the left is taken, and shows once Timer has gone.
    p = blob;
    p = put_entry(p, STATUS_LINE_TOP, ticks(1, 0, 0), 0, NOW - 60, NOW + 60, "", 0);
    p = put_entry(p, STATUS_LINE_TOP, ticks(1, 0, 0), 0, NOW - 60, NOW + 600, "", 0);
    countdown_place(blob, (size_t)(p - blob), STATUS_LINE_TOP, NOW, held);
    expect("the second waits", held[0], 1);
    countdown_place(blob, (size_t)(p - blob), STATUS_LINE_TOP, NOW + 60, held);
    expect("and shows once the first has gone", held[0], 2);
    CountdownEntry e;
    expect("the second entry by its index", countdown_at(blob, (size_t)(p - blob), 1, &e), 1);
    expect("is the second", (long)e.until, (long)(NOW + 600));
    expect("no third", countdown_at(blob, (size_t)(p - blob), 2, &e), 0);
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
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 19);
    expect_str("as many as it has: whole, without the …", out, "Dentist appointment 25'");
    countdown_text(out, sizeof(out), &e, NOW, TODAY, 0);
    expect_str("the name left out, with the space after it", out, "25'");
    countdown_text(out, 8, &e, NOW, TODAY, 0);
    expect_str("within its cap", out, "25'");
    countdown_text(out, 8, &e, NOW, TODAY, COUNTDOWN_NAME_WHOLE);
    expect_str("stops before what does not fit", out, "Dentist");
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
    seconds();
    texts();
    if (s_failures) {
        printf("countdown_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("countdown_test: ok\n");
    return 0;
}
