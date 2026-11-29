// Time until (src/c/appendix/time_until.h): the texts a countdown writes, the marks a Plugin value
// slot's text carries, and the day a day mark counts from. test/status-bars/domain/value-format.test.js
// reads the MINUTES and DAYS tables below and holds the settings page's twin to them, so the page
// writes what the watch does: keep their rows `{ count, "text" }`.
#include <stdio.h>
#include <string.h>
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

// `v` in `n` base-95 digits at `p`, as the phone packs a mark's.
static char *put_digits(char *p, int32_t v, int n) {
    for (int i = n - 1; i >= 0; i--) {
        p[i] = (char)(TIME_UNTIL_DIGIT0 + v % TIME_UNTIL_BASE);
        v /= TIME_UNTIL_BASE;
    }
    return p + n;
}

static char *put_text(char *p, const char *text) {
    size_t n = strlen(text);
    memcpy(p, text, n);
    return p + n;
}

static char *put_moment(char *p, int32_t minute) {
    *p++ = (char)TIME_UNTIL_MARK;
    return put_digits(p, minute, TIME_UNTIL_DIGITS);
}

static char *put_span(char *p, int32_t start, int32_t lasts) {
    *p++ = (char)TIME_UNTIL_SPAN_MARK;
    return put_digits(put_digits(p, start, TIME_UNTIL_DIGITS), lasts, 2);
}

static char *put_day(char *p, int32_t day) {
    *p++ = (char)TIME_UNTIL_DAY_MARK;
    return put_digits(p, day, TIME_UNTIL_DIGITS);
}

// The texts of the minutes left to a moment, and of the days left to a day.
static void texts(void) {
    static const struct { int32_t minutes; const char *text; } MINUTES[] = {
        { 3 * 1440 + 5, "3d" }, { 2 * 1440 + 59, "2d" }, { 1440, "1d" }, { 1439, "23h59'" },
        { 80, "1h20'" }, { 65, "1h05'" }, { 60, "1h00'" }, { 59, "59'" }, { 25, "25'" },
        { 1, "1'" }, { 0, "now" }, { -1, "done" }, { -500, "done" },
    };
    char out[TIME_UNTIL_TEXT_MAX + 1];
    for (size_t i = 0; i < sizeof(MINUTES) / sizeof(MINUTES[0]); i++) {
        char name[32];
        snprintf(name, sizeof(name), "until.%ld", (long)MINUTES[i].minutes);
        time_until_text(out, MINUTES[i].minutes, 1);
        expect_str(name, out, MINUTES[i].text);
    }
    time_until_text(out, -30, 60);
    expect_str("until.within_now", out, "now");
    time_until_text(out, -60, 60);
    expect_str("until.after_now", out, "done");
    static const struct { int32_t days; const char *text; } DAYS[] = {
        { 0, "today" }, { 1, "tomorrow" }, { 2, "2d" }, { 30, "30d" }, { -1, "done" },
    };
    for (size_t i = 0; i < sizeof(DAYS) / sizeof(DAYS[0]); i++) {
        time_until_day_text(out, DAYS[i].days);
        expect_str(DAYS[i].text, out, DAYS[i].text);
    }
    // The widest any mark writes fits TIME_UNTIL_TEXT_MAX: a moment's, to the last minute its
    // digits reach, and a day's, to the end of 2124 (time_until_day_of).
    size_t widest = 0;
    for (int32_t m = -2; m < 95 * 95 * 95 * 95; m += m < 3000 ? 1 : 9973) {
        time_until_text(out, m, 1);
        if (strlen(out) > widest) { widest = strlen(out); }
    }
    expect("until.widest", (long)widest, 6);
    widest = 0;
    for (int32_t d = -2; d <= time_until_day_of(2124, 365); d += d < 400 ? 1 : 997) {
        time_until_day_text(out, d);
        if (strlen(out) > widest) { widest = strlen(out); }
    }
    expect("day.widest", (long)widest, TIME_UNTIL_TEXT_MAX);
}

