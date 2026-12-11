#include "daily_summary_layer.h"

#if defined(PBL_PLATFORM_EMERY)
// emery: Daily summary's one layer (daily_summary_layer.h): its days (daily_summary.c) drawn in
// the look main_window fitted, in columns of their own or the days graph's (daily_summary.h).
// It holds no heap: the texts are measured and drawn from the stack, the icons streamed from
// their resources (status_row_icons_draw). No background: the window's shows through.
#include "c/appendix/daily_summary.h"
#include "c/appendix/days_series.h"
#include "c/appendix/status_line.h"
#include "c/appendix/theme.h"
#include "c/services/watch_services.h"
#include "forecast_layer.h"
#include "status_row_icons.h"

// emery: the icon heights whose boxes are the 17, 15 and 13 rows a day's icon takes
// (status_icon_size.h status_icon_rows: an even height paints one row more).
#define ICON_TARGET_H(px) ((px) - 1)
// emery: a text's box: wider than its measure, so nothing wraps, and tall enough for its line
// and its tails in a font `font_h` tall (daily_look_font_h). A text is measured in Gothic 24's
// box, tall enough for either font.
#define TEXT_SLACK_W 8
#define TEXT_BOX_H(font_h) ((font_h) + 6)

static Layer *s_layer;
static bool s_shown;
static bool s_bold;
static DailyLook s_look;
static uint8_t s_join;
static uint8_t s_graph_days;

// emery: a day's texts as drawn and measured.
typedef struct {
    char wd[8];
    char hi[5];
    char lo[5];
} DayTexts;

// emery: the days shown: the index of each, and the column it stands in.
typedef struct {
    int n;
    uint8_t day[DAILY_SUMMARY_DAYS_MAX];
    uint8_t col[DAILY_SUMMARY_DAYS_MAX];
} DaysShown;

// emery: the look's font (daily_summary_font_key): Gothic 24 at 3 days, Gothic 18 at 5, bold with
// the screen's Bold values (daily_summary_bold).
static GFont font_pick(DailyLook look, bool bold) {
    return fonts_get_system_font(daily_summary_font_key(look, bold));
}

static int16_t text_w(const char *text, GFont font) {
    return graphics_text_layout_get_content_size(text, font, GRect(0, 0, 200, TEXT_BOX_H(DAILY_FONT_H)),
                                                 GTextOverflowModeFill, GTextAlignmentLeft).w;
}

// emery: today's local midnight, by the watch's clock.
static uint32_t today_midnight(void) {
    const time_t now = watch_services_now();
    const struct tm *const tm = localtime(&now);
    return (uint32_t)(now - (tm->tm_hour * 3600 + tm->tm_min * 60 + tm->tm_sec));
}

// emery: the days of `d` a look of `days` columns shows: none before today, each in its column,
// the days graph's beside one of as many days (`shared`: its first day's midnight is the first
// column's, as the graph draws it, from today's midnight while it has no series), else from the
// first day shown.
static DaysShown days_shown(const uint8_t *d, int days, bool shared) {
    DaysShown s = { 0, { 0 }, { 0 } };
    const uint32_t today = today_midnight();
    const uint32_t start = daily_summary_start(d);
    const int n = daily_summary_n(d);
    const int past = daily_summary_past(start, n, today);
    const uint8_t *const series = shared ? days_series_get() : NULL;
    const uint32_t origin = !shared ? start + (uint32_t) past * DAILY_SUMMARY_DAY_S
                            : series ? days_series_start(series) : today;
    for (int i = past; i < n; ++i) {
        const int c = daily_summary_column(start, i, origin);
        if (c < 0 || c >= days) { continue; }
        s.day[s.n] = (uint8_t) i;
        s.col[s.n] = (uint8_t) c;
        ++s.n;
    }
    return s;
}

// emery: day i's texts and what they and its icon measure, a negative number's minus apart
// (daily_summary.h THE DIGITS: a high over its low stands by its digits).
static void measure(const uint8_t *d, int i, GFont font, DayTexts *t, DailyWidths *w) {
    const time_t day = (time_t)(daily_summary_start(d) + (uint32_t) i * DAILY_SUMMARY_DAY_S);
    if (!forecast_days_weekday(t->wd, sizeof(t->wd), day)) { t->wd[0] = '\0'; }
    snprintf(t->hi, sizeof(t->hi), "%d", daily_summary_high(d, i));
    snprintf(t->lo, sizeof(t->lo), "%d", daily_summary_low(d, i));
    w->wd = text_w(t->wd, font);
    w->hi = text_w(t->hi, font);
    w->bar = text_w("|", font);
    w->lo = text_w(t->lo, font);
    w->hi_minus = (uint8_t)(t->hi[0] == '-' ? text_w("-", font) : 0);
    w->lo_minus = (uint8_t)(t->lo[0] == '-' ? text_w("-", font) : 0);
    const uint8_t id = (uint8_t)(STATUS_ICON_COND_SUN + daily_summary_cond(d, i));
    w->icon = status_row_icons_load(id, ICON_TARGET_H(DAILY_ICON_PX)).w;
    w->icon_small = status_row_icons_load(id, ICON_TARGET_H(DAILY_ICON_SMALL_PX)).w;
    w->icon_smallest = status_row_icons_load(id, ICON_TARGET_H(DAILY_ICON_SMALLEST_PX)).w;
}

