#include "calendar_layer.h"
#include "c/layers/calendar_metrics.h"
#include "c/appendix/config.h"
#include "c/appendix/memory_log.h"
#include "c/appendix/persist.h"
#include "c/appendix/theme.h"
#include "c/services/watch_services.h"
#include <time.h>

#define DAYS_PER_WEEK 7
// The vertical seating constants (CALENDAR_FONT_OFFSET / CALENDAR_TEXT_SHIFT_Y) live in
// calendar_metrics.h: windows/layout.c centres the clock against this text's ink and needs the
// same model, and it cannot include an SDK-facing header. The horizontal nudge below is ours
// alone — nothing outside this file cares where a '1' sits across its cell.
#define EMERY_CALENDAR_TEXT_SHIFT_X 1

// emery: render calendar dates with larger fonts
// round: not there: it stands low in the circle, in rows of 18 (windows/layout_round.c).
#if defined(PBL_PLATFORM_EMERY) && !defined(PBL_ROUND)
#define CALENDAR_FONT_KEY FONT_KEY_GOTHIC_24
#define CALENDAR_FONT_KEY_BOLD FONT_KEY_GOTHIC_24_BOLD
#else
#define CALENDAR_FONT_KEY FONT_KEY_GOTHIC_18
#define CALENDAR_FONT_KEY_BOLD FONT_KEY_GOTHIC_18_BOLD
#endif

static Layer *s_calendar_layer;

// Cached once per redraw from persist so per-cell holiday checks don't re-read
// storage. Populated at the top of calendar_update_proc.
static uint32_t s_holiday_mask = 0;
static int32_t s_holiday_anchor = 0;

static GRect calendar_cell_rect(GRect bounds, int i, int rows) {
    const int box_w = bounds.size.w / DAYS_PER_WEEK;
    const int box_h = bounds.size.h / rows;
    return GRect((i % DAYS_PER_WEEK) * bounds.size.w / DAYS_PER_WEEK,
                 (i / DAYS_PER_WEEK) * bounds.size.h / rows,
                 box_w, box_h);
}

#ifdef PBL_PLATFORM_EMERY
// Apply a tiny Emery-only horizontal tweak for two-digit dates that start with "1"
// to ensure they stay visually centered within calendar boxes.
static int emery_calendar_text_shift_x(const char *text) {
    if (text[1] != '\0' && text[0] == '1') {
        return EMERY_CALENDAR_TEXT_SHIFT_X;
    }

    return 0;
}
#endif

#ifdef PBL_PLATFORM_EMERY
static GRect calendar_text_rect(GRect cell_rect, const char *text, GFont font) {
    // emery: measure real glyph bounds and vertically center text in each date cell.
    const GRect measure_box = GRect(0, 0, cell_rect.size.w, cell_rect.size.h);
    const GSize text_size = graphics_text_layout_get_content_size(
        text, font, measure_box, GTextOverflowModeFill, GTextAlignmentCenter);
    const int text_top = calendar_text_top(cell_rect.origin.y, cell_rect.size.h, text_size.h);
    return GRect(cell_rect.origin.x - emery_calendar_text_shift_x(text), text_top, cell_rect.size.w, text_size.h);
}
#else
static GRect calendar_text_rect(GRect cell_rect, const char *text, GFont font) {
    (void)text;
    (void)font;
    return GRect(cell_rect.origin.x,
                 calendar_text_top(cell_rect.origin.y, cell_rect.size.h, 0),
                 cell_rect.size.w,
                 cell_rect.size.h + CALENDAR_FONT_OFFSET);
}
#endif

// The moment a paint's cells count their days from: today at an arbitrary hour well
// inside the day, so that whole days from it never round onto another date over a
// daylight-saving change. One mktime per paint, not one per cell.
static time_t today_anchor(void) {
    struct tm base_time = watch_services_localtime();
    base_time.tm_hour = 5;
    return mktime(&base_time);
}

// The date n days from today (only accurate to the day), copied out of localtime's
// static buffer — see localtime(3). Kept out of line on the colour watches, where
// today's colour reads a date too and two inlined copies cost more than the call; on
// the B&W ones the loop is its only caller.
#if defined(PBL_COLOR)
__attribute__((noinline))
#endif
static struct tm relative_tm(time_t anchor, int days_from_today) {
    time_t timestamp = anchor + days_from_today * SECONDS_PER_DAY;
    return *localtime(&timestamp);
}

// Days-from-civil (Howard Hinnant) — must match src/pkjs/calendar/domain/serial-day.js
// exactly so the watch and PKJS agree on the anchor's day numbering. Integer
// only (no floating point).
static int32_t days_from_civil(int year, int month, int day) {
    int y = year - (month <= 2 ? 1 : 0);
    int era = (y >= 0 ? y : y - 399) / 400;
    int yoe = y - era * 400;                                   // [0, 399]
    int doy = (153 * (month > 2 ? month - 3 : month + 9) + 2) / 5 + day - 1; // [0, 365]
    int doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;           // [0, 146096]
    return (int32_t) (era * 146097 + doe - 719468);
}

