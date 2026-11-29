#pragma once

// Time until: the countdown a Plugin value slot (SLOT_PLUGIN_TEXT, status_line.h) shows for a
// time or a day, which the watch writes each minute from the moment the phone sends as a mark in
// the slot's text (docs/adr/0009-time-until-counts-on-the-watch.md).
//
// LOCKSTEP: src/pkjs/status-bars/domain/value-format.js untilText and dayUntilText write the same
// texts for the settings page and the phone's own sums; test/c/time_until_test.c's tables hold
// this header to them, and test/status-bars/domain/value-format.test.js the phone's twin.
//
// Pure integer code with no <pebble.h>, so scripts/test-c.sh host-compiles it, as
// status_row_direction.h. Its one caller is status_row.c, which aplite replaces with its lean twin:
// aplite never sees a mark, and a header of static inlines nothing there includes costs it nothing.
// snprintf, strcpy, strlen and memcpy are the firmware's own (libpebble), so they cost the image
// a call each.

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

// The marks, each a byte and TIME_UNTIL_DIGITS digits:
//  - a moment: its minute since the epoch (UTC). Its text counts to it: "2d", "1h20'", "25'",
//    "now" in its own minute, then "done".
#define TIME_UNTIL_MARK 0x1D
//  - a start, and after its digits 2 more: how many minutes it stays now (an event while it is
//    on). "now" from the start for that many minutes, then "done".
#define TIME_UNTIL_SPAN_MARK 0x1C
//  - a day: its days since the epoch on the phone's calendar. Its text: "today", "tomorrow",
//    "3d", then "done".
#define TIME_UNTIL_DAY_MARK 0x1B
// The digits, most significant first: base 95, each a printable ASCII byte from ' ' (0) to '~'
// (94). Every byte of a mark is below 0x80, so the line stays well-formed UTF-8 (status_line.c),
// and 4 digits reach November 2124.
#define TIME_UNTIL_DIGITS 4
#define TIME_UNTIL_DIGIT0 0x20
#define TIME_UNTIL_BASE 95
// The widest text a mark writes: "tomorrow". The phone keeps a mark's widest text's room in the
// slot ("23h59'" for a moment), so the written text fits the slot's cap.
#define TIME_UNTIL_TEXT_MAX 8

#define TIME_UNTIL_MINUTES_PER_DAY 1440

// The number in `n` digits at `p` (TIME_UNTIL_DIGIT0, TIME_UNTIL_BASE), or -1 where a byte is no
// digit.
static inline int32_t time_until_digits(const char *p, int n) {
    int32_t v = 0;
    for (int i = 0; i < n; i++) {
        const uint8_t d = (uint8_t)((uint8_t)p[i] - TIME_UNTIL_DIGIT0);
        if (d >= TIME_UNTIL_BASE) { return -1; }
        v = v * TIME_UNTIL_BASE + d;
    }
    return v;
}

// Time until a moment `minutes_left` minutes away (its minute less now's minute), into `out`
// (TIME_UNTIL_TEXT_MAX + 1 bytes, with its NUL): whole days from a day ("2d"), hours and minutes
// from an hour ("1h20'", "23h59'"), minutes ("25'"); "now" while it is now, its own minute and the
// `now_for` - 1 after it (1 or more); then "done". One snprintf for every form, a word too: it
// bounds the text and ignores the numbers a form does not print.
static inline void time_until_text(char *out, int32_t minutes_left, int32_t now_for) {
    const int m = (int)minutes_left;
    const char *format = "%d'";
    int count = m;
    if (m <= 0) {
        format = m > -now_for ? "now" : "done";
    } else if (m >= TIME_UNTIL_MINUTES_PER_DAY) {
        format = "%dd";
        count = m / TIME_UNTIL_MINUTES_PER_DAY;
    } else if (m >= 60) {
        format = "%dh%02d'";
        count = m / 60;
    }
    snprintf(out, TIME_UNTIL_TEXT_MAX + 1, format, count, m % 60);
}

