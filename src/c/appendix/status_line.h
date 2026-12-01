#pragma once
#include <stdint.h>
#include <stddef.h>
#include <stdbool.h>
#include <string.h>

// Packed status-line contract, shared with the phone.
// LOCKSTEP: src/pkjs/status-bars/domain/status-line-catalog.js mirrors every enum value and cap
// below; test/status-bars/domain/status-line-contract.test.js greps this header to enforce it.
// Deliberately no <pebble.h> so the module host-compiles (scripts/test-c.sh).

#if defined(PBL_PLATFORM_EMERY)
// emery: the Pebble Time 2 has three more status bars (bars 4 to 6, 3.0.0's New bar), so
// up to six of "your bars" beside the Watch bar: every screen can have two of its own.
#define STATUS_LINE_COUNT 7
#else
#define STATUS_LINE_COUNT 4
#endif
#define STATUS_SLOT_COUNT 3
#define STATUS_LINE_MAX_BYTES 48
#define STATUS_TEXT_EDGE_MAX 8
#define STATUS_TEXT_MID_MAX 19
// An edge slot's weather condition may take the middle slot's room, its name with the short
// form after it, while the whole line still fits STATUS_LINE_MAX_BYTES (the phone checks:
// status-line-catalog.js widenEdges), so a side slot shows the whole name beside an empty
// or a short middle (status_row_layout.h status_row_swap_short_forms).
#define STATUS_TEXT_EDGE_COND_MAX 19

typedef enum {
    STATUS_LINE_FORECAST = 0,
    STATUS_LINE_RADAR = 1,
    STATUS_LINE_TOP = 2,
    STATUS_LINE_HEALTH = 3,
#if defined(PBL_PLATFORM_EMERY)
    // emery: bars 4 to 6 (STATUS_LINE_5..7_UINT8), the bars the settings page's New bar
    // makes. Their persist slots are appended after every other key (persist.c), so these
    // ids are not the slot offsets the first four are.
    STATUS_LINE_BAR4 = 4,
    STATUS_LINE_BAR5 = 5,
    STATUS_LINE_BAR6 = 6,
#endif
} StatusLineId;

typedef enum {
    SLOT_EMPTY = 0,
    SLOT_TEXT = 1,          // value bytes already formatted by the phone
    SLOT_LIVE_DATE = 2,     // watch formats the current date/month
    SLOT_LIVE_STEPS = 3,
    SLOT_LIVE_HR = 4,
    SLOT_LIVE_SLEEP = 5,
    SLOT_LIVE_DISTANCE = 6,     // walked distance in km (metric)
    SLOT_LIVE_WEEK = 7,     // watch formats the current ISO-8601 calendar week
    SLOT_LIVE_DISTANCE_MI = 8,  // walked distance in miles (imperial); unit chosen by the phone
    SLOT_LIVE_BATTERY = 9,      // watch draws the battery glyph; state read on-device
    SLOT_LIVE_BATTERY_PCT = 10, // watch formats the charge as "NN%" text; icon NONE, or
                                // STATUS_ICON_DRAWN_BATTERY for the glyph before it (the
                                // Icon + text look). May carry text all the same: the days
                                // the watch has left ("5d"), alone or beside the percentage
                                // (STATUS_BATTERY_PCT_MARK), which the watch shows in
                                // place of the percentage while they can be current
                                // (status_slot_kind_has_text)
    SLOT_LIVE_PLUGIN_DUE = 11,  // watch formats a countdown to a target epoch timestamp
                                // carried as 8 hex chars (status_plugin_due_text)
} StatusSlotKind;
#define STATUS_SLOT_KIND_MAX SLOT_LIVE_PLUGIN_DUE

