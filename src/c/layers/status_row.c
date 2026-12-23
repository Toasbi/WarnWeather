#include "status_row.h"
#include "status_row_icons.h"
#include "status_row_direction.h"
#include "c/appendix/status_row_layout.h"
#include "status_highlight.h"
#include "battery_draw.h"
#include "layer_util.h"
#include "../appendix/persist.h"
#include "../appendix/config.h"
#include "../appendix/date_format.h"
#include "../appendix/theme.h"
#include "../appendix/status_threshold.h"
#include "../appendix/time_until.h"
#include "../appendix/countdown.h"
#include "../appendix/alert_flick.h"
#include "../appendix/view_spec.h"   // LayoutTier (row_font)
#include "../services/watch_services.h"
#include "status_on_demand.h"
#include "status_row_slot.h"
#include "status_sig.h"
#include "paint_scratch.h"
#if defined(PBL_HEALTH)
#include "../services/health_summary.h"
#include "../services/health.h"
#endif
#if defined(WW_HIGH_LOW)
#include "../appendix/status_text_marks.h"
#endif
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// Never compiled on aplite — wscript builds status_row_aplite.c in its place — and
// every other platform has all three features, so nothing below is guarded on them, nor
// on PBL_PLATFORM_APLITE.
#if !defined(WW_ON_DEMAND) || !defined(WW_THRESHOLD_HIGHLIGHT) || !defined(WW_SLOT_ICONS)
#error "status_row.c needs WW_ON_DEMAND, WW_THRESHOLD_HIGHLIGHT and WW_SLOT_ICONS; aplite builds its twin"
#endif

#define STATUS_ROW_MARGIN 2
// Icon height as a fraction of the status text's content height. Bumped 5/9 -> 6/9
// (~2/3) so the glyphs read heftier at every tier (they were noticeably timid at 5/9);
// still capped at the row band via ICON_BAND_MARGIN. One knob — tune for weight.
#define ICON_RATIO_NUM 6
#define ICON_RATIO_DEN 9
// The top strip abuts the calendar/date, so its glyphs use a smaller ratio than the
// weather/health rows to avoid crowding the month text — the third (smallest) size.
#define TOP_ICON_RATIO_NUM 5
#define TOP_ICON_RATIO_DEN 9
#define ICON_BAND_MARGIN 2

#ifdef PBL_PLATFORM_EMERY
#define ARROW_H 10
#define ARROW_HEAD_H 4
#define ARROW_HEAD_W 3
#define ARROW_W 8
#else
#define ARROW_H 8
#define ARROW_HEAD_H 3
#define ARROW_HEAD_W 2
#define ARROW_W 6
#endif

// The row's glyphs: each slot's, and with the countdown alerts each slot's countdown's that
// sits after its text (glyphs[STATUS_SLOT_COUNT + i]).
#if defined(WW_COUNTDOWNS)
#define ROW_GLYPHS (2 * STATUS_SLOT_COUNT)
#else
#define ROW_GLYPHS STATUS_SLOT_COUNT
#endif

struct StatusRow {
    uint8_t line_id;
    uint8_t tier;
    GRect bounds;
    bool full_date;
    StatusIcon glyphs[ROW_GLYPHS];
    uint8_t glyph_icons[ROW_GLYPHS];
    int16_t glyph_h;
    GColor glyph_fg;
    uint16_t content_sig;
    // The health readings its slots show (health_summary.h HEALTH_SUMMARY_*), as of the
    // last refresh: what the minute handler reads for this row (status_row_live_health).
    uint8_t live_health;
    // Whether a slot holds a countdown (time_until.h), or a countdown alert of its bar has not
    // ended (countdown.h), as of the last refresh: while one does, the row is refreshed on the
    // minute tick (status_row_ticks).
    bool counts_down;
#if defined(WW_COUNTDOWNS)
    // Whether a countdown alert the row shows counts in seconds, as of the last refresh
    // (status_row_counts_seconds).
    bool in_seconds;
#endif
#if defined(WW_ALERT_FLICK)
    // The big alerts the row shows, as of the last refresh (status_row_flick_shown).
    uint32_t flick;
#endif
    // On demand: the items' glyph cache, and whether any item sits on this row's
    // bar, which every refresh reads from the blob (status_on_demand_fold).
    StatusOnDemandRow od;
};

// A pass's buffers, in the shared paint scratch (paint_scratch.h StatusRowPass): every
// refresh and draw loads them at its start and is done with them when it returns.
// Main-app drawing and refresh callbacks are serialized, so all row instances can
// reuse them without retaining expanded copies of their packed blobs. The
// resolved slot TEXT has no such shared buffer: it rides the caller's transient
// StatusRowSlot, so a pass takes exactly the slots it needs — all three to fold or
// paint a row.
//  - s_blob_scratch: the line's packed blob.
//  - s_thresh_scratch: the threshold-highlight settings blob (CLAY_THRESHOLDS_UINT8),
//    reloaded per refresh/draw like the packed line blobs and normalized to the full
//    layout as it loads (status_threshold_normalize: whatever is stored, or nothing).
//  - s_od_pass: one draw's On demand pass (status_on_demand.h): the resolved items,
//    their measures and the layout. Too big for the app stack beside the rest of a
//    draw.
//  - s_step_text (emery): the copy of Today's high and low a draw shortens step by step to
//    measure them (swap_in_short_forms), off the stack its measures go deep on.
#define s_blob_scratch (g_paint_scratch.row.blob)
#define s_thresh_scratch (g_paint_scratch.row.thresh)
#define s_od_pass (g_paint_scratch.row.od)
#if defined(WW_HIGH_LOW)
#define s_step_text (g_paint_scratch.row.step_text)
#endif
// Packed weather threshold-levels value (STATUS_LEVELS_UINT8, 2 wire bytes LE —
// UV rides bits 8-9), reloaded once per refresh/draw pass alongside the blob
// above (persist_get_status_levels() is persist_exists + persist_read_int;
// reading it once per pass instead of once per weather slot avoids redundant
// flash-backed reads across a row).
static int s_levels_word;

#if defined(WW_COUNTDOWNS)
// The countdown alerts of a pass's bar (countdown.h), loaded with its line (load_pass): the
// stored entries, in the scratch beside the line; the moment every text of the pass is
// written at, and its day; and the ones the bar shows (countdown_place), none on a row
// without a line.
#define s_cd_blob (g_paint_scratch.row.countdowns)
static int s_cd_len;
static uint32_t s_cd_now;
static int32_t s_cd_today;
static CountdownRow s_cd;
#if defined(WW_ALERT_FLICK)
// emery: the slots whose countdown a flick shrank to its icon (countdown_shrunk) where it would
// stand in for the slot: its icon leads the slot's own content (cd_lead_w), which shows again.
static uint8_t s_cd_lead;
// emery: the pass's countdowns that are big alerts (countdown_flick), shown in full or shrunk:
// bit i for entry i, as status_row_flick_shown reports them, with STATUS_ROW_FLICK_SHRINKS.
static uint32_t s_cd_flick;
#endif

// The countdown slot `i` holds this pass, into `e`; false for none.
static bool cd_entry(int i, CountdownEntry *e) {
    return s_cd.held[i] && countdown_at(s_cd_blob, (size_t)s_cd_len, s_cd.held[i] - 1, e);
}

// Place the bar's countdowns, and stand each in for its slot, as a view of COUNTDOWN_SLOT_KIND,
// where it replaces the slot's text or the slot has none.
static void load_countdowns(uint8_t line_id, StatusSlotView views[STATUS_SLOT_COUNT]) {
    s_cd_now = (uint32_t)watch_services_now();
    const struct tm today = watch_services_localtime();
    s_cd_today = time_until_day_of(today.tm_year + 1900, today.tm_yday);
    s_cd_len = persist_get_countdown_entries(s_cd_blob, sizeof(s_cd_blob));
#if defined(WW_ALERT_FLICK)
    // emery: the big alerts as a flick left them (alert_flick.h): a dismissed one is left out, so
    // its slot shows its own text or an entry that waited, and a shrunk one shows its icon alone.
    // While Double flick to dismiss is off (the extra cells, behind the blob) a dismissed one shows
    // too.
    const AlertFlickStore *flicked = alert_flick_live();
    const bool dismiss = status_threshold_flick_dismisses(s_thresh_scratch + THRESH_SETTINGS_BYTES);
    countdown_place(s_cd_blob, (size_t)s_cd_len, line_id, s_cd_now,
                    alert_flick_skip(flicked, s_cd_blob, (size_t)s_cd_len, dismiss), &s_cd);
#else
    countdown_place(s_cd_blob, (size_t)s_cd_len, line_id, s_cd_now, 0, &s_cd);
#endif
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        CountdownEntry e;
        if (!cd_entry(i, &e)) { continue; }
        const bool replaces = (e.flags & COUNTDOWN_REPLACE) || views[i].kind == SLOT_EMPTY;
#if defined(WW_ALERT_FLICK)
        // emery: a big alert, reported to the flick (status_row_flick_shown), and shrunk where a
        // flick left it so: a countdown that is none reads in full (alert_flick_countdown). One
        // that a flick shrinks (alert_flick_shrinks) is reported as such.
        if (countdown_flick(&e) != COUNTDOWN_FLICK_NONE) {
            s_cd_flick |= 1u << (s_cd.held[i] - 1);
            if (alert_flick_countdown(flicked, &e) == ALERT_ICON) {
                s_cd.shrunk |= (uint8_t)(1u << i);
                s_cd_lead |= (uint8_t)(replaces << i);
                continue;
            }
            if (alert_flick_shrinks(flicked, &e)) { s_cd_flick |= STATUS_ROW_FLICK_SHRINKS; }
        }
#endif
        if (replaces) {
            views[i] = (StatusSlotView) { .kind = COUNTDOWN_SLOT_KIND, .icon = e.icon,
                .value_len = (uint8_t)(COUNTDOWN_HEAD_BYTES + e.len), .drawn = e.icon,
                .value = e.text - COUNTDOWN_HEAD_BYTES };
        }
    }
}

