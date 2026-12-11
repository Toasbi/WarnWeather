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
// A weather condition's text, in any slot: its name with the short form after it, 20 bytes at the
// longest ("Partly cloudy" SEP "P.cldy", 13 + 1 + STATUS_TEXT_ALT_MAX), a byte more than the
// middle slot's room. The middle carries it whole: its line still fits STATUS_LINE_MAX_BYTES
// beside two edge slots. An edge slot carries it while the whole line still fits (the phone
// checks: status-line-catalog.js widenEdges), so a side slot shows the whole name beside an
// empty or a short middle (status_row_layout.h status_row_swap_short_forms).
#define STATUS_TEXT_COND_MAX 20
_Static_assert(3 * STATUS_SLOT_COUNT + 2 * STATUS_TEXT_EDGE_MAX + STATUS_TEXT_COND_MAX
                   <= STATUS_LINE_MAX_BYTES,
               "a condition's middle fits its line beside two full edges");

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
    // The Plugin value slot: values other apps' plugins serve, in the user's words, baked as
    // text by the phone. The kind says whose slot it is, so its icon is any drawing (NONE for
    // the Text look) and takes no other slot's bold kind or short form. Its text may hold time
    // marks the watch writes as countdowns each minute (time_until.h). The phone never sends it
    // to aplite, whose lean row has no countdown: there the slot stays SLOT_TEXT with the
    // Plugin value's own icon ids (status_icon_is_plugin_value).
    SLOT_PLUGIN_TEXT = 11,
} StatusSlotKind;
// Kind 11 was the Alerts slot on the unreleased 1.24 branch, which never shipped: no install
// holds a line with it.
#define STATUS_SLOT_KIND_MAX SLOT_PLUGIN_TEXT

// Whether a kind's slot carries value bytes: a text slot, the Plugin value's, and the watch
// battery as text (SLOT_LIVE_BATTERY_PCT). Into that one the phone may bake the days the
// watch has left, another app's estimate (src/pkjs/status-bars/domain/battery-days.js); zero
// bytes there is the percentage alone, as every watch before knew the kind. Every other kind
// carries none, and a line that gives it some is malformed.
static inline bool status_slot_kind_has_text(uint8_t kind) {
    return kind == SLOT_TEXT || kind == SLOT_PLUGIN_TEXT || kind == SLOT_LIVE_BATTERY_PCT;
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
    // STATUS_TEXT_ALT_SEP ("Partly cloudy" SEP "P.cldy").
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
    // arriving as TEXT + NONE and taking City's bold mode; its bold kind is the Plugin
    // value's own (status_icon_is_plugin_value), and it has no short form
    // (status_short_text.h).
    STATUS_ICON_PLUGIN_TEXT = 35,
    // The Plugin value slot's icons (its dialog's Icon row), drawn before the value's text, or
    // alone in the Icon look, which the phone sends with no text. The
    // phone sends a pair's off form while the value is off, too old or not read: Switch, Wi-Fi,
    // Bluetooth and the Stopwatch turn with a value that is on or off (the Stopwatch's off form
    // is the paused one, which a paused Timer countdown draws too). Plug, Phone, Calendar, Tide
    // and the countdowns' icons (Pomodoro, Countdowns' flag, Flights' plane, Train, Football,
    // Parcel) stay the same.
    // Bluetooth, Phone and Calendar draw the watch's Bluetooth, phone and countdown drawings
    // under ids of their own (scripts/pixel-icons/icons.json), so the slot takes none of those
    // slots' bold kinds or short forms (status_short_text.h): every id here is the Plugin
    // value's, as PLUGIN_TEXT is (status_icon_is_plugin_value). An icon added later goes
    // right after PV_PARCEL, where that range ends: 54 to 63 are kept for them.
    STATUS_ICON_PV_SWITCH = 36,
    STATUS_ICON_PV_SWITCH_OFF = 37,
    STATUS_ICON_PV_WIFI = 38,
    STATUS_ICON_PV_WIFI_OFF = 39,
    STATUS_ICON_PV_BT = 40,
    STATUS_ICON_PV_BT_OFF = 41,
    STATUS_ICON_PV_PLUG = 42,
    STATUS_ICON_PV_PHONE = 43,
    STATUS_ICON_PV_CALENDAR = 44,
    STATUS_ICON_PV_TIDE = 45,
    STATUS_ICON_PV_TIMER = 46,
    STATUS_ICON_PV_TIMER_PAUSED = 47,
    STATUS_ICON_PV_POMODORO = 48,
    STATUS_ICON_PV_FLAG = 49,
    STATUS_ICON_PV_PLANE = 50,
    STATUS_ICON_PV_TRAIN = 51,
    STATUS_ICON_PV_BALL = 52,
    STATUS_ICON_PV_PARCEL = 53,
    // The sun and moon slots (status-line-catalog.js 'moon', 'dayLength', and 'sun' while its
    // Shows is Dawn and dusk or Both): phone-baked SLOT_TEXT, worked out on the phone at every
    // bake. Each shares the Sun slot's bold kind (status_icon_is_sky) and has no short form
    // (status_short_text.h).
    // The Moon phase slot draws the phase as the user sees the moon (the phone mirrors it south
    // of the equator), or none in its Text look (MOON_TEXT, which keeps it off TEXT + NONE).
    STATUS_ICON_MOON_NEW = 64,
    STATUS_ICON_MOON_WAX_CRES = 65,
    STATUS_ICON_MOON_FIRST_QTR = 66,
    STATUS_ICON_MOON_WAX_GIB = 67,
    STATUS_ICON_MOON_FULL = 68,
    STATUS_ICON_MOON_WAN_GIB = 69,
    STATUS_ICON_MOON_LAST_QTR = 70,
    STATUS_ICON_MOON_WAN_CRES = 71,
    STATUS_ICON_MOON_TEXT = 72,
    // The next civil dawn or dusk (the Sunrise/sunset slot's Shows: Dawn and dusk, and Both), its
    // drawing saying which. Day length draws the Clear sun's drawing under an id of its own
    // (scripts/pixel-icons/icons.json).
    STATUS_ICON_DAWN = 73,
    STATUS_ICON_DUSK = 74,
    STATUS_ICON_DAY_LENGTH = 75,
    // Sentinels, like STATUS_ICON_DRAWN_SUN: the watch-drawn sunrise/sunset arrow, pointing the
    // way the phone names rather than the way the forecast's next sun event does. The
    // Sunrise/sunset slot sends them while its Shows is Both and a sunrise or sunset comes next,
    // which the phone works out at every bake. No drawing loads (status_icon_draws_sun_arrow).
    STATUS_ICON_DRAWN_SUNRISE = 76,
    STATUS_ICON_DRAWN_SUNSET = 77,
} StatusIconId;
// Id 6 (STATUS_ICON_PRECIP, removed in 3dae9f4) is a retired hole: never reuse it —
// a pre-3dae9f4 install can still hold a persisted blob referencing it. So is id 17
// (STATUS_ICON_PHONE_BATTERY_CHG, the glyph of a phone that charges: the phone packed it
// in place of id 16 while it charged, until the slot came to show the charge alone). A
// line stored with it draws its text without a glyph until the phone's next bake.
#define STATUS_ICON_MAX STATUS_ICON_DRAWN_SUNSET

