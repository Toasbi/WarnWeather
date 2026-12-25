#pragma once
// What the forecast graph draws, read from the store on every paint (load_dataset): the hours
// sent, each series' look and its values, and on emery the look and the days of the graph style on
// screen. A source fragment, not a public header: forecast_layer.c includes it once, in place, as
// it does forecast_night.h, and for the same reason. It reads that file's s_style, the graph style
// on screen, and fills its s_night_ink, the night's colors; the rest it leaves in the dataset.
#include <string.h>

#include "c/appendix/forecast_grid.h"
#include "c/appendix/persist.h"
#include "c/appendix/theme.h"
#include "paint_scratch.h"
#if defined(PBL_PLATFORM_EMERY)
#include "c/appendix/days_series.h"      // emery: a days graph's series
#include "c/appendix/forecast_days.h"    // emery: and its steps
#include "c/appendix/graph_style.h"      // emery: the graph style's record
#include "c/services/watch_services.h"   // emery: today, for a days graph without a series
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: the SeriesId a graph style record's map value names (graph_style.h): SECOND..FIFTH
// as they are, GS_TREND_SPARE the spare trend (series.h SERIES_SPARE: 5 is SERIES_BARS).
static inline SeriesId graph_style_series(uint8_t t) {
    return t == GS_TREND_SPARE ? SERIES_SPARE : (SeriesId) t;
}

// emery: the trend series s reads: its own, or the one its graph style's record names.
#define SERIES_TREND(rec, s) (((rec) && (s) >= SERIES_SECOND && (s) <= SERIES_FIFTH) \
                              ? graph_style_series(graph_style_trend((rec), (s))) : (s))
#else
#define SERIES_TREND(rec, s) (s)
#endif

#if defined(PBL_COLOR)
// Named indices into the temperature line's colors (the TEMP_COLORS blob, layout in persist.h).
enum temp_ink {
    TEMP_INK_COLD = 0,        // below freezing
    TEMP_INK_NORMAL,
    TEMP_INK_HOT
};

// The temperature line's colors into `ink`: the ones the phone sent, or a Black & White theme's
// one ink.
static void load_temp_ink(uint8_t ink[TEMP_COLOR_BYTES]) {
    memset(ink, theme_fg().argb, TEMP_COLOR_BYTES);
    if (theme_is_bw()) { return; }
    persist_get_temp_colors(ink);
#if defined(PBL_PLATFORM_EMERY)
    // emery: its graph style's record's, while it has them.
    const uint8_t *const own = s_style.len ? graph_style_temp_colors(s_style.rec, s_style.len)
                                           : NULL;
    if (own) { memcpy(ink, own, TEMP_COLOR_BYTES); }
#endif
}
#endif

