#pragma once

#include <pebble.h>

enum TimeFont {
    TIME_FONT_ROBOTO = 0,
    TIME_FONT_LECO = 1,
    TIME_FONT_BITHAM = 2,
};

// Wire/flash vocabulary only (CLAY_TOP_VIEW_MODE + Config.top_view_mode) — no C
// reader. Layout code speaks LayoutTier (appendix/view_spec.h), which shares these values.
enum TopViewMode {
    TOP_VIEW_FULL = 0,     // classic 3-row calendar
    TOP_VIEW_COMPACT = 1,  // 2-row calendar + larger status (default)
    TOP_VIEW_NONE = 2,     // no calendar; big time / status / forecast
};

enum HealthMode {
    HEALTH_OFF = 0,     // health view off (default)
    HEALTH_STATUS = 1,  // flick swaps only the bottom status line to health
    HEALTH_ALL = 2,     // flick also swaps the forecast graph to the health graph (beta)
    HEALTH_SLOT = 3,    // health selectable in the regular status bars; no dedicated Health view
};

// Legacy per-slot content enum, superseded by the packed ViewSpec wire byte (decoded
// by view_spec_unpack() in windows/layout.c). Retained only to give the RETIRED
// view_content[] field below meaningful-looking defaults. VC_OFF is only valid for
// the two flick slots (the default view always renders something).
enum ViewContent {
    VC_OFF = 0,              // flick slot disabled / skipped
    VC_FORECAST_FULL = 1,    // 3-row calendar + forecast
    VC_FORECAST_COMPACT = 2, // 2-row calendar + forecast
    VC_FORECAST_NONE = 3,    // no calendar + big forecast
    VC_RADAR = 4,            // big rain radar
    VC_HEALTH_STATUS = 5,    // forecast + health status line
    VC_HEALTH_GRAPH = 6,     // health graph + health status line
};

