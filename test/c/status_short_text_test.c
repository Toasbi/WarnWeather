#include <stdio.h>
#include <string.h>
#include <time.h>
#include "c/appendix/date_format.h"
#include "c/appendix/on_demand.h"
#include "c/appendix/status_short_text.h"

// Host tests for the status slots' short forms (appendix/status_short_text.h,
// header-only): every row of the 1.24.0 spec's §5.6 table, as the whole family a slot
// switches through when On demand needs its room, widest first — status_short_member
// for v = 1, 2, … up to its first 0, as status_on_demand.c asks. A member prints as its
// text, then " -arrow" when it drops the wind arrow, " -lane" when it is the Watch
// battery glyph without its bolt lane, and " ~" when it is elastic (the layout may
// ellipsize it down to status_short_floor).

static int s_failures = 0;

static void expect_str(const char *name, const char *got, const char *want) {
    if (strcmp(got, want) != 0) {
        printf("FAIL %s: got \"%s\" want \"%s\"\n", name, got, want);
        s_failures++;
    }
}

static void expect_true(const char *name, int cond) {
    if (!cond) {
        printf("FAIL %s\n", name);
        s_failures++;
    }
}

#define FAMILY(...) ((const char *const[]) { __VA_ARGS__, NULL })
#define NONE ((const char *const[]) { NULL })
// Today's high and low's marks (status_line.h STATUS_TEXT_MARK_HIGH and _LOW).
#define HI "\x11"
#define LO "\x12"

// The members of one slot's family (v = 1, 2, … up to the first 0), printed as above
// into got[] (at most `max`); returns how many.
static int members_with(uint8_t kind, uint8_t icon, const char *full, const char *alt,
                        bool suffix, bool charging, char got[][48], int max) {
    int n = 0;
    for (; n < max; n++) {
        char text[STATUS_SHORT_CAP];
        uint8_t flags = status_short_member(kind, icon, full, alt, suffix, charging,
                                            (uint8_t)(n + 1), text, sizeof(text));
        if (!flags) { break; }
        snprintf(got[n], 48, "%s%s%s%s", text, (flags & SST_NO_SUFFIX) ? " -arrow" : "",
                 (flags & SST_NO_LANE) ? " -lane" : "", (flags & SST_ELASTIC) ? " ~" : "");
    }
    return n;
}

static int members(uint8_t kind, uint8_t icon, const char *full, bool suffix, bool charging,
                   char got[][48], int max) {
    return members_with(kind, icon, full, NULL, suffix, charging, got, max);
}

// The family of one slot that brought the short form `alt` (NULL: none), against `want`.
static void family_with(const char *name, uint8_t kind, uint8_t icon, const char *full,
                        const char *alt, const char *const *want) {
    char got[8][48];
    int n = members_with(kind, icon, full, alt, false, false, got, 8);
    int nwant = 0;
    while (want[nwant]) { nwant++; }
    if (n != nwant) {
        printf("FAIL %s: %d members, want %d\n", name, n, nwant);
        s_failures++;
        return;
    }
    for (int i = 0; i < n; i++) {
        char label[96];
        snprintf(label, sizeof(label), "%s [%d]", name, i);
        expect_str(label, got[i], want[i]);
    }
}

// The family of one slot against `want` (NULL-terminated, widest first).
static void family(const char *name, uint8_t kind, uint8_t icon, const char *full,
                   bool suffix, bool charging, const char *const *want) {
    char got[8][48];
    int n = members(kind, icon, full, suffix, charging, got, 8);
    int nwant = 0;
    while (want[nwant]) { nwant++; }
    if (n != nwant) {
        printf("FAIL %s: %d members, want %d\n", name, n, nwant);
        s_failures++;
        return;
    }
    for (int i = 0; i < n; i++) {
        char label[96];
        snprintf(label, sizeof(label), "%s [%d]", name, i);
        expect_str(label, got[i], want[i]);
    }
}

// A TEXT slot's family (the phone baked `full`), no arrow.
static void text_family(const char *name, uint8_t icon, const char *full,
                        const char *const *want) {
    family(name, SLOT_TEXT, icon, full, false, false, want);
}

// A slot kind with no short form at all: not even a first member.
static void no_family(const char *name, uint8_t kind, uint8_t icon, const char *full) {
    family(name, kind, icon, full, false, false, NONE);
}

// --- the table, row by row --------------------------------------------------------

static void temperature(void) {
    text_family("temp degree", STATUS_ICON_TEMP, "12\xC2\xB0", FAMILY("12"));
    text_family("temp feels degree", STATUS_ICON_TEMP, "-3\xC2\xB0", FAMILY("-3"));
    no_family("temp no degree", SLOT_TEXT, STATUS_ICON_TEMP, "12");
    text_family("temp both spaced", STATUS_ICON_TEMP, "12 | 10", FAMILY("12|10"));
    text_family("temp both brackets", STATUS_ICON_TEMP, "12 (10)", FAMILY("12(10)"));
    no_family("temp both tight", SLOT_TEXT, STATUS_ICON_TEMP, "12|10");
    no_family("temp both negative", SLOT_TEXT, STATUS_ICON_TEMP, "-12|-10");
    no_family("temp missing", SLOT_TEXT, STATUS_ICON_TEMP, "--");
}

#if defined(WW_HIGH_LOW)
// Today's high and low's family as the row hands it over: `full` with the short form
// status_row.c resolve_slot_text gives it, its high alone (status_text_high_alt), and the wind
// arrow's `suffix` as given.
static void high_low_family(const char *name, const char *full, bool suffix,
                            const char *const *want) {
    char alt[STATUS_TEXT_HIGH_MAX + 1] = "";
    status_text_high_alt(full, alt, sizeof(alt));
    char got[8][48];
    int n = members_with(SLOT_TEXT, STATUS_ICON_TEMP, full, alt, suffix, false, got, 8);
    int nwant = 0;
    while (want[nwant]) { nwant++; }
    if (n != nwant) {
        printf("FAIL %s: %d members, want %d\n", name, n, nwant);
        s_failures++;
        return;
    }
    for (int i = 0; i < n; i++) {
        char label[96];
        snprintf(label, sizeof(label), "%s [%d]", name, i);
        expect_str(label, got[i], want[i]);
    }
}
#endif