#if defined(WW_LINE_STYLE)
// Restyle one metric line from its persisted style byte. SOLID takes the
// byte's stroke width (falling back to `solid_width`, the line's built-in);
// the mark kinds (DOTS/X) always size their box to the bar columns — the
// main line's built-in 1 px is a stroke width, not a mark box.
static void apply_line_style(SeriesLine *line, uint8_t style_byte, int solid_width) {
    line->style = line_style_kind(style_byte);
    line->from_top = line_style_top_edge(style_byte);   // a stripe's edge, else Draw from
    // An amount metric anchors the edge it is drawn from; pressure and the
    // temperature-axis lines float (the phone's bit). Read only for a line that is not a
    // stripe.
    line->floating = (style_byte & LINE_STYLE_FLOATING) != 0;
    line->width = (line->style == CHART_LINE_SOLID)
        ? line_style_solid_width(style_byte, solid_width)
        : FORECAST_GRID_BAR_W;
}
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: graph style record rec's look over the first style's, which load_looks loaded: the
// curve insets, each line's colour, style and the trend it reads, the area fill and the night
// colours (graph_style.h), and the trends on the temperature's scale it draws no line of.
static void style_apply(ForecastDataset *ds, const uint8_t *rec) {
    const uint8_t *const ls = rec + GS_LINE_STYLE;
    for (int s = SERIES_FIRST; s <= SERIES_FIFTH; ++s) {
        const uint8_t inset = rec[GS_INSETS + s];   // clamped as app_message.c clamps
        ds->series[s].line.inset_y = inset > CURVE_INSET_MAX ? CURVE_INSET_MAX : inset;
    }
    memcpy(s_night_ink, ls + GS_LS_NIGHT, NIGHT_COLOR_BYTES);
    SeriesLine *const second = &ds->series[SERIES_SECOND].line;
    second->color      = (GColor){ .argb = ls[GS_LS_SECOND_COLOR] };
    second->fill_color = (GColor){ .argb = ls[GS_LS_FILL_COLOR] };
    second->fill_on    = (ls[GS_LS_FLAGS] & GS_LS_FILL_ON) != 0;
    ds->series[SERIES_THIRD].line.color  = (GColor){ .argb = ls[GS_LS_THIRD_COLOR] };
    ds->series[SERIES_FOURTH].line.color = (GColor){ .argb = ls[GS_LS_FOURTH_COLOR] };
    ds->series[SERIES_FIFTH].line.color  = (GColor){ .argb = ls[GS_LS_FIFTH_COLOR] };
    apply_line_style(second, ls[GS_LS_STYLES], 1);
    apply_line_style(&ds->series[SERIES_THIRD].line, ls[GS_LS_STYLES + 1], 1);
    apply_line_style(&ds->series[SERIES_FOURTH].line, ls[GS_LS_STYLES + 2], 1);
    apply_line_style(&ds->series[SERIES_FIFTH].line, ls[GS_LS_FIFTH_STYLE], 1);
    uint8_t drawn = 0;   // the scale's trends a line of this style draws, by map value
    for (int s = SERIES_SECOND; s <= SERIES_FIFTH; ++s) {
        const uint8_t t = graph_style_trend(rec, s);
        Series *const series = &ds->series[s];
        series->present = t != 0 && persist_series_present(graph_style_series(t));
        if (series->present && series->line.inset_y) { drawn |= (uint8_t) (1u << t); }
    }
    ds->scale_undrawn = rec[GS_SCALE] & (uint8_t) ~drawn;
}

// emery: n bytes into a series' values, widened.
static void days_values(int16_t *out, const uint8_t *bytes, int n) {
    for (int i = 0; i < n; ++i) { out[i] = bytes[i]; }
}

// emery: a days graph's dataset (forecast_days.h), its style's look already applied: the days
// series (days_series.h) in 3-hour steps from today's midnight, each line reading its trend
// through the record's map as an hourly graph reads the hourly ones, the bars while the record
// draws them. Without a series yet: the empty frame, the widest graph's steps from today's
// local midnight and no series at all (no curve), never the hourly data.
static void load_days(ForecastDataset *ds, const uint8_t *rec, int days) {
    ds->days = (uint8_t) days;
    ds->step_s = FORECAST_DAYS_STEP_S;
    for (SeriesId s = SERIES_FIRST; s < SERIES_COUNT; ++s) { ds->series[s].present = false; }
    const uint8_t *const d = days_series_get();
    const uint8_t *const temp = d ? days_series_trend(d, DAYS_SERIES_BIT_TEMP) : NULL;
    if (!temp) {
        const time_t now = watch_services_now();
        const struct tm *const tm = localtime(&now);
        ds->forecast_start = now - (tm->tm_hour * 3600 + tm->tm_min * 60 + tm->tm_sec);
        ds->num_entries = ds->sent_entries = FORECAST_DAYS_STEPS_MAX;
        return;
    }
    const int n = days_series_n(d);
    ds->num_entries = ds->sent_entries = n;
    ds->forecast_start = (time_t) days_series_start(d);
    ds->series[SERIES_FIRST].present = true;
    days_values(ds->series[SERIES_FIRST].line.values, temp, n);
    for (int s = SERIES_SECOND; s <= SERIES_FIFTH; ++s) {
        const uint8_t t = graph_style_trend(rec, s);
        const uint8_t *const bytes = t ? days_series_trend(d, t) : NULL;
        ds->series[s].present = bytes != NULL;
        if (bytes) { days_values(ds->series[s].line.values, bytes, n); }
    }
    const uint8_t *const bars = days_series_trend(d, DAYS_SERIES_BIT_BARS);
    ds->series[SERIES_BARS].present = bars && graph_style_bars(rec, s_style.len);
    if (ds->series[SERIES_BARS].present) {
        days_values(ds->series[SERIES_BARS].bars.values, bars, n);
    }
}
#endif