#if defined(WW_ALERT_FLICK)
_Static_assert(COUNTDOWN_ENTRIES_MAX_BYTES / COUNTDOWN_HEAD_BYTES < 29,
               "an entry's bit in status_row_flick_shown is one of STATUS_ROW_FLICK_ENTRIES");
#endif
#endif

// The sunrise/sunset arrow, turned for the wind-direction arrow too: one GPath every
// row shares. It is a static value, never allocated: draw_arrow sets its rotation and
// offset before each draw, the only fields a draw changes.
// (The aplite twin draws its sun arrow from primitive lines instead.)
static GPoint s_arrow_points[] = {
    {0, -ARROW_H / 2},
    {0, ARROW_H / 2 - ARROW_HEAD_H},
    {-ARROW_HEAD_W, ARROW_H / 2 - ARROW_HEAD_H},
    {0, ARROW_H / 2},
    {ARROW_HEAD_W, ARROW_H / 2 - ARROW_HEAD_H},
    {0, ARROW_H / 2 - ARROW_HEAD_H}
};
static GPath s_arrow = {
    .num_points = ARRAY_LENGTH(s_arrow_points),
    .points = s_arrow_points,
};

uint16_t sig_fold(uint16_t sig, const uint8_t *data, size_t len) {
    for (size_t i = 0; i < len; i++) {
        sig = (uint16_t)((sig * 31) + data[i]);
    }
    return sig;
}

// The row's font, and with `bold` its bold sibling, which a slot whose threshold is
// crossed draws in (the calendar's today-highlight pattern, CALENDAR_FONT_KEY_BOLD,
// applied to slots). Two sizes per platform: the large one, the top strip's own
// (STATUS_TOP_TIER_FONT_KEY), on the top strip and on a compact or none-tier row
// (windows/layout.c STATUS_LARGE_FONT_H), and the full tier's on the full-tier rows (the
// top strip renders the full tier but must not share its size). The Gothic bolds share
// their regular siblings' metrics (MEASURED for 18 in weather_status_layer.c; nominal
// size == content height family-wide), so the seat, cap-centre and box math are
// untouched — only glyph WIDTHS change, which is why a crossed slot must measure with
// the same font it draws.
static GFont row_font(const StatusRow *row, bool bold) {
    static const char *const KEYS[2][2] = {
        { STATUS_FULL_TIER_FONT_KEY, STATUS_FULL_TIER_FONT_KEY_BOLD },
        { STATUS_TOP_TIER_FONT_KEY, STATUS_TOP_TIER_FONT_KEY_BOLD },
    };
#if defined(PBL_ROUND)
    // round: the strip stands where the circle is narrowest, so it takes the smaller size; the
    // other rows theirs as anywhere (windows/layout_round.c).
    const bool large = row->line_id != STATUS_LINE_TOP
        && (row->tier == LAYOUT_TIER_COMPACT || row->tier == LAYOUT_TIER_NONE);
#else
    const bool large = row->line_id == STATUS_LINE_TOP || row->tier == LAYOUT_TIER_COMPACT
        || row->tier == LAYOUT_TIER_NONE;
#endif
    return fonts_get_system_font(KEYS[large][bold]);
}

// The date into `buf`, and into `alt` its short form: the shorter format of the list its
// format falls back to where the slot cannot show it whole (date_format.h date_format_slot),
// "" where none is shorter. Both from one read of the clock, so they agree across midnight;
// the watch formats both, so they cost no wire byte. Calendar views already show the day, so
// the slot carries month + year there; without a calendar it carries the full date, in the
// user's chosen format (Date slot edit sheet), day and month in the phone's order
// (config.date_month_first, US -> month first), not the watch system locale.
static void format_status_date(bool full_date, char *buf, size_t cap, char *alt,
                               size_t alt_cap) {
    struct tm tm_now = watch_services_localtime();
    const Config *cfg = config_get();
    const uint8_t fmt = !cfg ? (full_date ? DATE_FULL_AUTO : DATE_MONTH_AUTO)
        : full_date ? cfg->date_full_format : cfg->date_month_format;
    date_format_slot(buf, cap, alt, alt_cap, &tm_now, full_date, fmt, cfg && cfg->date_month_first);
}

#if defined(PBL_HEALTH)
// Shared walked-distance formatter for both distance slot kinds. Integer-only
// (no FP): km = metres/100 tenths, mi = metres*10/1609 tenths, each clamped to
// 999 tenths (99.9). The unit comes from the packed slot kind the phone chose
// (SLOT_LIVE_DISTANCE = km, SLOT_LIVE_DISTANCE_MI = mi), NOT the firmware system
// Units setting, so the in-app Distance choice drives it.
static void format_distance_value(char *buf, size_t cap, bool imperial) {
    int m = health_summary_distance_m();
    if (m < 0) { snprintf(buf, cap, "--"); return; }
    int tenths;
    if (imperial && m > (999 * 1609) / 10) {
        tenths = 999;
    } else {
        tenths = imperial ? (m * 10) / 1609 : m / 100;
        if (tenths > 999) { tenths = 999; }
    }
    snprintf(buf, cap, "%d.%d%s", tenths / 10, tenths % 10, imperial ? "mi" : "km");
}
#endif

static void format_live_value(uint8_t kind, char *buf, size_t cap) {
    switch (kind) {
        case SLOT_LIVE_WEEK: {
            struct tm tm_now = watch_services_localtime();
            snprintf(buf, cap, "W%d",
                     iso_week(tm_now.tm_year + 1900, tm_now.tm_yday, tm_now.tm_wday));
            return;
        }
        // Not health data: state read on-device like the glyph battery slot
        // (SLOT_LIVE_BATTERY), which renders icon-only; this kind renders text.
        case SLOT_LIVE_BATTERY_PCT:
            snprintf(buf, cap, "%d%%", watch_services_battery_state().charge_percent);
            return;
#if defined(PBL_HEALTH)
        case SLOT_LIVE_STEPS: {
            int steps = health_summary_steps();
            if (steps < 0) { steps = 0; }
            if (steps > 999999) { steps = 999999; }
            if (steps < 1000) {
                snprintf(buf, cap, "%d", steps);
            } else {
                // Abbreviate to thousands with one decimal (integer math, no
                // float): 1150 -> "1.1k", 12345 -> "12.3k". Whole thousands drop
                // the ".0" ("5k"), matching the graph's step_mark_label. Truncates
                // rather than rounds so a live count never overstates progress.
                int tk = steps / 100;          // tenths of a thousand (max 9999)
                if (tk % 10 == 0) {
                    snprintf(buf, cap, "%dk", tk / 10);
                } else {
                    snprintf(buf, cap, "%d.%dk", tk / 10, tk % 10);
                }
            }
            return;
        }
        case SLOT_LIVE_SLEEP: {
            int secs = health_summary_sleep_seconds();
            if (secs <= 0) { snprintf(buf, cap, "--"); return; }
            int hours = secs / 3600;
            int mins = (secs % 3600) / 60;
            if (hours > 99) { hours = 99; }
            snprintf(buf, cap, "%dh%02d", hours, mins);
            return;
        }
        case SLOT_LIVE_HR: {
            int bpm = health_summary_hr_bpm();
            if (bpm <= 0) { snprintf(buf, cap, "--"); return; }
            if (bpm > 999) { bpm = 999; }
            snprintf(buf, cap, "%d", bpm);
            return;
        }
        case SLOT_LIVE_DISTANCE:
            format_distance_value(buf, cap, false);
            return;
        case SLOT_LIVE_DISTANCE_MI:
            format_distance_value(buf, cap, true);
            return;
#endif
        default:
            snprintf(buf, cap, "--");
            return;
    }
}

// The phone-battery slots. Two icon ids mark a slot whose text the PHONE baked
// from its OWN charge; there is no kind-level marker, the kind is plain SLOT_TEXT
// exactly like a city name, so the icon id is the only discriminator. Id 16 is the
// phone battery with its phone glyph; id 18 is its Text look, which draws none.
static bool is_phone_battery_slot(const StatusSlotView *slot) {
    return slot->kind == SLOT_TEXT
        && (slot->icon == STATUS_ICON_PHONE_BATTERY
            || slot->icon == STATUS_ICON_PHONE_BATTERY_PLAIN);
}

