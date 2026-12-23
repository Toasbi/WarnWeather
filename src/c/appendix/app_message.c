#include <string.h>

#include "app_message.h"
#include "config_wire.h"
#include "persist.h"
#include "palette.h"
#include "c/layers/forecast_layer.h"
#include "c/layers/status_bar.h"
#include "c/layers/loading_layer.h"
#include "c/layers/rain_radar_layer.h"
#include "c/appendix/radar_sky.h"
#include "c/appendix/radar_limit.h"
#include "c/layers/calendar_layer.h"
#include "c/layers/top_status_layer.h"
#include "c/windows/main_window.h"
#include "c/services/watch_services.h"
#include "rain_countdown.h"
#include "memory_log.h"
#include "status_line.h"
#include "graph_style.h"
#include "days_series.h"
#include "daily_summary.h"
// Unguarded on purpose: declarations only (nothing is emitted), and waf's dependency
// scanner cannot see an include inside a -D guard (night_light.c). Only the
// handler below is WW_ON_DEMAND-guarded.
#include "alert_set.h"
#include "countdown.h"
#if defined(WW_THRESHOLD_HIGHLIGHT)
#include "status_threshold.h"
#endif
#if defined(WW_COLOR_BACKLIGHT)
// Only for night_light_refresh() at the dirty checkpoint below — the wire side
// (NIGHT_LIGHT_BYTES, night_light_wire_ok) comes from persist.h and is compiled
// on every platform. Guarded like status_threshold.h above.
#include "night_light.h"
#endif
// Last: the MESSAGE_KEY_* ids as constants (wscript generates it into build/include),
// shadowing the SDK's uint32_t globals so --gc-sections drops them.
#include "message_key_ids.auto.h"

// Payloads arrive split into categories that map onto screen areas (forecast
// chart, status row, radar). Each category is processed independently and the
// persist setters report real changes, so only the affected layers redraw.

typedef struct {
    SeriesId id;
    uint32_t trend_key;     // MESSAGE_KEY_* (values unchanged)
} SeriesWire;

// Which handler skipped a malformed tuple or an incomplete payload: the first number
// of warn_bad's log line. The comments name the three numbers that follow it.
typedef enum {
    BAD_FORECAST = 1,    // trend, start and count tuples present (1/0)
    BAD_STATUS_LINE,     // line number (1-4; 5-7 bars 4 to 6 on emery), bytes
    BAD_STATUS_LEVELS,   // bytes
    BAD_THRESHOLDS,      // bytes
    BAD_ALERT_ENTRIES,   // bytes
    BAD_RADAR,           // exact, area and start tuples present (1/0)
    BAD_RADAR_SHORT,     // exact bytes, area bytes
    BAD_RADAR_SKY,       // bytes
    BAD_CURVE_INSETS,    // bytes
    BAD_LINE_STYLE,      // bytes
    BAD_NIGHT_LIGHT,     // bytes
    BAD_GRAPH_STYLE,     // style (1-3), bytes
    BAD_OD_EXTRA,        // bytes
    BAD_COUNTDOWNS,      // bytes
    BAD_DAYS_SERIES,     // bytes, n, trend bits
    BAD_DAILY_SUMMARY,   // bytes, n
} BadTuple;

// One log call and one format string for every skip below. noinline: aplite has only
// three callers and would inline it back into each (48 B more there).
static __attribute__((noinline)) void warn_bad(BadTuple what, unsigned a, unsigned b,
                                               unsigned c) {
    APP_LOG(APP_LOG_LEVEL_WARNING, "Bad tuple %u: %u %u %u", (unsigned) what, a, b, c);
}

static bool handle_forecast(DictionaryIterator *iterator, bool *forecast_dirty) {
    Tuple *temp_trend_tuple = dict_find(iterator, MESSAGE_KEY_TEMP_TREND_UINT8);
    Tuple *forecast_start_tuple = dict_find(iterator, MESSAGE_KEY_FORECAST_START);
    Tuple *num_entries_tuple = dict_find(iterator, MESSAGE_KEY_NUM_ENTRIES);
    // Render-ready, already-selected series (PKJS owns the choice). The line
    // styling that used to ride here is settings-derived and now arrives on the
    // Clay message instead — see handle_line_style below.
    Tuple *temp_min_tuple = dict_find(iterator, MESSAGE_KEY_TEMP_MIN);
    Tuple *temp_max_tuple = dict_find(iterator, MESSAGE_KEY_TEMP_MAX);

    if (!(temp_trend_tuple && forecast_start_tuple && num_entries_tuple)) {
        if (temp_trend_tuple || forecast_start_tuple || num_entries_tuple) {
            warn_bad(BAD_FORECAST, temp_trend_tuple != NULL,
                     forecast_start_tuple != NULL, num_entries_tuple != NULL);
        }
        return false;
    }

    // NUM_ENTRIES rides a separate tuple from the trend bytes; clamp it to the
    // trend tuple's own length so a skewed count can never size a read past
    // the array (write_data_if_changed memcmp/writes exactly this many bytes).
    int num_entries = (int) num_entries_tuple->value->int32;
    if (num_entries < 0) { num_entries = 0; }
    if (num_entries > (int) temp_trend_tuple->length) {
        num_entries = (int) temp_trend_tuple->length;
    }
#ifdef WW_ENABLE_MEMORY_LOGGING
    APP_LOG(APP_LOG_LEVEL_DEBUG, "MEM|forecast_payload|entries=%d|free=%lu|used=%lu",
            num_entries,
            (unsigned long)heap_bytes_free(),
            (unsigned long)heap_bytes_used());
#endif
    bool changed = false;
    changed |= persist_set_forecast_start((time_t) forecast_start_tuple->value->int32);
    changed |= persist_set_num_entries(num_entries);
    changed |= persist_set_temp_trend((uint8_t*) temp_trend_tuple->value->data, num_entries);
    if (temp_min_tuple) { changed |= persist_set_temp_min((int) temp_min_tuple->value->int32); }
    if (temp_max_tuple) { changed |= persist_set_temp_max((int) temp_max_tuple->value->int32); }

    // MESSAGE_KEY_* are compile-time constants (message_key_ids.auto.h), so the
    // table is static rodata instead of being built on the stack each message. Not
    // flash: the whole image loads into app RAM, so its bytes count like any other.
    static const SeriesWire WIRE[] = {
        { SERIES_SECOND, MESSAGE_KEY_SECONDARY_LINE_TREND_UINT8 },
        { SERIES_THIRD,  MESSAGE_KEY_THIRD_LINE_TREND_UINT8     },
#if defined(WW_LINE_STYLE)
        { SERIES_FOURTH, MESSAGE_KEY_FOURTH_LINE_TREND_UINT8    },
        { SERIES_FIFTH,  MESSAGE_KEY_FIFTH_LINE_TREND_UINT8     },
#endif
#if defined(PBL_PLATFORM_EMERY)
        // emery: the graph styles' spare trend, sent only while the shown styles draw five
        // series; a message without it deletes it (existence-keyed).
        { SERIES_SPARE,  MESSAGE_KEY_SPARE_LINE_TREND_UINT8     },
#endif
        { SERIES_BARS,   MESSAGE_KEY_BAR_TREND_UINT8            },
    };
    // Render-ready series (trend bytes only) — table-driven.
    // Element count = byte length (1 byte/elem). Empty/missing => count 0,
    // which the per-series setter treats per its own semantics (line/bar keep
    // a 0 count + stale trend; third deletes its key).
    for (unsigned w = 0; w < sizeof(WIRE) / sizeof(WIRE[0]); ++w) {
        Tuple *tt = dict_find(iterator, WIRE[w].trend_key);
        int count = tt ? (int) tt->length : 0;
        changed |= persist_series_set_trend(WIRE[w].id,
                       count ? (uint8_t*) tt->value->data : NULL, count);
    }

    *forecast_dirty |= changed;
    return true;
}