// Time until a day `days_left` days away by the calendar, into `out` (TIME_UNTIL_TEXT_MAX + 1
// bytes): "today", "tomorrow", "3d", "done" once it is gone.
static inline void time_until_day_text(char *out, int32_t days_left) {
    const int d = (int)days_left;
    const char *format = d < 0 ? "done" : d == 0 ? "today" : d == 1 ? "tomorrow" : "%dd";
    snprintf(out, TIME_UNTIL_TEXT_MAX + 1, format, d);
}

// The days since the epoch of a date on the calendar, from struct tm's `year` (1970 or later) and
// `yday` (0 for 1 January): today's on the watch's clock, which a day mark counts from.
static inline int32_t time_until_day_of(int year, int yday) {
    const int32_t y = year - 1;
    // The leap days before `year`, less the 477 before 1970.
    return (int32_t)(year - 1970) * 365 + (y / 4 - y / 100 + y / 400 - 477) + yday;
}

// The bytes a mark that starts with `b` takes, the mark with its digits; 0 for any other byte.
static inline size_t time_until_mark_len(uint8_t b) {
    if (b == TIME_UNTIL_SPAN_MARK) { return 1 + TIME_UNTIL_DIGITS + 2; }
    return b == TIME_UNTIL_MARK || b == TIME_UNTIL_DAY_MARK ? 1 + TIME_UNTIL_DIGITS : 0;
}

// Whether a slot's `len` bytes at `value` hold a mark: while they do, the row is refreshed on the
// minute tick, so its countdown moves.
static inline bool time_until_has_mark(const char *value, size_t len) {
    for (size_t i = 0; i < len; i++) {
        if (time_until_mark_len((uint8_t)value[i])) { return true; }
    }
    return false;
}

// A mark's text, into `out` (TIME_UNTIL_TEXT_MAX + 1 bytes): its `len` bytes at `mark`
// (time_until_mark_len) counted at `now_min`, now's minute since the epoch, and `today`, today's
// day (time_until_day_of); "--" for one whose digits are no number.
static inline void time_until_mark_text(char *out, const char *mark, size_t len, int32_t now_min,
                                        int32_t today) {
    const int32_t at = time_until_digits(mark + 1, TIME_UNTIL_DIGITS);
    const int32_t lasts = len > 1 + TIME_UNTIL_DIGITS
        ? time_until_digits(mark + 1 + TIME_UNTIL_DIGITS, 2) : 1;
    if (at < 0 || lasts < 0) {
        strcpy(out, "--");
    } else if ((uint8_t)mark[0] == TIME_UNTIL_DAY_MARK) {
        time_until_day_text(out, at - today);
    } else {
        time_until_text(out, at - now_min, lasts > 0 ? lasts : 1);
    }
}

// The bytes of the UTF-8 character that starts with `b` (1 for any byte that starts none).
static inline size_t time_until_char_len(uint8_t b) {
    return b >= 0xF0 ? 4 : b >= 0xE0 ? 3 : b >= 0xC0 ? 2 : 1;
}

// A slot's `len` bytes at `value` as the slot shows them, into `buf` (`cap` bytes, with its NUL):
// each mark written as its text (time_until_mark_text) at `now_min` and `today`. A mark cut short
// ends the text, and the text stops before the first character or mark text that does not fit
// whole; the phone sends neither (it keeps a mark's widest text's room).
static inline void time_until_expand(char *buf, size_t cap, const char *value, size_t len,
                                     int32_t now_min, int32_t today) {
    if (cap == 0) { return; }
    char text[TIME_UNTIL_TEXT_MAX + 1];
    size_t o = 0;
    size_t i = 0;
    while (i < len) {
        const size_t mark = time_until_mark_len((uint8_t)value[i]);
        const char *from = value + i;
        size_t n = mark ? mark : time_until_char_len((uint8_t)value[i]);
        if (i + n > len) { break; }
        i += n;
        if (mark) {
            time_until_mark_text(text, from, mark, now_min, today);
            from = text;
            n = strlen(text);
        }
        if (o + n > cap - 1) { break; }
        memcpy(buf + o, from, n);
        o += n;
    }
    buf[o] = '\0';
}