// Copy `n` bytes of `src` into `buf` as a string, cut to its `cap`.
static void copy_text(char *buf, size_t cap, const char *src, size_t n) {
    if (n > cap - 1) { n = cap - 1; }
    memcpy(buf, src, n);
    buf[n] = '\0';
}

// Whether the watch battery's percentage slot carries the days the watch has left (the
// phone bakes another app's estimate into it, status_line.h status_slot_kind_has_text),
// alone or with the place of the percentage beside them (STATUS_BATTERY_PCT_MARK).
static bool carries_battery_days(const StatusSlotView *slot) {
    return slot->kind == SLOT_LIVE_BATTERY_PCT && slot->value_len > 0;
}

// The days from before a charge (status_line.h StatusBatteryDaysMark): read from flash at
// their first use, written back when they move. One for the face: every slot that shows the
// watch battery carries the same bytes (the phone bakes them at an edge slot's cap).
static StatusBatteryDaysMark s_days_mark;
static bool s_days_mark_read;

// Whether the watch is on the charger, which the days were estimated without.
static bool on_charger(void) {
    const BatteryChargeState bs = watch_services_battery_state();
    return bs.is_charging || bs.is_plugged;
}

// Mark the days a row's watch battery slot carries while the watch is on the charger, so
// they stay hidden once it is off. Run by the refresh before it resolves the slots, which
// is also where the mark is first read.
static void track_battery_days(const StatusSlotView *views) {
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        if (!carries_battery_days(&views[i])) { continue; }
        if (!s_days_mark_read) {
            persist_get_battery_days_mark(&s_days_mark);
            s_days_mark_read = true;
        }
        if (on_charger()
                && status_battery_days_mark(&s_days_mark, views[i].value, views[i].value_len)) {
            persist_set_battery_days_mark(&s_days_mark);
        }
    }
}

// Whether those days are what the slot shows. Only while the estimate can be current: the
// phone is in reach to correct it, the watch is not on the charger, and the days are not
// the ones it carried there (the mark). Else the slot shows the percentage, which the watch
// always knows itself.
static bool shows_battery_days(const StatusSlotView *slot) {
    return carries_battery_days(slot) && !on_charger()
        && !status_battery_days_same(&s_days_mark, slot->value, slot->value_len)
        && connection_service_peek_pebble_app_connection();
}

// A Plugin value's text (SLOT_PLUGIN_TEXT) into `buf`: its bytes, each time mark written as
// its countdown at this minute and on today's date (time_until.h): "Tide 1h20'".
static void plugin_value_text(char *buf, size_t cap, const StatusSlotView *slot) {
    const struct tm today = watch_services_localtime();
    time_until_expand(buf, cap, slot->value, slot->value_len,
                      (int32_t)(watch_services_now() / 60),
                      time_until_day_of(today.tm_year + 1900, today.tm_yday));
}

// Materialise one slot's display text, and report the wind-direction sector
// (0..15, -1 = none) the phone baked into its trailing byte. A short form the phone
// baked after STATUS_TEXT_ALT_SEP (the weather condition's "P.cldy") goes into `alt`, and
// so does the date's; it is otherwise left empty (on emery resolve_slot adds Today's high
// and low's high alone).
//
// This is the ONE place a slot's text is materialised, which is exactly why the
// sentinel and the separator are stripped here: shortening the copy at the single
// source means neither control byte can reach a measurement, graphics_draw_text, or
// the content signature. Every caller gets the sector back instead — it is content
// (the arrow's heading), not decoration, so refresh folds it and draw paints it.
static int8_t resolve_slot_text(const StatusRow *row, const StatusSlotView *slot,
                                char *buf, size_t cap, char *alt, size_t alt_cap) {
    alt[0] = '\0';
    if (cap == 0) { return -1; }
    if (slot->kind == SLOT_TEXT) {
        // The Bluetooth freshness rule: the link IS the phone-battery reading's
        // timestamp. Every other slot's text is either read live on-device or
        // refreshed by a phone that is, by definition, still alive to send it —
        // this one is neither. Its text is already on flash
        // (persist_set_status_line) and re-renders every minute forever, surviving
        // a watch relaunch, so a phone that DIED would leave the face confidently
        // showing "8%" indefinitely. A dead phone drops the link, so no link means
        // the charge is unknowable: render "--" and ignore what was persisted.
        // Costs no wire byte, no timestamp and no age arithmetic. The peek is
        // reached only by a phone-battery slot, so no other slot pays for it.
        if (is_phone_battery_slot(slot)
                && !connection_service_peek_pebble_app_connection()) {
            snprintf(buf, cap, "--");
            return -1;   // a phone-battery slot never carries a wind sentinel
        }
        int8_t dir = status_slot_direction(slot);
        size_t n = slot->value_len;
        if (dir >= 0) { n--; }   // drop the sentinel; see status_row_direction.h
        const size_t full = status_text_full_len(slot->value, n);
        if (full < n) {
            copy_text(alt, alt_cap, slot->value + full + 1, n - full - 1);
        }
        copy_text(buf, cap, slot->value, full);
        return dir;
    } else if (slot->kind == SLOT_PLUGIN_TEXT) {
        plugin_value_text(buf, cap, slot);
#if defined(WW_COUNTDOWNS)
    } else if (slot->kind == COUNTDOWN_SLOT_KIND) {
        // A countdown alert standing in (load_countdowns): its text at the pass's moment, its
        // name whole until the draw fits it (countdown.h countdown_fit).
        CountdownEntry e = {0};
        size_t off = 0;
        countdown_next((const uint8_t *)slot->value, slot->value_len, &off, &e);
        countdown_text(buf, cap, &e, s_cd_now, s_cd_today, COUNTDOWN_NAME_WHOLE);
#endif
    } else if (slot->kind == SLOT_EMPTY || slot->kind == SLOT_LIVE_BATTERY) {
        // Glyph battery is icon-only; SLOT_LIVE_BATTERY_PCT must NOT join this
        // arm — it renders its charge as text via format_live_value below.
        buf[0] = '\0';
    } else if (slot->kind == SLOT_LIVE_DATE) {
        format_status_date(row->full_date, buf, cap, alt, alt_cap);
    } else if (shows_battery_days(slot)) {
        // The days as the phone baked them, with the watch's own percentage where the
        // phone left its place ("83%|5d").
        status_battery_text(buf, cap, slot->value, slot->value_len,
                            watch_services_battery_state().charge_percent);
    } else {
        format_live_value(slot->kind, buf, cap);
    }
    return -1;
}

// How many bytes of the scratch a row of `line_id` reads, and so signs: the blob, plus on
// emery the cells behind it: bars 4 to 6's, and the rain alert's After a flick.
static size_t thresh_bytes_of(uint8_t line_id) {
#if defined(WW_ALERT_FLICK)
    // emery: every bar reads the rain alert's After a flick behind the blob, wherever its On
    // demand item sits, and Double flick to dismiss for its countdowns (status_threshold.h).
    (void)line_id;
    return THRESH_SCRATCH_BYTES;
#elif defined(PBL_PLATFORM_EMERY)
    // emery: only bars 4 to 6 read the cells behind the blob.
    if (status_threshold_bar_of_line(line_id) >= THRESH_BAR_4) { return THRESH_SCRATCH_BYTES; }
#else
    (void)line_id;
#endif
    return THRESH_SETTINGS_BYTES;
}

static void load_thresholds(uint8_t line_id) {
    // Judge the blob ONCE per refresh/draw pass: the per-slot accessor calls below
    // all read the normalized full layout.
    status_threshold_normalize(s_thresh_scratch,
        persist_get_threshold_settings(s_thresh_scratch, THRESH_SETTINGS_BYTES));
#if defined(PBL_PLATFORM_EMERY)
    // emery: bars 4 to 6's On demand cells, right behind the blob (THRESH_SCRATCH_BYTES),
    // zeros (nothing ticked) for any byte not stored. Only the rows that read them
    // (thresh_bytes_of) load them, so the others skip the flash read.
    if (thresh_bytes_of(line_id) > THRESH_SETTINGS_BYTES) {
        uint8_t *extra = s_thresh_scratch + THRESH_SETTINGS_BYTES;
        const int n = persist_get_od_extra_cells(extra, THRESH_OD_EXTRA_BYTES);
        memset(extra + n, 0, THRESH_OD_EXTRA_BYTES - n);
    }
#else
    (void)line_id;
#endif
    s_levels_word = persist_get_status_levels();
}

// Load everything a refresh/draw/measure pass resolves against: the threshold
// settings + packed levels, AND the line's packed blob into the shared scratch,
// walked ONCE into all three slot views. Returns the blob length, or 0 when there
// is nothing renderable (absent key, or a malformed blob) — `out` is then
// indeterminate and must not be read. Every caller loads exactly once per pass
// and consumes the views before returning, which is what keeps the views (which
// alias s_blob_scratch) valid: see the contract in status_line.h.
//
// The two loads are ONE call on purpose. This is the only producer of the views
// resolve_slot() needs, so a pass cannot reach a slot resolution without the
// thresholds behind it — which is exactly what the (since retired) right-slot
// width query used to do: it loaded the blob, skipped load_thresholds(), and so measured with the
// regular font a slot the draw pass then painted bold. The thresholds come first
// and load whatever the line holds: the bar's On demand items are read from them
// even for a line with nothing to render.
static int load_pass(uint8_t line_id, StatusSlotView out[STATUS_SLOT_COUNT]) {
    load_thresholds(line_id);
#if defined(WW_COUNTDOWNS)
    memset(&s_cd, 0, sizeof(s_cd));
#if defined(WW_ALERT_FLICK)
    s_cd_lead = 0;
    s_cd_flick = 0;
#endif
#endif
    int len = persist_get_status_line(line_id, s_blob_scratch, sizeof(s_blob_scratch));
    if (len <= 0) { return 0; }
    if (status_line_slots(s_blob_scratch, (size_t)len, out) != STATUS_SLOT_COUNT) {
        return 0;
    }
#if defined(WW_COUNTDOWNS)
    load_countdowns(line_id, out);
#endif
    return len;
}