// Whether a kind's slot carries value bytes: a text slot, the watch battery as text
// (SLOT_LIVE_BATTERY_PCT), and a live plugin countdown (SLOT_LIVE_PLUGIN_DUE). Into
// SLOT_LIVE_BATTERY_PCT the phone may bake the days the watch has left, another app's
// estimate (src/pkjs/status-bars/domain/battery-days.js); zero bytes there is the percentage
// alone, as every watch before knew the kind. Every other kind carries none, and a line that
// gives it some is malformed.
static inline bool status_slot_kind_has_text(uint8_t kind) {
    return kind == SLOT_TEXT || kind == SLOT_LIVE_BATTERY_PCT || kind == SLOT_LIVE_PLUGIN_DUE;
}

// In a SLOT_LIVE_BATTERY_PCT value: where the watch prints its own percentage, for a slot
// that shows the percentage and the days together ("83%|5d", "5d (83%)"). The phone bakes
// the days and what stands between the two around it (battery-days.js PCT_MARK); a value
// without it is the days alone. Below 0x80, so the line stays well-formed UTF-8.
#define STATUS_BATTERY_PCT_MARK 0x1E

// The watch battery slot's carried text as the watch draws it: `value` with "<percent>%" in
// place of each STATUS_BATTERY_PCT_MARK, cut to `cap` bytes with its NUL. `percent` is the
// watch's charge, read as 0..100.
static inline void status_battery_text(char *buf, size_t cap, const char *value, size_t len,
                                       int percent) {
    if (cap == 0) { return; }
    size_t o = 0;
    for (size_t i = 0; i < len && o + 1 < cap; i++) {
        if ((uint8_t)value[i] != STATUS_BATTERY_PCT_MARK) {
            buf[o++] = value[i];
            continue;
        }
        int p = percent < 0 ? 0 : (percent > 100 ? 100 : percent);
        char digits[3];
        int n = 0;
        do {
            digits[n++] = (char)('0' + p % 10);
            p /= 10;
        } while (p > 0);
        while (n > 0 && o + 1 < cap) { buf[o++] = digits[--n]; }
        if (o + 1 < cap) { buf[o++] = '%'; }
    }
    buf[o] = '\0';
}

static inline size_t status_append_uint(char *buf, size_t o, size_t cap, uint32_t v) {
    char digits[10];
    int n = 0;
    do {
        digits[n++] = (char)('0' + (v % 10u));
        v /= 10u;
    } while (v > 0);
    while (n > 0 && o + 1 < cap) { buf[o++] = digits[--n]; }
    return o;
}

// Format a SLOT_LIVE_PLUGIN_DUE countdown from an 8-char hex epoch timestamp relative to
// `now_sec` (e.g. "1h 42m", "42m", "0m", "+5m", "2d 3h"), or "--" on invalid input.
static inline void status_plugin_due_text(char *buf, size_t cap, const char *value, size_t len,
                                          uint32_t now_sec) {
    if (cap == 0) { return; }
    if (!value || len == 0 || len > 8) {
        size_t o = 0;
        if (o + 1 < cap) { buf[o++] = '-'; }
        if (o + 1 < cap) { buf[o++] = '-'; }
        buf[o] = '\0';
        return;
    }
    uint32_t due = 0;
    for (size_t i = 0; i < len; i++) {
        char c = value[i];
        uint32_t d;
        if (c >= '0' && c <= '9') { d = (uint32_t)(c - '0'); }
        else if (c >= 'a' && c <= 'f') { d = (uint32_t)(c - 'a' + 10); }
        else if (c >= 'A' && c <= 'F') { d = (uint32_t)(c - 'A' + 10); }
        else {
            size_t o = 0;
            if (o + 1 < cap) { buf[o++] = '-'; }
            if (o + 1 < cap) { buf[o++] = '-'; }
            buf[o] = '\0';
            return;
        }
        due = (due << 4) | d;
    }
    int32_t diff = (int32_t)(due - now_sec);
    bool overdue = diff < 0;
    uint32_t abs_s = overdue ? (uint32_t)(-diff) : (uint32_t)diff;
    uint32_t mins_total = overdue ? (abs_s / 60u) : ((abs_s + 59u) / 60u);
    uint32_t days = mins_total / (24u * 60u);
    uint32_t hours = (mins_total / 60u) % 24u;
    uint32_t mins = mins_total % 60u;
    size_t o = 0;
    if (overdue && o + 1 < cap) { buf[o++] = '+'; }
    if (days > 0) {
        o = status_append_uint(buf, o, cap, days);
        if (o + 1 < cap) { buf[o++] = 'd'; }
        if (o + 1 < cap) { buf[o++] = ' '; }
        o = status_append_uint(buf, o, cap, hours);
        if (o + 1 < cap) { buf[o++] = 'h'; }
    } else {
        if (hours > 0) {
            o = status_append_uint(buf, o, cap, hours);
            if (o + 1 < cap) { buf[o++] = 'h'; }
            if (o + 1 < cap) { buf[o++] = ' '; }
        }
        o = status_append_uint(buf, o, cap, mins);
        if (o + 1 < cap) { buf[o++] = 'm'; }
    }
    buf[o] = '\0';
}