static bool handle_status(DictionaryIterator *iterator, bool *status_dirty, bool *radar_dirty) {
    Tuple *is_sleeping_tuple = dict_find(iterator, MESSAGE_KEY_IS_SLEEPING);

    if (!is_sleeping_tuple) {
        return false;
    }

    bool changed = false;
    const bool sleeping = (bool) is_sleeping_tuple->value->int16;
    changed |= persist_set_is_sleeping(sleeping);
    if (sleeping) {
        // Sleep onset latches the radar area into snooze immediately.
        // The latch is released on the wake transition by the awake check
        // in inbox_received_callback.
        *radar_dirty |= persist_set_radar_snooze(true);
    }

    *status_dirty |= changed;
    return true;
}

static uint32_t status_line_key(int line_id) {
    switch (line_id) {
        case 0: return MESSAGE_KEY_STATUS_LINE_1_UINT8;
        case 1: return MESSAGE_KEY_STATUS_LINE_2_UINT8;
        case 2: return MESSAGE_KEY_STATUS_LINE_3_UINT8;
#if defined(PBL_PLATFORM_EMERY)
        // emery: bars 4 to 6 (status_line.h STATUS_LINE_BAR4..6). The phone sends a bar's
        // line only while the bar is made, so a watch without them reads no tuple.
        case STATUS_LINE_BAR4: return MESSAGE_KEY_STATUS_LINE_5_UINT8;
        case STATUS_LINE_BAR5: return MESSAGE_KEY_STATUS_LINE_6_UINT8;
        case STATUS_LINE_BAR6: return MESSAGE_KEY_STATUS_LINE_7_UINT8;
#endif
        default: return MESSAGE_KEY_STATUS_LINE_4_UINT8;
    }
}

static bool handle_status_lines(DictionaryIterator *iterator, bool *status_dirty) {
    bool any = false;
    bool changed = false;
    for (int i = 0; i < STATUS_LINE_COUNT; i++) {
        Tuple *tuple = dict_find(iterator, status_line_key(i));
        if (!tuple) { continue; }
        any = true;
        if (tuple->type != TUPLE_BYTE_ARRAY ||
            !status_line_validate(tuple->value->data, tuple->length)) {
            // Reject atomically; the last good persisted line stays intact.
            warn_bad(BAD_STATUS_LINE, (unsigned) (i + 1), tuple->length, 0);
            continue;
        }
        changed |= persist_set_status_line((uint8_t) i, tuple->value->data,
                                           tuple->length);
    }
    *status_dirty |= changed;
    return any;
}

#if defined(WW_THRESHOLD_HIGHLIGHT)
// Packed weather-kind threshold levels — rides the weather message next to the
// packed lines (the phone computes them; the watch has no raw AQI/wind ints).
static bool handle_status_levels(DictionaryIterator *iterator, bool *status_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_STATUS_LEVELS_UINT8);
    if (!tuple) { return false; }
    if (tuple->type != TUPLE_BYTE_ARRAY || tuple->length < 1) {
        warn_bad(BAD_STATUS_LEVELS, tuple->length, 0, 0);
        return true;
    }
    // 2 LE bytes since UV joined the weather kinds (bits 8-9); a 1-byte value
    // (older phone JS) still reads correctly as the low byte.
    int levels = tuple->value->data[0];
    if (tuple->length >= 2) { levels |= tuple->value->data[1] << 8; }
    *status_dirty |= persist_set_status_levels(levels);
    return true;
}

// Threshold settings blob — rides the Clay message (enabled bits, colors, and
// the health-kind thresholds the watch compares live values against).
static bool handle_thresholds(DictionaryIterator *iterator, bool *status_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_CLAY_THRESHOLDS_UINT8);
    if (!tuple) { return false; }
    if (tuple->type != TUPLE_BYTE_ARRAY ||
        !status_threshold_settings_validate(tuple->value->data, tuple->length)) {
        // Reject atomically; the last good persisted blob stays intact.
        warn_bad(BAD_THRESHOLDS, tuple->length, 0, 0);
        return true;
    }
    *status_dirty |= persist_set_threshold_settings(tuple->value->data,
                                                    tuple->length);
    return true;
}
#endif  // WW_THRESHOLD_HIGHLIGHT

#if defined(WW_ON_DEMAND)
// The weather alerts' metric entries — On demand's alert items. They ride the
// weather message's status category next to the levels (the phone judges the
// alerts; the watch has no raw values).
// An empty array means nothing is alerting and clears the stored entries; a
// malformed one is dropped and the last good entries stay.
static bool handle_alert_entries(DictionaryIterator *iterator, bool *status_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_ALERT_ENTRIES_UINT8);
    if (!tuple) { return false; }
    if (tuple->type != TUPLE_BYTE_ARRAY
            || !alert_set_bytes_ok(tuple->value->data, tuple->length)) {
        warn_bad(BAD_ALERT_ENTRIES, tuple->length, 0, 0);
        return true;
    }
    *status_dirty |= persist_set_alert_entries(tuple->value->data, tuple->length);
    return true;
}

#if defined(WW_COUNTDOWNS)
// The countdown alerts' entries (countdown.h), a message of their own (ADR 0010). An empty array
// means no countdown and clears the stored entries; a malformed one is dropped and the last good
// entries stay.
static bool handle_countdowns(DictionaryIterator *iterator, bool *status_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_COUNTDOWN_ENTRIES_UINT8);
    if (!tuple) { return false; }
    if (tuple->type != TUPLE_BYTE_ARRAY
            || !countdown_bytes_ok(tuple->value->data, tuple->length)) {
        warn_bad(BAD_COUNTDOWNS, tuple->length, 0, 0);
        return true;
    }
    *status_dirty |= persist_set_countdown_entries(tuple->value->data, tuple->length);
    return true;
}
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: bars 4 to 6's On demand cells (status_threshold.h THRESH_OD_EXTRA_BYTES), on the
// Clay message beside the thresholds blob, whose cell bytes have no room for them. Any
// length but the cells' is dropped, and the last good cells stay.
static bool handle_od_extra(DictionaryIterator *iterator, bool *status_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_CLAY_OD_EXTRA_UINT8);
    if (!tuple) { return false; }
    if (tuple->type != TUPLE_BYTE_ARRAY || tuple->length != THRESH_OD_EXTRA_BYTES) {
        warn_bad(BAD_OD_EXTRA, tuple->length, 0, 0);
        return true;
    }
    *status_dirty |= persist_set_od_extra_cells(tuple->value->data, tuple->length);
    return true;
}
#endif
#endif  // WW_ON_DEMAND