// Today's high and low (status_text_marks.h), a temperature slot to every reader but the row's
// triangles. On emery (WW_HIGH_LOW) it brings its high alone as its short form
// (status_text_high_alt), which its family takes last, not first: after the temperature pair's
// steps, its spaces and then its unit, so the pair keeps its low wherever the steps make the
// room; the next-day mark stays. A text that is its high alone already (the row swapped it in,
// its short form spent) takes the unit step alone. The other watches are never sent the marks,
// and their rows bring no high alone.
static void high_and_low(void) {
#if defined(WW_HIGH_LOW)
    high_low_family("high low", HI "21|" LO "11", false, FAMILY(HI "21"));
    high_low_family("high low spaced", HI "21 | " LO "11", false,
                    FAMILY(HI "21|" LO "11", HI "21"));
    high_low_family("high low units", HI "21\xC2\xB0 | " LO "11\xC2\xB0", false,
                    FAMILY(HI "21\xC2\xB0|" LO "11\xC2\xB0", HI "21\xC2\xB0|" LO "11",
                           HI "21\xC2\xB0"));
    high_low_family("high low no separator", HI "-12" LO "-20", false, FAMILY(HI "-12"));
    high_low_family("high low brackets", HI "21 (" LO "11)", false,
                    FAMILY(HI "21(" LO "11)", HI "21"));
    high_low_family("high low tomorrow", "\xC2\xBB" HI "-5|" LO "-12", false,
                    FAMILY("\xC2\xBB" HI "-5"));
    // No wind arrow to drop: a suffix changes nothing.
    high_low_family("high low with a suffix", HI "21 | " LO "11", true,
                    FAMILY(HI "21|" LO "11", HI "21"));
    no_family("the high alone", SLOT_TEXT, STATUS_ICON_TEMP, HI "21");
    text_family("the high alone with its unit", STATUS_ICON_TEMP, HI "21\xC2\xB0", FAMILY(HI "21"));
    text_family("its short form spent", STATUS_ICON_TEMP, HI "21 | " LO "11",
                FAMILY(HI "21|" LO "11"));
    char tiny[4];
    expect_true("high low cap", !status_short_member(SLOT_TEXT, STATUS_ICON_TEMP, HI "21|" LO "11",
                                                     HI "21", false, false, 1, tiny, sizeof(tiny)));
    // Its families keep to the bound too (od_variants): the steps, then the high alone.
    static const char *const PAIRS[] = {
        HI "21|" LO "11", HI "21 | " LO "11", HI "21\xC2\xB0 | " LO "11\xC2\xB0",
        "\xC2\xBB" HI "-12\xC2\xB0 | " LO "-20\xC2\xB0", HI "-12" LO "-20", HI "21\xC2\xB0",
    };
    for (size_t t = 0; t < sizeof(PAIRS) / sizeof(PAIRS[0]); t++) {
        char alt[STATUS_TEXT_HIGH_MAX + 1] = "";
        status_text_high_alt(PAIRS[t], alt, sizeof(alt));
        for (int c = 0; c < 2; c++) {
            char out[STATUS_SHORT_CAP];
            expect_true("high low within the bound",
                        !status_short_member(SLOT_TEXT, STATUS_ICON_TEMP, PAIRS[t], alt, c != 0,
                                             false, OD_VARIANTS, out, sizeof(out)));
        }
    }
#else
    no_family("high low", SLOT_TEXT, STATUS_ICON_TEMP, HI "21|" LO "11");
    text_family("high low spaced", STATUS_ICON_TEMP, HI "21 | " LO "11", FAMILY(HI "21|" LO "11"));
#endif
}

#if defined(WW_HIGH_LOW)
// HIGH_LOW_STEP_VECTORS: Today's high and low's texts and the steps the row tries before its high
// alone where a bar would cut the pair (status_short_step, status_row.c swap_in_short_forms), one
// row per text: the text, then its steps widest first ("" past the last).
// test/status-bars/domain/status-pair.test.js parses this table and runs status-pair.js
// highLowSteps over it: keep one row per line, in this shape, each string plain UTF-8 between the
// marks' HI and LO.
static const char *const HIGH_LOW_STEP_VECTORS[][3] = {
    { HI "21|" LO "11", "", "" },
    { HI "21 | " LO "11", HI "21|" LO "11", "" },
    { HI "21° | " LO "11°", HI "21°|" LO "11°", HI "21°|" LO "11" },
    { HI "21°|" LO "11°", HI "21°|" LO "11", "" },
    { HI "-5 / " LO "-12", HI "-5/" LO "-12", "" },
    { HI "-12" LO "-20", "", "" },
    // Brackets end the pair: its last unit is inside them, and stays.
    { HI "21° (" LO "11°)", HI "21°(" LO "11°)", "" },
    // A middle dot starts with the degree's first byte, and stays.
    { HI "21°·" LO "11°", HI "21°·" LO "11", "" },
    // A custom separator's own spaces go with the pair's, and its letters stay.
    { HI "21, " LO "11", HI "21," LO "11", "" },
    { HI "21°to" LO "11°", HI "21°to" LO "11", "" },
    { "»" HI "8 | " LO "2", "»" HI "8|" LO "2", "" },
    { "»" HI "-12° | " LO "-20°", "»" HI "-12°|" LO "-20°", "»" HI "-12°|" LO "-20" },
    // The high alone already: its unit is its one step.
    { HI "21", "", "" },
    { HI "21°", HI "21", "" },
};

