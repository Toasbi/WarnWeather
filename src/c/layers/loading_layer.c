#include "loading_layer.h"
#include "status_sig.h"
#include "c/appendix/persist.h"
#include "c/appendix/memory_log.h"
#include "c/appendix/paint.h"
#include "c/appendix/theme.h"
#include "c/services/watch_services.h"

#define FORECAST_MAX_AGE_S (SECONDS_PER_HOUR * 12)  // older than this => show "No data :("
#define NO_DATA_TEXT "No data :("
#if defined(WW_FETCH_NOTICE)
#define NOTICE_TEXT_MAX 48   // matches the phone-side ~32 B cap + NUL, with headroom
#endif

static Layer *s_loading_layer;
// What the overlay says (loading_layer_refresh): the notice, or NO_DATA_TEXT.
static const char *s_text;
#if defined(WW_FETCH_NOTICE)
static char s_notice_text[NOTICE_TEXT_MAX];
static uint16_t s_text_sig;   // s_text as last marked
#endif

bool loading_layer_data_is_fresh() {
    const time_t forecast_start = persist_get_forecast_start();
    const time_t now = watch_services_now();

    return now - forecast_start <= FORECAST_MAX_AGE_S;
}

static void loading_update_proc(Layer *layer, GContext *ctx) {
    GRect bounds = layer_get_bounds(layer);
    int w = bounds.size.w;
    int h = bounds.size.h;

    // Black out (theme_bg()'s out) the weather components
    graphics_context_set_fill_color(ctx, theme_bg());
    graphics_fill_rect(ctx, GRect(0, 0, w, h), 0, GCornerNone);

    // The text, centred from a third of the way down, in the theme's ink at every draw.
    // Its box is the layer's current bounds: the window reframes this layer on every view
    // render (a settings apply, a flick, a quick-view peek).
    if (s_text && s_text[0] != '\0') {
        graphics_context_set_text_color(ctx, theme_fg());
        graphics_draw_text(ctx, s_text, fonts_get_system_font(FONT_KEY_GOTHIC_18),
                           GRect(0, h / 3, w, h), GTextOverflowModeTrailingEllipsis,
                           GTextAlignmentCenter, NULL);
    }
}

void loading_layer_create(Layer* parent_layer, GRect frame) {
    s_loading_layer = paint_create(frame);
    paint_set_draw(s_loading_layer, loading_update_proc);
    layer_add_child(parent_layer, s_loading_layer);
    loading_layer_refresh();   // pick notice vs "No data :(" vs hidden from persist
    MEMORY_LOG_HEAP("after_loading_layer_create");
}

void loading_layer_refresh() {
#if defined(WW_FETCH_NOTICE)
    // A pushed notice (e.g. "API key error") overrides the freshness fallback. Asked every
    // minute, so the overlay is marked only when it says something else.
    const bool pushed = persist_get_notice_text(s_notice_text, sizeof(s_notice_text)) > 0;
    s_text = pushed ? s_notice_text : NO_DATA_TEXT;
    const uint16_t sig = sig_fold(0, (const uint8_t *) s_text, strlen(s_text));
    if (sig != s_text_sig) {
        s_text_sig = sig;
        paint_mark(s_loading_layer);
    }
    paint_show(s_loading_layer, pushed || !loading_layer_data_is_fresh());
#else
    paint_mark(s_loading_layer);
    s_text = NO_DATA_TEXT;
    paint_show(s_loading_layer, !loading_layer_data_is_fresh());
#endif
}

void loading_layer_destroy() {
    MEMORY_LOG_HEAP("loading_layer_destroy:before");
    layer_destroy(s_loading_layer);
    MEMORY_LOG_HEAP("loading_layer_destroy:after");
}

Layer *loading_layer_get_root(void) {
    return s_loading_layer;
}