#if defined(WW_FETCH_NOTICE)
static bool handle_notice(DictionaryIterator *iterator, bool *notice_dirty) {
    Tuple *notice_tuple = dict_find(iterator, MESSAGE_KEY_NOTICE_TEXT);
    if (!notice_tuple) {
        return false;
    }
    // A CSTRING tuple; an empty string clears the overlay.
    const char *text = (notice_tuple->type == TUPLE_CSTRING)
        ? notice_tuple->value->cstring : "";
    *notice_dirty |= persist_set_notice_text(text);
    return true;
}
#endif

static bool handle_sun_events(DictionaryIterator *iterator, bool *forecast_dirty, bool *status_dirty) {
    Tuple *sun_events_tuple = dict_find(iterator, MESSAGE_KEY_SUN_EVENTS);
    if (!sun_events_tuple) {
        return false;
    }

    // Packed as one start-type byte followed by two epoch timestamps; a
    // shorter tuple is corrupt/skewed — don't read past its end.
    if (sun_events_tuple->length < (int) (1 + 2 * sizeof(time_t))) {
        return false;
    }
    uint8_t sun_event_start_type = (uint8_t) sun_events_tuple->value->uint8;
    time_t *sun_event_times = (time_t*) (sun_events_tuple->value->data + 1);
    bool changed = false;
    changed |= persist_set_sun_event_start_type(sun_event_start_type);
    changed |= persist_set_sun_event_times(sun_event_times, 2);

    // Sun events feed the chart's day/night shading and the status row.
    *forecast_dirty |= changed;
    *status_dirty |= changed;
    return true;
}

#if defined(WW_RAIN_RADAR)
static bool handle_rain_radar(DictionaryIterator *iterator, bool *radar_dirty) {
    Tuple *rain_radar_exact_tuple = dict_find(iterator, MESSAGE_KEY_RAIN_RADAR_TREND_UINT8);
    Tuple *rain_radar_area_tuple  = dict_find(iterator, MESSAGE_KEY_RAIN_RADAR_TREND_AREA_UINT8);
    Tuple *rain_radar_start_tuple = dict_find(iterator, MESSAGE_KEY_RAIN_RADAR_START);
    // The notice (radar_limit.h): the phone's line, a string. The limit notice rides
    // in place of the three arrays and leaves the stored window untouched; the
    // out-of-coverage one rides with the clear.
    Tuple *notice_tuple = dict_find(iterator, MESSAGE_KEY_RAIN_RADAR_LIMITED);
    const bool limited_sent = notice_tuple != NULL;
    bool window_applied = false;   // a window or the clear was stored
    bool changed = false;

    if (!(rain_radar_exact_tuple && rain_radar_area_tuple && rain_radar_start_tuple)) {
        if (rain_radar_exact_tuple || rain_radar_area_tuple) {
            // Partial radar payload — log and discard so persist never holds half-state.
            // RAIN_RADAR_START alone is too generic an int32 to count as radar-flavoured.
            warn_bad(BAD_RADAR, rain_radar_exact_tuple != NULL,
                     rain_radar_area_tuple != NULL, rain_radar_start_tuple != NULL);
        } else if (!limited_sent) {
            return false;
        }
    } else if (rain_radar_exact_tuple->length == 0) {
        // Empty array from a non-DWD provider — clear persisted radar data.
        uint8_t zeros[24] = {0};
        changed |= persist_set_rain_radar_trend(zeros, 24);
        changed |= persist_set_rain_radar_trend_area(zeros, 24);
        changed |= persist_set_rain_radar_start(0);
        window_applied = true;
    } else if (rain_radar_exact_tuple->length < 24 || rain_radar_area_tuple->length < 24) {
        // Short arrays (version skew / corrupt payload) — discard rather than
        // overread the inbox and persist the trailing bytes as intensities.
        warn_bad(BAD_RADAR_SHORT, rain_radar_exact_tuple->length,
                 rain_radar_area_tuple->length, 0);
    } else {
        changed |= persist_set_rain_radar_trend(
            (uint8_t*) rain_radar_exact_tuple->value->data, 24);
        changed |= persist_set_rain_radar_trend_area(
            (uint8_t*) rain_radar_area_tuple->value->data, 24);
        changed |= persist_set_rain_radar_start(
            (time_t) rain_radar_start_tuple->value->int32);
        window_applied = true;
    }
    // The notice goes up when it arrives and comes down with the next stored
    // window or clear; a message with neither never touches the slot. A notice that
    // is no string stores as none.
    const int move = radar_notice_move(window_applied, limited_sent);
    if (move != 0) {
        changed |= persist_set_radar_notice((move > 0 && notice_tuple->type == TUPLE_CSTRING)
            ? notice_tuple->value->cstring : NULL);
    }
    *radar_dirty |= changed;
    return true;
}

// The radar's sky rows (clouds, sun, lightning): the RADAR_SKY_UINT8 blob,
// stored verbatim after a shape check (radar_sky.h). Its own outbox category,
// independent of the rain-radar tuples above. Empty clears the rows; a
// malformed blob is dropped so persist never holds one the layer would reject.
static bool handle_radar_sky(DictionaryIterator *iterator, bool *radar_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_RADAR_SKY_UINT8);
    if (!tuple) { return false; }
    if (tuple->type != TUPLE_BYTE_ARRAY) { return true; }
    if (tuple->length == 0) {
        *radar_dirty |= persist_set_radar_sky(NULL, 0);
        return true;
    }
    if (tuple->length > RADAR_SKY_MAX_BYTES
            || radar_sky_count(tuple->value->data, (int) tuple->length) == 0) {
        warn_bad(BAD_RADAR_SKY, tuple->length, 0, 0);
        return true;
    }
    *radar_dirty |= persist_set_radar_sky(tuple->value->data, tuple->length);
    return true;
}

// Custom radar empty-state text — settings-derived, so it rides the Clay
// message (see clay-payload.js). An empty text is stored as such: the user
// cleared the message and the radar draws no line. persist_set_norain_text also
// bounds the bytes to its 25 B buffer, so a skewed sender can't overrun it.
static bool handle_norain_text(DictionaryIterator *iterator, bool *radar_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_CLAY_NORAIN_TEXT);
    if (!tuple) {
        return false;
    }
    // A CSTRING tuple; anything else is stored as empty text, so the radar draws no line.
    const char *text = (tuple->type == TUPLE_CSTRING) ? tuple->value->cstring : "";
    *radar_dirty |= persist_set_norain_text(text);
    return true;
}
#endif  // WW_RAIN_RADAR