// The steps the row tries before Today's high and low's high alone (status_short_step): each
// row's, one after another, and none after them. On demand's family of the same text, as the row
// hands it over with its high alone, takes the same steps first and its high alone last.
static void high_low_steps(void) {
    const size_t rows = sizeof(HIGH_LOW_STEP_VECTORS) / sizeof(HIGH_LOW_STEP_VECTORS[0]);
    for (size_t r = 0; r < rows; r++) {
        const char *const *row = HIGH_LOW_STEP_VECTORS[r];
        char name[64];
        char text[STATUS_SHORT_CAP];
        snprintf(text, sizeof(text), "%s", row[0]);
        int t = 0;
        const char *want[4];
        int n = 0;
        for (int k = 1; k < 3; k++) {
            snprintf(name, sizeof(name), "steps row %u: step %d", (unsigned)r, k);
            const bool took = status_short_step(SLOT_TEXT, STATUS_ICON_TEMP, text, &t);
            expect_str(name, took ? text : "", row[k]);
            if (took) { want[n++] = row[k]; }
        }
        snprintf(name, sizeof(name), "steps row %u: no more", (unsigned)r);
        expect_true(name, !status_short_step(SLOT_TEXT, STATUS_ICON_TEMP, text, &t));
        char alt[STATUS_TEXT_HIGH_MAX + 1] = "";
        if (status_text_high_alt(row[0], alt, sizeof(alt))) { want[n++] = alt; }
        want[n] = NULL;
        snprintf(name, sizeof(name), "steps row %u: On demand's family", (unsigned)r);
        high_low_family(name, row[0], false, want);
    }
    expect_true("the steps table has its rows", rows >= 12);
}
#endif

static void wind_and_gusts(void) {
    static const uint8_t ICONS[2] = { STATUS_ICON_WIND, STATUS_ICON_GUST };
    for (int k = 0; k < 2; k++) {
        const char *name = k ? "gust" : "wind";
        char label[64];
        snprintf(label, sizeof(label), "%s pair arrow", name);
        family(label, SLOT_TEXT, ICONS[k], "12 / 30kph", true, false,
               FAMILY("12/30kph", "12/30", "12/30 -arrow"));
        snprintf(label, sizeof(label), "%s pair", name);
        family(label, SLOT_TEXT, ICONS[k], "12 / 30kph", false, false,
               FAMILY("12/30kph", "12/30"));
        snprintf(label, sizeof(label), "%s now arrow", name);
        family(label, SLOT_TEXT, ICONS[k], "12kph", true, false,
               FAMILY("12", "12 -arrow"));
        snprintf(label, sizeof(label), "%s mph", name);
        text_family(label, ICONS[k], "12mph", FAMILY("12"));
        snprintf(label, sizeof(label), "%s knots", name);
        text_family(label, ICONS[k], "12/30kn", FAMILY("12/30"));
        snprintf(label, sizeof(label), "%s tomorrow mark", name);
        text_family(label, ICONS[k], "12/30*kph", FAMILY("12/30*"));
        snprintf(label, sizeof(label), "%s unit off arrow", name);
        family(label, SLOT_TEXT, ICONS[k], "12/30", true, false, FAMILY("12/30 -arrow"));
        snprintf(label, sizeof(label), "%s unit off", name);
        no_family(label, SLOT_TEXT, ICONS[k], "12/30");
        snprintf(label, sizeof(label), "%s missing", name);
        no_family(label, SLOT_TEXT, ICONS[k], "--");
    }
}