// The days text the watch battery slot carried the last time the watch was on the charger.
// The days are another app's estimate, made at the charge the watch had then. Once the
// watch has been on the charger they are too few, and stay so until a new estimate arrives,
// which can take hours. The watch cannot ask for one, so it shows its percentage alone
// until the slot carries other days (status_row.c shows_battery_days), after a short top-up
// too. Kept on flash, so leaving the watchface after a charge and coming back does not
// bring the old days back.
typedef struct {
    uint8_t len;                      // the text's length, and its bytes
    char text[STATUS_TEXT_EDGE_MAX];  // (every slot carries it at an edge slot's cap)
} StatusBatteryDaysMark;

// Whether the mark is of this carried text (`len` bytes at `value`; the mark keeps and
// compares the first STATUS_TEXT_EDGE_MAX of them).
bool status_battery_days_same(const StatusBatteryDaysMark *mark, const char *value, size_t len);

// Mark the carried text as days from before a charge, while the watch is on the charger.
// True when the mark changed, which is when it is worth writing back.
bool status_battery_days_mark(StatusBatteryDaysMark *mark, const char *value, size_t len);

typedef enum {
    STATUS_ICON_NONE = 0,
    STATUS_ICON_DRAWN_SUN = 1,  // sentinel: watch-drawn sunrise/sunset arrow
    STATUS_ICON_TEMP = 2,
    STATUS_ICON_UV = 3,
    STATUS_ICON_WIND = 4,
    STATUS_ICON_GUST = 5,
    STATUS_ICON_STEPS = 7,
    STATUS_ICON_SLEEP = 8,
    STATUS_ICON_HR = 9,
    STATUS_ICON_DISTANCE = 10,
    STATUS_ICON_AQI = 11,       // air quality (leaf); weather metric, not health-gated
    STATUS_ICON_POLLEN = 12,
    STATUS_ICON_COUNTDOWN = 13,
    STATUS_ICON_PRESSURE = 14,  // TEXT-ONLY: no drawing or bit-mask glyph exists and none
                                // may load — the id only discriminates pressure
                                // from city (both SLOT_TEXT) on the wire, for the
                                // per-kind bold mode (status_threshold.h)
    STATUS_ICON_DEWPOINT = 15,  // droplets; dew point is a temperature, so the
                                // glyph is what separates it from the temp slot.
                                // An id of its own is required even where the
                                // glyph is absent (aplite): a SLOT_TEXT slot with
                                // STATUS_ICON_NONE inherits THRESH_CITY's bold mode
    STATUS_ICON_PHONE_BATTERY = 16,      // phone glyph; the PHONE's charge, baked
                                         // as "NN%" text by the phone (SLOT_TEXT)
    STATUS_ICON_PHONE_BATTERY_PLAIN = 18,
                                // TEXT-ONLY: the phone battery's Text look, for
                                // which no drawing or bit-mask glyph exists and none may
                                // load — exactly like STATUS_ICON_PRESSURE above.
                                // The id is what stops the Text look from
                                // arriving as SLOT_TEXT + STATUS_ICON_NONE, falling
                                // through to THRESH_CITY and silently driving
                                // City's Bold row (status_threshold.h)
    // The weather condition slot (src/pkjs/weather/domain/condition.js): phone-baked SLOT_TEXT
    // whose icon is the condition's glyph, picked per bake.
    // COND_TEXT is its text-only look: no glyph may load, and like PRESSURE above the id
    // keeps it from arriving as TEXT + NONE. Its text may carry a short form after
    // STATUS_TEXT_ALT_SEP ("Partly cloudy" SEP "PCLDY").
    STATUS_ICON_COND_TEXT = 19,
    STATUS_ICON_COND_SUN = 20,
    STATUS_ICON_COND_MOON = 21,
    STATUS_ICON_COND_SUN_CLOUD = 22,
    STATUS_ICON_COND_MOON_CLOUD = 23,
    STATUS_ICON_COND_CLOUD = 24,
    STATUS_ICON_COND_FOG = 25,
    STATUS_ICON_COND_HAZE = 26,
    STATUS_ICON_COND_DRIZZLE = 27,
    STATUS_ICON_COND_RAIN = 28,
    STATUS_ICON_COND_SLEET = 29,
    STATUS_ICON_COND_SNOW = 30,
    STATUS_ICON_COND_HAIL = 31,
    STATUS_ICON_COND_THUNDER = 32,
    STATUS_ICON_COND_WIND = 33,     // the wind glyph, under an id of its own: STATUS_ICON_WIND
                                    // is the wind speed slot's (its bold mode, its pair)
    // Sentinel, like STATUS_ICON_DRAWN_SUN: the watch draws its battery glyph (battery_draw.h)
    // before the Watch battery's text, the Icon + text look of SLOT_LIVE_BATTERY_PCT. Drawn in
    // code: no drawing loads (status_slot_draws_battery).
    STATUS_ICON_DRAWN_BATTERY = 34,
    // TEXT-ONLY, like PRESSURE: the Plugin value slot, a value another app's plugin serves,
    // baked as text by the phone. No drawing exists or loads, and the id keeps the slot from
    // arriving as TEXT + NONE and taking City's bold mode; it has no bold kind of its own
    // (status_threshold.c TEXT_KIND leaves it out) and no short form (status_short_text.h).
    STATUS_ICON_PLUGIN_TEXT = 35,
} StatusIconId;
// Id 6 (STATUS_ICON_PRECIP, removed in 3dae9f4) is a retired hole: never reuse it —
// a pre-3dae9f4 install can still hold a persisted blob referencing it. So is id 17
// (STATUS_ICON_PHONE_BATTERY_CHG, the glyph of a phone that charges: the phone packed it
// in place of id 16 while it charged, until the slot came to show the charge alone). A
// line stored with it draws its text without a glyph until the phone's next bake.
#define STATUS_ICON_MAX STATUS_ICON_PLUGIN_TEXT