static bool handle_palette(DictionaryIterator *iterator, bool *forecast_dirty,
                           bool *radar_dirty) {
    Tuple *bar_tuple   = dict_find(iterator, MESSAGE_KEY_BAR_PALETTE_UINT8);
#if defined(WW_RAIN_RADAR)
    Tuple *radar_tuple = dict_find(iterator, MESSAGE_KEY_RADAR_PALETTE_UINT8);
    if (!bar_tuple && !radar_tuple) {
        return false;
    }
#else
    // aplite: no radar layer, so the radar palette is never applied.
    (void) radar_dirty;
    if (!bar_tuple) {
        return false;
    }
#endif
    if (bar_tuple) {
        *forecast_dirty |= palette_set_bar(bar_tuple->value->data, (int) bar_tuple->length);
    }
#if defined(WW_RAIN_RADAR)
    if (radar_tuple) {
        *radar_dirty |= palette_set_radar(radar_tuple->value->data, (int) radar_tuple->length);
    }
#endif
    return true;
}

#if defined(WW_CURVE_INSET)
// Per-series forecast curve insets — settings-derived, so the tuple rides the
// Clay message (see clay-payload.js). The phone sends five render-ready px
// values, one per series in SeriesId order ([FIRST, SECOND, THIRD, FOURTH,
// FIFTH]: temp's inset, which a temperature-axis metric line — feels-like or
// dew point — shares; every other metric 0); the watch stays metric-agnostic
// and just persists them for load_dataset. The phone JS and this handler ship
// in one .pbw, so any other length is malformed — no short-tuple fallback.
// aplite keeps its frozen constant insets, so the handler compiles out there
// (mirrors the threshold handlers above).
static bool handle_curve_insets(DictionaryIterator *iterator, bool *forecast_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_CLAY_CURVE_INSET_UINT8);
    if (!tuple) { return false; }
    if (tuple->type != TUPLE_BYTE_ARRAY || tuple->length != CURVE_INSET_BYTES) {
        // Reject atomically; the last good persisted tuple stays intact.
        warn_bad(BAD_CURVE_INSETS, tuple->length, 0, 0);
        return true;
    }
    // Defensive clamp to the slider's 0..14 px range so a skewed sender can
    // never push a curve's mapping outside the plot.
    uint8_t insets[CURVE_INSET_BYTES];
    for (int i = 0; i < CURVE_INSET_BYTES; i++) {
        const uint8_t v = tuple->value->data[i];
        insets[i] = v > CURVE_INSET_MAX ? CURVE_INSET_MAX : v;
    }
    *forecast_dirty |= persist_set_curve_insets(insets);
    return true;
}
#endif  // WW_CURVE_INSET

// Forecast line styling — settings-derived, so the tuple rides the Clay message
// (see clay-payload.js) instead of costing 44 B on every weather send, packed
// as one array. NOT compiled out on aplite: every
// platform renders the forecast graph, so every platform needs the colours.
//
// Head (always present): [0] main-metric line, [1] area fill, [2] second-metric line,
// [3] line flags (bit 0 = fill on; bit 1 = bold hi/lo, persist.h LINE_STYLE_FLAG_BOLD_NUMBERS).
// Tail (optional): bytes [4..7] ARE the NIGHT_COLORS persist blob, byte for
// byte — layout in persist.h. Nothing is repacked or translated on the way
// through.
// Second tail (optional): [8] the third-metric line colour, then bytes
// [9..11] ARE the LINE_STYLES persist blob (per-line marker styles), byte for
// byte — layout in persist.h. The block is WW_LINE_STYLE-guarded on the
// consuming side, so aplite stores neither and simply ignores the trailing bytes.
//
// CONTRACT for growing this tuple: LINE_STYLE_BYTES is a MINIMUM length, not an
// exact one, and everything past it is an optional tail guarded by its own
// `length >= <offset> + <size>` check. A shorter tuple (a stale fixture) is still
// applied in full and each absent tail block keeps its last good persisted value.
// Append a new block plus its own length check; widening LINE_STYLE_BYTES instead
// would start REJECTING those shorter tuples. Removing a byte moves the blocks after
// it (2.3.0 did), which is safe only because the phone and watch ship in one .pbw.
#define LINE_STYLE_BYTES 4
#define LINE_STYLE_FLAG_SECONDARY_FILL 0x01
// Where the NIGHT_COLORS blob starts. Unguarded: the wire layout is the same on
// every platform — only the CONSUMPTION of the tail is colour-only, since B&W
// builds have no persist accessors for it (persist.h) and never paint it.
#define LINE_STYLE_NIGHT_OFFSET 4
// Second appended tail block, ONE unit: [8] the third-metric line colour,
// then bytes [9..11] ARE the LINE_STYLES persist blob (per-line marker
// styles), byte for byte — layout in persist.h. The phone only ever appends
// these four bytes together (forecast-graphs/domain/graph-wire.js), so one length check guards the
// block. Offsets unguarded like the night offset above; the CONSUMING arm is
// WW_LINE_STYLE-guarded, so aplite ignores the trailing bytes it may still
// receive.
#define LINE_STYLE_EXT_OFFSET 8
#define LINE_STYLE_EXT_BYTES 4
#if defined(PBL_COLOR)
_Static_assert(LINE_STYLE_EXT_OFFSET == LINE_STYLE_NIGHT_OFFSET + NIGHT_COLOR_BYTES,
               "the style block starts where the night colours end");
#endif
// Third appended tail block: [12] the fourth-metric line colour, [13] its
// style byte (kind | field, as a LINE_STYLES byte). Own length check, per the
// growth contract; WW_LINE_STYLE-guarded like the block above.
#define LINE_STYLE_FIFTH_OFFSET 12
#define LINE_STYLE_FIFTH_BYTES 2
// Fourth appended tail block: bytes [14..16] ARE the TEMP_COLORS persist blob (the
// temperature line's colors), byte for byte — layout in persist.h. Own length check, per
// the growth contract; its consumption is colour-only like the night block's.
#define LINE_STYLE_TEMP_OFFSET 14

static bool handle_line_style(DictionaryIterator *iterator, bool *forecast_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_CLAY_LINE_STYLE_UINT8);
    if (!tuple) { return false; }
    if (tuple->type != TUPLE_BYTE_ARRAY || tuple->length < LINE_STYLE_BYTES) {
        // Reject atomically; the last good persisted colors stay intact.
        warn_bad(BAD_LINE_STYLE, tuple->length, 0, 0);
        return true;
    }
    // The phone packs each color as a single GColor8 argb byte (the encoding
    // the bar/radar palettes and the threshold blob already use), so build the
    // GColor directly — GColorFromHEX takes 0xRRGGBB and would mangle these.
    const uint8_t *b = tuple->value->data;