// Each series' look as the phone stored it: its inset, colors, width and style, and the night's
// colors. Read on every paint, so it is always the last the phone sent. emery: the first graph
// style's; another's goes over it (style_apply).
static void load_looks(ForecastDataset *ds) {
    // The temp axis owns the vertical inset: a temperature-axis metric line
    // (feels-like, dew point) maps on the temp curve's scale (fit_temp_axis), while
    // every other metric keeps the full-height mapping. The watch stays
    // metric-agnostic — the phone decides, sending one byte per series in SeriesId
    // order, [FIRST..FIFTH] (CLAY_CURVE_INSET_UINT8 → persist). Only the curve's
    // byte is a px value, its inset (temp_axis_margins); every other series' byte is
    // a flag, not 0 for a line on the temperature's scale (the phone sends 7 or 0).
#if defined(WW_CURVE_INSET)
    uint8_t curve_insets[CURVE_INSET_BYTES];
    persist_get_curve_insets(curve_insets);
#else
    // aplite: frozen constants — temp keeps its fixed 7 px inset, the metric
    // channels map full-height (the exact pre-feature rendering); feels-like
    // is not offered there. Plain const (not static) so the constant-indexed
    // reads fold to immediates and the array itself is elided. Three entries
    // only: aplite has no SERIES_FOURTH/FIFTH (WW_LINE_STYLE), and
    // CURVE_INSET_BYTES is declared away with the rest of the inset API.
    const uint8_t curve_insets[3] = { BOTTOM_VIEW_PRIMARY_LINE_INSET_Y, 0, 0 };
#endif

    // B&W builds never reference s_night_ink, so this compiles out.
#if defined(PBL_COLOR)
    persist_get_night_colors(s_night_ink);
#endif

    // load_dataset cleared every series; each sets only what it draws with. The metric lines'
    // colours are the raw per-metric ones (the SDK reduces them on B&W).
    SeriesLine *const first = &ds->series[SERIES_FIRST].line;
#if defined(PBL_COLOR)
    uint8_t ink[TEMP_COLOR_BYTES];
    load_temp_ink(ink);
    first->color = (GColor){ .argb = ink[TEMP_INK_HOT] };
    ds->temp_steps.under[0] = (GColor){ .argb = ink[TEMP_INK_NORMAL] };
    ds->temp_steps.under[1] = (GColor){ .argb = ink[TEMP_INK_COLD] };
#else
    first->color = theme_fg();
#endif
    first->width = 3;
    first->inset_y = curve_insets[SERIES_FIRST];

    SeriesLine *const second = &ds->series[SERIES_SECOND].line;
    second->color = persist_get_line_color();
    second->width = 1;
    second->inset_y = curve_insets[SERIES_SECOND];
    second->fill_on = persist_get_line_fill();
    second->fill_color = persist_get_fill_color();

    SeriesLine *const third = &ds->series[SERIES_THIRD].line;
    third->color = persist_get_third_line_color();
    third->width = FORECAST_GRID_BAR_W;   // marks match the rain-bar columns
    third->inset_y = curve_insets[SERIES_THIRD];
    // No style here: capable platforms overwrite it from the persisted
    // blob just below, and aplite reads the frozen constant through
    // series_style_pick at the layer-build site instead.

    // The block below indexes curve_insets[SERIES_FOURTH/FIFTH], slots that
    // exist only in the WW_CURVE_INSET tuple — the aplite #else array above is
    // three bytes. wscript sets both flags off aplite today, but nothing else
    // ties them together, so say it here instead of reading past the array.
#if defined(WW_LINE_STYLE) && !defined(WW_CURVE_INSET)
#error "WW_LINE_STYLE is set but WW_CURVE_INSET is not — the fourth/fifth forecast lines read curve_insets[3..4], which only the 5-byte WW_CURVE_INSET tuple carries"
#endif
#if defined(WW_LINE_STYLE)
    _Static_assert(SERIES_FIFTH < CURVE_INSET_BYTES,
                   "CLAY_CURVE_INSET_UINT8 must carry one byte per SeriesId up to SERIES_FIFTH");
    SeriesLine *const fourth = &ds->series[SERIES_FOURTH].line;
    fourth->color = persist_get_fourth_line_color();
    fourth->inset_y = curve_insets[SERIES_FOURTH];

    // Per-line marker styles, phone-resolved (bytes [9..11] of
    // CLAY_LINE_STYLE_UINT8 → LINE_STYLES persist blob). The persisted
    // defaults ARE the pre-feature look, so this only moves lines the user
    // restyled. It sets every metric line's width: a SOLID kind takes its stroke
    // width from the byte; the mark kinds keep the bar-column width their
    // renderers expect.
    uint8_t line_styles[LINE_STYLE_STYLE_BYTES];
    persist_get_line_styles(line_styles);
    apply_line_style(second, line_styles[0], 1);
    apply_line_style(third,  line_styles[1], 1);
    apply_line_style(fourth, line_styles[2], 1);

    SeriesLine *const fifth = &ds->series[SERIES_FIFTH].line;
    fifth->color = persist_get_fifth_line_color();
    fifth->inset_y = curve_insets[SERIES_FIFTH];
    apply_line_style(fifth, persist_get_fifth_line_style(), 1);
#endif
}