static void other_readings(void) {
    text_family("pressure", STATUS_ICON_PRESSURE, "1013hPa", FAMILY("1013"));
    no_family("pressure unit off", SLOT_TEXT, STATUS_ICON_PRESSURE, "1013");
    no_family("pressure missing", SLOT_TEXT, STATUS_ICON_PRESSURE, "--");
    text_family("dew", STATUS_ICON_DEWPOINT, "8\xC2\xB0", FAMILY("8"));
    no_family("dew no degree", SLOT_TEXT, STATUS_ICON_DEWPOINT, "8");
    // UV and AQI: only a spaced pair shortens, and a mark stays.
    text_family("uv pair spaced", STATUS_ICON_UV, "3 / 7", FAMILY("3/7"));
    text_family("uv tomorrow spaced", STATUS_ICON_UV, "3 / \xC2\xBB" "8", FAMILY("3/\xC2\xBB" "8"));
    no_family("uv pair tight", SLOT_TEXT, STATUS_ICON_UV, "3/\xC2\xBB" "8");
    no_family("uv now", SLOT_TEXT, STATUS_ICON_UV, "3");
    text_family("aqi pair spaced", STATUS_ICON_AQI, "42 / 58", FAMILY("42/58"));
    no_family("aqi now", SLOT_TEXT, STATUS_ICON_AQI, "42");
    no_family("pollen", SLOT_TEXT, STATUS_ICON_POLLEN, "2-3");
    // Sunrise/sunset stay whole: the leading zero and a/p included (§10.6).
    no_family("sun 24h", SLOT_TEXT, STATUS_ICON_DRAWN_SUN, "06:12");
    no_family("sun 12h", SLOT_TEXT, STATUS_ICON_DRAWN_SUN, "6:12p");
    text_family("countdown", STATUS_ICON_COUNTDOWN, "12d", FAMILY("12"));
    no_family("countdown now", SLOT_TEXT, STATUS_ICON_COUNTDOWN, "now");
    no_family("countdown unit off", SLOT_TEXT, STATUS_ICON_COUNTDOWN, "12");
    no_family("countdown passed", SLOT_TEXT, STATUS_ICON_COUNTDOWN, "--");
    // A battery number is whole or hidden: its % never drops (owner, 2026-09-30).
    no_family("phone battery", SLOT_TEXT, STATUS_ICON_PHONE_BATTERY, "31%");
    no_family("phone battery unknown", SLOT_TEXT, STATUS_ICON_PHONE_BATTERY, "--");
    no_family("phone battery no icon", SLOT_TEXT, STATUS_ICON_PHONE_BATTERY_PLAIN, "31%");
    // A plugin's value: nothing says what its text is, so it hides at its turn.
    no_family("plugin value", SLOT_TEXT, STATUS_ICON_PLUGIN_TEXT, "21.5 kWh");
    // Nor with an icon: Phone and Calendar take none of the phone battery's or countdown's forms.
    no_family("plugin value phone", SLOT_TEXT, STATUS_ICON_PV_PHONE, "31%");
    no_family("plugin value calendar", SLOT_TEXT, STATUS_ICON_PV_CALENDAR, "12d");
    no_family("plugin value wifi", SLOT_TEXT, STATUS_ICON_PV_WIFI, "12 / 30kph");
    no_family("plugin value tide", SLOT_TEXT, STATUS_ICON_PV_TIDE, "1.8 m");
    // Nor a countdown's: a Timer's or a parcel's text is the plugin's own, whole or hidden.
    no_family("plugin value timer", SLOT_TEXT, STATUS_ICON_PV_TIMER, "24:10");
    no_family("plugin value parcel", SLOT_TEXT, STATUS_ICON_PV_PARCEL, "2d");
    // The sun and moon slots stay whole: a time, a length or a phase's name.
    no_family("dawn", SLOT_TEXT, STATUS_ICON_DAWN, "6:52p");
    no_family("dusk", SLOT_TEXT, STATUS_ICON_DUSK, "18:52");
    no_family("day length", SLOT_TEXT, STATUS_ICON_DAY_LENGTH, "11h38");
    no_family("sunrise of both", SLOT_TEXT, STATUS_ICON_DRAWN_SUNRISE, "07:18");
    no_family("sunset of both", SLOT_TEXT, STATUS_ICON_DRAWN_SUNSET, "4:32p");
    no_family("moon phase", SLOT_TEXT, STATUS_ICON_MOON_WAN_GIB, "Wan gib");
    no_family("moon lit", SLOT_TEXT, STATUS_ICON_MOON_FULL, "100%");
    no_family("moon text", SLOT_TEXT, STATUS_ICON_MOON_TEXT, "89% lit");
}

static void live_kinds(void) {
    no_family("empty", SLOT_EMPTY, STATUS_ICON_NONE, "");
    no_family("week", SLOT_LIVE_WEEK, STATUS_ICON_NONE, "W40");
    family("steps", SLOT_LIVE_STEPS, STATUS_ICON_STEPS, "12.3k", false, false,
           FAMILY("12k"));
    family("steps small", SLOT_LIVE_STEPS, STATUS_ICON_STEPS, "1.9k", false, false,
           FAMILY("1k"));
    no_family("steps whole", SLOT_LIVE_STEPS, STATUS_ICON_STEPS, "12k");
    no_family("steps under 1000", SLOT_LIVE_STEPS, STATUS_ICON_STEPS, "999");
    family("distance km", SLOT_LIVE_DISTANCE, STATUS_ICON_DISTANCE, "3.4km", false,
           false, FAMILY("3.4"));
    family("distance mi", SLOT_LIVE_DISTANCE_MI, STATUS_ICON_DISTANCE, "2.1mi", false,
           false, FAMILY("2.1"));
    no_family("distance missing", SLOT_LIVE_DISTANCE, STATUS_ICON_DISTANCE, "--");
    no_family("heart rate", SLOT_LIVE_HR, STATUS_ICON_HR, "72");
    family("sleep", SLOT_LIVE_SLEEP, STATUS_ICON_SLEEP, "7h32", false, false,
           FAMILY("7h"));
    family("sleep whole hour", SLOT_LIVE_SLEEP, STATUS_ICON_SLEEP, "7h00", false,
           false, FAMILY("7h"));
    no_family("sleep missing", SLOT_LIVE_SLEEP, STATUS_ICON_SLEEP, "--");
    // Under an hour: "0h" would read as no sleep at all, so it hides at its turn.
    no_family("sleep under an hour", SLOT_LIVE_SLEEP, STATUS_ICON_SLEEP, "0h45");
    family("sleep ten hours", SLOT_LIVE_SLEEP, STATUS_ICON_SLEEP, "10h05", false,
           false, FAMILY("10h"));
    // The Watch battery glyph: its bolt lane goes while it is empty.
    family("battery glyph", SLOT_LIVE_BATTERY, STATUS_ICON_NONE, "", false, false,
           FAMILY(" -lane"));
    family("battery glyph charging", SLOT_LIVE_BATTERY, STATUS_ICON_NONE, "", false,
           true, NONE);
    // The Battery % is whole or hidden: its % never drops (owner, 2026-09-30).
    no_family("battery pct", SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE, "82%");
    no_family("battery pct full", SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE, "100%");
    no_family("battery pct low", SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE, "8%");
    // The Icon + text look keeps its glyph when its text goes, as a weather condition does;
    // the text is never cut. The glyph alone is its one member, charging or not: the row
    // already measures it without the empty bolt lane (status_row_layout.h
    // status_slot_icon_w), so no member drops the lane again.
    family("battery icon + text", SLOT_LIVE_BATTERY_PCT, STATUS_ICON_DRAWN_BATTERY, "82%", false,
           false, FAMILY(""));
    family("battery icon + text days", SLOT_LIVE_BATTERY_PCT, STATUS_ICON_DRAWN_BATTERY,
           "82%|5d", false, false, FAMILY(""));
    family("battery icon + text charging", SLOT_LIVE_BATTERY_PCT, STATUS_ICON_DRAWN_BATTERY,
           "82%", false, true, FAMILY(""));
    // The id means the battery glyph on the battery's text alone.
    no_family("drawn battery id on a text slot", SLOT_TEXT, STATUS_ICON_DRAWN_BATTERY, "82%");
}