// Whether a slot draws the Watch battery's glyph: alone (SLOT_LIVE_BATTERY, the Icon look), or
// before its charge as text (SLOT_LIVE_BATTERY_PCT with STATUS_ICON_DRAWN_BATTERY, the Icon +
// text look). On any other kind the id means nothing.
static inline bool status_slot_draws_battery(uint8_t kind, uint8_t icon) {
    return kind == SLOT_LIVE_BATTERY
        || (kind == SLOT_LIVE_BATTERY_PCT && icon == STATUS_ICON_DRAWN_BATTERY);
}

// The city slot can draw the current weather's glyph before its name: the glyph's id
// (STATUS_ICON_COND_SUN..STATUS_ICON_COND_WIND) with this bit set, so the slot stays the
// city's (SLOT_TEXT + STATUS_ICON_NONE's bold row and word ladder) and loads that glyph.
// The phone sends it to every watch but aplite, whose lean row draws no such glyph.
#define STATUS_ICON_CITY_GLYPH 0x80u
_Static_assert(STATUS_ICON_MAX < STATUS_ICON_CITY_GLYPH, "the city's glyph bit sits above every id");

// Whether an id is one of the weather condition's glyphs: what the condition slot draws, and
// what the city may draw before its name.
static inline bool status_icon_is_weather_glyph(uint8_t icon) {
    return icon >= STATUS_ICON_COND_SUN && icon <= STATUS_ICON_COND_WIND;
}