typedef struct {
    bool celsius;
    bool time_lead_zero;
    bool axis_12h;
    bool start_mon;
    bool prev_week;
    bool show_qt;
    bool show_bt;
    bool show_bt_disconnect;
    bool vibe;
    bool show_am_pm;
    int16_t time_font;             // TimeFont; always in range (config.c normalises it at load)
    GColor color_today;
    GColor color_saturday;
    GColor color_sunday;
    GColor color_us_federal;
    GColor color_time;
    bool day_night_shading;
    int16_t fetch_interval_min;
    uint8_t health_mode;   // enum HealthMode; reinterprets the old bool health_enabled byte (0=off,1=status)
    int16_t rain_countdown_horizon_min;
    uint8_t top_view_mode;   // enum TopViewMode; wire/flash compat only — no C reader.
                             // The active view's tier is pushed by main_window instead
                             // (tier push; see render_active_view).
    bool dual_status;        // RETIRED (superseded by per-slot ViewSpec status); kept for persist offset stability
    // --- flick cycle (v1.7): three composed views + auto-return timer (append-only) ---
    uint8_t view_content[3]; // RETIRED (superseded by view_spec); kept for persist offset stability
    uint8_t view_reset_min;  // minutes of no-flick before returning to the default view; 0 = Never
    // --- adaptive presets (v1.8): packed per-slot ViewSpec bytes (append-only) ---
    uint8_t view_spec[3];    // RETIRED (superseded by the 10-bit view_spec2 below); kept
                             // for persist offset stability — the numeric persist-key
                             // layout is append-only, so this slot must never be reordered
                             // or removed. No C reader (see view_spec2).
    // --- theme (v1.8): dark=0 (default) / light=1 / bw=2 / bw-light=3 — append-only.
    // B&W hardware treats any value other than 1 or 3 as dark (see theme.h); a
    // stray 2 or 3 reaching a B&W watch from a phone previously paired with a
    // color watch is harmless (2 renders dark, 3 renders light).
    uint8_t theme;
    // --- top-strip battery (v1.8): show the battery only below 10%, taking over
    // the top-right slot. Append-only; optional wire tuple (older phones omit it,
    // leaving the memset-zeroed default false). ---
    bool battery_low_only;
    // --- date order (v1.8): the no-calendar date slot renders numeric
    // dd.mm.yy by default, or mm.dd.yy when true. The phone derives it from the
    // holiday country (US -> month-first). Append-only; optional wire tuple
    // (older phones omit it, leaving the memset-zeroed default false = day-first). ---
    bool date_month_first;
    // --- positional status (v1.9): 10-bit packed per-slot ViewSpec (append-only) ---
    // [default, flick1, flick2]; 0 = disabled slot. Supersedes the retired uint8_t
    // view_spec above — the packed value now spans 10 bits
    // (statusLower(0-1) | statusUpper(2-3) | body(4-5) | top(6-7) | tier(8-9)), so it can
    // no longer live in a byte. Appended at the END of the struct to honour the
    // append-only persist offsets; older installs without it keep the seeded default.
    // Decoded by view_spec_unpack().
    uint16_t view_spec2[3];
    // --- health HR scale (v1.10): the user-set BPM window the health graph's HR
    // line is mapped onto, packed lo | (hi << 8). 0 = never set, which
    // hr_scale_resolve() turns into HEALTH_HR_LO/HEALTH_HR_HI. Appended at the END
    // to honour the append-only persist offsets.
    //
    // PBL_HEALTH-guarded: aplite has no sensors and compiles the health graph out
    // entirely, so the field would be dead weight on the platform with the least
    // room. That makes sizeof(Config) 2 B smaller there, which is safe — a config
    // blob is written and read by one install on one platform, never shared.
#if defined(PBL_HEALTH)
    uint16_t hr_scale;
#endif
    // --- larger graph fonts (emery only): step every graph axis label up one Gothic
    // tier (left axes 18 -> 24, hour labels 14 -> 18). ON by default since the tier
    // stopped being an opt-in. Appended at the END to honour the append-only persist
    // offsets -- an upgrader from before the field existed has a shorter stored blob
    // that does not reach this byte, so config_read_or_default()'s seeded default
    // applies, which is the same value the phone sends them once seedDefaults
    // backfills the missing key. An install that stored the field keeps what it
    // stored, so a deliberate opt-out survives.
    //
    // PBL_PLATFORM_EMERY-guarded, for the same reason hr_scale above is PBL_HEALTH-
    // guarded: no other platform can ever read it (every render-side branch is inside
    // the same #ifdef -- 144 px screens have no room, and their graph left axis is
    // already calendar-sized), so elsewhere the field and its dict_find would be dead
    // weight. That is not academic on aplite: the field plus its wire parse measured
    // +48 B of image there, and main builds 21788 B against a 21804 B launch-safety
    // ceiling (scripts/check-aplite-size.sh). Guarding costs every non-emery platform
    // exactly 0 B. A config blob is written and read by one install on one platform,
    // never shared, so a per-platform sizeof(Config) is safe.
#if defined(PBL_PLATFORM_EMERY)
    bool large_graph_font;
#endif
    // --- date slot formats (v1.16): how SLOT_LIVE_DATE prints, one enum per string
    // (date_format.h DateMonthFormat / DateFullFormat; 0 = Auto = the pre-setting
    // behavior). Appended at the END to honour the append-only persist offsets;
    // optional wire tuple CLAY_DATE_FORMAT_UINT8 [month_year, full_date] (older
    // phone builds omit it, leaving the memset-zeroed Auto).
    //
    // !PBL_PLATFORM_APLITE-guarded, the large_graph_font argument above: aplite's
    // frozen status-row twin keeps the hardcoded formats and its settings screen
    // never shows the pickers (the Date edit sheet is thresholds-gated), so there
    // the fields and their wire parse would be dead weight against the launch-size
    // ceiling. A config blob never crosses installs, so a per-platform
    // sizeof(Config) is safe.
#if !defined(PBL_PLATFORM_APLITE)
    uint8_t date_month_format;
    uint8_t date_full_format;
    // --- custom layout v2 (v1.22): each view's EXT word — the high 16 bits of the
    // CLAY_VIEW_n int32 tuple (graph size, top-area size, top-graph kind, Position;
    // view-cycle.js packExt), decoded by view_spec_apply_ext. 0 = "as before v2", so an
    // upgrader's shorter stored blob (which does not reach these bytes) keeps the seeded
    // zeros and renders exactly as it did. Appended at the END (append-only persist
    // offsets). !PBL_PLATFORM_APLITE like the fields above: aplite folds every custom
    // layout to a preset on the phone, and its config_wire arm never reads the high half.
    uint16_t view_ext[3];
    // --- double flick (v2.1): switch views only on the second of two flicks within
    // VIEW_FLICK_PAIR_MS (layout.h view_flick_accept). false = one flick, the behaviour
    // before the option. Wire: bit 8 of CLAY_VIEW_RESET_MIN (config_wire.h VIEW_RESET_DOUBLE_FLICK).
    // Appended at the END (append-only persist offsets): an upgrader's shorter stored blob
    // does not reach this byte, so config_read_or_default()'s seeded false applies until the
    // phone sends the bit. !PBL_PLATFORM_APLITE like the fields above: aplite has no flick.
    // A config blob never crosses installs, so the per-platform sizeof(Config) is safe.
    bool view_double_flick;
#endif
    // --- forecast left axis (v2.2, emery only): bits 1-7 of the CLAY_LARGE_GRAPH_FONT
    // graph-options word as sent (GRAPH_OPT_* below); 0 = every option at its default, today's
    // graph. Appended at the END (append-only persist offsets). It fills the struct's former
    // tail pad, so sizeof(Config) stays 56 B on emery (test/c/config_size_test.c) and an
    // upgrader's stored blob, the full 56 B since emery's Config reached that size, DOES reach
    // this byte: it reads 0 because every stored Config was memset-zeroed, pad included, before
    // its fields were filled (config_parse_wire, persist_set_config's "callers must memset"
    // contract). Only an older, shorter blob does not reach it and keeps the seeded 0. A new
    // writer of a Config must keep that memset, or its stack garbage here reads back as axis
    // options after an upgrade. PBL_PLATFORM_EMERY-guarded for large_graph_font's reason above;
    // a config blob never crosses installs.
#if defined(PBL_PLATFORM_EMERY)
    uint8_t forecast_axis;
#endif
    // --- Daily summary (emery only; docs/adr/0015): CLAY_DAILY_SUMMARY as sent, 4 bits a
    // screen, each its place and its 3 days, and each screen's Weather icons off, Weekdays off,
    // Bold values on and Stack high and low on (daily_summary.h THE SETTING, DAILY_WIRE_*); a word
    // stored before Bold values reads every screen regular, and one stored before Stack high and
    // low every screen's high|low on one line, until the phone sends again. Appended at the END
    // (append-only persist offsets), after forecast_axis; Config stays within persist.c's 64 B
    // compare buffer (test/c/config_size_test.c). An upgrader's shorter stored blob does not reach
    // it and keeps the seeded default, no screen showing it, until the phone sends the setting. It
    // was 16 bits wide in the first builds: their stored blob ends 2 B into it, so it reads back as
    // their 16 bits (little-endian) over the seeded 0, the places and days kept, every screen's
    // icons and weekdays on, until the phone sends the setting again.
#if defined(PBL_PLATFORM_EMERY)
    uint32_t daily_summary;
#endif
} Config;