// --- the date ------------------------------------------------------------------

// 7 September 2026, the date_format_test sample.
static struct tm sample_tm(int mday) {
    struct tm t;
    memset(&t, 0, sizeof(t));
    t.tm_year = 2026 - 1900;
    t.tm_mon = 8;
    t.tm_mday = mday;
    return t;
}

// A calendar view's month + year: the date's one short member is the shorter format its
// format falls back to (date_format.h date_format_month_short), which status_row.c hands
// over as the slot's short form; a format with none shorter has none. The month stays.
static void date_calendar(void) {
    static const struct {
        uint8_t fmt;
        const char *full;
        const char *shorter;   // NULL: none shorter
    } CASES[] = {
        { DATE_MONTH_AUTO, "Sep 2026", "Sep" },
        { DATE_MONTH_NAME, "September 2026", "Sep" },
        { DATE_MONTH_DOTS, "09.2026", "09.26" },
        { DATE_MONTH_SLASH, "09/2026", "09.26" },
        { DATE_MONTH_ISO, "2026-09", "09.26" },
        { DATE_MONTH_DOTSYY, "09.26", NULL },
        { DATE_MONTH_NOYEAR, "Sep", NULL },
    };
    struct tm t = sample_tm(7);
    for (size_t i = 0; i < sizeof(CASES) / sizeof(CASES[0]); i++) {
        char full[STATUS_SHORT_CAP];
        char alt[DATE_FORMAT_SHORT_MAX + 1];
        date_format_slot(full, sizeof(full), alt, sizeof(alt), &t, false, CASES[i].fmt, false);
        char name[64];
        snprintf(name, sizeof(name), "date calendar %s", CASES[i].full);
        expect_str(name, full, CASES[i].full);
        if (CASES[i].shorter) {
            family_with(name, SLOT_LIVE_DATE, STATUS_ICON_NONE, full, alt, FAMILY(CASES[i].shorter));
        } else {
            family_with(name, SLOT_LIVE_DATE, STATUS_ICON_NONE, full, alt, NONE);
        }
        // Without its short form the date has no member: no rule shortens it on its own.
        family_with(name, SLOT_LIVE_DATE, STATUS_ICON_NONE, full, NULL, NONE);
    }
}

// Outside a calendar view: the full date's one short member is its shorter format
// (date_format.h date_format_full_short), in both day/month orders, and that is all —
// every member keeps the month, so no format ends on a bare day number ("2" reads as
// nothing; owner, 2026-10-02).
static void date_no_calendar(void) {
    static const struct {
        uint8_t fmt;
        bool month_first;
        const char *full;
        const char *shorter;   // NULL: none shorter
    } CASES[] = {
        { DATE_FULL_AUTO, false, "07.09.26", "7.9." },
        { DATE_FULL_AUTO, true, "09.07.26", "9.7." },
        { DATE_FULL_LONG, false, "07.09.2026", "7.9." },
        { DATE_FULL_LONG, true, "09.07.2026", "9.7." },
        { DATE_FULL_NOYEAR, false, "7.9.", NULL },
        { DATE_FULL_NOYEAR, true, "9.7.", NULL },
        { DATE_FULL_SLASH, false, "7/9/26", "7.9." },
        { DATE_FULL_SLASH, true, "9/7/26", "9.7." },
        { DATE_FULL_ISO, false, "2026-09-07", "7.9." },
        { DATE_FULL_ISO, true, "2026-09-07", "9.7." },
        { DATE_FULL_TEXT, false, "7 Sep", NULL },
        { DATE_FULL_TEXT, true, "Sep 7", NULL },
        { DATE_FULL_TEXTYEAR, false, "7. Sep 2026", "7 Sep" },
        { DATE_FULL_TEXTYEAR, true, "Sep 7, 2026", "Sep 7" },
    };
    struct tm t = sample_tm(7);
    for (size_t i = 0; i < sizeof(CASES) / sizeof(CASES[0]); i++) {
        char full[STATUS_SHORT_CAP];
        char alt[DATE_FORMAT_SHORT_MAX + 1];
        date_format_slot(full, sizeof(full), alt, sizeof(alt), &t, true, CASES[i].fmt,
                         CASES[i].month_first);
        char name[64];
        snprintf(name, sizeof(name), "date no-calendar %s", CASES[i].full);
        expect_str(name, full, CASES[i].full);
        if (CASES[i].shorter) {
            family_with(name, SLOT_LIVE_DATE, STATUS_ICON_NONE, full, alt, FAMILY(CASES[i].shorter));
        } else {
            family_with(name, SLOT_LIVE_DATE, STATUS_ICON_NONE, full, alt, NONE);
        }
        family_with(name, SLOT_LIVE_DATE, STATUS_ICON_NONE, full, NULL, NONE);
    }
    // The owner's date, 2 October 2026 (Auto): "2.10.", never "2".
    struct tm owner = sample_tm(2);
    owner.tm_mon = 9;
    char full[STATUS_SHORT_CAP];
    char alt[DATE_FORMAT_SHORT_MAX + 1];
    date_format_slot(full, sizeof(full), alt, sizeof(alt), &owner, true, DATE_FULL_AUTO, false);
    expect_str("date no-calendar owner", full, "02.10.26");
    family_with("date no-calendar owner", SLOT_LIVE_DATE, STATUS_ICON_NONE, full, alt,
                FAMILY("2.10."));
    // Every format, both orders, every day of every month: at most the one member, and no
    // member is a bare number.
    for (int fmt = DATE_FULL_AUTO; fmt <= DATE_FULL_TEXTYEAR; fmt++) {
        for (int c = 0; c < 2 * 12 * 31; c++) {
            struct tm d = sample_tm(1 + c % 31);
            d.tm_mon = (c / 31) % 12;
            date_format_slot(full, sizeof(full), alt, sizeof(alt), &d, true, (uint8_t)fmt,
                             c >= 12 * 31);
            char got[8][48];
            int n = members_with(SLOT_LIVE_DATE, STATUS_ICON_NONE, full, alt, false, false, got, 8);
            char name[64];
            snprintf(name, sizeof(name), "date no-calendar sweep %s", full);
            expect_true(name, n <= 1);
            for (int m = 0; m < n; m++) {
                bool digits = true;
                for (const char *ch = got[m]; *ch; ch++) { digits = digits && sst_is_digit(*ch); }
                expect_true(name, !digits);
            }
        }
    }
}