// What the graph draws: the hours sent, each series' look and its values.
static void load_dataset(ForecastDataset *ds) {
    memset(ds, 0, sizeof(*ds));
    const int raw = persist_get_num_entries();
    const int n = raw > FORECAST_MAX_ENTRIES ? FORECAST_MAX_ENTRIES : (raw < 0 ? 0 : raw);
    ds->num_entries = n;
    ds->forecast_start = persist_get_forecast_start();
    ds->series[SERIES_FIRST].present = (n > 0);
    for (SeriesId s = SERIES_SECOND; s < SERIES_COUNT; ++s) {
        ds->series[s].present = persist_series_present(s);
    }
    load_looks(ds);

#if defined(PBL_PLATFORM_EMERY)
    // emery: a graph style with a record restyles the lines, routes each to its trend and
    // draws its own number of the hours sent (graph_style.h). Every hour sent still loads:
    // the labels' readback runs through them all (forecast_numbers.h).
    ds->sent_entries = n;
    ds->step_s = SLOT_X_STEP_S;
    const uint8_t *const rec = s_style.len ? s_style.rec : NULL;
    if (rec) {
        style_apply(ds, rec);
        // A days graph draws the days series, never the hourly one (ADR 0014).
        const int days = style_days();
        if (days) {
            load_days(ds, rec, days);
            return;
        }
        ds->num_entries = graph_style_shown(n, rec[GS_HOURS]);
        // A style without a bar palette draws no rain bars, though another style may.
        ds->series[SERIES_BARS].present &= graph_style_bars(rec, s_style.len);
    }
#endif
    if (n > 0) {
        for (SeriesId s = 0; s < SERIES_COUNT; ++s) {
            if (ds->series[s].present) {
                persist_series_trend(SERIES_TREND(rec, s), series_values(&ds->series[s]), n);
            }
        }
    }
}