// Whether a SLOT_TEXT slot's icon byte is the city's: no glyph, or a weather glyph marked
// with STATUS_ICON_CITY_GLYPH.
static inline bool status_icon_is_city(uint8_t icon) {
    return icon == STATUS_ICON_NONE || (icon & STATUS_ICON_CITY_GLYPH) != 0;
}

// Whether a SLOT_TEXT slot's icon byte is the weather condition slot's: its text look or one
// of its glyphs (never the city's, whose bit sits above every id).
static inline bool status_icon_is_condition(uint8_t icon) {
    return icon == STATUS_ICON_COND_TEXT || status_icon_is_weather_glyph(icon);
}

// The glyph an icon byte draws: the id without the city's bit.
static inline uint8_t status_icon_glyph(uint8_t icon) {
    return (uint8_t)(icon & ~STATUS_ICON_CITY_GLYPH);
}

// A SLOT_TEXT value may carry a short form after this byte: "full" SEP "short". The watch
// draws the full form and swaps in the short one where the row would cut the full one
// short, and offers it as the slot's short member where On demand needs the room
// (status_short_text.h). The middle slot has the bytes for both, and an edge slot's weather
// condition too where the line has the room (STATUS_TEXT_EDGE_COND_MAX); any other edge
// slot carries one form. Never in a slot with a wind-direction sentinel
// (status_row_direction.h).
#define STATUS_TEXT_ALT_SEP 0x1F
// Room for the longest short form, five capitals (condition.js: PCLDY, MCLDY): a longer
// one is cut to this many bytes.
#define STATUS_TEXT_ALT_MAX 5

// The full form's length in a SLOT_TEXT value of `len` bytes: the bytes before the
// first STATUS_TEXT_ALT_SEP, or all of them. The short form, if any, is what follows
// the separator.
static inline size_t status_text_full_len(const char *value, size_t len) {
    for (size_t i = 0; i < len; i++) {
        if (value[i] == STATUS_TEXT_ALT_SEP) { return i; }
    }
    return len;
}

typedef struct {
    uint8_t kind;
    uint8_t icon;
    uint8_t value_len;
    const char *value;  // into the blob, NOT NUL-terminated; NULL for a kind that carries
                        // none (status_slot_kind_has_text)
} StatusSlotView;

// Parse a packed line in ONE walk: validates the whole blob and fills all three
// slot views. Returns STATUS_SLOT_COUNT on success, 0 on any malformation.
//
// TWO CONTRACTS the callers depend on:
//  - On a 0 return `out` is PARTIALLY FILLED and its contents are indeterminate.
//    Check the return; never read `out` without it.
//  - Every filled view's `value` points INTO `blob` and is NOT NUL-terminated
//    (see StatusSlotView above). No StatusSlotView may outlive the function that
//    walked it, and no function may re-load the buffer `blob` points at while
//    views into it are still live. That matters on the watch: every status row
//    shares one file-scope blob scratch (status_row.c), so a second load while
//    views are live would silently reinterpret one row's views against another
//    row's bytes.
//
// This replaced a per-index accessor that re-validated the whole blob on every
// call — the draw path walked a three-slot line seven times per row per frame.
int status_line_slots(const uint8_t *blob, size_t len,
                      StatusSlotView out[STATUS_SLOT_COUNT]);

// Wire-check only: true when the blob is a well-formed line. For a caller that
// judges bytes it is not going to read (app_message.c, before persisting).
bool status_line_validate(const uint8_t *blob, size_t len);

// ISO 8601 week number (1-53) for a local calendar date. Integer-only (no FP),
// host-compilable. year: full year (e.g. 2026); yday: 0-based day of year
// (struct tm.tm_yday); wday: 0=Sun..6=Sat (struct tm.tm_wday).
int iso_week(int year, int yday, int wday);