// --- the city ----------------------------------------------------------------------

// CITY_VECTORS: the city's word ladder, one row per name: the name, then its
// abbreviated forms widest first, then NULL. The watch draws the ladder's first and
// last rung; the phone walks every rung before its 8-byte edge-slot cap
// (src/pkjs/status-bars/domain/city-ladder.js), and test/status-bars/domain/city-ladder.test.js parses this table and runs
// the twin over it: keep one row per line, in this shape, with plain UTF-8 in the
// strings.
static const char *const CITY_VECTORS[][5] = {
    { "New York", "N. York", NULL },
    { "Bad Berleburg", "B. Berleburg", NULL },
    { "Frankfurt am Main", "Frankfurt a. Main", "Frankfurt a. M.", NULL },
    { "Berlin", NULL },
    { "Bad Königshofen", "B. Königshofen", NULL },
    { "Östra Göinge", "Ö. Göinge", NULL },
    { "Wien 22 Donaustadt", "W. 22 Donaustadt", NULL },
    { "Halle-Neustadt Süd", "Halle-Neustadt S.", NULL },
    { "Castrop-Rauxel", NULL },
    { "Frankfurt (Oder)", NULL },
    { "Bad Soden", "B. Soden", NULL },
    { "Bad Soden am Taunus", "Bad Soden a. Taunus", "B. Soden a. Taunus", "B. S. a. Taunus", NULL },
    { "New York City", "N. York City", "N. Y. City", NULL },
    { "A Coruña", NULL },
    { "St. Gallen", "S. Gallen", NULL },
    // Initials of 3- and 4-byte code points: the initial keeps its whole code point.
    { "서울 특별시", "서. 특별시", NULL },
    { "𠮷野 大市場", "𠮷. 大市場", NULL },
    // Already an initial (what the phone bakes into an edge slot, W12): it stays as it
    // is, so no member repeats the one before.
    { "B. Soden", NULL },
    { "Frankfurt a. Main", "Frankfurt a. M.", NULL },
    { "Ulm", NULL },
    { "--", NULL },
};

// Member `v` of a city slot's family (SLOT_TEXT without an icon): its flags.
static uint8_t city_member(const char *full, uint8_t v, char *out, size_t cap) {
    return status_short_member(SLOT_TEXT, STATUS_ICON_NONE, full, NULL, false, false, v, out, cap);
}