// Whether a slot draws the sunrise/sunset arrow in place of a drawing (status_row.c draw_arrow):
// DRAWN_SUN, or one of the two the phone points.
static inline bool status_icon_draws_sun_arrow(uint8_t icon) {
    return icon == STATUS_ICON_DRAWN_SUN || icon == STATUS_ICON_DRAWN_SUNRISE
        || icon == STATUS_ICON_DRAWN_SUNSET;
}

// Whether the sunrise/sunset arrow points up, to a sunrise: DRAWN_SUN's points the way the
// forecast's next sun event does (`start_type`, the persisted SUN_EVENTS start: 0 for a
// sunrise), DRAWN_SUNRISE's and DRAWN_SUNSET's the way the phone named.
static inline bool status_sun_arrow_up(uint8_t icon, int start_type) {
    return icon == STATUS_ICON_DRAWN_SUN ? start_type == 0 : icon == STATUS_ICON_DRAWN_SUNRISE;
}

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

// Whether a SLOT_TEXT slot's icon byte is the Plugin value slot's: its text-only id or one of
// its icons, which run on from it.
static inline bool status_icon_is_plugin_value(uint8_t icon) {
    return icon >= STATUS_ICON_PLUGIN_TEXT && icon <= STATUS_ICON_PV_PARCEL;
}

// Whether a SLOT_TEXT slot's icon byte is a sun or moon slot's: the Moon phase's, the dawn's and
// the dusk's, Day length's and the arrows the phone points, which run from the new moon to the
// sunset's arrow. DRAWN_SUN takes the same kind through status_threshold.c's table.
static inline bool status_icon_is_sky(uint8_t icon) {
    return icon >= STATUS_ICON_MOON_NEW && icon <= STATUS_ICON_DRAWN_SUNSET;
}

// The glyph an icon byte draws: the id without the city's bit.
static inline uint8_t status_icon_glyph(uint8_t icon) {
    return (uint8_t)(icon & ~STATUS_ICON_CITY_GLYPH);
}