// The live reading a slot of `kind` (a ThreshKind, -1 = no threshold-capable
// content) is judged against, in the blob's wire units (steps / minutes / 100 m) —
// or -1 for every non-health kind and on a watch without HealthService. The half of
// the slot's level that needs health_summary, which the host-compiled
// status_threshold_slot_level() must not call.
static int slot_health_value(int kind) {
#if defined(PBL_HEALTH)
    if (status_threshold_is_health_kind(kind)) {
        return status_threshold_health_value(kind, health_summary_steps(),
            health_summary_sleep_seconds(), health_summary_distance_m());
    }
#else
    (void)kind;
#endif
    return -1;
}

// A slot (status_row_slot.h StatusRowSlot) holds the longer of the two short forms.
#if defined(WW_HIGH_LOW)
// emery: and Today's high and low's high alone, the longest of the three.
_Static_assert(STATUS_ROW_ALT_MAX == STATUS_TEXT_HIGH_MAX && STATUS_TEXT_HIGH_MAX
               >= (DATE_FORMAT_SHORT_MAX > STATUS_TEXT_ALT_MAX
                   ? DATE_FORMAT_SHORT_MAX : STATUS_TEXT_ALT_MAX),
               "a slot's alt holds the condition's, the date's and the high and low's short forms");
#else
_Static_assert(STATUS_ROW_ALT_MAX == (DATE_FORMAT_SHORT_MAX > STATUS_TEXT_ALT_MAX
                                      ? DATE_FORMAT_SHORT_MAX : STATUS_TEXT_ALT_MAX),
               "a slot's alt holds the condition's and the date's short forms");
#endif

// Resolve one slot of an already-loaded pass (load_pass filled `view`). `i` is the
// slot's position in a draw (0 left, 1 middle, 2 right), after
// status_on_demand_collect(), so it can take the level of a weather alert it merged;
// -1 outside a draw.
static void resolve_slot(const StatusRow *row, const StatusSlotView *view,
                         StatusRowSlot *out, int i) {
    out->slot = *view;
    out->dir = resolve_slot_text(row, &out->slot, out->text, sizeof(out->text), out->alt,
                                 sizeof(out->alt));
#if defined(WW_HIGH_LOW)
    // emery: its short form with Today's high and low's high alone, and whether it takes it only
    // where its own text is cut (swap_in_short_forms).
    out->own = status_slot_swap_form(out->slot.kind, out->text, out->alt, sizeof(out->alt));
#endif
    // The slot's ThreshKind: its level, its look and the alert it merged all follow
    // from it here.
    const int thresh_kind = status_threshold_kind_for_slot(out->slot.kind,
                                                              out->slot.icon);
    // NORMAL while the kind's Highlight switch is off; weather kinds read the
    // phone-computed levels word (the watch has no raw AQI/wind ints), health kinds
    // compare the live reading against the Clay-sent pair. A slot that merged a
    // weather alert takes the alert's level instead, today's or tomorrow's, whatever
    // its own switch says: it shows the alert in the alert icon's place, and the look
    // below is the one that icon would have drawn (the same kind, the same level).
    // Never on the refresh path: what a merge depends on (the entries, the cells, the
    // slot) is signed there already.
    const uint8_t merged = i < 0 ? 0 : status_on_demand_merge(&s_od_pass, i, thresh_kind);
    out->merged_item = merged ? (int8_t)alert_set_item(thresh_kind) : -1;
    out->level = merged ? merged : (uint8_t)status_threshold_slot_level(s_thresh_scratch,
        s_levels_word, thresh_kind, slot_health_value(thresh_kind));
    // The box (none at NORMAL, filled at DANGER, the kind's warn look at WARN), the
    // bold bit and the accent byte — the function the alert icon of the same kind
    // asks at its level, so the two cannot disagree. Bold is its own per-kind
    // setting, NOT a function of the level alone: "always" bolds the normal zone
    // too, even for a kind whose thresholds are switched off entirely. ALWAYS
    // resolved, for every slot and every level: an accent nobody paints costs one
    // blob read, while one left unwritten on some paths is the uninitialised-read
    // bug this struct exists to make impossible.
    out->look = status_threshold_look(s_thresh_scratch, thresh_kind, out->level);
#if defined(WW_COUNTDOWNS)
    out->cd_name = COUNTDOWN_NAME_WHOLE;
    out->cd_floor_w = 0;
    out->tail_w = 0;
    out->tail_floor_w = 0;
#if defined(WW_ALERT_FLICK)
    out->cd_lead_w = 0;
#endif
    // A countdown alert's stand-in has no ThreshKind, so no box, and is bold by its own Bold
    // (countdown.h, byte 0 of its entry).
    if (view->kind == COUNTDOWN_SLOT_KIND) {
        out->look.bold = ((uint8_t)view->value[0] & COUNTDOWN_BOLD) != 0;
    }
#endif
}

// Resolve all three slots of an already-loaded pass (load_pass filled `views`). The
// refresh path's resolver — the draw path resolves per slot itself, so it can
// measure each one as it goes.
static void resolve_row(const StatusRow *row, const StatusSlotView views[STATUS_SLOT_COUNT],
                        StatusRowSlot out[STATUS_SLOT_COUNT]) {
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        resolve_slot(row, &views[i], &out[i], -1);
    }
}

StatusRow *status_row_create(uint8_t line_id) {
    StatusRow *row = malloc(sizeof(StatusRow));
    if (!row) { return NULL; }
    memset(row, 0, sizeof(StatusRow));
    row->line_id = line_id;
    row->glyph_fg = theme_fg();
    return row;
}

void status_row_destroy(StatusRow *row) {
    if (!row) { return; }
    status_on_demand_release(&row->od);
    free(row);
}

void status_row_apply(StatusRow *row, GRect bounds, uint8_t tier, bool full_date) {
    if (!row) { return; }
    row->bounds = bounds;
    row->tier = tier;
    row->full_date = full_date;
}

#if defined(PBL_HEALTH)
uint8_t status_row_live_health(const StatusRow *row) {
    return row ? row->live_health : 0;
}
#endif

bool status_row_ticks(const StatusRow *row) {
    return row && (row->od.ticks || row->counts_down);
}

#if defined(WW_COUNTDOWNS)
bool status_row_counts_seconds(const StatusRow *row) {
    return row && row->in_seconds;
}
#endif

#if defined(WW_ALERT_FLICK)
uint32_t status_row_flick_shown(const StatusRow *row) {
    return row ? row->flick : 0;
}
#endif

// The health reading a slot kind shows (health_summary.h HEALTH_SUMMARY_*), 0 for a
// kind whose value HealthService does not give — the bits put a row into the minute
// handler's health work, for exactly the readings it shows. A POSITIVE list on
// purpose: it used to be a range test (every kind from SLOT_LIVE_STEPS up, minus the
// two battery kinds), so each appended kind fell into it by default — the calendar
// week did, putting HealthService reads back on every tick of the strip for every
// health-enabled user. A health slot's threshold is judged on its own reading
// (status_threshold_kind_for_slot), so these bits cover that too.
#if defined(WW_COUNTDOWNS)
// Fold the countdowns the row shows into its signature: each slot's entry, whether a flick
// shrank it, its bytes (its window, look and slots), and its text at the pass's moment, which
// moves each minute, and each second while it counts in seconds, which sets `*seconds`. A shrunk
// one shows its icon alone, so neither moves it.
static uint16_t cd_fold(uint16_t sig, bool *seconds) {
    for (uint8_t i = 0; i < STATUS_SLOT_COUNT; i++) {
        CountdownEntry e;
        if (!cd_entry(i, &e)) { continue; }
        const uint8_t held[2] = { i, (uint8_t)countdown_shrunk(&s_cd, i) };
        sig = sig_fold(sig, held, sizeof(held));
        sig = sig_fold(sig, (const uint8_t *)e.text - COUNTDOWN_HEAD_BYTES,
                       COUNTDOWN_HEAD_BYTES + e.len);
        if (held[1]) { continue; }
        *seconds = *seconds || countdown_in_seconds(&e, s_cd_now);
        char text[COUNTDOWN_SHOWN_MAX + 1];
        countdown_text(text, sizeof(text), &e, s_cd_now, s_cd_today, COUNTDOWN_NAME_WHOLE);
        sig = sig_fold(sig, (const uint8_t *)text, strlen(text));
    }
    return sig;
}
#endif