#if defined(PBL_COLOR)
    // The fourth tail block, first and straight into the dirty flag: among the others it costs
    // basalt's image 28 bytes more.
    if (tuple->length >= LINE_STYLE_TEMP_OFFSET + TEMP_COLOR_BYTES) {
        *forecast_dirty |= persist_set_temp_colors(&b[LINE_STYLE_TEMP_OFFSET]);
    }
#endif
    bool changed = false;
    changed |= persist_series_set_color(SERIES_SECOND, (GColor){ .argb = b[0] });
    changed |= persist_set_fill_color((GColor){ .argb = b[1] });
    changed |= persist_series_set_color(SERIES_THIRD, (GColor){ .argb = b[2] });
    changed |= persist_set_line_fill((b[3] & LINE_STYLE_FLAG_SECONDARY_FILL) != 0);
#if defined(PBL_COLOR)
    // Optional tails: store them straight through, so forecast_layer.c reads the
    // wire's own bytes back in a single persist hit each.
    if (tuple->length >= LINE_STYLE_NIGHT_OFFSET + NIGHT_COLOR_BYTES) {
        changed |= persist_set_night_colors(&b[LINE_STYLE_NIGHT_OFFSET]);
    }
#endif
#if defined(WW_LINE_STYLE)
    changed |= persist_set_forecast_numbers_bold(line_style_bold_numbers(b[3]));
    if (tuple->length >= LINE_STYLE_EXT_OFFSET + LINE_STYLE_EXT_BYTES) {   // second tail block
        changed |= persist_set_fourth_line_color(
            (GColor){ .argb = b[LINE_STYLE_EXT_OFFSET] });
        changed |= persist_set_line_styles(&b[LINE_STYLE_EXT_OFFSET + 1]);
    }
    if (tuple->length >= LINE_STYLE_FIFTH_OFFSET + LINE_STYLE_FIFTH_BYTES) {
        changed |= persist_set_fifth_line_color(
            (GColor){ .argb = b[LINE_STYLE_FIFTH_OFFSET] });
        changed |= persist_set_fifth_line_style(b[LINE_STYLE_FIFTH_OFFSET + 1]);
    }
#endif
    *forecast_dirty |= changed;
    return true;
}

#if defined(PBL_PLATFORM_EMERY)
// emery: the graph styles' records (graph_style.h) — settings-derived, so they ride the
// Clay message (clay-payload.js). One optional tuple per style: a record is stored as sent,
// an empty tuple deletes it (no screen shows that style, or every screen shows the first).
// A malformed record is refused whole, so the last good one stays. Unconditional like
// handle_line_style: the fixture path bundles the settings onto the weather message.
static bool handle_graph_styles(DictionaryIterator *iterator, bool *forecast_dirty) {
    const uint32_t keys[GRAPH_STYLE_COUNT] = {
        MESSAGE_KEY_CLAY_GRAPH_STYLE_1_UINT8, MESSAGE_KEY_CLAY_GRAPH_STYLE_2_UINT8,
        MESSAGE_KEY_CLAY_GRAPH_STYLE_3_UINT8 };
    bool handled = false;
    for (uint8_t k = 0; k < GRAPH_STYLE_COUNT; ++k) {
        Tuple *tuple = dict_find(iterator, keys[k]);
        if (!tuple) { continue; }
        handled = true;
        const int len = (tuple->type == TUPLE_BYTE_ARRAY) ? (int) tuple->length : -1;
        if (len != 0 && (len < 0 || !graph_style_valid(tuple->value->data, len))) {
            warn_bad(BAD_GRAPH_STYLE, k + 1u, tuple->length, 0);
            continue;
        }
        *forecast_dirty |= persist_set_graph_style(k, tuple->value->data, (size_t) len);
    }
    return handled;
}

// emery: the days series a days graph draws (days_series.h; docs/adr/0014), in a weather
// category of its own: the phone sends it only while a screen shows a days graph and only when
// its bytes change. An empty tuple clears it; a malformed one is refused whole, so the last
// good series stays. Kept in RAM and in persist (days_series.c), written only when it changed.
static bool handle_days_series(DictionaryIterator *iterator, bool *forecast_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_DAYS_SERIES_UINT8);
    if (!tuple) { return false; }
    const int len = (tuple->type == TUPLE_BYTE_ARRAY) ? (int) tuple->length : -1;
    if (len != 0 && (len < 0 || !days_series_valid(tuple->value->data, len))) {
        warn_bad(BAD_DAYS_SERIES, tuple->length,
                 tuple->length > 0 ? tuple->value->data[0] : 0u,
                 tuple->length > 2 ? tuple->value->data[2] : 0u);
        return true;
    }
    *forecast_dirty |= days_series_set(tuple->value->data, len);
    return true;
}

// emery: Daily summary's days (daily_summary.h; docs/adr/0015), in a weather category of its
// own: the phone sends them only while a screen shows Daily summary and only when their bytes
// change. An empty tuple clears them; a malformed one is refused whole, so the last good days
// stay. Kept in RAM and in persist (daily_summary.c), written only when they changed.
static bool handle_daily_summary(DictionaryIterator *iterator, bool *daily_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_DAILY_SUMMARY_UINT8);
    if (!tuple) { return false; }
    const int len = (tuple->type == TUPLE_BYTE_ARRAY) ? (int) tuple->length : -1;
    if (len != 0 && (len < 0 || !daily_summary_valid(tuple->value->data, len))) {
        warn_bad(BAD_DAILY_SUMMARY, tuple->length,
                 tuple->length > 0 ? tuple->value->data[0] : 0u, 0);
        return true;
    }
    *daily_dirty |= daily_summary_set(tuple->value->data, len);
    return true;
}
#endif