static void city(void) {
    for (size_t r = 0; r < sizeof(CITY_VECTORS) / sizeof(CITY_VECTORS[0]); r++) {
        const char *full = CITY_VECTORS[r][0];
        int ladder = 0;
        while (CITY_VECTORS[r][1 + ladder]) { ladder++; }
        // The ladder's first rung, its last when it has more, then the elastic member
        // (the full name) when it has more than three code points to ellipsize.
        const char *want[4] = { NULL, NULL, NULL, NULL };
        int n = 0;
        if (ladder > 0) { want[n++] = CITY_VECTORS[r][1]; }
        if (ladder > 1) { want[n++] = CITY_VECTORS[r][ladder]; }
        char elastic[48];
        if (sst_cps(full, (int)strlen(full)) > STATUS_SHORT_FLOOR_CPS) {
            snprintf(elastic, sizeof(elastic), "%s ~", full);
            want[n++] = elastic;
        }
        char name[64];
        snprintf(name, sizeof(name), "city %s", full);
        family(name, SLOT_TEXT, STATUS_ICON_NONE, full, false, false, want);
    }
    // As families: the ladder, then the elastic member last.
    text_family("city family", STATUS_ICON_NONE, "Frankfurt am Main",
                FAMILY("Frankfurt a. Main", "Frankfurt a. M.", "Frankfurt am Main ~"));
    text_family("city one word", STATUS_ICON_NONE, "Berlin", FAMILY("Berlin ~"));
    text_family("city two words", STATUS_ICON_NONE, "New York", FAMILY("N. York", "New York ~"));
    no_family("city short", SLOT_TEXT, STATUS_ICON_NONE, "Ulm");
    no_family("city missing", SLOT_TEXT, STATUS_ICON_NONE, "--");
    // A long name: its first rung (the shortest word), its last (all but the longest)
    // and the elastic member.
    text_family("city long", STATUS_ICON_NONE, "Bad Soden am Taunus",
                FAMILY("Bad Soden a. Taunus", "B. S. a. Taunus", "Bad Soden am Taunus ~"));
    // Every word is ranked, however many: eleven words, the first rung abbreviates the
    // leftmost of the shortest, and on the last only the longest (the eleventh) stays
    // whole. test/status-bars/domain/city-ladder.test.js pins the phone's twin to the same last form.
    // (Past any slot's cap, so a big buffer.)
    const char *eleven = "Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kkk";
    char many[48];
    expect_true("city eleven words first",
                city_member(eleven, 1, many, sizeof(many)) == SST_MEMBER);
    expect_str("city eleven words first", many, "A. Bb Cc Dd Ee Ff Gg Hh Ii Jj Kkk");
    expect_true("city eleven words", city_member(eleven, 2, many, sizeof(many)) == SST_MEMBER);
    expect_str("city eleven words", many, "A. B. C. D. E. F. G. H. I. J. Kkk");
    expect_true("city eleven words elastic",
                city_member(eleven, 3, many, sizeof(many)) == (SST_MEMBER | SST_ELASTIC));
    expect_str("city eleven words elastic", many, eleven);
    expect_true("city eleven words end", !city_member(eleven, 4, many, sizeof(many)));

    // The elastic floor: three code points and the ellipsis, UTF-8 safe.
    char floor[STATUS_SHORT_CAP];
    expect_true("floor frankfurt", status_short_floor("Frankfurt am Main", floor, sizeof(floor)));
    expect_str("floor frankfurt", floor, "Fra\xE2\x80\xA6");
    expect_true("floor new york", status_short_floor("New York", floor, sizeof(floor)));
    expect_str("floor new york", floor, "New\xE2\x80\xA6");
    expect_true("floor utf8", status_short_floor("Östra Göinge", floor, sizeof(floor)));
    expect_str("floor utf8", floor, "Öst\xE2\x80\xA6");
    expect_true("floor utf8 3-byte", status_short_floor("서울특별시", floor, sizeof(floor)));
    expect_str("floor utf8 3-byte", floor, "서울특\xE2\x80\xA6");
    expect_true("floor utf8 4-byte", status_short_floor("𠮷野家市", floor, sizeof(floor)));
    expect_str("floor utf8 4-byte", floor, "𠮷野家\xE2\x80\xA6");
    expect_true("floor bonn", status_short_floor("Bonn", floor, sizeof(floor)));
    expect_str("floor bonn", floor, "Bon\xE2\x80\xA6");
    expect_true("floor ulm", !status_short_floor("Ulm", floor, sizeof(floor)));
    expect_true("floor cap", !status_short_floor("Frankfurt", floor, 6));
    // The city with the current weather's glyph is the same city: elastic, the same rungs.
    const uint8_t glyph = (uint8_t)(STATUS_ICON_CITY_GLYPH | STATUS_ICON_COND_SUN);
    expect_true("city glyph elastic", status_short_elastic(SLOT_TEXT, glyph));
    for (uint8_t v = 1; v < OD_VARIANTS; v++) {
        char plain[STATUS_SHORT_CAP], marked[STATUS_SHORT_CAP];
        uint8_t a = status_short_member(SLOT_TEXT, STATUS_ICON_NONE, "Frankfurt am Main", NULL, false, false,
                                        v, plain, sizeof(plain));
        uint8_t b = status_short_member(SLOT_TEXT, glyph, "Frankfurt am Main", NULL, false, false, v,
                                        marked, sizeof(marked));
        expect_true("city glyph same flags", a == b);
        if (a) { expect_str("city glyph same rung", marked, plain); }
    }
    expect_true("condition is no city", !status_short_elastic(SLOT_TEXT, STATUS_ICON_COND_SUN));
}

// A member never outgrows its buffer: a 19-byte city (the middle slot's cap) whose
// member ("Halle-Neustadt S.", 17 bytes) fits a buffer of exactly its length + 1 and
// fails one byte short instead of overrunning; and a buffer too small fails.
static void caps(void) {
    char out[STATUS_SHORT_CAP];
    expect_true("cap slot", city_member("Halle-Neustadt Süd", 1, out, sizeof(out)));
    expect_str("cap slot", out, "Halle-Neustadt S.");
    char exact[sizeof("Halle-Neustadt S.")];
    expect_true("cap exact", city_member("Halle-Neustadt Süd", 1, exact, sizeof(exact)));
    expect_str("cap exact", exact, "Halle-Neustadt S.");
    expect_true("cap one short",
                !city_member("Halle-Neustadt Süd", 1, exact, sizeof(exact) - 1));
    char tiny[4];
    expect_true("cap tiny city", !city_member("New York", 1, tiny, sizeof(tiny)));
    expect_true("cap tiny year", !status_short_member(SLOT_LIVE_DATE, STATUS_ICON_NONE,
                                                      "Sep 2026", NULL, false, false, 1, tiny,
                                                      sizeof(tiny)));
    expect_true("cap zero", !status_short_member(SLOT_TEXT, STATUS_ICON_TEMP, "12 | 10", NULL,
                                                 false, false, 1, out, 0));
}

// --- the OD_VARIANTS bound -----------------------------------------------------------