static uint8_t live_health_bit(uint8_t kind) {
#if defined(PBL_HEALTH)
    switch (kind) {
        case SLOT_LIVE_STEPS:       return HEALTH_SUMMARY_STEPS;
        case SLOT_LIVE_HR:          return HEALTH_SUMMARY_HR;
        case SLOT_LIVE_SLEEP:       return HEALTH_SUMMARY_SLEEP;
        case SLOT_LIVE_DISTANCE:
        case SLOT_LIVE_DISTANCE_MI: return HEALTH_SUMMARY_DISTANCE;
        default:                    return 0;
    }
#else
    (void) kind;
    return 0;
#endif
}

bool status_row_refresh(StatusRow *row) {
    if (!row) { return false; }
    uint16_t sig = 5381;
    bool has_drawn_sun = false;
    row->live_health = 0;
    row->counts_down = false;
#if defined(WW_COUNTDOWNS)
    row->in_seconds = false;
#endif
    // The pass load comes first: it reads the thresholds whatever the line holds, so
    // the bar's On demand items are current even when the line has nothing to render
    // — a fresh install with no phone yet still shows Bluetooth disconnected.
    StatusSlotView views[STATUS_SLOT_COUNT];
    const bool has_line = load_pass(row->line_id, views) > 0;
    // The settings blob, whole: every look, cell and item setting the row paints is
    // read from it, so a save that changes any of them is a new paint.
    sig = sig_fold(sig, s_thresh_scratch, thresh_bytes_of(row->line_id));
    // The items' entries tuple and live state. Also where row->od.assigned is derived.
    sig = status_on_demand_fold(&row->od, sig, status_threshold_bar_of_line(row->line_id),
                                s_thresh_scratch, s_levels_word);
#if defined(WW_ALERT_FLICK)
    // emery: the big alerts the pass shows, the countdowns' and the rain alert's (the fold
    // above read it), which a flick shrinks or dismisses (status_row_flick_shown).
    row->flick = s_cd_flick
        | ((row->od.flick_rain & STATUS_OD_FLICK_RAIN) ? STATUS_ROW_FLICK_RAIN : 0)
        | ((row->od.flick_rain & STATUS_OD_FLICK_RAIN_SHRINKS) ? STATUS_ROW_FLICK_RAIN_SHRINKS : 0);
#endif
    // All three slots, always — including the ones On demand may move, shorten or
    // hide at paint time: how the slots make room is a paint decision (it depends on
    // measured widths), not a content rule, and a signature describing only part of
    // the row would let a slot that changed while hidden come back stale.
    if (has_line) {
        track_battery_days(views);
        StatusRowSlot resolved[STATUS_SLOT_COUNT];
        resolve_row(row, views, resolved);
        for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
            const StatusRowSlot *r = &resolved[i];
            const StatusSlotView *slot = &r->slot;
            // The slot's head: its kind, its icon and the drawing it draws, which an Icon pick
            // changes while the other two stay, with the value's length between them.
            sig = sig_fold(sig, &slot->kind, offsetof(StatusSlotView, drawn) + 1);
            sig = sig_fold(sig, (const uint8_t *)r->text, strlen(r->text));
            // With its NUL, so the text and the short form cannot trade bytes unseen.
            sig = sig_fold(sig, (const uint8_t *)r->alt, strlen(r->alt) + 1);
            // The signature folds the RESOLVED text, and the resolver has already
            // stripped the direction sentinel out of it — so the sector has to be
            // folded on its own or a wind that veers without changing speed would
            // leave a stale arrow on screen until some other slot moved.
            uint8_t dir_byte = (uint8_t)r->dir;
            sig = sig_fold(sig, &dir_byte, 1);
            // The highlight level: a crossing (a new levels word, a health value
            // moving) is a content change. Its look is the blob's, signed above.
            sig = sig_fold(sig, &r->level, 1);
            if (slot->kind != SLOT_EMPTY && slot->icon == STATUS_ICON_DRAWN_SUN) {
                has_drawn_sun = true;
            }
            if (slot->kind == SLOT_LIVE_BATTERY || slot->kind == SLOT_LIVE_BATTERY_PCT) {
                BatteryChargeState bs = watch_services_battery_state();
                uint8_t bt[2] = { (uint8_t) bs.charge_percent,
                                  (uint8_t) (bs.is_charging || bs.is_plugged) };
                sig = sig_fold(sig, bt, 2);
            }
            // The phone-battery slots' companion fold, the same treatment the
            // watch battery gets just above. resolve_slot_text has already folded
            // "--" in place of the persisted text while the link is down, so the
            // common case is covered by the text alone — but a slot whose baked
            // text IS "--" (no reading yet, or the user moved to a phone without
            // the API) folds identically connected or not, and would sit there
            // unrepainted through a transition. Fold the state itself and the row
            // cannot miss one.
            //
            // Deliberately NO connection_service_subscribe() here: the SDK keeps a
            // single app-wide ConnectionHandlers struct, so a second subscribe
            // would silently replace top_status_layer.c's handler (the BT icon and
            // the disconnect vibe) — and a row is a multi-instance object whose
            // destroy would then unsubscribe on the others' behalf. The strip's
            // existing callback repaints the strip and refreshes every visible bar
            // (status_bar_system_changed).
            // Likewise the watch battery's days: the link decides whether the slot
            // shows them or the percentage, and a day count can read the same either way.
            if (is_phone_battery_slot(slot) || carries_battery_days(slot)) {
                uint8_t connected =
                    (uint8_t)connection_service_peek_pebble_app_connection();
                sig = sig_fold(sig, &connected, 1);
            }
            // Off the FULLY resolved slot and blind to displacement like the folds
            // above: this gates whether health updates reach the row at all.
            row->live_health |= live_health_bit(slot->kind);
            // Likewise whether the minute tick reaches it: a countdown moves each minute
            // (its text, folded above, is this minute's).
            if (slot->kind == SLOT_PLUGIN_TEXT
                    && time_until_has_mark(slot->value, slot->value_len)) {
                row->counts_down = true;
            }
        }
#if defined(WW_COUNTDOWNS)
        sig = cd_fold(sig, &row->in_seconds);
        row->counts_down |= countdown_ahead(s_cd_blob, (size_t)s_cd_len, row->line_id, s_cd_now);
#endif
    }
    if (has_drawn_sun) {
        uint8_t sun_event_start_type = (uint8_t)persist_get_sun_event_start_type();
        sig = sig_fold(sig, &sun_event_start_type, 1);
    }
    sig = sig_fold(sig, &row->tier, 1);
    if (sig == row->content_sig) { return false; }
    row->content_sig = sig;
    return true;
}

// The row's icon tier: a fraction of the font's content height (smaller on the top
// strip), capped at the band. The draw sizes the slot glyphs and the On demand items
// with it, so an alert icon is exactly the size the same icon has in a slot beside it.
static int16_t icon_target_h(const StatusRow *row, int content_h) {
#if defined(PBL_ROUND)
    const bool top = false;   // round: the strip's smaller font keeps the rows' own ratio
#else
    bool top = (row->line_id == STATUS_LINE_TOP);
#endif
    int rn = top ? TOP_ICON_RATIO_NUM : ICON_RATIO_NUM;
    int rd = top ? TOP_ICON_RATIO_DEN : ICON_RATIO_DEN;
    int16_t target_h = (int16_t)((content_h * rn) / rd);
    int16_t band_cap = (int16_t)(row->bounds.size.h - ICON_BAND_MARGIN);
    if (target_h > band_cap) { target_h = band_cap; }
    return target_h;
}

// The icon glyph `i` of the row draws (ROW_GLYPHS): slot i's drawing (its Icon pick or its own
// icon), or a countdown's after the text of slot i - STATUS_SLOT_COUNT.
static uint8_t glyph_wanted(const StatusSlotView *views, int i) {
#if defined(WW_COUNTDOWNS)
    if (i >= STATUS_SLOT_COUNT) {
        CountdownEntry e;
        i -= STATUS_SLOT_COUNT;
        return views[i].kind != COUNTDOWN_SLOT_KIND && cd_entry(i, &e) ? e.icon
            : STATUS_ICON_NONE;
    }
#endif
    return status_slot_drawing(&views[i]);
}

// `views` are the caller's already-walked slots (load_pass filled them), `target_h`
// the row's icon tier (icon_target_h); glyph_icons[] tracks the PACKED drawing.
static void ensure_glyphs(StatusRow *row, const StatusSlotView *views, int16_t target_h) {
    GColor fg = theme_fg();
    bool env_changed = target_h != row->glyph_h || !gcolor_equal(fg, row->glyph_fg);
    for (int i = 0; i < ROW_GLYPHS; i++) {
        // An id with no glyph (NONE, the drawn sun arrow and battery, the text-only ids
        // such as PRESSURE) has no drawing and loads as none (status_row_icons.c), so its
        // slot reserves no icon width for it: the drawn ones measure their own.
        uint8_t wanted = glyph_wanted(views, i);
        if (!env_changed && wanted == row->glyph_icons[i]) { continue; }
        // The city's weather glyph loads as that glyph (status_line.h STATUS_ICON_CITY_GLYPH).
        row->glyphs[i] = status_row_icons_load(status_icon_glyph(wanted), target_h);
        row->glyph_icons[i] = wanted;
    }
    row->glyph_h = target_h;
    row->glyph_fg = fg;
}

