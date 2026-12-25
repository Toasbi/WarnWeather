#pragma once
// Minimal host stand-in for <pebble.h>: just the geometry types layout.c needs.
// If layout.c ever needs more from the SDK than this, that is a design regression —
// the layout module must stay pure (see docs/superpowers/specs/2026-07-04-layout-…).
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>
#include <time.h>   // time_t — health_build.* signatures need it (layout.c did not)

typedef struct { int16_t x; int16_t y; } GPoint;
typedef struct { int16_t w; int16_t h; } GSize;
typedef struct { GPoint origin; GSize size; } GRect;

// Same trick as the real SDK: GRect is both a type and a constructor macro.
#define GRect(x, y, w, h) \
    ((GRect){ .origin = { (int16_t)(x), (int16_t)(y) }, .size = { (int16_t)(w), (int16_t)(h) } })
#define GPoint(x, y) ((GPoint){ (int16_t)(x), (int16_t)(y) })
bool grect_equal(const GRect *const rect_a, const GRect *const rect_b);

// --- health_cache_test.c additions ------------------------------------------
// health_cache.c pulls in persist.h/bottom_view.h/chart.h, whose DECLARATIONS
// mention these SDK types (no implementations are exercised on the host beyond
// the app_timer fakes the test file provides).
typedef union { uint8_t argb; } GColor8;
typedef GColor8 GColor;
#define GColorBlack ((GColor){ .argb = 0xC0 })
#define GColorWhite ((GColor){ .argb = 0xFF })
typedef void *GFont;
// The system fonts' keys, as the SDK's pebble_fonts.h defines them (daily_summary_layer.h).
#define FONT_KEY_GOTHIC_24 "RESOURCE_ID_GOTHIC_24"
#define FONT_KEY_GOTHIC_24_BOLD "RESOURCE_ID_GOTHIC_24_BOLD"
typedef struct GContext GContext;
typedef struct Layer Layer;
typedef struct Window Window;
typedef void (*LayerUpdateProc)(Layer *layer, GContext *ctx);

// --- Drawing: a test that compiles drawing code defines these as recorders -----------
void graphics_context_set_stroke_color(GContext *ctx, GColor color);
void graphics_context_set_stroke_width(GContext *ctx, uint8_t stroke_width);
void graphics_draw_line(GContext *ctx, GPoint p0, GPoint p1);
// The rest of what the chart engine draws with (appendix/chart.c and hatch.c, which
// chart_raster_test.c rasterizes), as SDK 4.44 declares it.
typedef enum {
    GCornerNone = 0,
    GCornerTopLeft = 1 << 0,
    GCornerTopRight = 1 << 1,
    GCornerBottomLeft = 1 << 2,
    GCornerBottomRight = 1 << 3,
    GCornersLeft = GCornerTopLeft | GCornerBottomLeft,
    GCornersRight = GCornerTopRight | GCornerBottomRight,
} GCornerMask;
void graphics_context_set_fill_color(GContext *ctx, GColor color);
void graphics_fill_rect(GContext *ctx, GRect rect, uint16_t corner_radius, GCornerMask corner_mask);
void graphics_draw_pixel(GContext *ctx, GPoint point);
bool gcolor_equal(GColor8 x, GColor8 y);
// A small bitmap made in memory (chart.c, the blended pixels of a wide curve on emery).
#define GSize(w, h) ((GSize){ (int16_t)(w), (int16_t)(h) })
typedef struct GBitmap GBitmap;
typedef enum { GBitmapFormat1Bit = 0, GBitmapFormat8Bit } GBitmapFormat;
typedef enum { GCompOpAssign = 0, GCompOpSet = 5 } GCompOp;
GBitmap *gbitmap_create_blank(GSize size, GBitmapFormat format);
uint8_t *gbitmap_get_data(const GBitmap *bitmap);
void gbitmap_destroy(GBitmap *bitmap);
void graphics_context_set_compositing_mode(GContext *ctx, GCompOp mode);
void graphics_draw_bitmap_in_rect(GContext *ctx, const GBitmap *bitmap, GRect rect);
typedef struct GPath {
    uint32_t num_points;
    GPoint *points;
    int32_t rotation;
    GPoint offset;
} GPath;
void gpath_draw_filled(GContext *ctx, GPath *path);
void gpath_draw_outline_open(GContext *ctx, GPath *path);
#define FONT_KEY_GOTHIC_14 "RESOURCE_ID_GOTHIC_14"
#define FONT_KEY_GOTHIC_18 "RESOURCE_ID_GOTHIC_18"
GFont fonts_get_system_font(const char *font_key);
typedef enum {
    GTextOverflowModeWordWrap,
    GTextOverflowModeTrailingEllipsis,
    GTextOverflowModeFill,
} GTextOverflowMode;
typedef enum {
    GTextAlignmentLeft,
    GTextAlignmentCenter,
    GTextAlignmentRight,
} GTextAlignment;
typedef struct GTextAttributes GTextAttributes;
void graphics_context_set_text_color(GContext *ctx, GColor color);
void graphics_draw_text(GContext *ctx, const char *text, GFont const font, const GRect box,
                        const GTextOverflowMode overflow_mode, const GTextAlignment alignment,
                        GTextAttributes *text_attributes);