// A SLOT_TEXT value may carry a short form after this byte: "full" SEP "short". The watch
// draws the full form and swaps in the short one where the row would cut the full one
// short, and offers it as the slot's short member where On demand needs the room
// (status_short_text.h). The middle slot's weather condition has the bytes for both, and an
// edge slot's too where the line has the room (STATUS_TEXT_COND_MAX); any other edge slot
// carries one form. Never in a slot with a wind-direction sentinel (status_row_direction.h).
#define STATUS_TEXT_ALT_SEP 0x1F
// Room for the longest short form, 6 bytes (condition.js: P.cldy, M.cldy, Frz rn): a longer
// one is cut to the slot's room for it (status_row_slot.h STATUS_ROW_ALT_MAX).
#define STATUS_TEXT_ALT_MAX 6

// The full form's length in a SLOT_TEXT value of `len` bytes: the bytes before the
// first STATUS_TEXT_ALT_SEP, or all of them. The short form, if any, is what follows
// the separator.
static inline size_t status_text_full_len(const char *value, size_t len) {
    for (size_t i = 0; i < len; i++) {
        if (value[i] == STATUS_TEXT_ALT_SEP) { return i; }
    }
    return len;
}

// Today's high and low (status-line-catalog.js 'highLow', on the Pebble Time 2 only): the marks
// the phone puts before the high and before the low, in whose place the watch draws a triangle
// pointing up and one pointing down (status_text_marks.h). Below 0x20 and clear of the wind
// sentinel (0x01..0x10) and the time, battery and short-form marks (0x1B..0x1F), so the line
// stays well-formed UTF-8 and no other reader takes them for its own.
#define STATUS_TEXT_MARK_HIGH 0x11
#define STATUS_TEXT_MARK_LOW 0x12

// A slot's Icon pick (the Icon row of its item's dialog on the settings page): the drawing the
// user picked for every slot of that item, which the slot draws in place of its own. A live
// slot's kind says whose slot it is (status_threshold.c), so its pick rides its icon byte. A text
// slot's icon byte says whose slot it is (its bold kind, its short forms, its text cap), so it
// keeps the slot's own id, and the pick rides its kind byte: this bit with the drawing's id, for
// a slot that is SLOT_TEXT. Read on every watch but aplite (WW_SLOT_ICONS), whose walk refuses
// the bit as a kind past STATUS_SLOT_KIND_MAX: the phone sends it no pick.
#define STATUS_KIND_DRAWN 0x80u
_Static_assert(STATUS_SLOT_KIND_MAX < STATUS_KIND_DRAWN && STATUS_ICON_MAX < STATUS_KIND_DRAWN,
               "the drawn bit sits above every kind, and the bits below it hold every id");

typedef struct {
    uint8_t kind;
    uint8_t icon;       // the slot's own id: whose slot a text slot is
    uint8_t value_len;
#if defined(WW_SLOT_ICONS)
    uint8_t drawn;      // the drawing the slot draws: its icon, or its Icon pick
                        // (STATUS_KIND_DRAWN). Not on aplite, whose lean row draws the icon
#endif
    const char *value;  // into the blob, NOT NUL-terminated; NULL for a kind that carries
                        // none (status_slot_kind_has_text)
} StatusSlotView;

#if defined(WW_SLOT_ICONS)
_Static_assert(offsetof(StatusSlotView, kind) == 0 && offsetof(StatusSlotView, drawn) == 3,
               "the slot's head is its first four bytes, no padding: status_row.c signs it whole");

// The drawing a slot loads (status_row.c glyph_wanted): its Icon pick or its own icon, none for
// an empty slot. Everything else a slot is keeps reading its icon: its bold kind, its short
// forms, the sun arrow and the battery glyph.
static inline uint8_t status_slot_drawing(const StatusSlotView *slot) {
    return slot->kind != SLOT_EMPTY ? slot->drawn : STATUS_ICON_NONE;
}
#endif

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

// Whether the `len` bytes at `s` are well-formed UTF-8, every byte of them, in shortest form and
// of Unicode scalar values only: a slot's text, and a countdown alert's (countdown.c).
bool status_text_utf8_ok(const uint8_t *s, size_t len);

// Wire-check only: true when the blob is a well-formed line. For a caller that
// judges bytes it is not going to read (app_message.c, before persisting).
bool status_line_validate(const uint8_t *blob, size_t len);

// ISO 8601 week number (1-53) for a local calendar date. Integer-only (no FP),
// host-compilable. year: full year (e.g. 2026); yday: 0-based day of year
// (struct tm.tm_yday); wday: 0=Sun..6=Sat (struct tm.tm_wday).
int iso_week(int year, int yday, int wday);