#if defined(WW_HIGH_LOW)
// emery: a slot's text with Today's high and low's marks (status_text_marks.h), measured or drawn:
// its font and the line's content height, its box (its width the room to draw in, its height the
// line's), and to draw it the context and the slot's ink.
typedef struct {
    GContext *ctx;   // NULL: measure only
    GFont font;
    GRect box;
    GColor ink;
    int content_h;
} MarkedText;

// emery: a triangle, its pad's left at `x` in a text box whose top is `y`, filled row by row from
// its tip. noinline: its rows' rectangles stay off marked_piece's frame, under which the firmware
// draws the runs.
static __attribute__((noinline)) void fill_mark(GContext *ctx, int x, int y, int content_h,
                                                bool up, GColor ink) {
    graphics_context_set_fill_color(ctx, ink);
    x += STATUS_MARK_PAD;
    y += status_mark_top(content_h, up);
    for (int k = 0; k < status_mark_h(content_h); k++) {
        graphics_fill_rect(ctx, GRect(x + status_mark_row_x(content_h, k),
                                      y + status_mark_row_y(content_h, up, k),
                                      status_mark_row_w(k), 1), 0, GCornerNone);
    }
}

// emery: one piece of a marked text at pen `x` (status_text_marks.h StatusMarkedPiece): a run of
// text, as the firmware measures and draws any text, or a mark's triangle. The firmware's measure
// counts a run's trailing spaces, so a spaced pair's low sits after its space, where the settings
// page's pictures put it (test/page/layout/watch-text.test.js holds the widths the emery emulator
// measured). Drawn, the piece that
// runs past the box's right edge ends the text (status_marked_piece_fit): a run cut short with the
// firmware's ellipsis, or nothing for a triangle or tomorrow's mark before it. noinline: inlined
// into marked_walk, it would make a frame larger than the two make apart.
static __attribute__((noinline)) int marked_piece(void *ctx, int mark, const char *run, int x) {
    const MarkedText *t = ctx;
    const int mark_w = status_mark_advance(t->content_h);
    const int w = mark ? mark_w
        : graphics_text_layout_get_content_size(run, t->font, GRect(0, 0, 1000, t->box.size.h),
              GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft).w;
    if (!t->ctx) { return w; }
    const GRect at = GRect(t->box.origin.x + x, t->box.origin.y, t->box.size.w - x, t->box.size.h);
    const StatusPieceFit fit = status_marked_piece_fit(mark, run, w, at.size.w, mark_w);
    if (fit == STATUS_PIECE_END) { return -1; }
    if (mark) {
        fill_mark(t->ctx, at.origin.x, at.origin.y, t->content_h, mark == STATUS_TEXT_MARK_HIGH,
                  t->ink);
    } else {
        graphics_draw_text(t->ctx, run, t->font, at, GTextOverflowModeTrailingEllipsis,
                           GTextAlignmentLeft, NULL);
    }
    return fit == STATUS_PIECE_DRAW ? w : -1;
}

// emery: walks a marked text in `box` (status_marked_walk), drawn in `ink` where `ctx` is set and
// only measured where it is NULL, and returns how far the pen went. A marked text is Today's high
// and low's own, STATUS_TEXT_MID_MAX bytes at most, so its runs fit the buffer (a longer one would
// be cut to it: status_text_piece). noinline: the buffer stays off the frames of status_row_draw
// and status_row_text_w, held only while a marked text is walked.
static __attribute__((noinline)) int marked_walk(GContext *ctx, const char *text, GFont font,
                                                 GRect box, int content_h, GColor ink) {
    MarkedText t = { ctx, font, box, ink, content_h };
    char run[STATUS_TEXT_MID_MAX + 1];
    return status_marked_walk(text, run, sizeof(run), marked_piece, &t);
}

// emery: a slot's text in its box, with a triangle in the slot's `ink` at each of Today's high and
// low's marks (where the bar is too narrow for the pair, the step or the high alone that
// swap_in_short_forms put in its place); any other text as graphics_draw_text draws it, as on
// every other watch.
static void draw_slot_text(GContext *ctx, const char *text, GFont font, GRect box, int content_h,
                           GColor ink) {
    if (status_text_has_mark(text)) {
        marked_walk(ctx, text, font, box, content_h, ink);
        return;
    }
    graphics_draw_text(ctx, text, font, box, GTextOverflowModeTrailingEllipsis,
                       GTextAlignmentLeft, NULL);
}
#endif

int16_t status_row_text_w(const char *text, GFont font, int16_t content_w, int16_t h) {
    if (text[0] == '\0' || content_w <= 0 || h <= 0) { return 0; }
#if defined(WW_HIGH_LOW)
    // emery: Today's high and low's triangles take their room (status_text_marks.h), and the text
    // no more than the room there is, as the firmware measures a text it cuts.
    if (status_text_has_mark(text)) {
        const int w = marked_walk(NULL, text, font, GRect(0, 0, content_w, h),
                                  status_content_h(font), GColorClear);
        return (int16_t)(w < content_w ? w : content_w);
    }
#endif
    return graphics_text_layout_get_content_size(text, font, GRect(0, 0, content_w, h),
        GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft).w;
}

// Measured footprint of slot `i`: icon width (status_row_layout.h status_slot_icon_w: the
// battery glyph, alone or before the Watch battery's text, a loaded drawing, or the drawn-sun
// arrow) + text width + the trailing wind-direction arrow's lane. The text measures in
// the font the slot is drawn in, of the row's `fonts` (a bold slot's glyphs are wider),
// and `charging` says whether the battery glyph keeps its bolt lane.
static StatusSlotMeasure measure_slot(StatusRow *row, int i, const StatusRowSlot *s,
                                      const GFont fonts[2], int16_t content_w,
                                      bool charging) {
    // Zero-init, not field-by-field: an unassigned field here is indeterminate
    // stack memory that status_row_layout would read as a real reserve.
    StatusSlotMeasure m = {0};
    const int16_t drawing_w = status_row_icons_width(row->glyphs[i]);
    const int16_t icon_w = status_slot_icon_w(s->slot.kind, s->slot.icon, charging,
                                              drawing_w, ARROW_W);
    int16_t text_w = status_row_text_w(s->text, fonts[s->look.bold], content_w,
                                       row->bounds.size.h);
    m.present = icon_w > 0 || text_w > 0;
    m.icon_w = icon_w;
    m.text_w = text_w;
    // Reserve ARROW_H, not ARROW_W. ARROW_W (6, emery 8) is the arrow's width in
    // the only two headings the sun slot ever draws — straight up and straight
    // down — and this arrow turns to any of 16. At 45 degrees the shape's extent
    // across x is its LONG axis, so the lane is an ARROW_H square: the box a
    // rotation can never push the path out of.
    m.suffix_w = (s->dir >= 0) ? ARROW_H : 0;
    return m;
}

// The slot's occupied box (icon through text), padded 2 px each side — the
// outline/fill target. Pure geometry from the same places/measures the content
// draw uses. Vertically it is seated on `cap_cy`, the glyph cap centre the
// icons and the sun arrow already co-centre on, sized from the row's font and
// clamped to the row band; status_highlight_extent() owns that arithmetic (and
// is host-tested).
static GRect slot_highlight_box(const StatusRow *row, const StatusSlotPlace *place,
                                const StatusSlotMeasure *m, int16_t x0, int cap_cy,
                                int content_h, const char *text) {
    // status_slot_ink reaches to the wind arrow, the slot's LAST ink past the text, so a
    // fill cannot clip it; and only while the arrow draws, so the box never reserves
    // room for ink that isn't there (suffix_w is 0 on every other slot).
    int16_t lo;
    int16_t hi;
    status_slot_ink(place, m, &lo, &hi);
    StatusHighlightExtent v = status_highlight_extent(
        row->bounds.origin.y, row->bounds.size.h, (int16_t)cap_cy,
        (int16_t)content_h, row->line_id == STATUS_LINE_TOP,
        place->text_visible && status_text_has_descender(text));
    return GRect((int16_t)(x0 + lo - 2), v.y, (int16_t)((hi - lo) + 4), v.h);
}