Layer *layer_create(GRect frame);
Layer *layer_create_with_data(GRect frame, size_t data_size);
void *layer_get_data(const Layer *layer);
void layer_set_update_proc(Layer *layer, LayerUpdateProc update_proc);
void layer_add_child(Layer *parent, Layer *child);
GRect layer_get_bounds(const Layer *layer);
void layer_mark_dirty(Layer *layer);
void layer_destroy(Layer *layer);
void layer_set_frame(Layer *layer, GRect frame);
GRect layer_get_frame(const Layer *layer);
void layer_set_hidden(Layer *layer, bool hidden);
bool layer_get_hidden(const Layer *layer);

// --- Images (layers/clock_glyphs.c), as in SDK 4.44: clock_glyphs_test.c defines the images
// and these over them --------------------------------------------------------------------
typedef struct GBitmap GBitmap;
typedef enum GBitmapFormat {
    GBitmapFormat1Bit = 0,
    GBitmapFormat8Bit,
    GBitmapFormat1BitPalette,
    GBitmapFormat2BitPalette,
    GBitmapFormat4BitPalette,
    GBitmapFormat8BitCircular,
} GBitmapFormat;
typedef enum {
    GCompOpAssign,
    GCompOpAssignInverted,
    GCompOpOr,
    GCompOpAnd,
    GCompOpClear,
    GCompOpSet,
} GCompOp;
GBitmap *gbitmap_create_with_resource(uint32_t resource_id);
GBitmap *gbitmap_create_blank(GSize size, GBitmapFormat format);
void gbitmap_destroy(GBitmap *bitmap);
GRect gbitmap_get_bounds(const GBitmap *bitmap);
GBitmapFormat gbitmap_get_format(const GBitmap *bitmap);
GColor *gbitmap_get_palette(const GBitmap *bitmap);
uint8_t *gbitmap_get_data(const GBitmap *bitmap);
uint16_t gbitmap_get_bytes_per_row(const GBitmap *bitmap);
void graphics_context_set_compositing_mode(GContext *ctx, GCompOp mode);
void graphics_draw_bitmap_in_rect(GContext *ctx, const GBitmap *bitmap, GRect rect);
size_t heap_bytes_free(void);

// --- UnobstructedArea (services/quick_view.c's whole surface), as in SDK 4.44 ----
typedef int32_t AnimationProgress;
#define ANIMATION_NORMALIZED_MAX 65535
typedef void (*UnobstructedAreaWillChangeHandler)(GRect final_unobstructed_screen_area,
                                                  void *context);
typedef void (*UnobstructedAreaChangeHandler)(AnimationProgress progress, void *context);
typedef void (*UnobstructedAreaDidChangeHandler)(void *context);
typedef struct UnobstructedAreaHandlers {
    UnobstructedAreaWillChangeHandler will_change;
    UnobstructedAreaChangeHandler change;
    UnobstructedAreaDidChangeHandler did_change;
} UnobstructedAreaHandlers;
void unobstructed_area_service_subscribe(UnobstructedAreaHandlers handlers, void *context);
void unobstructed_area_service_unsubscribe(void);
GRect layer_get_unobstructed_bounds(const Layer *layer);

// --- HealthService stand-ins -----------------------------------------------
// Keep these declarations aligned with SDK 4.17 so the real health.c can be
// host-compiled against fakes in health_test.c.
typedef int32_t HealthValue;