#if defined(NIGHT_LIGHT_SUPPORTED)
// "Dim backlight" (the Nighttime card) — the tint the RGB backlight LED burns at
// night and the window it burns it in. Settings-derived, so the tuple rides the Clay
// message alongside the line styling above.
//
// STORAGE ONLY: this writes the persisted tuple and reports whether it moved.
// Nothing here touches the LED. The apply cannot live in a message handler at all —
// light_set_color_rgb888()'s override lasts only while the app is foregrounded and
// the system resets it on preempt (app_light.h), so it needs the tick and focus
// paths night_light.c owns. What the change report buys is a re-apply at the
// checkpoint at the end of inbox_received_callback, which is the one path a
// night-light-only settings save reaches.
//
// Wire layout, canonical copy in persist.h: [0..2] LED r, g, b as RAW 8-bit channels,
// [3] window start hour INCLUSIVE, [4] window end hour EXCLUSIVE. The bytes are
// stored verbatim — nothing repacked or translated on the way through, the same
// deal the NIGHT_COLORS tail above gets. The window wraps past midnight and
// start == end means NEVER, which is exactly what the phone sends (all five bytes
// zeroed) when the toggle is off: there is no enabled flag to look for.
//
// GUARDED WHOLE, like handle_curve_insets / handle_thresholds above, by
// NIGHT_LIGHT_SUPPORTED (persist.h — "this WATCH has the LED": the SDK's
// PBL_RGB_BACKLIGHT capability, emery alone today). That is the gate for STORAGE,
// and it is the right one here because it is exactly what declares the persist
// accessors this handler calls. The sibling gate WW_COLOR_BACKLIGHT (wscript, also
// emery alone) means "this BUILD carries the LED-driving module", which is why the
// re-apply at the end of inbox_received_callback carries it and this handler does
// not — the same way PBL_HEALTH and WW_VIEW_CYCLE coexist. Everywhere else the
// handler, its dict_find and the whole persist surface drop out of the image and
// --gc-sections reaps the rest. The phone sends the key to EVERY watch on purpose
// (clay-payload.js: gating it on watchInfo would starve a real emery watch over a
// platform-detection hiccup), so the skipping is the watch's job. What is NOT
// guarded is the LAYOUT knowledge itself — persist.h's NIGHT_LIGHT_BYTES and
// night_light_wire_ok() are compiled on every platform, for the reason the
// LINE_STYLE_NIGHT_OFFSET comment above gives: the wire is identical everywhere,
// only the consumption is hardware-bound.
//
// GROWTH CONTRACT, the same one CLAY_LINE_STYLE_UINT8 spells out: NIGHT_LIGHT_BYTES
// is a MINIMUM length, not an exact one. A longer tuple from a newer phone applies
// its first five bytes and ignores the tail; a shorter or absent one changes nothing
// at all. Append a sixth byte behind its own `length >= <offset> + <size>` check
// rather than widening the minimum, which would start REJECTING the five-byte tuples
// today's phone bundle still emits.
static bool handle_night_light(DictionaryIterator *iterator, bool *night_light_dirty) {
    Tuple *tuple = dict_find(iterator, MESSAGE_KEY_CLAY_NIGHT_LIGHT_UINT8);
    if (!tuple) { return false; }
    if (tuple->type != TUPLE_BYTE_ARRAY
            || !night_light_wire_ok(tuple->value->data, tuple->length)) {
        // Reject atomically; the last good persisted tuple stays intact. An hour
        // byte outside 0..23 lands here too: clamping it would invent a window the
        // user never picked, and for this feature the window IS the on/off state.
        warn_bad(BAD_NIGHT_LIGHT, tuple->length, 0, 0);
        return true;
    }
    *night_light_dirty |= persist_set_night_light(tuple->value->data);
    return true;
}
#endif  // NIGHT_LIGHT_SUPPORTED

// Parse (bytes→Config, config_wire.c) is separate from apply (Config→persist +
// cache reload + dirty bit, here). config_parse_wire returning false means the
// message carries no config — normal for weather messages.
static bool handle_clay_config(DictionaryIterator *iterator, bool *config_dirty) {
    Config config;
    if (!config_parse_wire(iterator, &config)) {
        return false;
    }
    if (persist_set_config(config)) {
        config_refresh();   // reload the cached config (persist no longer does this)
        *config_dirty = true;
    }
    return true;
}

static bool handle_holidays(DictionaryIterator *iterator, bool *calendar_dirty) {
    Tuple *holidays_tuple = dict_find(iterator, MESSAGE_KEY_HOLIDAYS);
    if (!holidays_tuple || holidays_tuple->length < 8) {
        return false;
    }

    // Packed little-endian: bytes 0-3 = int32 anchor (serial day of bit 0's
    // date), bytes 4-7 = uint32 mask (bit j => date anchor+j is a holiday).
    const uint8_t *d = holidays_tuple->value->data;
    int32_t anchor = (int32_t) ((uint32_t) d[0]
        | ((uint32_t) d[1] << 8)
        | ((uint32_t) d[2] << 16)
        | ((uint32_t) d[3] << 24));
    uint32_t mask = (uint32_t) d[4]
        | ((uint32_t) d[5] << 8)
        | ((uint32_t) d[6] << 16)
        | ((uint32_t) d[7] << 24);

    bool changed = false;
    changed |= persist_set_holiday_anchor(anchor);
    changed |= persist_set_holiday_mask(mask);
    *calendar_dirty |= changed;
    return true;
}