// A slot's full form and its short members fill OdSlotIn.m (on_demand.h):
// status_on_demand.c measures members from v = 1 and stops at OD_VARIANTS, so a family
// with a member there would lose it without a word — a new wind step would drop the
// arrow-less member first. No family has one: every kind (and some past the enum) and
// every icon, over the table's texts and the city vectors, with and without the arrow
// and a charge. And the widest family fills the places exactly, so OD_VARIANTS is the
// families' own bound, not slack on the paint stack.
static void od_variants(void) {
    static const char *const TEXTS[] = {
        "12\xC2\xB0", "-3\xC2\xB0", "12 | 10", "12 (10)", "12 / 30kph", "12 / 30 kph",
        "12/30*kph", "12kph", "12mph", "12/30kn", "12/30", "1013hPa", "8\xC2\xB0", "3 / 7",
        ("3 / \xC2\xBB" "8"), "42 / 58", "2-3", "06:12", "6:12p", "12d", "now", "--", "31%",
        "100%", "", "W40", "12.3k", "1.9k", "12k", "999", "3.4km", "2.1mi", "72", "7h32",
        "10h05", "0h45", "82%", "Sep 2026", "September 2026", "09.2026", "09/2026", "2026-09",
        "07.09.26", "07.09.2026", "7.9.", "7/9/26", "2026-09-07", "7 Sep", "7. Sep 2026",
        "Sep 7, 2026",
#if defined(WW_HIGH_LOW)
        // emery: Today's high and low, its high alone last (high_and_low).
        HI "21|" LO "11", HI "21 | " LO "11", HI "21\xC2\xB0 | " LO "11\xC2\xB0",
        "\xC2\xBB" HI "-5|" LO "-12", HI "21\xC2\xB0",
#endif
    };
    const int ntexts = (int)(sizeof(TEXTS) / sizeof(TEXTS[0]));
    const int ncities = (int)(sizeof(CITY_VECTORS) / sizeof(CITY_VECTORS[0]));
    int widest = 0;
    int over = 0;
    for (int t = 0; t < ntexts + ncities; t++) {
        const char *full = t < ntexts ? TEXTS[t] : CITY_VECTORS[t - ntexts][0];
        for (int kind = 0; kind < 16; kind++) {
            for (int icon = 0; icon < 36; icon++) {
                for (int c = 0; c < 4; c++) {
                    bool suffix = (c & 1) != 0;
                    bool charging = (c & 2) != 0;
                    char got[8][48];
                    int n = members((uint8_t)kind, (uint8_t)icon, full, suffix, charging, got,
                                    8);
                    if (n > widest) { widest = n; }
                    char out[STATUS_SHORT_CAP];
                    if (status_short_member((uint8_t)kind, (uint8_t)icon, full, NULL, suffix,
                                            charging, OD_VARIANTS, out, sizeof(out))) {
                        if (over++ < 5) {
                            printf("FAIL variants: kind %d icon %d \"%s\" has a member at "
                                   "OD_VARIANTS\n", kind, icon, full);
                        }
                    }
                }
            }
        }
    }
    expect_true("variants.none_at_the_bound", over == 0);
    expect_true("variants.widest_fills_the_bound", widest == OD_VARIANTS - 1);
}

// The weather condition: its text derives no short form (a name has no unit, no pair,
// no words to abbreviate). A slot that draws its glyph gives up its text and keeps the
// glyph, its one member (an edge slot's, which brings no short form), or its second after
// the short form it brought (status_short_member's alt, the middle slot's). The Text look has no
// glyph to keep, so it hides at its turn unless it brought a short form.
static void condition(void) {
    char out[STATUS_SHORT_CAP];
    no_family("condition text look", SLOT_TEXT, STATUS_ICON_COND_TEXT, "Partly cloudy");
    no_family("condition text look short", SLOT_TEXT, STATUS_ICON_COND_TEXT, "P.cldy");
    for (uint8_t icon = STATUS_ICON_COND_SUN; icon <= STATUS_ICON_COND_WIND; icon++) {
        const char *names[] = { "Partly cloudy", "P.cldy", "--" };
        for (int n = 0; n < 3; n++) {
            memset(out, 'x', sizeof(out));
            expect_true("condition glyph member", status_short_member(SLOT_TEXT, icon, names[n], NULL, false,
                false, 1, out, sizeof(out)) == SST_MEMBER);
            expect_str("condition glyph alone", out, "");
            expect_true("condition one member", !status_short_member(SLOT_TEXT, icon, names[n], NULL, false,
                false, 2, out, sizeof(out)));
        }
        expect_true("alt then glyph", status_short_member(SLOT_TEXT, icon, "Partly cloudy", "P.cldy", false, false, 2, out, sizeof(out))
            == SST_MEMBER);
        expect_str("alt then glyph alone", out, "");
        expect_true("alt two members", !status_short_member(SLOT_TEXT, icon, "Partly cloudy", "P.cldy", false, false, 3, out, sizeof(out)));
    }
    expect_true("alt member", status_short_member(SLOT_TEXT, STATUS_ICON_COND_SUN, "Partly cloudy", "P.cldy", false, false, 1, out,
        sizeof(out)) == SST_MEMBER);
    expect_str("alt member", out, "P.cldy");
    expect_true("alt text look one member",
        !status_short_member(SLOT_TEXT, STATUS_ICON_COND_TEXT, "Partly cloudy", "P.cldy", false, false, 2, out, sizeof(out)));
    expect_true("alt v0", !status_short_member(SLOT_TEXT, STATUS_ICON_COND_SUN, "Partly cloudy", "P.cldy", false, false, 0, out, sizeof(out)));
    char tiny[4];
    expect_true("alt cap", !status_short_member(SLOT_TEXT, STATUS_ICON_COND_SUN, "Partly cloudy", "P.cldy", false, false, 1, tiny, sizeof(tiny)));
    // An empty short form is none, as the watch passes a slot that brought none: the family
    // its text derives.
    expect_true("empty alt glyph", status_short_member(SLOT_TEXT, STATUS_ICON_COND_SUN, "Partly cloudy",
        "", false, false, 1, out, sizeof(out)) == SST_MEMBER);
    expect_str("empty alt glyph alone", out, "");
    expect_true("empty alt one member", !status_short_member(SLOT_TEXT, STATUS_ICON_COND_SUN,
        "Partly cloudy", "", false, false, 2, out, sizeof(out)));
    expect_true("empty alt derives", status_short_member(SLOT_TEXT, STATUS_ICON_TEMP, "12 | 10", "",
        false, false, 1, out, sizeof(out)) == SST_MEMBER);
    expect_str("empty alt derives", out, "12|10");
    // A glyph that is no condition's keeps no glyph-alone member: the wind speed's flag.
    no_family("wind is no condition", SLOT_TEXT, STATUS_ICON_PRESSURE, "1013");
}

int main(void) {
    temperature();
    high_and_low();
#if defined(WW_HIGH_LOW)
    high_low_steps();
#endif
    wind_and_gusts();
    other_readings();
    live_kinds();
    date_calendar();
    date_no_calendar();
    city();
    caps();
    od_variants();
    condition();
    if (s_failures) {
        printf("%d status_short_text failure(s)\n", s_failures);
        return 1;
    }
    printf("status_short_text OK\n");
    return 0;
}