// The day a day mark counts from: the days since the epoch of a date (JavaScript's
// Date.UTC(year, month - 1, day) / 86400000), from its year and its day of the year (0 for
// 1 January) as struct tm has them.
static void days_of(void) {
    expect("day_of.epoch", time_until_day_of(1970, 0), 0);
    expect("day_of.2000-03-01", time_until_day_of(2000, 31 + 29), 11017);
    expect("day_of.leap_day", time_until_day_of(2024, 31 + 28), 19782);
    expect("day_of.2026-11-28", time_until_day_of(2026, 331), 20785);
    expect("day_of.new_year", time_until_day_of(2027, 0) - time_until_day_of(2026, 364), 1);
    expect("day_of.after_a_leap_year", time_until_day_of(2025, 0) - time_until_day_of(2024, 365), 1);
    expect("day_of.2100_no_leap", time_until_day_of(2101, 0) - time_until_day_of(2100, 0), 365);
    expect("day_of.2124-12-31", time_until_day_of(2124, 365), 56612);
}

// A slot's text with its marks, as the row shows it.
static void expand(void) {
    // Saturday 28 November 2026, 12:00 UTC, in minutes since the epoch; today, its day.
    const int32_t now = 29931120;
    const int32_t today = 20785;
    char value[48];
    char buf[20];
    char *p;

    p = put_moment(put_text(value, "Tide "), now + 80);
    expect("has_mark.moment", time_until_has_mark(value, (size_t)(p - value)), 1);
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now, today);
    expect_str("expand.moment", buf, "Tide 1h20'");
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now + 80, today);
    expect_str("expand.moment_now", buf, "Tide now");
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now + 81, today);
    expect_str("expand.moment_done", buf, "Tide done");

    // An event: its start counted down, then now while it is on, then done.
    p = put_span(put_text(value, "Dentist "), now + 25, 60);
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now, today);
    expect_str("expand.span_before", buf, "Dentist 25'");
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now + 84, today);
    expect_str("expand.span_on", buf, "Dentist now");
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now + 85, today);
    expect_str("expand.span_after", buf, "Dentist done");

    // A day, and two marks with words between them.
    p = put_day(put_text(value, "Bin "), today + 1);
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now, today);
    expect_str("expand.day", buf, "Bin tomorrow");
    p = put_moment(put_text(put_day(value, today + 3), " | "), now + 5);
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now, today);
    expect_str("expand.two_marks", buf, "3d | 5'");

    // Words alone, and words with a two-byte character, as they came.
    expect("has_mark.words", time_until_has_mark("CO2 1.2k", 8), 0);
    time_until_expand(buf, sizeof(buf), "Gr\xC3\xBC\xC3\x9F" "e", 7, now, today);
    expect_str("expand.words", buf, "Gr\xC3\xBC\xC3\x9F" "e");

    // A mark cut short ends the text; one whose digits are no number writes "--", a span's
    // minutes too.
    p = put_moment(put_text(value, "Tide "), now + 80);
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value) - 1, now, today);
    expect_str("expand.cut_mark", buf, "Tide ");
    value[6] = 0x7F;
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now, today);
    expect_str("expand.bad_digit", buf, "Tide --");
    p = put_span(value, now + 25, 60);
    value[6] = 0x1F;
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now, today);
    expect_str("expand.bad_span_digit", buf, "--");
    // A span that stays now for no minutes is now for its own minute.
    p = put_span(value, now, 0);
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now, today);
    expect_str("expand.span_none", buf, "now");
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now + 1, today);
    expect_str("expand.span_none_after", buf, "done");

    // The text stops before what does not fit whole: a count, or a character.
    p = put_moment(put_text(value, "Next high tide "), now + 80);
    time_until_expand(buf, sizeof(buf), value, (size_t)(p - value), now, today);
    expect_str("expand.count_too_wide", buf, "Next high tide ");
    time_until_expand(buf, 4, "a\xC3\xBC" "b", 4, now, today);
    expect_str("expand.char_whole", buf, "a\xC3\xBC");
    time_until_expand(buf, 3, "a\xC3\xBC" "b", 4, now, today);
    expect_str("expand.char_not_cut", buf, "a");
    buf[0] = 'x';
    time_until_expand(buf, 0, "a", 1, now, today);
    expect("expand.no_room", buf[0], 'x');
}

int main(void) {
    texts();
    days_of();
    expand();
    if (s_failures) {
        printf("time_until: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("time_until OK\n");
    return 0;
}