// A cell is a holiday when its date falls inside the anchored mask window and
// the corresponding bit is set. PKJS owns the holiday rules and the enable
// (it sends mask 0 when highlighting is disabled).
static bool cell_is_holiday(struct tm *t) {
    int32_t serial = days_from_civil(t->tm_year + 1900, t->tm_mon + 1, t->tm_mday);
    int32_t bit = serial - s_holiday_anchor;
    return bit >= 0 && bit < 28 && ((s_holiday_mask >> bit) & 1u);
}

// Effective-color pick: the Black & White theme on a color build renders
// pixel-identical to real B&W hardware — no weekend/holiday/today highlight,
// just the default foreground. theme_is_bw() compiles to a constant true on
// B&W builds, so these now-unconditional functions collapse to exactly the
// behavior real B&W hardware always had; dark/light keep the configured
// highlight colors (color_today's black "auto" sentinel is exempt from theme
// conversion — see theme-convert.js — and stays literal in every theme).
static GColor date_color(struct tm *t) {
    if (theme_is_bw()) {
        return theme_fg();
    }
    if (cell_is_holiday(t))
        return config_get()->color_us_federal;
    if (t->tm_wday == 0)
        return config_get()->color_sunday;
    if (t->tm_wday == 6)
        return config_get()->color_saturday;
    return theme_fg();
}

static GColor today_color(time_t anchor) {
    // Either follow the date color or override to configured value.
    if (theme_is_bw()) {
        return theme_fg();
    }
    struct tm t = relative_tm(anchor, 0);
    return gcolor_equal(config_get()->color_today, GColorBlack) ? date_color(&t) : config_get()->color_today;
}

// Rows for the active view, pushed by the window (tier push). See the header
// for the 0→2 clamp rationale. Default 2 = the boot-config compact default.
static uint8_t s_rows = 2;

void calendar_layer_set_rows(uint8_t rows) {
    s_rows = (rows == 0) ? 2 : rows;
}

static void calendar_update_proc(Layer *layer, GContext *ctx) {
    GRect bounds = layer_get_bounds(layer);
    const int rows = s_rows;
    s_holiday_mask = persist_get_holiday_mask();
    s_holiday_anchor = persist_get_holiday_anchor();

    const int i_today = config_n_today(s_rows);
    const time_t anchor = today_anchor();

    const GColor today_fill = today_color(anchor);
    graphics_context_set_fill_color(ctx, today_fill);
    graphics_fill_rect(ctx, calendar_cell_rect(bounds, i_today, rows), 1, GCornersAll);

    for (int i = 0; i < rows * DAYS_PER_WEEK; ++i) {
        struct tm t = relative_tm(anchor, i - i_today);
        bool highlight_holiday = cell_is_holiday(&t);
        bool highlight_sunday = (config_highlight_sundays() && t.tm_wday == 0);
        bool highlight_saturday = (config_highlight_saturdays() && t.tm_wday == 6);
        bool bold = (i == i_today) || highlight_holiday || highlight_sunday || highlight_saturday;
        GColor text_color = (i == i_today) ? gcolor_legible_over(today_fill)
                                           : date_color(&t);
        char buffer[4];
        snprintf(buffer, sizeof(buffer), "%d", t.tm_mday);
        GFont font = fonts_get_system_font(bold ? CALENDAR_FONT_KEY_BOLD : CALENDAR_FONT_KEY);
        GRect cell_rect = calendar_cell_rect(bounds, i, rows);

        graphics_context_set_text_color(ctx, text_color);
        graphics_draw_text(ctx, buffer, font, calendar_text_rect(cell_rect, buffer, font),
                           GTextOverflowModeFill, GTextAlignmentCenter, NULL);
    }
}

void calendar_layer_create(Layer* parent_layer, GRect frame) {
    s_calendar_layer = layer_create(frame);
    layer_set_update_proc(s_calendar_layer, calendar_update_proc);
    calendar_layer_refresh();
    layer_add_child(parent_layer, s_calendar_layer);
    MEMORY_LOG_HEAP("after_calendar_layer_create");
}


void calendar_layer_refresh() {
    layer_mark_dirty(s_calendar_layer);
}

void calendar_layer_destroy() {
    MEMORY_LOG_HEAP("calendar_layer_destroy:before");
    layer_destroy(s_calendar_layer);
    MEMORY_LOG_HEAP("calendar_layer_destroy:after");
}

Layer *calendar_layer_get_root(void) {
    return s_calendar_layer;
}