typedef enum {
    HealthMetricStepCount,
    HealthMetricActiveSeconds,
    HealthMetricWalkedDistanceMeters,
    HealthMetricSleepSeconds,
    HealthMetricSleepRestfulSeconds,
    HealthMetricRestingKCalories,
    HealthMetricActiveKCalories,
    HealthMetricHeartRateBPM,
    HealthMetricHeartRateRawBPM,
} HealthMetric;

typedef enum {
    HealthServiceAccessibilityMaskAvailable = 1 << 0,
    HealthServiceAccessibilityMaskNoPermission = 1 << 1,
    HealthServiceAccessibilityMaskNotSupported = 1 << 2,
    HealthServiceAccessibilityMaskNotAvailable = 1 << 3,
} HealthServiceAccessibilityMask;

typedef enum {
    HealthAggregationSum,
    HealthAggregationAvg,
    HealthAggregationMin,
    HealthAggregationMax,
} HealthAggregation;

typedef enum {
    HealthServiceTimeScopeOnce,
    HealthServiceTimeScopeWeekly,
    HealthServiceTimeScopeDailyWeekdayOrWeekend,
    HealthServiceTimeScopeDaily,
} HealthServiceTimeScope;

typedef enum {
    HealthActivityNone = 0,
    HealthActivitySleep = 1 << 0,
    HealthActivityRestfulSleep = 1 << 1,
    HealthActivityWalk = 1 << 2,
    HealthActivityRun = 1 << 3,
    HealthActivityOpenWorkout = 1 << 4,
} HealthActivity;
typedef uint32_t HealthActivityMask;
#define HealthActivityMaskAll ((HealthActivityOpenWorkout << 1) - 1)

typedef enum {
    HealthIterationDirectionPast,
    HealthIterationDirectionFuture,
} HealthIterationDirection;

typedef enum {
    MeasurementSystemUnknown,
    MeasurementSystemMetric,
    MeasurementSystemImperial,
} MeasurementSystem;

typedef enum AmbientLightLevel {
    AmbientLightLevelUnknown = 0,
    AmbientLightLevelVeryDark,
    AmbientLightLevelDark,
    AmbientLightLevelLight,
    AmbientLightLevelVeryLight,
} AmbientLightLevel;

typedef struct {
    uint8_t steps;
    uint8_t orientation;
    uint16_t vmc;
    bool is_invalid: 1;
    AmbientLightLevel light: 3;
    uint8_t padding: 4;
    uint8_t heart_rate_bpm;
    uint8_t reserved[6];
} HealthMinuteData;

typedef bool (*HealthActivityIteratorCB)(HealthActivity activity,
                                         time_t time_start,
                                         time_t time_end,
                                         void *context);

#define PBL_IF_HEALTH_ELSE(if_true, if_false) (if_true)

HealthValue health_service_sum_today(HealthMetric metric);
HealthValue health_service_peek_current_value(HealthMetric metric);
HealthServiceAccessibilityMask health_service_metric_accessible(
    HealthMetric metric, time_t time_start, time_t time_end);
HealthServiceAccessibilityMask health_service_metric_aggregate_averaged_accessible(
    HealthMetric metric, time_t time_start, time_t time_end,
    HealthAggregation aggregation, HealthServiceTimeScope scope);
uint32_t health_service_get_minute_history(HealthMinuteData *minute_data,
                                           uint32_t max_records,
                                           time_t *time_start,
                                           time_t *time_end);
void health_service_activities_iterate(HealthActivityMask activity_mask,
                                       time_t time_start,
                                       time_t time_end,
                                       HealthIterationDirection direction,
                                       HealthActivityIteratorCB callback,
                                       void *context);
MeasurementSystem health_service_get_measurement_system_for_display(HealthMetric metric);
bool health_service_events_unsubscribe(void);

typedef struct AppTimer AppTimer;
typedef void (*AppTimerCallback)(void *data);
AppTimer *app_timer_register(uint32_t timeout_ms, AppTimerCallback callback, void *callback_data);
void app_timer_cancel(AppTimer *timer_handle);

// --- disconnect_vibe_test.c additions ----------------------------------------
// The Quiet Time and vibe calls services/disconnect_vibe.h makes (the test supplies the
// bodies).
bool quiet_time_is_active(void);
void vibes_double_pulse(void);