static void inbox_received_callback(DictionaryIterator *iterator, void *context) {
    APP_LOG(APP_LOG_LEVEL_DEBUG, "Inbox received: %u bytes",
            (unsigned) dict_size(iterator));

    bool handled = false;
    bool forecast_dirty = false;  // chart + loading overlay
    bool notice_dirty = false;    // fetch-error / info overlay text
    bool status_dirty = false;    // status row
    bool radar_dirty = false;     // radar chart + top-view availability
    bool config_dirty = false;    // whole window (config feeds every layer)
    bool calendar_dirty = false;  // calendar holiday highlights only
#if defined(PBL_PLATFORM_EMERY)
    bool daily_dirty = false;     // emery: Daily summary (its look follows its days)
#endif
#if defined(NIGHT_LIGHT_SUPPORTED)
    bool night_light_dirty = false;  // backlight tint/window (RGB-backlight watches only)
#endif
#if defined(WW_RAIN_RADAR)
    // main_window_radar_has_data() is the ONE radar-availability fact the ViewSpec
    // resolves against — the snooze latch/release does NOT feed it. Snapshot it
    // around the handlers so the top view is re-applied only when availability
    // actually flipped (see the radar block below).
    const bool radar_avail_before = main_window_radar_has_data();
#endif
    bool forecast_present = handle_forecast(iterator, &forecast_dirty);
    handled |= forecast_present;
#if defined(WW_FETCH_NOTICE)
    handled |= handle_notice(iterator, &notice_dirty);
    // A forecast only ever arrives from a successful fetch, so any forecast
    // payload clears a lingering error/info overlay (self-heal if a phone→watch
    // clear was ever missed).
    if (forecast_present) {
        notice_dirty |= persist_set_notice_text("");
    }
#endif
    handled |= handle_status(iterator, &status_dirty, &radar_dirty);
    handled |= handle_status_lines(iterator, &status_dirty);
#if defined(WW_THRESHOLD_HIGHLIGHT)
    // aplite renders its status rows from the lean status_row_aplite.c twin, which has
    // no threshold highlighting, so it ignores both threshold tuples and the whole
    // contract module + persist surface drops out (--gc-sections). Mirrors the radar
    // handler below.
    handled |= handle_status_levels(iterator, &status_dirty);
    handled |= handle_thresholds(iterator, &status_dirty);
#endif
#if defined(WW_ON_DEMAND)
    // aplite has no On demand (the lean status-row twin draws none) and the phone
    // never sends it the tuple.
    handled |= handle_alert_entries(iterator, &status_dirty);
#if defined(WW_COUNTDOWNS)
    // Only emery shows countdowns for now (WW_COUNTDOWNS); the phone sends the tuple to no other
    // watch.
    handled |= handle_countdowns(iterator, &status_dirty);
#endif
#if defined(PBL_PLATFORM_EMERY)
    // emery: bars 4 to 6's On demand cells.
    handled |= handle_od_extra(iterator, &status_dirty);
#endif
#endif
    handled |= handle_sun_events(iterator, &forecast_dirty, &status_dirty);
#if defined(WW_RAIN_RADAR)
    // aplite has no radar layer (--gc-sections reaps rain_radar_layer.c), so it
    // ignores inbound radar payloads; the whole radar persist surface drops too.
    handled |= handle_rain_radar(iterator, &radar_dirty);
    handled |= handle_radar_sky(iterator, &radar_dirty);
    // The no-rain text repaints via the same radar_dirty checkpoint below
    // (rain_radar_layer_refresh), so an open radar view redraws on save.
    handled |= handle_norain_text(iterator, &radar_dirty);
#endif
    handled |= handle_palette(iterator, &forecast_dirty, &radar_dirty);
#if defined(WW_CURVE_INSET)
    // aplite keeps its frozen constant curve insets (load_dataset's #else arm),
    // so it ignores the inset tuple and the persist surface drops out.
    handled |= handle_curve_insets(iterator, &forecast_dirty);
#endif
    // Unconditional like handle_palette: the fixture path bundles the styling
    // onto the weather message (fixture-weather.js), so this must not sit
    // behind a "settings message only" branch or fixtures render stale colors.
    handled |= handle_line_style(iterator, &forecast_dirty);
#if defined(PBL_PLATFORM_EMERY)
    // emery: each screen's graph style (graph_style.h).
    handled |= handle_graph_styles(iterator, &forecast_dirty);
    // emery: the days graph's series.
    handled |= handle_days_series(iterator, &forecast_dirty);
    // emery: Daily summary's days.
    handled |= handle_daily_summary(iterator, &daily_dirty);
#endif
#if defined(NIGHT_LIGHT_SUPPORTED)
    // Called for every inbound message like handle_line_style above, not behind a
    // "settings message only" branch: the fixture path bundles claySettings onto the
    // weather message (fixture-weather.js).
    handled |= handle_night_light(iterator, &night_light_dirty);
#endif
    handled |= handle_clay_config(iterator, &config_dirty);
    handled |= handle_holidays(iterator, &calendar_dirty);
#if defined(WW_RAIN_RADAR)
    // Availability is settled once the handlers above have run; the snooze latch
    // below can't move it (it does not feed the predicate).
    const bool radar_avail_changed =
        radar_avail_before != main_window_radar_has_data();
#endif

    // Release the radar-snooze latch whenever we're awake. Runs after every
    // handler so it can't race the IS_SLEEPING tuple in the same payload.
    // persist_set_radar_snooze is idempotent, so this only does work on the
    // actual wake transition. The latch must NOT be gated on a fresh radar
    // payload: the outbox dedupes the radar category independently, so when
    // the post-wake radar is a dry, merely time-shifted window it is
    // suppressed (overlap matches + tail dry) and no releasing payload ever
    // arrives — which used to leave the snooze screen latched forever. The
    // cached chart is safe to reveal regardless: rain_radar_layer_tick
    // self-advances the window every minute during sleep, so it already
    // holds exactly the data PKJS would (re)send.
    if (!persist_get_is_sleeping()) {
        radar_dirty |= persist_set_radar_snooze(false);
    }

    // The rain-countdown rescan comes FIRST, before anything paints: the countdown is
    // pure data that every On demand bar's refresh reads (status_on_demand.c), and
    // the status rows are signature-gated (an unchanged signature repaints nothing), so
    // a row refreshed ahead of the rescan would keep showing the old rain alert until
    // the next minute tick. The radar payload (or the snooze latch/release) is the
    // countdown's only data-change source, hence the radar_dirty gate.
    // The countdown's only reader is the On demand Rain item: aplite does not build
    // it (WW_ON_DEMAND, 24 KB budget), so it skips the rescan and rain_countdown.c is
    // --gc-sections'd out of that image.
#if defined(WW_ON_DEMAND)
    if (radar_dirty) {
        rain_countdown_refresh(watch_services_now());
    }
#endif
    // The loading/notice overlay rides main_window_refresh() (which the config
    // block below reaches via main_window_apply_top_view), so a weather- or
    // notice-only message is the one case that has to refresh it here — those
    // repaint per-category rather than through a whole-window refresh. The
    // !config_dirty arm only avoids a same-message double refresh (the fixture
    // path bundles claySettings onto the weather message).
    if (!config_dirty && (forecast_dirty || notice_dirty)) {
        loading_layer_refresh();
    }
    if (config_dirty) {
        main_window_apply_theme();   // background first: every render below paints on it
        // Config feeds every layer, and main_window_apply_top_view() covers all of them:
        // it re-applies the view (health_mode may have been changed, e.g. to off, while
        // the alternate view is shown, so the watch falls back to forecast immediately)
        // and ends in the same render + main_window_refresh() the per-category blocks
        // below would do. So it SUBSUMES them — clear the flags it just covered rather
        // than paying for a second layout compute and a second whole-window refresh.
        main_window_apply_top_view();
#if defined(PBL_HEALTH)
        // A changed HR scale (or other graph-affecting setting) must re-derive from the
        // cache, not repaint the already-blanked/rescaled statics from before the save.
        main_window_refresh_health_graph();
#endif
        forecast_dirty = false;
        status_dirty = false;
        calendar_dirty = false;
    }
    if (forecast_dirty) {
        forecast_layer_refresh();
    }
#if defined(PBL_PLATFORM_EMERY)
    // emery: Daily summary lays out again for its days, and for the days graph whose columns it
    // takes (its series or its style, which a graph style record brings); the config block
    // above already laid every view out again.
    if (!config_dirty && (daily_dirty || forecast_dirty)) {
        main_window_daily_changed();
    }
#endif
    if (status_dirty) {
        // Every band row renders the same status slots (texts, levels, thresholds,
        // bold), so they all repaint on this checkpoint rather than waiting for the
        // next minute tick; the strip carries slots of its own.
        status_bar_refresh_all();
        top_status_layer_refresh();
#if defined(PBL_HEALTH)
        // A new line can show a health reading no row showed before: read it now.
        main_window_sync_health();
#endif
#if defined(WW_COUNTDOWNS)
        // New entries, or bars that show others: the countdowns' next change is another.
        main_window_bars_changed();
#endif
    }
    if (radar_dirty) {
#if defined(WW_RAIN_RADAR)
        rain_radar_layer_refresh();
#endif
        // Any bar with the Rain item derives it from the countdown rescanned above: the strip
        // (right by default) and any band bar the user gave it refresh for the rescan here,
        // unless an earlier block already refreshed them AFTER that rescan, as the config
        // block's whole-window refresh and the status block's refresh of every bar and the
        // strip do. Nothing a row reads is produced in between (rain_radar_layer_refresh()
        // above is only a layer_mark_dirty), so a second pass would re-run a full three-slot
        // persist read per row for an identical picture.
        if (!config_dirty && !status_dirty) {
            top_status_layer_refresh();
#if defined(WW_ON_DEMAND)
            status_bar_tick();
#endif
#if defined(WW_ALERT_FLICK)
            main_window_bars_changed();   // emery: the rain alert's flick (alert_flick.h)
#endif
        }
#if defined(WW_RAIN_RADAR)
        // Radar availability may have switched — re-evaluate the top view so a cleared
        // radar falls back to the calendar. Only on the actual flip: sleep/snooze do not
        // feed the ViewSpec, so the latch/release alone would cost a full layout compute
        // plus a whole-window refresh for a view that cannot have changed.
        // Not when the config block already ran it: that block sits AFTER every
        // handler, so it already resolved the view against the new radar start epoch.
        // Reachable on the fixture path, where fixture-weather.js bundles claySettings
        // onto the weather message (see above), so a fixture with a radar start epoch
        // replayed over a zero-radar state would otherwise pay two layout computes.
        if (radar_avail_changed && !config_dirty) {
            main_window_apply_top_view();
        }
#endif
    }
    if (calendar_dirty) {
        calendar_layer_refresh();
    }
#if defined(NIGHT_LIGHT_SUPPORTED)
    if (night_light_dirty) {
        // The tint or the window actually moved, so the LED wants re-evaluating
        // now rather than at the next minute tick — a save made from inside the
        // window has to take effect while the user is still looking at the watch.
        // This is the ONLY checkpoint that reaches a night-light-only save:
        // config_dirty is set by handle_clay_config alone, so a Clay message that
        // changed nothing but these five bytes never touches main_window_refresh()
        // and would otherwise heal up to 60 s late — on exactly the interaction the
        // feature is configured through. The persist setter's change report is what
        // keeps a settings save that left the tuple alone from re-tinting anything,
        // and night_light_refresh() is itself a no-op unless the answer moved, so
        // the double path (here + config_dirty's main_window_refresh) costs nothing.
#if defined(WW_COLOR_BACKLIGHT)
        night_light_refresh();
#else
        // Storage without an apply: this build persisted the tuple (the watch
        // claims an RGB backlight) but carries no night_light.c to drive it, which
        // wscript's emery-only WW_COLOR_BACKLIGHT never produces today. Say so
        // rather than silently doing nothing — see night_light.c's #error, which
        // catches the opposite, link-breaking half of the same drift.
        APP_LOG(APP_LOG_LEVEL_DEBUG, "Night-light settings changed (not applied on this build)");
#endif
    }
#endif
    if (!handled) {
        APP_LOG(APP_LOG_LEVEL_WARNING, "Bad payload");
    }
}