// The short forms the slots brought (the condition's as the phone baked it, the date's as
// format_status_date formatted it, and on emery Today's high and low's high alone), swapped in
// where the plain row would cut or hide a text (status_row_layout.h status_row_swap_short_forms
// has the rule). Judged on the plain layout, before On demand makes room, so the ladder starts
// from the form the slot draws; a slot that swaps has no short member left (`alt` is spent).
// On emery, Today's high and low tries its steps first, the pair without its spaces and then
// without its last unit too, and its high alone only where its room holds neither: a slot that
// takes a step draws it, and keeps its high alone for On demand.
static void swap_in_short_forms(const StatusRow *row, StatusRowSlot slots[STATUS_SLOT_COUNT],
                                const GFont fonts[2], StatusSlotMeasure m[STATUS_SLOT_COUNT],
                                StatusSlotPlace plain[STATUS_SLOT_COUNT], int16_t content_w) {
    int16_t alt_w[STATUS_SLOT_COUNT];
    uint8_t own = 0;   // the date: its short form only where its own text is cut
#if defined(WW_HIGH_LOW)
    int16_t steps_w[STATUS_SLOT_COUNT][STATUS_ROW_STEPS];
    uint8_t took[STATUS_SLOT_COUNT];
#endif
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        alt_w[i] = slots[i].alt[0] != '\0'
            ? status_row_text_w(slots[i].alt, fonts[slots[i].look.bold], content_w,
                                row->bounds.size.h)
            : -1;
#if defined(WW_HIGH_LOW)
        // emery: the slots resolve_slot settled so (status_slot_swap_form): the date, and Today's
        // high and low, which keeps its low wherever its own text fits. The pair brings its steps
        // with its high alone (status_on_demand_step), measured as its text is: on a copy in the
        // pass's scratch, so its text stays whole until the row takes one.
        if (slots[i].own) { own |= (uint8_t)(1u << i); }
        steps_w[i][0] = -1;
        steps_w[i][1] = -1;
        if (status_text_has_mark(slots[i].text)) {
            int step = 0;
            copy_text(s_step_text, sizeof(s_step_text), slots[i].text, strlen(slots[i].text));
            for (int k = 0; alt_w[i] >= 0 && k < STATUS_ROW_STEPS
                    && status_on_demand_step(&slots[i], s_step_text, &step); k++) {
                steps_w[i][k] = status_row_text_w(s_step_text, fonts[slots[i].look.bold],
                                                  content_w, row->bounds.size.h);
            }
        }
#else
        if (slots[i].slot.kind == SLOT_LIVE_DATE) { own |= (uint8_t)(1u << i); }
#endif
    }
#if defined(WW_HIGH_LOW)
    uint8_t swapped = status_row_swap_short_forms(content_w, m, alt_w, own, plain, steps_w, took);
#else
    uint8_t swapped = status_row_swap_short_forms(content_w, m, alt_w, own, plain);
#endif
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
#if defined(WW_HIGH_LOW)
        // emery: the step it took, applied to its text in place, as its copy took it above.
        int step = 0;
        for (int k = 0; k < took[i]; k++) { status_on_demand_step(&slots[i], slots[i].text, &step); }
#endif
        if (!((swapped >> i) & 1u)) { continue; }
        StatusRowSlot *s = &slots[i];
        copy_text(s->text, sizeof(s->text), s->alt, strlen(s->alt));
        s->alt[0] = '\0';
    }
}

#if defined(WW_COUNTDOWNS)
// What cd_set_name measures with: a draw's slots, the row's fonts and its content width.
typedef struct {
    const StatusRow *row;
    StatusRowSlot *slots;
    const GFont *fonts;
    int16_t content_w;
} CdFit;

// countdown.h CountdownSetName: slot i's countdown at `name` characters of its name. A stand-in's
// text, or the countdown's after the slot's text, measured as status_row_slot.h
// status_row_cd_measure says. A countdown a flick shrank has no text: its icon alone at the lane's
// end, or before the slot's own content, where status_row_draw measured it in already.
static void cd_set_name(void *ctx, int i, int name, StatusSlotMeasure *m) {
    const CdFit *f = ctx;
    CountdownEntry e;
    if (!cd_entry(i, &e)) { return; }
#if defined(WW_ALERT_FLICK)
    if ((s_cd_lead >> i) & 1u) { return; }   // emery: measured in by status_row_draw
#endif
    StatusRowSlot *s = &f->slots[i];
    char tail[COUNTDOWN_SHOWN_MAX + 1];
    const bool stands_in = s->slot.kind == COUNTDOWN_SLOT_KIND;
    char *text = stands_in ? s->text : tail;
    int16_t w = 0;
    if (!countdown_shrunk(&s_cd, i)) {
        countdown_text(text, sizeof(tail), &e, s_cd_now, s_cd_today, name);
        w = status_row_text_w(text, f->fonts[(e.flags & COUNTDOWN_BOLD) != 0], f->content_w,
                              f->row->bounds.size.h);
    }
    const int16_t icon_w = stands_in
        ? 0 : status_row_icons_width(f->row->glyphs[STATUS_SLOT_COUNT + i]);
    status_row_cd_measure(s, m, name, w, s_cd.chars[i] > 0, icon_w, ARROW_H);
}

// Slot i's countdown after its text, its `s->tail_w` from `x`: its icon, then its text, in the
// slot's ink (the caller set the text colour).
static void draw_tail(GContext *ctx, const StatusRow *row, int i, const StatusRowSlot *s,
                      int16_t x, int glyph_cy, int text_y, int16_t text_h, const GFont fonts[2],
                      StatusPaint paint) {
    CountdownEntry e;
    if (!cd_entry(i, &e)) { return; }
    const int16_t end = (int16_t)(x + s->tail_w);
    const StatusIcon glyph = row->glyphs[STATUS_SLOT_COUNT + i];
    if (glyph.resource) {
        status_row_icons_draw(ctx, glyph, x, glyph_cy, paint);
        x = (int16_t)(x + status_row_icons_width(glyph) + STATUS_ROW_ICON_TEXT_GAP);
    }
    if (x >= end) { return; }
    char text[COUNTDOWN_SHOWN_MAX + 1];
    countdown_text(text, sizeof(text), &e, s_cd_now, s_cd_today, s->cd_name);
    graphics_draw_text(ctx, text, fonts[(e.flags & COUNTDOWN_BOLD) != 0],
                       GRect(x, text_y, end - x, text_h), GTextOverflowModeTrailingEllipsis,
                       GTextAlignmentLeft, NULL);
}
#endif

// The shared arrow (s_arrow), turned to `angle`, centred on `at` and drawn in `ink`,
// outline and fill: the sunrise/sunset arrow and the wind-direction arrow.
static void draw_arrow(GContext *ctx, int32_t angle, GPoint at, GColor ink) {
    gpath_rotate_to(&s_arrow, angle);
    gpath_move_to(&s_arrow, at);
    graphics_context_set_stroke_color(ctx, ink);
    graphics_context_set_fill_color(ctx, ink);
    gpath_draw_outline_open(ctx, &s_arrow);
    gpath_draw_filled(ctx, &s_arrow);
}

void status_row_draw(StatusRow *row, GContext *ctx) {
    if (!row || !ctx) { return; }
    StatusSlotView views[STATUS_SLOT_COUNT];
    if (load_pass(row->line_id, views) == 0) {
        // No line to render. A bar with On demand items still draws them — a fresh
        // install with no phone yet must show Bluetooth disconnected — over three
        // empty slots; any other bar draws nothing, as before.
        if (!row->od.assigned) { return; }
        memset(views, 0, sizeof(views));
    }

    // The row's fonts, regular and bold, and the one measurement its seat, glyph centre
    // and icon size derive from (the bold shares the regular's metrics).
    const GFont fonts[2] = { row_font(row, false), row_font(row, true) };
    const int content_h = status_content_h(fonts[0]);
    const int16_t icon_h = icon_target_h(row, content_h);
    ensure_glyphs(row, views, icon_h);

    int16_t content_w = (int16_t)(row->bounds.size.w - 2 * STATUS_ROW_MARGIN);
    if (content_w < 0) { content_w = 0; }
    StatusRowSlot slots[STATUS_SLOT_COUNT];
    StatusSlotMeasure measures[STATUS_SLOT_COUNT];

    // The bar's On demand items first: a slot that merged a weather alert is resolved
    // at the alert's level, so it measures with the font it is drawn in.
    const int8_t bar = (int8_t)status_threshold_bar_of_line(row->line_id);
    status_on_demand_collect(&row->od, &s_od_pass, bar, s_thresh_scratch, s_levels_word);
    // Whether the watch charges, as the battery glyph draws it (battery_draw.c): its bolt
    // lane is empty otherwise, and the Icon + text look reserves none for it.
    const BatteryChargeState batt = watch_services_battery_state();
    const bool charging = batt.is_charging || batt.is_plugged;
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        resolve_slot(row, &views[i], &slots[i], i);
        measures[i] = measure_slot(row, i, &slots[i], fonts, content_w, charging);
#if defined(WW_ALERT_FLICK)
        // emery: a countdown a flick shrank where it would stand in for the slot: its icon leads
        // the slot's own content, in the slot's icon lane, so it stays as the text gives way.
        if ((s_cd_lead >> i) & 1u) {
            slots[i].cd_lead_w = status_slot_lead_w(
                status_row_icons_width(row->glyphs[STATUS_SLOT_COUNT + i]), measures[i].icon_w);
            measures[i].icon_w = (int16_t)(measures[i].icon_w + slots[i].cd_lead_w);
            measures[i].present = measures[i].present || slots[i].cd_lead_w > 0;
        }
#endif
    }
#if defined(WW_COUNTDOWNS)
    // The countdowns first: their names give way before any other slot's text does, and a
    // slot a countdown takes the room of shows nothing, not even its short form.
    CdFit cd_fit = { row, slots, fonts, content_w };
    const uint8_t took = countdown_fit(&s_cd, content_w, measures, cd_set_name, &cd_fit);
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        if ((took >> i) & 1u) { slots[i].alt[0] = '\0'; }
    }