// emery: a text in `font`, `font_h` tall (daily_look_font_h), whose cap's first row is `ink_y`,
// its left edge at `x`.
static void draw_text(GContext *ctx, const char *text, GFont font, int font_h, int x, int ink_y,
                      int w) {
    graphics_draw_text(ctx, text, font,
                       GRect(x, ink_y - status_ink_top(font_h), w + TEXT_SLACK_W, TEXT_BOX_H(font_h)),
                       GTextOverflowModeFill, GTextAlignmentLeft, NULL);
}

static void daily_summary_update_proc(Layer *layer, GContext *ctx) {
    const uint8_t *const d = daily_summary_get();
    if (!d || !s_shown) { return; }
    const GRect b = layer_get_bounds(layer);
    const DailyLook look = s_look;
    const int days = daily_look_days(look);
    const bool shared = s_graph_days == days;
    // Right under a forecast graph its content starts DAILY_GRAPH_GAP rows down. Right over or
    // right under a days graph of as many days the lines between the days run the band's whole
    // height, on into the graph's lines at its midnights (through that gap under it); else they
    // stand 1 px in from its content's top and bottom.
    const int lead = s_join == DAILY_JOIN_UNDER ? DAILY_GRAPH_GAP : 0;
    const bool joined = shared && s_join != DAILY_JOIN_NONE;
    const int col_w = daily_summary_col_w(days, b.size.w, s_graph_days);
    graphics_context_set_stroke_color(ctx, forecast_layer_day_line_color());
    graphics_context_set_stroke_width(ctx, 1);
    const int y0 = joined ? 0 : lead + 1;
    const int y1 = b.size.h - (joined ? 1 : 2);
    for (int c = 1; c < days; ++c) {
        graphics_draw_line(ctx, GPoint(c * col_w, y0), GPoint(c * col_w, y1));
    }
    const DaysShown shown = days_shown(d, days, shared);
    const GFont font = font_pick(look, s_bold);
    const int fh = daily_look_font_h(look);
    const DailyRows rows = daily_summary_rows(look);
    const int icon_px = daily_look_icon_px(look);
    // The weekday and the high in the text's colour, the '|' and the low in the low's.
    const GColor low = daily_summary_low_color();
    const int top = lead;
    for (int k = 0; k < shown.n; ++k) {
        const int i = shown.day[k];
        DayTexts t;
        DailyWidths w;
        measure(d, i, font, &t, &w);
        const DailyX x = daily_summary_x(&w, look, shown.col[k] * col_w, col_w);
        graphics_context_set_text_color(ctx, theme_fg());
        if (rows.wd >= 0) { draw_text(ctx, t.wd, font, fh, x.wd, top + rows.wd, w.wd); }
        draw_text(ctx, t.hi, font, fh, x.hi, top + rows.hi, w.hi);
        graphics_context_set_text_color(ctx, low);
        if (x.bar >= 0) {
            draw_text(ctx, "|", font, fh, x.bar, top + rows.hi, w.bar);
            draw_text(ctx, t.lo, font, fh, x.lo, top + rows.hi, w.lo);
        } else {
            draw_text(ctx, t.lo, font, fh, x.lo, top + rows.lo, w.lo);
        }
        if (rows.icon >= 0) {
            const uint8_t id = (uint8_t)(STATUS_ICON_COND_SUN + daily_summary_cond(d, i));
            const StatusIcon icon = status_row_icons_load(id, ICON_TARGET_H(x.icon_px));
            // Its box's first row on the look's icon row, a smaller box (the day's own, THE ICONS)
            // centred in it, through the cap centre status_row_icons_draw seats a box on.
            const int box_top = top + rows.icon + (icon_px - icon.h) / 2;
            status_row_icons_draw(ctx, icon, x.icon, (int16_t)(box_top + (icon.h - 1) / 2),
                                  status_paint_theme());
        }
    }
}

DailyLook daily_summary_layer_fit(DailyLook base, int graph_days, int w) {
    const uint8_t *const d = daily_summary_get();
    if (!d) { return daily_look_first(base); }
    const int days = daily_look_days(base);
    const DaysShown shown = days_shown(d, days, graph_days == days);
    const GFont font = font_pick(base, daily_summary_bold(base));
    DailyWidths widths[DAILY_SUMMARY_DAYS_MAX];
    for (int k = 0; k < shown.n; ++k) {
        DayTexts t;
        measure(d, shown.day[k], font, &t, &widths[k]);
    }
    return daily_summary_fit(base, widths, shown.n, daily_summary_col_w(days, w, graph_days));
}

void daily_summary_layer_place(GRect frame, bool shown, DailyLook look, bool bold, uint8_t join,
                               int graph_days) {
    s_shown = shown;
    s_bold = bold;
    s_look = look;
    s_join = join;
    s_graph_days = (uint8_t) graph_days;
    layer_set_frame(s_layer, frame);
    layer_set_hidden(s_layer, !shown);
    layer_mark_dirty(s_layer);
}

void daily_summary_layer_refresh(void) {
    layer_mark_dirty(s_layer);
}

void daily_summary_layer_create(Layer *parent_layer) {
    s_layer = layer_create(GRectZero);
    layer_set_update_proc(s_layer, daily_summary_update_proc);
    layer_set_hidden(s_layer, true);
    layer_add_child(parent_layer, s_layer);
}

void daily_summary_layer_destroy(void) {
    layer_destroy(s_layer);
}
#endif  // PBL_PLATFORM_EMERY