static void inbox_dropped_callback(AppMessageResult reason, void *context) {
    APP_LOG(APP_LOG_LEVEL_ERROR, "Message dropped!");
}

void app_message_send_startup_state(bool has_forecast_data) {
    DictionaryIterator *outbox;
    AppMessageResult result = app_message_outbox_begin(&outbox);

    if (result != APP_MSG_OK) {
        APP_LOG(APP_LOG_LEVEL_ERROR, "Unable to begin startup outbox: %d", result);
        return;
    }

    dict_write_uint8(outbox, MESSAGE_KEY_WATCH_HAS_FORECAST_DATA, has_forecast_data ? 1 : 0);
    dict_write_uint8(outbox, MESSAGE_KEY_WATCH_HAS_CONFIG, persist_has_config() ? 1 : 0);
    result = app_message_outbox_send();

    if (result != APP_MSG_OK) {
        APP_LOG(APP_LOG_LEVEL_ERROR, "Unable to send startup state: %d", result);
    }
}

void app_message_init() {
    app_message_register_inbox_received(inbox_received_callback);
    app_message_register_inbox_dropped(inbox_dropped_callback);

    // All changed categories ride in one inbound message (outbox.js bundles them because the
    // channel is half-duplex). The heaviest bundle is DWD + wind: the third line (any metric,
    // gust too) rides alongside the secondary line, plus rain radar + status + sun. The palette
    // and the line styling ride the Clay message instead (clay-payload.js; handle_palette /
    // handle_line_style above). test/repo/inbox-size.test.js is the authoritative computation.
    // 528 (was 512): the selectable top-strip middle slot lets City pack up to 19 text bytes
    // where the fixed Date packed none (+19 B worst case, 517 B). 536 (was 528): the threshold
    // levels byte rides as its own tuple, 1 value byte + the 7-byte header (525 B; headroom 11).
#if defined(PBL_PLATFORM_APLITE)
    // aplite: the buffer comes out of its tiny heap, so 536 B is a hard ceiling;
    // its bundle never carries the fourth/fifth metric lines (WW_LINE_STYLE).
    const int inbox_size = 536;
#elif defined(PBL_PLATFORM_EMERY)
    // emery: 1024 (was 640, 2.2.0): the long forecast span's six 68-byte trends make the
    // heaviest bundle 867 B, 875 B with a cleared notice (test/repo/inbox-size.test.js); 128 KB of
    // app RAM has the room. Every other watch is never sent more than 24 hours. 1280 (was
    // 1024, 3.0.0): bars 4 to 6's lines ride the status category, up to 51 B each, so the
    // heaviest bundle is 1095 B, 1103 B with a cleared notice. 1536 (was 1280): the days graph's
    // series (DAYS_SERIES_UINT8, up to 305 B with its header; docs/adr/0014) and Daily summary
    // (DAILY_SUMMARY_UINT8, 27 B; docs/adr/0015) ride beside that bundle, 1437 B in all.
    const int inbox_size = 1536;
#else
    // Every other platform carries the extra metric lines (test/repo/inbox-size.test.js sizes each
    // platform's heaviest bundle against its own value here). Their heap is not spare either:
    // on basalt, diorite and flint it shares 64 KB with the app image (check-64k-size.sh), so
    // every inbox byte counts there too. 640 (was 600): the weather alerts' ALERT_ENTRIES_UINT8
    // tuple rides the status category, 7 B of tuple header + up to 20 entry bytes. aplite
    // stays at 536: it has no On demand and never receives the tuple.
    const int inbox_size = 640;
#endif
    const int outbox_size = dict_calc_buffer_size(2, sizeof(uint8_t), sizeof(uint8_t));
    APP_LOG(APP_LOG_LEVEL_INFO, "AppMessage buffer sizes: inbox=%d outbox=%d", inbox_size, outbox_size);
    app_message_open(inbox_size, outbox_size);
    MEMORY_LOG_HEAP("after_app_message_open");
}