#endif
    // Its scratch is the layout's own places, which status_on_demand_layout overwrites.
    StatusSlotPlace places[STATUS_SLOT_COUNT];
    swap_in_short_forms(row, slots, fonts, measures, places, content_w);

    // Every row cap-centres its line (status_seat_y) EXCEPT the top strip, which rides
    // STATUS_TOP_STRIP_LIFT rows higher inside an unchanged band (status_strip_seat_y): its
    // top edge is the screen edge, so the air above the line is invisible while the gap
    // below, down to the calendar, is what reads.
    const bool top = row->line_id == STATUS_LINE_TOP;
    int text_y_rel = top ? status_strip_seat_y(row->bounds.size.h, content_h)
                         : status_seat_y(row->bounds.size.h, content_h);
    int text_y = row->bounds.origin.y + text_y_rel;
    int glyph_cy = row->bounds.origin.y
        + status_glyph_center_y(text_y_rel, content_h);
    int16_t x0 = (int16_t)(row->bounds.origin.x + STATUS_ROW_MARGIN);

    // On demand, measured against the three slots: with an active item the slots make
    // room for it (on_demand.c's ladder), down to their short forms, and a slot that
    // takes one comes back with that member's measure and text; otherwise the bar lays
    // out exactly as it would without the feature. The top strip's left run may reach
    // STATUS_ROW_MARGIN into the margin while no left slot shows beside it, so its
    // first item sits where the old indicators drew (screen x 4) while its content
    // rect stays the quiet one.
    const StatusOnDemandEnv od_env = {
        .fonts = { fonts[0], fonts[1] },
        .blob = s_thresh_scratch,
        .band = row->bounds,
        .x = x0,
        .glyph_cy = (int16_t)glyph_cy,
        .text_y = (int16_t)text_y,
        .content_h = (int16_t)content_h,
        .icon_h = icon_h,
        .bar = bar,
        .bleed_left = top ? STATUS_ROW_MARGIN : 0,
        .top_strip = top
    };
    status_on_demand_layout(&row->od, &s_od_pass, &od_env, slots, measures, places,
                            content_w);
#if defined(WW_COUNTDOWNS)
    // A countdown standing in for a slot On demand shortened (its elastic member) shortens its
    // name again, to the width the layout gives its text.
    for (int c = 0; c < STATUS_SLOT_COUNT; c++) {
        if (slots[c].slot.kind == COUNTDOWN_SLOT_KIND && places[c].text_visible
                && places[c].text_w < measures[c].text_w) {
            countdown_fit_room(c, slots[c].cd_name, places[c].text_w, measures, cd_set_name,
                               &cd_fit);
        }
    }
#endif
#if defined(WW_ALERT_FLICK)
    // emery: a shrunk countdown that leads its slot (cd_lead_w) draws at the slot's place; from
    // here on the slot is its own content alone, after it (status_slot_own_part), so its box and
    // its paint leave the lead out. A slot that shows nothing of its own gets no box.
    int16_t lead_x[STATUS_SLOT_COUNT];
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        lead_x[i] = places[i].icon_x;
        if (!places[i].visible || slots[i].cd_lead_w <= 0) { continue; }
        StatusSlotPlace own;
        StatusSlotMeasure own_m;
        if (!status_slot_own_part(&places[i], &measures[i], slots[i].cd_lead_w, &own, &own_m)) {
            slots[i].look.box = THRESH_BOX_NONE;
        }
        places[i] = own;
        measures[i] = own_m;
    }
#endif

    // Threshold-highlight pass: paint each crossed slot's box — an outline, or a
    // filled box + outline — UNDER its icon + text (calendar today-box precedent),
    // as the resolver's look says: filled at danger, and at warn the kind's warn look
    // (none: the bold text IS the highlight, no box). Every box goes down before any
    // slot's content; the paint hands back the ink that slot's content then draws
    // in, and the paper under it, so ink and fill cannot disagree. Paint-only — no
    // allocations.
    StatusPaint paints[STATUS_SLOT_COUNT];
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        paints[i] = status_paint_theme();
        if (!places[i].visible || slots[i].look.box == THRESH_BOX_NONE) { continue; }
        GRect box = slot_highlight_box(row, &places[i], &measures[i], x0, glyph_cy,
                                       content_h, slots[i].text);
        paints[i] = status_highlight_paint(ctx, box, slots[i].look);
    }

    // The On demand items, over the slot boxes and under the slot content. A slot the
    // layout hid is not visible, so neither slot pass here touches it.
    status_on_demand_paint(ctx, &row->od, &s_od_pass, &od_env);

    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        if (!places[i].visible) { continue; }
        // Filled slots (danger, or a warn look of fill) draw legible over the fill;
        // outlined and plain slots keep the theme foreground.
        const GColor ink = paints[i].ink;
        graphics_context_set_text_color(ctx, ink);
        int16_t icon_x = (int16_t)(x0 + places[i].icon_x);
#if defined(WW_ALERT_FLICK)
        // emery: a shrunk countdown that leads the slot: its icon, outside the slot's box, in the
        // theme's ink.
        if (slots[i].cd_lead_w > 0) {
            status_row_icons_draw(ctx, row->glyphs[STATUS_SLOT_COUNT + i],
                                  (int16_t)(x0 + lead_x[i]), glyph_cy, status_paint_theme());
        }
#endif
        // The battery glyph, alone or before the charge (the Icon + text look). Where it is
        // measured without its bolt lane, which is empty while the watch is not charging (the
        // Icon + text look, and On demand's short battery), the glyph draws that much further
        // left, so its body lands where the slot was placed (status_row_layout.h).
        const int16_t lane = status_slot_battery_lane(slots[i].slot.kind, slots[i].slot.icon,
                                                      measures[i].icon_w);
        if (lane >= 0) {
            battery_draw(ctx, GRect(icon_x - lane, glyph_cy - BATTERY_GLYPH_H / 2,
                                    BATTERY_GLYPH_W, BATTERY_GLYPH_H), ink);
        } else if (row->glyphs[i].resource) {
            // Its box centred on the cap centre: the drawing carries its seat
            // (status_icon_size.h status_icon_top_y).
            status_row_icons_draw(ctx, row->glyphs[i], icon_x, glyph_cy, paints[i]);
        } else if (status_icon_draws_sun_arrow(slots[i].slot.icon)
                   && measures[i].icon_w > 0) {
            // Only DRAWN_SUN's way comes from the forecast's next sun event, kept in persist; the
            // phone points the other two itself, so they read nothing.
            uint8_t icon = slots[i].slot.icon;
            bool arrow_up = status_sun_arrow_up(icon, icon == STATUS_ICON_DRAWN_SUN
                                                ? persist_get_sun_event_start_type() : 0);
            draw_arrow(ctx, arrow_up ? TRIG_MAX_ANGLE / 2 : 0,
                       GPoint(icon_x + ARROW_W / 2, glyph_cy), theme_fg());
        }
        if (places[i].text_visible) {
#if defined(WW_HIGH_LOW)
            // emery: with a triangle at each of Today's high and low's marks, in the slot's ink.
            draw_slot_text(ctx, slots[i].text, fonts[slots[i].look.bold],
                GRect(x0 + places[i].text_x, text_y, places[i].text_w,
                      row->bounds.size.h - text_y_rel), content_h, ink);
#else
            graphics_draw_text(ctx, slots[i].text, fonts[slots[i].look.bold],
                GRect(x0 + places[i].text_x, text_y, places[i].text_w,
                      row->bounds.size.h - text_y_rel),
                GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
#endif
        }
        // The wind-direction arrow — the first ink this watchface draws AFTER a
        // slot's text, which is the point: it reads as a modifier on the speed
        // rather than a second icon. The shape is the sunrise/sunset arrow's shared
        // GPath, turned; only a heading distinguishes the two uses.
        //
        // Gated on text_visible so the arrow follows its reading: a slot squeezed
        // until its number is gone would otherwise show a bare heading with nothing
        // to modify. (The phone applies the same rule at bake time — no number, no
        // sentinel.) `ink`, not theme_fg(): a filled wind slot draws its
        // text and its glyph legible OVER the fill, and an arrow in the foreground
        // colour would disappear into it. The measure has the final say: a wind slot
        // in its last short form (On demand) drops the arrow's lane. A lane is
        // reserved only for a slot with a heading (measure_slot: dir >= 0), so a suffix
        // wider than the countdown after the text says there is one.
        if (places[i].text_visible && measures[i].suffix_w > STATUS_ROW_TAIL_W(&slots[i])) {
            // Centred in its ARROW_H-square lane, seated on the same cap centre the
            // icons, the battery glyph and the sun arrow all co-centre on.
            draw_arrow(ctx, (int32_t)((TRIG_MAX_ANGLE
                           * status_dir_turn_sixteenths(slots[i].dir)) / 16),
                       GPoint(x0 + places[i].suffix_x + ARROW_H / 2, glyph_cy), ink);
        }
#if defined(WW_COUNTDOWNS)
        // A countdown beside the slot's text (Replace slot text off) ends the suffix lane.
        if (slots[i].tail_w > 0) {
            draw_tail(ctx, row, i, &slots[i], (int16_t)(x0 + places[i].suffix_x
                          + measures[i].suffix_w - slots[i].tail_w),
                      glyph_cy, text_y, (int16_t)(row->bounds.size.h - text_y_rel), fonts,
                      paints[i]);
        }
#endif
    }
}