// --- night_light_persist_test.c additions -----------------------------------
// The persistent-storage syscalls, so appendix/persist.c itself can be
// host-compiled against a RAM-backed fake (the test supplies the bodies:
// test/c/fake_persist.h).
// Signatures copied from the firmware's applib/persist.h; status_t is
// system/status_codes.h's int32_t. E_DOES_NOT_EXIST is what the reads return
// for an unset key — persist.c's own short-read guards compare against it.
typedef int32_t status_t;
#define E_DOES_NOT_EXIST (-7)

bool persist_exists(const uint32_t key);
int persist_get_size(const uint32_t key);
bool persist_read_bool(const uint32_t key);
int32_t persist_read_int(const uint32_t key);
int persist_read_data(const uint32_t key, void *buffer, const size_t buffer_size);
int persist_read_string(const uint32_t key, char *buffer, const size_t buffer_size);
status_t persist_write_bool(const uint32_t key, const bool value);
status_t persist_write_int(const uint32_t key, const int32_t value);
int persist_write_data(const uint32_t key, const void *data, const size_t size);
int persist_write_string(const uint32_t key, const char *cstring);
status_t persist_delete(const uint32_t key);

// The palette constants persist.c and palette.c name as their built-in colour defaults.
// ARGB values from the firmware's graphics/gcolor_definitions.h.
#define GColorDukeBlue ((GColor){ .argb = 0xC2 })
#define GColorBlue ((GColor){ .argb = 0xC3 })
#define GColorCobaltBlue ((GColor){ .argb = 0xC6 })
#define GColorVividCerulean ((GColor){ .argb = 0xCB })
#define GColorDarkGray ((GColor){ .argb = 0xD5 })
#define GColorPictonBlue ((GColor){ .argb = 0xDB })
#define GColorGreen ((GColor){ .argb = 0xCC })
#define GColorElectricBlue ((GColor){ .argb = 0xDF })
#define GColorLightGray ((GColor){ .argb = 0xEA })
#define GColorRed ((GColor){ .argb = 0xF0 })
#define GColorFashionMagenta ((GColor){ .argb = 0xF2 })
#define GColorSunsetOrange ((GColor){ .argb = 0xF5 })
#define GColorYellow ((GColor){ .argb = 0xFC })

// The colour of a 0xRRGGBB int, as the SDK's GColorFromHEX packs it: opaque, each
// channel's top two bits (appendix/config_wire.c reads the colour tuples through it).
#define GColorFromHEX(v) ((GColor){ .argb = (uint8_t)(0xC0 | ((((v) >> 22) & 3) << 4) \
                                                  | ((((v) >> 14) & 3) << 2) | (((v) >> 6) & 3)) })

// The dictionary API appendix/config_wire.c reads a message with. A host Tuple holds its
// value in a fixed union (the SDK's is a packed flexible array) with the same member names;
// the iterator is opaque here, and each test that calls dict_find defines both.
typedef enum {
    TUPLE_BYTE_ARRAY = 0,
    TUPLE_CSTRING = 1,
    TUPLE_UINT = 2,
    TUPLE_INT = 3,
} TupleType;
typedef union {
    uint8_t data[8];
    int16_t int16;
    int32_t int32;
} TupleValue;
typedef struct {
    uint32_t key;
    TupleType type;
    uint16_t length;
    TupleValue value[1];
} Tuple;
typedef struct DictionaryIterator DictionaryIterator;
Tuple *dict_find(const DictionaryIterator *iter, const uint32_t key);

// --- flick_alerts_test.c / countdown_clock_test.c additions -------------------
// services/watch_services.h names the battery's state; windows/countdown_clock.c reads the
// clock to the millisecond (the test supplies the body).
typedef struct {
    uint8_t charge_percent;
    bool is_charging;
    bool is_plugged;
} BatteryChargeState;
uint16_t time_ms(time_t *t_utc, uint16_t *out_ms);

#ifdef WW_HOST_FAKE_TIME
// Redirect the code-under-test's time(NULL) to the test's controllable clock.
// time.h is included above, so its real prototype is untouched; only call
// sites compiled after this header are rewritten.
time_t test_time(time_t *tloc);
#define time(tloc) test_time(tloc)
#endif