// Read-only view of the loaded config. Non-NULL from config_load() until
// config_unload() (NULL outside that window) — code on the unload path must not
// call it: watchface.c's deinit() unloads config BEFORE main_window_destroy().
// Only config.c writes the struct; everyone else reads through this pointer.
// Pure: it only reads, and the config changes only inside config.c's calls, so the
// compiler may reuse one call's pointer until the next call or memory write.
const Config *config_get(void) __attribute__((pure));

// The one platform-aware accessor for the emery-only field above: constant false
// everywhere else, so call-site branches fold away and non-emery platforms still pay
// exactly 0 B (the aplite ceiling argument above). Call sites need no #ifdef of their
// own -- this is the single place that knows the field only exists on emery.
static inline bool config_large_graph_font(void) {
#if defined(PBL_PLATFORM_EMERY)
    // emery: the only platform with the field (and the settings-UI row).
    return config_get()->large_graph_font;
#else
    return false;
#endif
}

// The CLAY_LARGE_GRAPH_FONT graph-options word, which only emery reads (every other watch
// skips the key): bit 0 Larger graph fonts (Config.large_graph_font); bits 1-7 the forecast's
// left axis, kept as sent in Config.forecast_axis. Bits 2-3 are one code: 00 the hi/lo
// numbers on the axis (beside the axis line, left of the graph: today), 01 on the graph, 10
// off (11 reads as off: any nonzero code takes the whole left axis away -- no strip, no axis
// line -- and only exactly 01 draws numbers on the graph). The axis line and the numbers'
// outline are implied by that code (the line iff on the axis, the outline iff on the graph):
// bits 1 and 4, their retired options (a dev build's "Axis line" off and "Number outline"
// off), are reserved -- never sent, never read -- and the other bits keep their places, so a
// dev watch's stored Config reads right. Bits 6-7 are reserved (sent 0). Lockstep with
// src/pkjs/forecast-graphs/domain/forecast-axis.js BIT / AXIS_MASK, pinned by test/forecast-graphs/domain/forecast-axis.test.js.
#define GRAPH_OPT_LARGE_FONT    0x01
#define GRAPH_OPT_NUMS_MASK     0x0C   // the hi/lo numbers' code
#define GRAPH_OPT_NUMS_GRAPH    0x04   // ...on the graph, under / over the points they name
#define GRAPH_OPT_NUMS_OFF      0x08   // ...off
#define GRAPH_OPT_SCALE_NUMS    0x20   // the numbers name the temperature scale's ends
#define GRAPH_OPT_AXIS_MASK     0xFE   // bits 1-7: Config.forecast_axis

// The left-axis options, the config_large_graph_font pattern: constant 0 (every option at its
// default, today's graph) off emery, so call-site branches fold away there.
static inline uint8_t config_forecast_axis(void) {
#if defined(PBL_PLATFORM_EMERY)
    // emery: the only platform with the field (and the settings rows).
    return config_get()->forecast_axis;
#else
    return 0;
#endif
}

void config_load();

void config_refresh();

void config_unload();

int config_localize_temp(int temp_f);

int config_format_time(char *s, size_t maxsize, const struct tm * tm_p);

int config_axis_hour(int hour);

// Index of the calendar box holding today's date, for a calendar of
// `calendar_rows` rows (3 = full, else compact). The prev-week offset applies
// only to the 3-row calendar — compact is always current-week-first (matches
// the phone's holiday-mask anchor).
int config_n_today(uint8_t calendar_rows);

GFont config_time_font();

bool config_highlight_sundays();

bool config_highlight_saturdays();
