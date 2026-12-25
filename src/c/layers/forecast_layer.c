#include <string.h>

#include "forecast_layer.h"
#include "c/appendix/status_metrics.h"
#include "c/appendix/persist.h"
#include "c/appendix/config.h"
#include "c/appendix/memory_log.h"
#include "c/appendix/palette.h"
#include "c/appendix/slot_geometry.h"
#include "c/appendix/display_width.h"
#include "c/appendix/chart.h"
#include "c/appendix/hatch.h"
#include "c/appendix/series.h"
#include "c/appendix/forecast_grid.h"
#include "c/appendix/bottom_view.h"
#include "c/appendix/theme.h"
#include "c/appendix/temp_axis_pad.h"
#include "c/appendix/graph_style.h"
#if defined(PBL_PLATFORM_EMERY)
#include "c/appendix/temp_grid.h"   // emery: the grid lines
#include "c/appendix/forecast_days.h"   // emery: the days graph's columns
#include "c/appendix/days_series.h"     // emery: and its series
#include "c/appendix/daily_summary.h"   // emery: Daily summary joined to it
#include "c/appendix/graph_style_view.h"   // emery: the style on screen and its record
#include "c/services/watch_services.h"  // emery: the watch's now, which a days graph's past ends at
#endif
#include "paint_scratch.h"

#define TEMP_LABEL_PAD 2
// Base 6 on effectively-colour builds, 7 on B&W (a sparser dot pattern reads better
// without hue to separate it), then scaled up for taller plots — see hatch.h.
//
// aplite: frozen at the unscaled base, so this feature costs the aplite image 0 bytes.
// The image is already 356 B past the 21800 B launch-safety ceiling on main
// (scripts/check-aplite-size.sh) and past the ~22058 B cliff where the firmware silently
// refuses to launch, so aplite cannot afford the scaling arithmetic. Aplite therefore
// keeps the tighter hatch in its taller presets; it has no rain radar, so the night hatch
// is the only hatch it draws.
#ifdef PBL_PLATFORM_APLITE
#define NIGHT_HATCH_SPACING(plot_h) ((void)(plot_h), theme_is_bw() ? 7 : 6)
#else
#define NIGHT_HATCH_SPACING(plot_h) \
    hatch_stride_scaled(theme_is_bw() ? 7 : 6, HATCH_BASE_PLOT_H, (plot_h))
#endif
// Every night colour — the full-height hatch and the day line as well as the
// filled area's base and hatch — is resolved PHONE-side now
// (line-style.js resolveNightColors) and reaches the watch as the NIGHT_COLORS
// blob (layout in persist.h), read into s_night_ink below. Left on Auto the
// phone sends exactly what this file used to hardcode, so the render is
// unchanged. The B&W arms still live here, in the theme_pick() calls at the
// call sites: B&W has no range, so the full-height hatch draws the theme fg over
// the LightGray fill too (the area's re-shade is colour only), and the day line
// keeps its polarity swap (bw-dark LightGray; bw-light DarkGray — a LightGray
// line reads too faint against a white bw-light background). A colour theme
// re-shades the filled area with its underlay, over the full-height hatch, and
// draws the area's hatch over it in the colour the phone decided
// (docs/adr/0003-graph-colour-model.md §7, night_under).
#define FORECAST_TREND_FULL_SCALE 250  // uint8 wire range (PKJS sends 0..250)

// Named indices into the NIGHT_COLORS blob the phone resolved (canonical layout
// in persist.h). Declared OUTSIDE the PBL_COLOR guard deliberately: on a B&W
// build NIGHT_C(i) expands to a constant that leaves its argument unexpanded, so
// an enum hidden inside the guard would still appear to compile there and would
// break the day a name reached an evaluated position. Enumerators occupy no
// image bytes, so naming these costs aplite nothing.
enum night_ink {
    NIGHT_INK_HATCH = 0,      // full-height night hatch
    NIGHT_INK_DAY_LINE,       // the line at midnight
    NIGHT_INK_AREA_BASE,      // filled area's night underlay
    NIGHT_INK_AREA_HATCH      // filled area's night hatch (night_under)
};

// B&W builds never read the blob — theme_pick() is the macro `(bw_arm)` there
// (theme.h) and the area's re-shade is colour only — so both the load and the store compile
// out entirely and NIGHT_C() expands to a constant that is never evaluated. That
// is what keeps this feature free on aplite.
#if defined(PBL_COLOR)
static uint8_t s_night_ink[NIGHT_COLOR_BYTES];
#define NIGHT_C(i) ((GColor){ .argb = s_night_ink[(i)] })
#else
#define NIGHT_C(i) GColorWhite
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: the graph style the view on screen draws (forecast_layer_set_style; graph_style.h)
// and its record (graph_style_view.h: when it is read, and why). s_style.len is 0 while the
// style has no valid record: the forecast then draws the look the other tuples carry over every
// hour sent, as before graph styles.
static GraphStyleView s_style;

// emery: whether the graph on screen draws grid lines (temp_grid.h): its style's record turns
// them on for the temperature, the one metric this watch draws them for. No record, none.
static inline bool grid_on(void) {
    return s_style.len && graph_style_grid_on(s_style.rec)
           && graph_style_grid_metric(s_style.rec) == GS_GRID_METRIC_TEMP;
}

// emery: whether its grid lines carry numbers (Grid line values not Off).
static inline bool grid_numbers_on(void) {
    return grid_on() && graph_style_grid_values(s_style.rec) != GS_GRID_VALUES_OFF;
}

// emery: the days the graph on screen draws (graph_style_view_days): a days graph draws the days
// series (days_series.h), never the hourly one. 0: an hourly graph.
static inline int style_days(void) {
    return graph_style_view_days(&s_style);
}

// emery: whether a days graph prints its weekdays under its ticks: not while Daily summary of as
// many days is joined to it, over or under, showing its weekdays or with its screen's Weekdays off
// (daily_summary_ticks_only, forecast_layer_set_weekdays; docs/adr/0015).
static bool s_weekdays = true;

// emery: the lowest and highest temperature (°F) the curve's bytes span: the days series' own
// on a days graph (0 while there is none), else TEMP_MIN / TEMP_MAX as sent.
static int forecast_temp_min(void) {
    if (!style_days()) { return persist_get_temp_min(); }
    const uint8_t *const d = days_series_get();
    return d ? days_series_temp_min(d) : 0;
}

static int forecast_temp_max(void) {
    if (!style_days()) { return persist_get_temp_max(); }
    const uint8_t *const d = days_series_get();
    return d ? days_series_temp_max(d) : 0;
}
#else
#define forecast_temp_min() persist_get_temp_min()
#define forecast_temp_max() persist_get_temp_max()
#endif

// The day/night shading and the left axis's options (config.h GRAPH_OPT_*; 0 off emery) of
// the graph on screen. Plain reads of the settings off emery: the helper functions measured
// 4 B more on the 64 KB B&W images (scripts/check-64k-size.sh).
#if defined(PBL_PLATFORM_EMERY)
// emery: its graph style's record's, while it has one.
static inline bool forecast_night_on(void) {
    if (s_style.len) { return (s_style.rec[GS_FLAGS] & GS_FLAG_NIGHT) != 0; }
    return config_get()->day_night_shading;
}

static inline uint8_t forecast_axis_opts(void) {
    if (!s_style.len) { return config_forecast_axis(); }
    const uint8_t opts = s_style.rec[GS_FLAGS] & GS_FLAG_AXIS_MASK;
    // A days graph has no axis strip: High and low On axis reads as On graph (ADR 0014).
    if (style_days() && !(opts & GRAPH_OPT_NUMS_MASK)) { return opts | GRAPH_OPT_NUMS_GRAPH; }
    return opts;
}

// emery: whether TEMP_MIN and TEMP_MAX name the ends of the scale every feels-like and dew point
// line of the graphs shown shares, whatever this graph draws or its high and low name: its record
// says so (graph_style.h GS_SCALE), or without one the high and low naming the scale.
static inline bool forecast_scale_baked(void) {
    if (s_style.len) { return s_style.rec[GS_SCALE] != 0; }
    return (config_forecast_axis() & GRAPH_OPT_SCALE_NUMS) != 0;
}

// emery: the bytes TEMP_MIN and TEMP_MAX stand on (temp_grid.h THE SCALE): 0 and 250, the scale's
// ends, or the temperature's own lowest and highest over every hour sent, on screen or not.
static TempAxisRange forecast_temp_ends(const ForecastDataset *ds) {
    return forecast_scale_baked()
        ? (TempAxisRange){ 0, FORECAST_TREND_FULL_SCALE }
        : temp_axis_range(ds->series[SERIES_FIRST].line.values, ds->sent_entries);
}
#else
#define forecast_night_on() (config_get()->day_night_shading)
#define forecast_axis_opts() config_forecast_axis()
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
// The last field of the temperature curve's layer literal: its colors under its `color`, the hot one.
#define TEMP_STEPS(steps_) , .steps = (steps_)
#else
#define TEMP_STEPS(steps_)
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: a color of the temperature line in a days graph's steps before now (forecast_days.h). A
// Black & White theme keeps its one ink there.
static GColor temp_past(GColor c) {
    return theme_pick((GColor){ .argb = forecast_days_past_argb(c.argb) }, c);
}
#endif

// Chart config: frame + ticks + slots in one block. Two variants because
// the axis colour tracks the night-overlay state — orange (or theme_fg() on
// B&W) normally, darker grey under night shading so the axis reads as
// part of the night region instead of competing with it. Left and
// bottom share one colour per variant. Ticks and slots are identical
// between variants; only the frame swaps at draw time. theme_furniture()
// flattens the gray to black in the light theme.
#define FORECAST_AXIS_COLOR_NIGHT  theme_pick(theme_furniture(GColorDarkGray), theme_fg())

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

// A stripe-styled series draws as a CHART_LAYER_STRIPE band, never as a line,
// marks or a fill. aplite folds to false: its styles are frozen.
#define SERIES_IS_STRIPE(s) ((s)->line.style == CHART_LINE_STRIPE)
// A line-, mark- or fill-drawn series hangs from the plot's top ("Draw from: Top"):
// its layers carry it as ChartLayer.from_top. Read only for a series that is not a
// stripe (for a stripe the same flag is its band's edge). aplite folds to false.
#define SERIES_FROM_TOP(s) ((s)->line.from_top)
// The stripe geometry (FORECAST_STRIPE_H, the gaps, forecast_stripe_band) is in
// temp_axis_pad.h, with the rest of the plot's vertical layout.
#else
#define SERIES_IS_STRIPE(s) false
#define SERIES_FROM_TOP(s) false
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: graph style record rec's look over the first style's, which load_dataset loaded: the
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

static void load_dataset(ForecastDataset *ds) {
    memset(ds, 0, sizeof(*ds));
    const int raw = persist_get_num_entries();
    const int n = raw > FORECAST_MAX_ENTRIES ? FORECAST_MAX_ENTRIES : (raw < 0 ? 0 : raw);
    ds->num_entries = n;
    ds->forecast_start = persist_get_forecast_start();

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

    // Same read-persist-inline cadence as the insets above: load_dataset runs at
    // the top of every paint, so the night colours are always the last ones the
    // phone sent. B&W builds never reference s_night_ink, so this compiles out.
#if defined(PBL_COLOR)
    persist_get_night_colors(s_night_ink);
#endif

    // The memset above cleared every series; each sets only what it draws with. The
    // metric lines' colours are the raw per-metric ones (the SDK reduces them on B&W).
    for (SeriesId s = SERIES_SECOND; s < SERIES_COUNT; ++s) {
        ds->series[s].present = persist_series_present(s);
    }
    SeriesLine *const first = &ds->series[SERIES_FIRST].line;
    ds->series[SERIES_FIRST].present = (n > 0);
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

// One redraw of the graph: what its steps hand on (forecast_update_proc). A field is set by the
// step named beside it and only read after that. The buffers, the series among them, are the
// paint scratch's (paint_scratch.h ForecastPaint), which every step takes beside this. This one
// lies on the app stack under every chart layer and text the steps draw: a value only one step
// reads is that step's local, never a field.
typedef struct {
    bool    night_on;       // plot_place: the night shading, the day lines, the darker axis
    bool    bars_top;       // plot_bar_colors: the rain bars hang from the plot's top
    uint8_t num_bar_stops;  // plot_bar_colors: ForecastPaint.scaled_bar_stops
    bool    line_on;        // plot_rows: the Main metric draws as a line or as marks
    bool    fill_on;        // plot_rows: over its area fill
    uint8_t num_nights;     // plot_nights: ForecastPaint.night_bands
#if defined(WW_LINE_STYLE)
    uint8_t stripe_h;       // plot_rows: a stripe's height
    uint8_t anchors;        // plot_rows: the edges the bars and the amount lines are drawn from
#endif
#if defined(PBL_PLATFORM_EMERY)
    bool    axis_on;        // emery: plot_place: the left axis is drawn
    uint8_t axis_opts;      // emery: plot_place: its options (config.h GRAPH_OPT_*)
    uint8_t num_grid_lines; // emery: plot_temp_axis: ForecastPaint.grid_lines
    ForecastSpan span;      // emery: plot_columns: the slots' cadence (forecast_span.h)
#endif
    int     screen_w;       // plot_place: the column past the screen's right edge
    int     axis_y;         // plot_place: the hour axis's row
    int     left;           // plot_place: the plot's first column
    int     w;              // plot_columns: its width, to the tick that closes its last slot
    int     top;            // plot_rows: its first row, under the top stripe band
    int     zero_y;         // plot_rows: its zero line, over the bottom stripe band
#if defined(PBL_PLATFORM_EMERY)
    int     screen_left;    // emery: plot_place: the screen's first column
    int     pitch;          // emery: plot_columns: a slot's px
    ChartDef grid;          // emery: plot_columns: the slots' grid
#endif
} ForecastPlot;

// The plot's content rows, [top, zero_y).
#define PLOT_H(p) ((p)->zero_y - (p)->top)
#if defined(PBL_PLATFORM_EMERY)
#define PLOT_GRID(p) (&(p)->grid)        // emery: the grid follows the hours sent and the width
#define PLOT_PITCH(p) ((p)->pitch)
#define PLOT_AXIS_ON(p) ((p)->axis_on)   // emery: the left axis is an option
#else
#define PLOT_GRID(p) (&FORECAST_GRID_DEF)
#define PLOT_PITCH(p) chart_def_pitch(PLOT_GRID(p))
#define PLOT_AXIS_ON(p) true
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: the plot's right end on screen, where its grid lines and their numbers end: its last
// column, or the screen's edge before it.
static inline int plot_right(const ForecastPlot *p) {
    return p->left + p->w < p->screen_w ? p->left + p->w : p->screen_w;
}
#endif

// The plot's chart, and on emery a days graph's from the step that holds now on (CHART_NOW).
// Apart from ForecastPlot: the chart engine takes its address, and where GCC folds the steps
// into one function (aplite) the plot's fields then stay out of memory.
typedef struct {
    ChartRender plot;
#if defined(PBL_PLATFORM_EMERY)
    ChartRender now;   // emery
#endif
} ForecastCharts;

// The temperature curve keeps its inset at the top under a top stripe band too, the same
// 7 px below the band's 2 px gap as over the bottom edge (owner, 2026-10-02: "too cramped
// otherwise").
//
// On an anchored edge (temp_axis_pad.h: rain bars or an amount line drawn from it, with a
// value above 0) the temperature curve's margin grows to an eighth of the plot height, or
// from 64 rows on its square over TEMP_AXIS_PAD_SQ_DIV, where that is more: the taller the
// plot, the larger its share.
//
// The lowest and highest point of the temperature and of every line with an inset (the phone
// sends the temperature-axis lines the curve's own) land on the margin rows, all on one scale
// (owner, 2026-10-04: "always fit all lines"): a feels-like or dew point value past the
// temperature's range takes the margin row, and the temperature curve sits inside the margins
// (temp_axis_pad.h THE SCALE). fit_temp_axis turns the curve's and those lines' bytes into
// their rows in place (temp_axis_rows), so their layers map rows 1:1: lo 0, hi the plot's
// content rows (PLOT_H), no insets. A line with no inset
// (every metric line off the temperature axis) keeps its bytes and its full-height mapping.
// aplite has neither: its insets are the plain constants and every layer maps bytes,
// byte-for-byte as before (the frozen fork).
#if defined(WW_LINE_STYLE)
#define LINE_HI(p, inset) ((inset) ? PLOT_H(p) : FORECAST_TREND_FULL_SCALE)
#define LINE_INSET(inset) 0   // a layer's inset_top and inset_bottom alike
#define TEMP_HI(p) PLOT_H(p)
#else
#define LINE_HI(p, inset) FORECAST_TREND_FULL_SCALE
#define LINE_INSET(inset) (inset)
#define TEMP_HI(p) FORECAST_TREND_FULL_SCALE
#endif

// How a metric line reads its wire byte 0, "nothing" (chart_runs.h): a metric with a zero
// (rain chance, clouds, wind, gusts, UV, and a Visible values: Alert line below its warn
// level) still comes down to the zero row next to a reading (JOIN); a floating line's
// byte 0 is a missing reading (pressure, feels-like, dew point), a plain gap. aplite has
// no float bit, so its lines all JOIN, which changes nothing there: feels-like and dew
// point are not offered, and a pressure line never carries byte 0 (forecast-series.js:
// pressurePermille drops a series with any implausible hour, metricBytes floors the
// rest to byte 1).
#if defined(WW_LINE_STYLE)
#define LINE_ZERO(s) ((s)->line.floating ? CHART_ZERO_GAP : CHART_ZERO_JOIN)
#else
#define LINE_ZERO(s) CHART_ZERO_JOIN
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: the steps of a days graph before now (forecast_days.h forecast_days_past), set by each
// paint: they draw only the temperature, so every other layer reads its values and count from
// the step that holds now on, in a chart whose columns start there. 0 on an hourly graph.
static int s_paint_past;
#define FROM_NOW(v) ((v) + s_paint_past)
#define FROM_NOW_N(n) ((n) - s_paint_past)
// emery: a days graph's present temperature curve reads the step before now (chart_corner.h THE
// NEIGHBOURS), so its first vertex takes the corner its past part's last takes: the last field of
// its layer literal (chart.h ChartLineLayer.ends). Every other line reads only its own vertices.
#define TEMP_ENDS , .ends = s_paint_past ? CHART_CURVE_BEFORE : 0
#define CHART_NOW(c) (s_paint_past ? &(c)->now : &(c)->plot)
#else
#define FROM_NOW(v) (v)
#define FROM_NOW_N(n) (n)
#define TEMP_ENDS
#define CHART_NOW(c) (&(c)->plot)
#endif

/**
 * Draw one metric line into chart `r`, through the forecast's scratch layer: the Main
 * metric's line or a bar-aligned mark line (SERIES_THIRD..SERIES_FIFTH), the one place
 * their layer literal exists. Without its fill the Main metric's line draws behind the
 * rain bars; over its fill, and as marks, it draws over them, as the mark lines always do
 * (draw_bars_and_lines). `frozen` is the style where the line has no selectable one
 * (series_style_pick, series.h): aplite's mark line (only SERIES_THIRD is reachable there)
 * draws DOTS, its Main metric SOLID. Its full scale is LINE_HI: the plot's rows on the
 * temperature axis, else 250.
 */
static void draw_metric_line(const ForecastPlot *p, ChartRender *r, const Series *s,
                             ChartLineStyle frozen) {
    (void) frozen;   // read only where series_style_pick picks it
    ForecastPaint *const paint = &g_paint_scratch.forecast;
    ChartLayer *const l = &paint->layer;
    *l = (ChartLayer){ CHART_LAYER_LINE, .from_top = SERIES_FROM_TOP(s), .line = {
        .values = FROM_NOW(s->line.values), .points = paint->area_pts,
        .count = FROM_NOW_N(paint->ds.num_entries),
        .lo = 0, .hi = LINE_HI(p, s->line.inset_y),
        .inset_top = LINE_INSET(s->line.inset_y), .inset_bottom = LINE_INSET(s->line.inset_y),
        .color = s->line.color, .width = s->line.width,
        .style = series_style_pick(s->line, frozen),
        .zero_absent = LINE_ZERO(s) } };  // metric line: wire byte 0 means "nothing", every style
    chart_layer(r, l);
}


static Layer *s_forecast_layer;
#if defined(PBL_PLATFORM_EMERY)
// emery: the forecast layer's clip, its parent (forecast_layer_create): the layer's frame
// widened left to the window's edge, so a plot with no left axis can start there.
static Layer *s_forecast_clip;
#endif
static char s_buffer_lo[12];
static char s_buffer_hi[12];
#if defined(PBL_PLATFORM_EMERY)
// emery: the values s_buffer_lo and s_buffer_hi print, the low first: the curve's range, which
// the grid lines keep inside (temp_grid.h THE LINES).
static int s_label_vals[2];
#endif

#if defined(WW_LINE_STYLE)
// Bold values (persist.h persist_get_forecast_numbers_bold): the hi/lo numbers print in the
// label font's bold face, every graph style alike. Read with the label texts
// (text_labels_refresh), so the strip is measured and the numbers drawn in one font. aplite,
// whose settings page has no Bold values, keeps the label font.
static bool s_numbers_bold;
#if defined(PBL_PLATFORM_EMERY)
// emery: while the grid lines' numbers show, the high and low print in Gothic 24 with Larger
// graph fonts off too, and the lines' numbers in the same font (ADR 0013: the owner found
// Gothic 18 too small), but on a 5-day graph, whose lines' numbers print in Gothic 18
// (temp_grid.h THE SIZES, temp_grid_hilo_large). Set with the label texts
// (text_labels_refresh), so the strip is measured and the numbers drawn in one font; false, the
// label font as everywhere.
static bool s_hilo_large;

static GFont numbers_font_pick(void) {
    if (!s_hilo_large) { return bottom_view_number_font(s_numbers_bold); }
    return fonts_get_system_font(s_numbers_bold ? BOTTOM_VIEW_LABEL_FONT_KEY_LARGE_BOLD
                                                : BOTTOM_VIEW_LABEL_FONT_KEY_LARGE);
}

static GSize numbers_size_pick(const char *text) {
    if (!s_hilo_large) { return bottom_view_number_size(text, s_numbers_bold); }
    return graphics_text_layout_get_content_size(text, numbers_font_pick(), GRect(0, 0, 200, 40),
                                                 GTextOverflowModeFill, GTextAlignmentRight);
}
#define numbers_font() numbers_font_pick()
#define numbers_size(text) numbers_size_pick(text)
#else
#define numbers_font() bottom_view_number_font(s_numbers_bold)
#define numbers_size(text) bottom_view_number_size((text), s_numbers_bold)
#endif
#else
#define numbers_font() bottom_view_label_font()
#define numbers_size(text) bottom_view_label_size(text)
#endif

// The night shading (forecast_night.h): a fragment of this file, included here, in place.
#include "forecast_night.h"

// The day line: a vertical line where each new day starts, part of the night shading, behind
// the bars and lines.
//
// On the first slot of each new calendar day, by the slot's own wall-clock date, so a midnight
// that a clock change skips or repeats still draws once. Off emery the hour labels count on from
// the first one, so across a clock change the line can sit a tick from where they put midnight.
// Slot 0 is the graph's edge, never a line. From the graph's top row (through a top stripe band,
// as the night shading runs) to the zero row's neighbour.
static void day_lines_draw(const ChartRender *r, const ForecastDataset *ds) {
    // The zero row of a layer standing on the plot's bottom, whatever the bars hang from.
    const int16_t y_base = chart_flip_y(CHART_FLIP_ZERO(r, false), CHART_FLIP_DIR(false), 1);
    graphics_context_set_stroke_color(r->ctx, theme_pick(NIGHT_C(NIGHT_INK_DAY_LINE),
        theme_is_light() ? GColorDarkGray : GColorLightGray));
    graphics_context_set_stroke_width(r->ctx, 1);
    int day = 0;   // no date's tm_mday: slot 0 sets it
    const int n = FORECAST_FIT_N(ds, ds->num_entries);   // emery: only the hours on screen
    time_t t = ds->forecast_start;
    for (int i = 0; i < n; ++i, t += FORECAST_STEP_S(ds)) {   // emery: an hour, or 3
        const int slot_day = localtime(&t)->tm_mday;
        if (slot_day != day) {
            if (i > 0) {
                const int16_t x = chart_slot_tick_x(&r->geo, i);
                // Row 0 is the plot's top, a top stripe band included: the grid has no top inset.
                graphics_draw_line(r->ctx, GPoint(x, 0), GPoint(x, y_base));
            }
            day = slot_day;
        }
    }
}

// The left axis's labels in their strip, `strip_h` rows down to the hour axis, over a plot whose
// zero line is `baseline_y`.
// curve[0..count): the temperature curve as its layer draws it, rows out from baseline_y
// (fit_temp_axis), which the labels line up with when there is space. aplite, the frozen
// fork, has no fit: its labels keep today's places and never read the curve.
static void draw_left_axis(GContext *ctx, int strip_h, int16_t baseline_y,
                           const int16_t *curve, int count) {
    // Mask anything drawn into the label strip. The axis line beside it is
    // draw_axis_lines'.
    const int strip_w = bottom_view_label_strip_w(BOTTOM_VIEW_SRC_FORECAST);
    const int inset_w = bottom_view_graph_inset(BOTTOM_VIEW_SRC_FORECAST);
    graphics_context_set_fill_color(ctx, theme_bg());
    graphics_fill_rect(ctx, GRect(0, 0, inset_w, strip_h), 0, GCornerNone);

    graphics_context_set_text_color(ctx, theme_fg());
    const GFont font = numbers_font();
    GSize hi_size = numbers_size(s_buffer_hi);
    GSize lo_size = numbers_size(s_buffer_lo);
    // The lo label sits on the PLOT's baseline, which a bottom stripe band lifts
    // off the hour axis (plot_rows) — it names the plot's floor.
    const int16_t axis_y = baseline_y;
#ifdef PBL_PLATFORM_EMERY
    // emery: pin the hi label's FIRST INK ROW where the base tier's GOTHIC_18 has always put
    // it (its box flush at 0, ink on row 7), whatever tier numbers_font() resolves, in either
    // face: a taller tier only carries more top whitespace (status_ink_top -- and hi_size.h IS
    // its content height, measured with the same font), so the box shifts up by the
    // difference and the on-screen ink row is pixel-identical. At GOTHIC_24 in the
    // tightest band -- 68 px, the fullCal DEFAULT view and every compactDense view
    // (test/c/layout_test.c emery goldens) -- the shifted hi box also clears the lo box,
    // and the INK stays 11 rows apart. Deliberately NO band-height font fallback: 68 px
    // is the default view, so dropping back to GOTHIC_18 there would erase the feature
    // exactly where it is most seen.
    int hi_y = status_ink_top(BOTTOM_VIEW_LABEL_FONT_H) - status_ink_top(hi_size.h);
#else
    int hi_y = -3;  // GOTHIC_18 top-whitespace pull-up
#endif
    // Min label is bottom-anchored (just above the x-axis baseline) so it tracks
    // the forecast band height across every top-view mode (full/compact/none)
    // instead of floating at a fixed offset. It adapts to the font by itself --
    // lo_size.h is measured with the same font that draws it.
    int lo_y = axis_y - lo_size.h - 2;
#if defined(WW_LINE_STYLE)
    // Those are today's places. Where there is space, each label's ink moves inward to sit
    // level with the curve's extreme it names (temp_axis_pad.h); else both stay.
    temp_labels_align_to_curve(&hi_y, &lo_y, hi_size.h, curve, count, axis_y);
#endif
    graphics_draw_text(ctx, s_buffer_hi, font,
                       GRect(0, hi_y, strip_w, hi_size.h),
                       GTextOverflowModeFill, GTextAlignmentRight, NULL);
#ifdef PBL_PLATFORM_EMERY
    // emery: on a short graph the lo label gives way where its ink would touch the hi label's
    // (temp_axis_pad.h SHORT GRAPHS).
    if (!temp_labels_lo_shown(hi_y, lo_y, hi_size.h)) { return; }
#endif
    graphics_draw_text(ctx, s_buffer_lo, font,
                       GRect(0, lo_y, strip_w, lo_size.h),
                       GTextOverflowModeFill, GTextAlignmentRight, NULL);
}

// The numbers off today's places (forecast_numbers.h): a fragment of this file, included here,
// in place.
#include "forecast_numbers.h"

#if defined(PBL_PLATFORM_EMERY)
// emery: the hi/lo numbers under the left axis's options (config.h GRAPH_OPT_*), after
// everything the plot drew. On axis (today): the strip, draw_left_axis, its numbers lined up
// with the rows they name: the curve's extremes, or with GRAPH_OPT_SCALE_NUMS the scale's (a
// feels-like or dew point line's too). On the graph: the hi number under its point, the lo
// number over its own (forecast_numbers.h). Off: none. On the graph and Off leave no strip:
// the plot starts at the screen's left edge (plot_place).
// noinline: its locals stay off forecast_update_proc's frame while the chart layers draw
// (fit_temp_axis' reason). Returns how many ink boxes of the numbers On graph it wrote to
// paint->hilo_ink (the grid lines' numbers give way to them, grid_numbers_draw): none for the
// others.
static __attribute__((noinline)) int draw_axis_numbers(const ForecastPlot *p,
                                                        ForecastPaint *paint, GContext *ctx) {
    const ForecastDataset *const ds = &paint->ds;
    const int n = ds->fit_entries;   // the hours the scale and the labels cover (on screen)
    const bool scale = (p->axis_opts & GRAPH_OPT_SCALE_NUMS) != 0;
    const int mode = p->axis_opts & GRAPH_OPT_NUMS_MASK;
    if (!mode && !scale) {   // today's call, today's pixels
        draw_left_axis(ctx, p->axis_y, p->zero_y, ds->series[SERIES_FIRST].line.values, n);
        return 0;
    }
    const Series *hi_s, *lo_s;
    const TempAxisExtremes e = forecast_numbers_extremes(ds, n, scale, &hi_s, &lo_s);
    if (!mode) {
        // On axis, naming the scale: the strip's labels line up with the scale's ends.
        const int16_t ends[2] = { (int16_t)e.lo, (int16_t)e.hi };
        draw_left_axis(ctx, p->axis_y, p->zero_y, ends, 2);
        return 0;
    }
    if (mode == GRAPH_OPT_NUMS_GRAPH) {
        return forecast_numbers_on_graph(ctx, ds, PLOT_GRID(p), e, hi_s, lo_s, p->zero_y, p->top,
                                         p->left, p->screen_w, numbers_font(), s_buffer_hi,
                                         numbers_size(s_buffer_hi), s_buffer_lo,
                                         numbers_size(s_buffer_lo), paint->hilo_ink);
    }
    return 0;
}

// emery: the grid lines of the graph on screen (temp_grid.h), into lines[]: on the curve's
// scale (the fit fit_temp_axis left in ds, and the band it took, ds->grid: THE SCALE), over the
// range ds->grid names (the low and the high the labels print, s_label_vals, as THE ONE LINE,
// THE ONE NUMBER or THE SECOND LINE widened them), in the plot's content rows from `top` (under a top stripe band)
// to its zero row `zero_y`, their numbers placed unless Grid line values is Off, by the ink of
// the size they print in (THE SIZES: Gothic 18 on a 5-day graph). How many: none without a
// record that turns them on, or without a scale (fit_temp_axis left ds->grid.ok 0).
// noinline: fit_temp_axis' reason.
static __attribute__((noinline)) int grid_build(const ForecastDataset *ds, TempGridLine *lines,
                                                 int top, int zero_y) {
    const TempGridFit *const g = &ds->grid;
    const bool celsius = config_get()->celsius;
    TempGridScale s;
    if (!g->ok || !temp_grid_scale(zero_y, ds->fit.off, ds->fit.d, ds->fit.span, g->g_lo,
                                   g->g_hi, g->t_min_f, g->t_max_f, celsius, &s)) {
        return 0;
    }
    const TempGridSet set = temp_grid_lines(&s, top, zero_y, g->low, g->high, celsius, lines);
    if (grid_numbers_on()) {
        temp_grid_numbers(lines, set, top, zero_y, temp_grid_ink_h(temp_grid_small(ds->days)));
    }
    return set.n;
}

// emery: the grid lines, over the fill and under the rain bars and the curve, in light gray (black
// in the light theme, theme_furniture: the owner, 11 Dec, "its barely visible when its grey"), on a
// plot from column x0 (its left edge, which the pattern is anchored to) to x1 (exclusive): a
// dotted line 1 px every 3 px from x0 + 1, a dashed one 3 px on and 3 off from x0 (temp_grid.h
// THE LOOK, temp_grid_run).
static __attribute__((noinline)) void grid_lines_draw(GContext *ctx, const TempGridLine *lines,
                                                      int n, int x0, int x1) {
    graphics_context_set_fill_color(ctx, theme_furniture(GColorLightGray));
    for (int i = 0; i < n; ++i) {
        const bool dashed = lines[i].dashed;
        int w;
        for (int x = temp_grid_run(dashed, x0, x0, x1, &w); x < x1;
             x = temp_grid_run(dashed, x + w, x0, x1, &w)) {
            graphics_fill_rect(ctx, GRect(x, lines[i].y, w, 1), 0, GCornerNone);
        }
    }
}

// emery: the grid lines' numbers, with the high and low: in their font, Gothic 24 whenever the
// numbers show (numbers_font, s_hilo_large), or with `small` (a 5-day graph: temp_grid.h THE
// SIZES) in Gothic 18 whatever Larger graph fonts says; bold with Bold values, outlined as the
// numbers On graph are (draw_number), at the plot's left edge, its right end or both (Grid
// line values), each left out where it would touch the high's or the low's ink,
// paint->hilo_ink[0..n_hilo) (draw_axis_numbers).
static __attribute__((noinline)) void grid_numbers_draw(const ForecastPlot *p,
                                                        const ForecastPaint *paint,
                                                        GContext *ctx, int n_hilo) {
    const TempGridLine *const lines = paint->grid_lines;
    const bool small = temp_grid_small(paint->ds.days);
    const GFont font = small
        ? fonts_get_system_font(s_numbers_bold ? BOTTOM_VIEW_LABEL_FONT_KEY_BOLD
                                               : BOTTOM_VIEW_LABEL_FONT_KEY)
        : numbers_font();
    const int ink_h = temp_grid_ink_h(small);
    const int side = graph_style_grid_values(s_style.rec);
    char text[8];
    for (int i = 0; i < p->num_grid_lines; ++i) {
        if (lines[i].ink == TEMP_GRID_NO_NUMBER) { continue; }
        snprintf(text, sizeof(text), "%d", lines[i].t);
        // Measured as the high and low are (bottom_view.c bottom_view_number_size).
        const GSize size = graphics_text_layout_get_content_size(text, font, GRect(0, 0, 200, 40),
                                                                 GTextOverflowModeFill,
                                                                 GTextAlignmentRight);
        int xs[2];
        const int k = temp_grid_xs(side, p->left, plot_right(p), size.w, xs);
        for (int j = 0; j < k; ++j) {
            if (temp_grid_gives_way(xs[j], size.w, lines[i].ink, ink_h, paint->hilo_ink,
                                    n_hilo)) {
                continue;
            }
            // 2 px of slack, as the high and low have (forecast_numbers_on_graph).
            draw_number(ctx, text, font, GRect(xs[j], lines[i].ink - status_ink_top(size.h),
                                               size.w + 2, size.h + 2));
        }
    }
}
#endif


#if defined(WW_LINE_STYLE)
// The lowest and highest byte of the temperature and of every present line with an inset
// (feels-like, dew point), over the window the hi/lo labels name (every hour sent; on emery's
// 12 h and long grids the hours on screen, ds->fit_entries), land on the margin rows of a
// plot `plot_h` content rows tall with the edges `anchors`, all on one scale, so no line on
// screen runs past a margin (temp_axis_pad.h THE SCALE). Their bytes become rows
// here, in place (load_dataset reloads them on every redraw): the curve's always (TEMP_HI),
// every line's with an inset (LINE_HI's test). A floating line's byte 0 is a missing reading:
// it widens no range and stays one; the curve's is data.
//
// noinline, noclone: out of forecast_update_proc and handed `ds` in a register, the two
// passes cost basalt nothing and diorite/flint 20 B less than the inlined temperature-only
// fit did; inlined they cost basalt 28 B more (diorite/flint 72), cloned onto the paint
// scratch's address 36 (40) (measured 2026-10-04; basalt sits at its 64 KB ceiling).
static __attribute__((noinline, noclone)) void fit_temp_axis(ForecastDataset *ds, int plot_h,
                                                               int anchors) {
    Series *const first = &ds->series[SERIES_FIRST];
    Series *const end = &ds->series[SERIES_BARS];   // the lines, not the bars
    const int n = ds->num_entries;
    const int fit_n = FORECAST_FIT_N(ds, n);   // emery: the hours on screen (12 h, long)
    TempAxisRange range = TEMP_AXIS_RANGE_NONE;
#if defined(PBL_COLOR)
    TempAxisRange air = TEMP_AXIS_RANGE_NONE;   // the bytes of TEMP_MIN and TEMP_MAX
#endif
    for (Series *s = first; s < end; ++s) {
        if (s == first || (s->present && s->line.inset_y)) {
            temp_axis_range_widen(&range, s->line.values, fit_n, s->line.floating);
        }
#if defined(PBL_COLOR)
        if (s == first) { air = range; }   // the curve's own lowest and highest
#endif
    }
#if defined(PBL_PLATFORM_EMERY)
    air = forecast_temp_ends(ds);
    // emery: with grid lines on, the fit temp_grid.h temp_grid_fit gives (THE ONE LINE, THE ONE
    // NUMBER, THE SECOND LINE) on that band. Its numbers count by the ink of the size they print
    // in (THE SIZES), in the paint scratch's lines, which grid_build fills again after. The fit
    // and the lines' band and range stay in ds for grid_build. No grid lines over a days graph's
    // empty frame (no series yet). A plot shorter than both margins and the curve's rows gives up
    // margin rows (temp_axis_pad.h SHORT GRAPHS).
    const TempMargin margins = temp_axis_margins_short(temp_axis_margins(first->line.inset_y,
                                                                         plot_h, anchors),
                                                       plot_h);
    TempAxisFit fit;
    ds->grid.ok = 0;
    if (grid_on() && first->present) {
        fit = temp_grid_fit(range, margins, plot_h, FORECAST_TREND_FULL_SCALE, air.lo, air.hi,
                            forecast_temp_min(), forecast_temp_max(), s_label_vals[0],
                            s_label_vals[1], config_get()->celsius,
                            grid_numbers_on() ? temp_grid_ink_h(temp_grid_small(ds->days)) : 0,
                            g_paint_scratch.forecast.grid_lines, &ds->grid);
    } else {
        fit = temp_axis_fit_range(range, margins, plot_h, FORECAST_TREND_FULL_SCALE);
    }
    ds->fit = fit;
#else
    const TempAxisFit fit = temp_axis_fit_range(range,
                                                temp_axis_margins(first->line.inset_y, plot_h,
                                                                  anchors),
                                                plot_h, FORECAST_TREND_FULL_SCALE);
#endif
#if defined(PBL_COLOR)
    const int lo = forecast_temp_min(), hi = forecast_temp_max();
    ds->temp_steps.under_h[0] = (uint8_t) temp_axis_under_h(fit, air, lo, hi, TEMP_AXIS_HOT_F);
    ds->temp_steps.under_h[1] =
        (uint8_t) temp_axis_under_h(fit, air, lo, hi, TEMP_AXIS_FREEZING_F);
#endif
    for (Series *s = first; s < end; ++s) {
        if (s == first || (s->present && s->line.inset_y)) {
            // Every hour sent: a clipped hour past the right edge holds to the content rows.
            temp_axis_rows(s->line.values, n, fit, s->line.floating);
        }
    }
}
#endif

#if defined(PBL_PLATFORM_EMERY)
// emery: a days graph's weekdays (forecast_days.h THE AXIS): each whole day's, Gothic 18
// whatever Larger graph fonts says, its bold face with Bold values as the graph's numbers
// (s_numbers_bold; the owner's, 2026-12-12), centred in its day where an hourly graph has its
// hour labels (chart.c's Gothic 18 box: its bottom on the axis strip's last row). The names
// are strftime's %a in the app's locale, as the date slot's month names are (date_format.h).
static __attribute__((noinline)) void days_labels_draw(const ForecastPlot *p,
                                                       const ForecastDataset *ds, GContext *ctx) {
    const GFont font = fonts_get_system_font(s_numbers_bold ? BOTTOM_VIEW_LABEL_FONT_KEY_BOLD
                                                            : BOTTOM_VIEW_LABEL_FONT_KEY);
    const int day_w = forecast_days_day_w(p->pitch);
    const int box_y = p->axis_y + BOTTOM_VIEW_AXIS_H + BOTTOM_VIEW_BOTTOM_PAD
                      - BOTTOM_VIEW_LABEL_FONT_H;
    graphics_context_set_text_color(ctx, theme_fg());
    char name[8];
    for (int d = 0; forecast_days_whole(d, p->pitch, p->screen_w - p->left); ++d) {
        if (!forecast_days_weekday(name, sizeof(name), ds->forecast_start + (time_t)d * 24 * 3600)) {
            continue;
        }
        graphics_draw_text(ctx, name, font,
                           GRect(p->left + d * day_w, box_y, day_w, BOTTOM_VIEW_LABEL_FONT_H),
                           GTextOverflowModeFill, GTextAlignmentCenter, NULL);
    }
}
#endif

// --- Laying the graph out ---------------------------------------------------------------------
// Each plot_* step fills its fields of ForecastPlot and its buffers of the paint scratch.
// forecast_update_proc calls them in this order; none draws.

// Where the layer puts the graph: the plot's left edge, the hour axis's row and the screen's
// right edge, and whether the night and the left axis show.
static void plot_place(ForecastPlot *p, Layer *layer) {
    const GRect bounds = layer_get_bounds(layer);
    p->night_on = forecast_night_on();
    p->screen_w = bounds.size.w;
#if defined(PBL_PLATFORM_EMERY)
    // emery: the numbers On axis (today) draw the left axis: the label strip and the axis line
    // along the plot's left edge. On graph or Off draw no left axis at all (owner, 2026-10-09:
    // "the complete left axis should not be drawn, and the graph should start as much on the
    // left screen as possible"): no strip, no axis line (the frame's left border, in the plot
    // and both stripe bands), and the plot starts at the screen's left edge.
    //
    // That edge is `screen_left` in the layer's coordinates (the layer sits LAYOUT_PAD_X in,
    // unclipped inside a clip that reaches it: forecast_layer_create). The plot's right end
    // stays the screen's right edge. A health graph sharing this screen (a custom layout's top
    // band over the body) keeps its own strip: the forecast still starts at the screen's edge
    // (the owner's, 2026-11-07), as the two never shared an hour column anyway (the health
    // graph's past day at its own pitch, the forecast's hours ahead).
    p->axis_opts = forecast_axis_opts();
    p->axis_on = !(p->axis_opts & GRAPH_OPT_NUMS_MASK);
    p->screen_left = -layer_get_frame(layer).origin.x;
    p->left = p->axis_on ? bottom_view_graph_inset(BOTTOM_VIEW_SRC_FORECAST) : p->screen_left;
    // emery: a days graph that names its days no more (s_weekdays) keeps its ticks alone under
    // its zero row: the zero row DAILY_GRAPH_TICKS rows over the frame's bottom, where it is
    // BOTTOM_VIEW_AXIS_H + BOTTOM_VIEW_BOTTOM_PAD rows over it with its weekdays.
    const int bottom_pad = s_weekdays ? BOTTOM_VIEW_BOTTOM_PAD
                                      : DAILY_GRAPH_TICKS - BOTTOM_VIEW_AXIS_H;
#else
    p->left = bottom_view_graph_inset(BOTTOM_VIEW_SRC_FORECAST);
    const int bottom_pad = BOTTOM_VIEW_BOTTOM_PAD;
#endif
    p->axis_y = bounds.size.h - bottom_pad - BOTTOM_VIEW_AXIS_H;
}

// The slots' columns: every pitch is whole px, so slot i's tick sits i pitches right of the
// plot's left edge.
static void plot_columns(ForecastPlot *p, ForecastPaint *paint) {
    ForecastDataset *const ds = &paint->ds;
#if defined(PBL_PLATFORM_EMERY)
    // emery: the grid follows the hours the phone sent and the plot's width (forecast_span.h):
    // 2..14 (12 h), 15..26 (FORECAST_GRID_DEF's pitch; itself up to 24) or 27..68; the marks
    // follow its bar columns. A days graph's columns fit its days into the width
    // (forecast_days.h).
    p->span = ds->days
        ? forecast_days_span(ds->days, ds->num_entries, p->screen_w - p->left)
        : forecast_span(ds->num_entries, p->screen_w - p->left);
    p->grid = forecast_grid_def_for(p->span);
    for (SeriesId sid = SERIES_SECOND; sid < SERIES_BARS; ++sid) {
        SeriesLine *const line = &ds->series[sid].line;
        if (line->style != CHART_LINE_SOLID) { line->width = p->span.bar_w; }
    }
    p->pitch = forecast_span_pitch(p->span);
#endif
    p->w = ds->num_entries * PLOT_PITCH(p) + 1;
}

// The rain bars' colors, and the edge they are drawn from.
static void plot_bar_colors(ForecastPlot *p, ForecastPaint *paint) {
    int num_stops = 0;
    const ChartColorStop *stops = palette_bar_stops(&num_stops);
#if defined(PBL_PLATFORM_EMERY)
    // emery: a graph style's record carries its own rain-bar palette (graph_style.h).
    if (s_style.len) {
        const int k = palette_parse_stops(s_style.rec + GS_PALETTE,
                                          graph_style_palette_bytes(s_style.rec, s_style.len),
                                          paint->style_bar_stops);
        if (k > 0) {
            stops = paint->style_bar_stops;
            num_stops = k;
        }
    }
#endif
    // "Bars from: Top" rides the bar palette (palette.h palette_from_top).
    p->bars_top = palette_from_top(stops);
    p->num_bar_stops = num_stops;
    // The stops are the canonical rain tiers in permille (0..1000) — the radar
    // consumes them as-is at hi=1000. The forecast bars render in
    // 0..FORECAST_TREND_FULL_SCALE space (uint8 wire), the same scale the bar
    // VALUES were quantized to, so map each threshold into that space too;
    // otherwise every tier above the first lands off the top of the plot and
    // heavy-rain colors (green/yellow/orange) never show. Scratch copy keeps the
    // shared palette store (and the radar's view of it) unmodified. Bars from Top keep
    // a negative stop 0 here too; the renderer clamps it.
    for (int i = 0; i < num_stops; ++i) {
        paint->scaled_bar_stops[i].from = (int16_t)(
            (int32_t)stops[i].from * FORECAST_TREND_FULL_SCALE / 1000);
        paint->scaled_bar_stops[i].color = stops[i].color;
    }
}

// The plot's rows between the stripe bands, and what draws in them.
static void plot_rows(ForecastPlot *p, ForecastPaint *paint) {
    ForecastDataset *const ds = &paint->ds;
#if defined(WW_LINE_STYLE)
    // One scan of each series' drawn window (temp_axis_pad.h): only a series with a value
    // above 0 in the hours on screen takes part (the phone sends 24, or emery's 14, 26 or 68; the
    // hours past the screen's right edge never count). A stripe then takes a band on its edge;
    // an amount line, its marks or fill and the rain bars anchor the edge they are drawn from.
    // A stripe with nothing above 0 is dropped here, so it takes no band and draw_stripe_band
    // never sees it: the plot grows into its rows.
#if defined(PBL_PLATFORM_EMERY)
    // emery: the hours whose bar starts on screen (forecast_span.h): an hour cut at its tick
    // column takes no part. The 24 h grid at its 8 px counts its started columns, as here off
    // emery.
    const int drawn = forecast_span_laid_out(p->span, ds->num_entries, p->screen_w - p->left);
#else
    const int drawn = temp_axis_drawn_entries(ds->num_entries, p->screen_w - p->left,
                                              PLOT_PITCH(p));
#endif
    TempAxisEdges edges = { 0, 0, 0 };
    for (SeriesId sid = SERIES_SECOND; sid < SERIES_BARS; ++sid) {
        Series *s = &ds->series[sid];
        if (s->present) {
            s->present = temp_axis_edges_add(&edges, s->line.values, drawn,
                                             SERIES_IS_STRIPE(s), s->line.floating,
                                             s->line.from_top);
        }
    }
    if (ds->series[SERIES_BARS].present) {
        temp_axis_edges_add(&edges, ds->series[SERIES_BARS].bars.values, drawn, false, false,
                            p->bars_top);
    }
    p->anchors = edges.anchors;
    const int stripe_h = FORECAST_STRIPE_H(p->axis_y);
    p->stripe_h = stripe_h;
    // Bottom stripes live BELOW the plot's zero line, in a band of their own
    // between it and the hour axis, so bars, fills and lines can never paint
    // over them. The first hangs flush under the zero line, further ones stack
    // below it with a 1 px gap between stripes, and the old axis row stays free
    // for the ticks. The plot's baseline lifts by the band.
    const int stripe_band = forecast_stripe_band(edges.bottom_stripes, stripe_h,
                                                 FORECAST_BOTTOM_BAND_GAP);
    p->zero_y = p->axis_y - stripe_band;
    // Top stripes get a band of their own ABOVE the plot, as bottom stripes get one
    // below it: stacked from the top edge with a 1 px gap between them, and a 2 px gap
    // under the last so even a full rain bar never touches them. The plot starts below
    // the band, so no fill, bar or line maps into it, and every line maps its values
    // as if the graph began there: a UV 11 or a full rain bar ends just under the
    // stripes, the temperature axis's highest value (the air's or a feels-like peak's)
    // its margin below them (fit_temp_axis). Only the night shading runs on up through
    // the band (draw_nights' extend_top), and the stripe cells, drawn after
    // the plot and opaque, cover it wherever they draw.
    const int top_band = forecast_stripe_band(edges.top_stripes, stripe_h, FORECAST_TOP_BAND_GAP);
    p->top = top_band;
#else
    // aplite: no stripes, the plot is the whole graph.
    p->top = 0;
    p->zero_y = p->axis_y;
#endif
    // A stripe main metric is not a line: no stroke, and no fill under it.
    const Series *const second = &ds->series[SERIES_SECOND];
    p->line_on = second->present && !SERIES_IS_STRIPE(second);
    p->fill_on = p->line_on && second->line.fill_on;
}

// The hour axis's ticks and labels, one slot each.
static void plot_hour_axis(const ForecastPlot *p, ForecastPaint *paint) {
    const ForecastDataset *const ds = &paint->ds;
#if defined(PBL_PLATFORM_EMERY)
    // emery: the span's slots at the span's cadence (forecast_span.h forecast_span_mark): the
    // 12 h and 24 h grids from slot 0, the long one on the clock's 3-hour marks. No label the
    // screen's edges would slice, and none on the current hour while the left axis is gone
    // (owner, 2026-10-09: "skip the first hour mark and draw one after the current one"); a
    // dropped label keeps its tick.
    // A days graph's ticks mark its midnights and every 6 hours (forecast_days.h THE AXIS).
    if (ds->days) {
        forecast_grid_fill_axis_days(paint->axis_slots, ds->num_entries, ds->forecast_start);
    } else {
        forecast_grid_fill_axis_span(paint->axis_slots, p->span, ds->forecast_start,
                                     SLOT_X_STEP_S, p->left, p->screen_left, p->screen_w - 1,
                                     config_large_graph_font(), !p->axis_on);
    }
#else
    forecast_grid_fill_axis_slots(paint->axis_slots, MAX_BOTTOM_VIEW_ENTRIES, p->left,
                                  PLOT_PITCH(p), p->screen_w,
                                  localtime(&ds->forecast_start));
#endif
}

// The night hours' bands (forecast_night.h). They span slot 0..(num_entries-1) so the linear
// time->x map lands on the same hour columns (anchor_x + i*pitch) the ticks/lines use (emery:
// on to num_entries, the same map one column further: forecast_span.h FORECAST_NIGHT_PAST_LAST).
static void plot_nights(ForecastPlot *p, ForecastPaint *paint) {
    const ForecastDataset *const ds = &paint->ds;
    p->num_nights = 0;
    if (!p->night_on) { return; }
    const time_t forecast_start = ds->forecast_start;
    const time_t forecast_end = forecast_start
                              + (ds->num_entries - 1 + FORECAST_NIGHT_PAST_LAST)
                                    * FORECAST_STEP_S(ds);   // emery: an hour, or 3
#if defined(PBL_PLATFORM_EMERY)
    // emery: each night of a days graph repeats today's sunset and sunrise, up to 5 days on.
    // Through the one mapping (graph_x_for_time), to slot num_entries' tick, and no further
    // than the screen's right edge, past which every column is clipped.
    const NightSegments nights = compute_night_segments(forecast_start, forecast_end,
                                                        ds->days ? FORECAST_DAYS_NIGHT_LAST_DAY
                                                                 : FORECAST_NIGHT_LAST_DAY);
    p->num_nights = build_night_bands(paint->night_bands, FORECAST_NIGHTS_MAX, &nights,
                                      p->left, p->screen_w, SLOT_X_PITCH_Q(PLOT_PITCH(p)),
                                      ds->step_s, forecast_start, forecast_end);
#else
    const NightSegments nights = compute_night_segments(forecast_start, forecast_end);
    p->num_nights = build_night_bands(paint->night_bands, FORECAST_NIGHTS_MAX, &nights,
                                      GRect(p->left, 0,
                                            (ds->num_entries - 1) * PLOT_PITCH(p),
                                            p->zero_y),
                                      forecast_start, forecast_end);
#endif
}

// The temperature's scale for this redraw: the curve's margins are its inset on both edges,
// under a top stripe band too, and on each anchored edge at least the share (an eighth, or from
// 64 rows the square over TEMP_AXIS_PAD_SQ_DIV) of the plot's content rows, those between the
// two stripe bands. The temperature axis then maps onto those rows 1:1 (fit_temp_axis, LINE_HI).
// aplite has no such axis: its layers map bytes.
static void plot_temp_axis(ForecastPlot *p, ForecastPaint *paint) {
#if defined(WW_LINE_STYLE)
    ForecastDataset *const ds = &paint->ds;
#if defined(PBL_PLATFORM_EMERY)
    // emery: the 12 h and long grids, and the 24 h grid past 24 slots (26 hours on the
    // screen-wide plot), fit the scale and name the labels over the hours on screen, every
    // hour whose tick is (forecast_span_drawn); the 24-slot grid at its 8 px keeps every hour
    // sent, as it always has, its last one or two past the edge On axis. At 9 px (no label
    // strip and fewer than 26 hours, forecast_span.h) its last hour lies wholly past the edge,
    // so it fits over the hours on screen too: the numbers On graph never name a point off the
    // screen. The 8 px grid's labels are TEMP_MIN / TEMP_MAX as sent (pixel-identical) unless
    // its graph style draws fewer hours than were sent, the scale's ends lie on a trend the
    // style draws no line of (graph_style.h), or they name the scale and its high and low do not:
    // then it names its own too. Before fit_temp_axis: the relabel reads the bytes, which it turns
    // into rows.
    const bool scale_nums = (p->axis_opts & GRAPH_OPT_SCALE_NUMS) != 0;
    const bool day8 = p->span.slots == FORECAST_SPAN_DAY_SLOTS
                      && forecast_span_pitch(p->span) == FORECAST_SPAN_DAY_PITCH;
    ds->fit_entries = ds->num_entries;
    if (!day8) {
        ds->fit_entries = forecast_span_drawn(p->span, ds->num_entries, p->screen_w - p->left);
    }
    if (!day8 || ds->num_entries < ds->sent_entries || ds->scale_undrawn
            || (forecast_scale_baked() && !scale_nums)) {
        forecast_numbers_relabel(ds, scale_nums, forecast_temp_ends(ds),   // every paint
                                 s_buffer_hi, s_buffer_lo, sizeof(s_buffer_hi), s_label_vals);
    }
#endif
    fit_temp_axis(ds, PLOT_H(p), p->anchors);
#if defined(PBL_PLATFORM_EMERY)
    // emery: the grid lines on the curve's scale, in the plot's content rows (temp_grid.h).
    p->num_grid_lines = grid_build(ds, paint->grid_lines, p->top, p->zero_y);
#endif
#endif
}

// --- Drawing it -------------------------------------------------------------------------------
// Z-order is drawing order, bottom first: each draw_* step builds its layers in the paint
// scratch's one ChartLayer and draws each at once. forecast_update_proc calls them in this order.

// Start the plot's chart.
static void charts_begin(ForecastCharts *c, const ForecastPlot *p, const ForecastDataset *ds,
                         GContext *ctx) {
    chart_begin(&c->plot, ctx, PLOT_GRID(p), GRect(p->left, p->top, p->w, PLOT_H(p) + 1));
#if defined(PBL_PLATFORM_EMERY)
    // emery: a days graph's steps before now draw only the temperature, in its past colors:
    // the fill, the bars and the metric lines draw in the same columns from the step that
    // holds now on (FROM_NOW, CHART_NOW). An hourly graph has none: all draw in the plot's chart.
    s_paint_past = (ds->days && ds->series[SERIES_FIRST].present)
                   ? forecast_days_past(watch_services_now(), ds->forecast_start,
                                        ds->num_entries) : 0;
    if (s_paint_past) {
        const int dx = s_paint_past * PLOT_PITCH(p);
        chart_begin(&c->now, ctx, PLOT_GRID(p),
                    GRect(p->left + dx, p->top, p->w - dx, PLOT_H(p) + 1));
    }
#endif
}

// The Main metric's area fill. It leaves its contour in area_pts, which draw_nights reads.
static void draw_fill(const ForecastPlot *p, ForecastPaint *paint, ForecastCharts *c) {
    if (!p->fill_on) { return; }
    const Series *const second = &paint->ds.series[SERIES_SECOND];
    ChartLayer *const l = &paint->layer;
    *l = (ChartLayer){ CHART_LAYER_AREA, .from_top = SERIES_FROM_TOP(second), .area = {
        .values = FROM_NOW(second->line.values), .points = paint->area_pts,
        .count = FROM_NOW_N(paint->ds.num_entries), .lo = 0,
        .hi = LINE_HI(p, second->line.inset_y),
        .fill_color = second->line.fill_color } };
    chart_layer(CHART_NOW(c), l);
}

// The night shading over the fill, then the day lines over it, behind the bars and lines.
static void draw_nights(const ForecastPlot *p, ForecastPaint *paint, ForecastCharts *c) {
    if (!p->night_on) { return; }
    ChartLayer *const l = &paint->layer;
    // One division per redraw, not per hatch layer: both night layers share the stride.
    const int night_hatch_spacing = NIGHT_HATCH_SPACING(p->axis_y);
    // night_over is the full-height night hatch, independent of line/bars: over the fill, then
    // re-shaded where the fill is (night_under, below).
    *l = (ChartLayer){ CHART_LAYER_HATCH, .hatch = {
        .bands = paint->night_bands, .num_bands = p->num_nights,
        .hatch_color    = theme_pick(NIGHT_C(NIGHT_INK_HATCH), theme_fg()),
        .spacing        = night_hatch_spacing,
#if defined(WW_LINE_STYLE)
        // Up through the top stripe band too (0 without one): the shading reaches
        // the top of the graph, and every stripe cell that draws something is
        // opaque (chart_stripe_fill_cell) and drawn after the plot, so it covers
        // the shading in exactly that cell. An empty cell (level 0) leaves it.
        .extend_top     = p->top,
#endif
        .contour        = NULL } };
    chart_layer(&c->plot, l);
    // night_under re-shades the filled area over that hatch, so it needs the AREA layer's
    // exported contour and only runs when the fill is present. A colour theme lays the night
    // underlay over the night hours, which covers the hatch there, and the area's hatch over it
    // in the colour the phone decided (docs/adr/0003-graph-colour-model.md §7: the underlay's
    // own where the area has none, whose dots draw nothing); the hatch runs on above the fill.
    // Both polarities re-shade (line-style.js carries a light arm of NIGHT_AREA_COLORS tuned on
    // hardware). A black-and-white theme has no underlay and keeps night_over's hatch in the
    // fill, its night texture there, so B&W hardware compiles this out (theme_is_bw() is true
    // there).
    if (p->fill_on && !theme_is_bw()) {
        ChartRender *const r = CHART_NOW(c);
#if defined(PBL_PLATFORM_EMERY)
        // emery: only where the fill is: the bands from the step that holds now on (a contour
        // hatch holds the contour's first row to its left). In place: no step reads them after.
        for (int i = 0; i < p->num_nights; ++i) {
            ChartBand *const band = &paint->night_bands[i];
            if (band->x0 < r->geo.anchor_x) { band->x0 = r->geo.anchor_x; }
        }
#endif
        *l = (ChartLayer){ CHART_LAYER_HATCH,
            .from_top = SERIES_FROM_TOP(&paint->ds.series[SERIES_SECOND]), .hatch = {
            .bands = paint->night_bands, .num_bands = p->num_nights,
            .underlay_color = NIGHT_C(NIGHT_INK_AREA_BASE),
            .hatch_color    = NIGHT_C(NIGHT_INK_AREA_HATCH),
            .spacing        = night_hatch_spacing,
            .contour        = paint->area_pts,
            .contour_count  = FROM_NOW_N(paint->ds.num_entries) + FORECAST_NIGHT_PAST_LAST
            CHART_CONTOUR_TAIL(FORECAST_NIGHT_PAST_LAST) } };
        chart_layer(r, l);
    }
    day_lines_draw(&c->plot, &paint->ds);
}

// The grid lines (emery), over the fill and the night shading, under the rain bars, the metric
// lines and the curve (the owner, 7 Dec: "I want rain bars drawn over the grid lines, not behind
// it").
static void draw_grid_lines(const ForecastPlot *p, const ForecastPaint *paint, GContext *ctx) {
#if defined(PBL_PLATFORM_EMERY)
    // emery: none without a graph style that turns them on.
    if (p->num_grid_lines) {
        grid_lines_draw(ctx, paint->grid_lines, p->num_grid_lines, p->left, plot_right(p));
    }
#endif
}

// The rain bars and the metric lines around them.
static void draw_bars_and_lines(const ForecastPlot *p, ForecastPaint *paint, ForecastCharts *c) {
    const ForecastDataset *const ds = &paint->ds;
    ChartRender *const r = CHART_NOW(c);
    const Series *const second = &ds->series[SERIES_SECOND];
    // The Main metric's line without a fill draws behind the rain bars, so the bars read over
    // it and it shows between them (the owner, 2026-12-12: "the precipitation metric, if its
    // not the area fill, always behind the rain bars"). Its marks (dots, x) stay over the bars,
    // as every metric's marks do: they sit in the bars' own columns and would vanish behind
    // them. aplite's Main metric is always a line (series.h series_style_pick).
    const bool line_behind = p->line_on && !p->fill_on
        && series_style_pick(second->line, CHART_LINE_SOLID) == CHART_LINE_SOLID;
    if (line_behind) {
        draw_metric_line(p, r, second, CHART_LINE_SOLID);
    }
    if (ds->series[SERIES_BARS].present) {
        ChartLayer *const l = &paint->layer;
        *l = (ChartLayer){ CHART_LAYER_BARS, .from_top = p->bars_top, .bars = {
            .values = FROM_NOW(ds->series[SERIES_BARS].bars.values),
            .count = FROM_NOW_N(ds->num_entries),
            .lo = 0, .hi = FORECAST_TREND_FULL_SCALE,
            .stops = paint->scaled_bar_stops, .num_stops = p->num_bar_stops } };
        chart_layer(r, l);
    }
    // Over the bars: the Main metric's line over its fill, or its marks, then the mark lines
    // (third metric on), bar-aligned marks whose styles are user-selectable off the
    // LINE_STYLES blob on capable platforms. The loop over [SERIES_THIRD, SERIES_BARS) is the
    // platform-correct set straight from the enum — {THIRD} on aplite, {THIRD, FOURTH, FIFTH}
    // elsewhere. The marks ride above the Main metric, so neither its opaque fill nor its line
    // can hide them. Per-metric color on color watches; white on B&W, where the mark shape
    // (not color) distinguishes them from the main-metric line. Over a fill (fill_on implies
    // line_on), the line computes its vertices by the AREA layer's own mapping, so it rides
    // the fill's contour; only its zero vertex differs, held on the plot's first row when it
    // hangs (chart_flip_vertex_y) where the fill's zero stretch stays on the zero row.
    if (p->line_on && !line_behind) {
        draw_metric_line(p, r, second, CHART_LINE_SOLID);
    }
    for (SeriesId sid = SERIES_THIRD; sid < SERIES_BARS; ++sid) {
        const Series *const s = &ds->series[sid];
        if (s->present && !SERIES_IS_STRIPE(s)) {
            draw_metric_line(p, r, s, CHART_LINE_DOTS);
        }
    }
}

// The temperature curve, over everything else in the plot.
static void draw_temperature(const ForecastPlot *p, ForecastPaint *paint, ForecastCharts *c) {
    const ForecastDataset *const ds = &paint->ds;
    const Series *const first = &ds->series[SERIES_FIRST];
    ChartLayer *const l = &paint->layer;
#if defined(PBL_PLATFORM_EMERY)
    // emery: a days graph's steps before now: the curve up to the step that holds now, in the
    // past colors and a size thinner (the approved days graph, ADR 0014), under the rest.
    if (s_paint_past) {
        ChartLineSteps past = ds->temp_steps;
        for (int i = 0; i < 2; ++i) { past.under[i] = temp_past(past.under[i]); }
        *l = (ChartLayer){ CHART_LAYER_LINE, .line = {
            .values = first->line.values, .points = paint->area_pts, .count = s_paint_past + 1,
            .lo = 0, .hi = TEMP_HI(p),
            .color = temp_past(first->line.color), .width = first->line.width - 1,
            // the step after now too, so its last vertex takes the present curve's corner
            .ends = s_paint_past + 1 < ds->num_entries ? CHART_CURVE_AFTER : 0
            TEMP_STEPS(past) } };
        chart_layer(&c->plot, l);
    }
    // emery: a days graph's empty frame (no series yet) draws no curve.
    if (!first->present) { return; }
#endif
    *l = (ChartLayer){ CHART_LAYER_LINE, .line = {
        .values = FROM_NOW(first->line.values), .points = paint->area_pts,
        .count = FROM_NOW_N(ds->num_entries), .lo = 0, .hi = TEMP_HI(p),
        .inset_top = LINE_INSET(first->line.inset_y),
        .inset_bottom = LINE_INSET(first->line.inset_y),
        .color = first->line.color, .width = first->line.width TEMP_ENDS
        TEMP_STEPS(ds->temp_steps) } };
    chart_layer(CHART_NOW(c), l);
}

// The axis lines of chart `r`, the plot's or a stripe band's, over its data so they overwrite
// the curve's and the fill's pixels at the border columns: the left axis's, and with `zero_line`
// the plot's zero line.
//
// The one layer on this step's stack, not in the paint scratch: with every chart_layer call in
// the program handed a scratch address, GCC compiles the chart engine for those addresses, 110
// to 150 B larger on every watch but aplite (measured 2026-12-25).
static void draw_axis_lines(const ForecastPlot *p, ChartRender *r, bool zero_line) {
    const GColor axis_color = p->night_on ? FORECAST_AXIS_COLOR_NIGHT : BOTTOM_VIEW_AXIS_COLOR;
    const ChartLayer l = { CHART_LAYER_FRAME, .frame = {
        .left = PLOT_AXIS_ON(p), .bottom = zero_line, .color = axis_color } };
    chart_layer(r, &l);
}

// The hour axis, the last layer of the chart whose bottom row is the axis row: the plot's, or
// with a bottom stripe band that band's.
static void draw_hour_axis(ForecastPaint *paint, ChartRender *r) {
    ChartLayer *const l = &paint->layer;
    *l = (ChartLayer){ CHART_LAYER_AXIS, .axis = {
        .side = GRAPH_SIDE_BOTTOM, .style = bottom_view_tick_style(),
        .slots = paint->axis_slots } };
    chart_layer(r, l);
}

// One stripe band, a chart of its own over the plot's columns (in the plot's record, which
// nothing draws in any more), drawn after the plot: the top band over it first, then the bottom
// one under its zero line, so a top stripe's cells land over the night shading draw_nights
// carried up into their band. A band's stripes stack in line order from its top edge, a 1 px gap
// apart; the left axis line carries on through both, so the graph's axis has no break at the
// plot's top or between the zero line and the hour ticks. The bottom band's last row is the
// original axis row, so the hour ticks and labels land exactly where they always do.
static void draw_stripe_band(const ForecastPlot *p, ForecastPaint *paint, ChartRender *r,
                             bool top) {
#if defined(WW_LINE_STYLE)
    const int band_h = top ? p->top : p->axis_y - p->zero_y;
    if (band_h <= 0) { return; }
    chart_begin(r, r->ctx, PLOT_GRID(p), GRect(p->left, top ? 0 : p->zero_y + 1, p->w, band_h));
    ChartLayer *const l = &paint->layer;
    int y = 0;
    for (const Series *s = &paint->ds.series[SERIES_SECOND]; s < &paint->ds.series[SERIES_BARS];
         ++s) {
        if (!s->present || !SERIES_IS_STRIPE(s) || s->line.from_top != top) { continue; }
        *l = (ChartLayer){ CHART_LAYER_STRIPE, .stripe = {
            .values = s->line.values, .count = paint->ds.num_entries,
            .lo = 0, .hi = FORECAST_TREND_FULL_SCALE,
            .color = s->line.color, .y_offset = y, .height = p->stripe_h } };
        chart_layer(r, l);
        y += p->stripe_h + FORECAST_STRIPE_GAP;
    }
    draw_axis_lines(p, r, false);
    if (!top) { draw_hour_axis(paint, r); }
#endif
}

// The texts around and over the plot: chart-adjacent chrome, not chart layers.
static void draw_labels(const ForecastPlot *p, ForecastPaint *paint, GContext *ctx) {
    const ForecastDataset *const ds = &paint->ds;
    const Series *const first = &ds->series[SERIES_FIRST];
#if defined(PBL_PLATFORM_EMERY)
    // emery: a days graph's weekdays under its ticks (none beside a joined Daily summary's weekdays,
    // or one whose screen has its Weekdays off).
    if (ds->days && s_weekdays) { days_labels_draw(p, ds, ctx); }
    // emery: beside the graph, on it or off, naming the curve or the scale (left axis); none
    // over a days graph's empty frame.
    const int n_hilo = first->present ? draw_axis_numbers(p, paint, ctx) : 0;
    // emery: the grid lines' numbers with the high and low, giving way to them.
    if (p->num_grid_lines) { grid_numbers_draw(p, paint, ctx, n_hilo); }
#else
    draw_left_axis(ctx, p->axis_y, p->zero_y, first->line.values, ds->num_entries);
#endif
}

// One redraw: load what the graph draws, lay it out, draw it. The steps share the paint scratch
// (paint_scratch.h), not stack: the dataset off the stack keeps nested chart_layer/SDK graphics
// calls enough headroom, and aplite's small app stack overflows otherwise (PC=0/LR=0). All of it
// is recomputed each redraw. Series values are already contiguous int16 permille from PKJS, so
// the chart layers read them directly; only the contour points + axis slots need scratch.
static void forecast_update_proc(Layer *layer, GContext *ctx)
{
    MEMORY_LOG_HEAP("forecast_update:enter");
    ForecastPaint *const paint = &g_paint_scratch.forecast;
    load_dataset(&paint->ds);
    MemoryHeapProbe redraw_probe = MEMORY_HEAP_PROBE_START("forecast_update");
    if (paint->ds.num_entries < 2)
    {
        graphics_context_set_fill_color(ctx, theme_bg());
        graphics_fill_rect(ctx, layer_get_bounds(layer), 0, GCornerNone);
        MEMORY_LOG_HEAP("forecast_update:exit");
        return;
    }

    ForecastPlot p;
    plot_place(&p, layer);
    plot_columns(&p, paint);
    plot_bar_colors(&p, paint);
    plot_rows(&p, paint);
    plot_hour_axis(&p, paint);
    plot_nights(&p, paint);
    plot_temp_axis(&p, paint);

    ForecastCharts c;
    charts_begin(&c, &p, &paint->ds, ctx);
    draw_fill(&p, paint, &c);
    draw_nights(&p, paint, &c);
    draw_grid_lines(&p, paint, ctx);
    draw_bars_and_lines(&p, paint, &c);
    draw_temperature(&p, paint, &c);
    draw_axis_lines(&p, &c.plot, true);
    if (p.zero_y == p.axis_y) { draw_hour_axis(paint, &c.plot); }   // else the bottom band's
    draw_stripe_band(&p, paint, &c.plot, true);
    draw_stripe_band(&p, paint, &c.plot, false);
    draw_labels(&p, paint, ctx);

    MEMORY_HEAP_PROBE_LOG_MIN(&redraw_probe);
    MEMORY_LOG_HEAP("forecast_update:exit");
}

static void text_labels_refresh()
{
    // Lo/hi are read from the dedicated persisted keys (set by PKJS alongside the trend; emery:
    // a days graph's from its series).
    const int temp_lo = forecast_temp_min();
    const int temp_hi = forecast_temp_max();
    snprintf(s_buffer_hi, sizeof(s_buffer_hi), "%d", config_localize_temp(temp_hi));
    snprintf(s_buffer_lo, sizeof(s_buffer_lo), "%d", config_localize_temp(temp_lo));
#if defined(PBL_PLATFORM_EMERY)
    // emery: the grid lines' range, as the labels print it.
    s_label_vals[0] = config_localize_temp(temp_lo);
    s_label_vals[1] = config_localize_temp(temp_hi);
#endif
#if defined(WW_LINE_STYLE)
    s_numbers_bold = persist_get_forecast_numbers_bold();
#endif
#if defined(PBL_PLATFORM_EMERY)
    // emery: the high and low in Gothic 24 while the grid lines' numbers show, in their font,
    // but on a 5-day graph, whose numbers print in Gothic 18 (temp_grid.h THE SIZES).
    s_hilo_large = temp_grid_hilo_large(grid_numbers_on(), config_large_graph_font(),
                                        style_days());
#endif
    // The left axis's numbers On graph or Off (emery's options; 0 elsewhere) claim no strip:
    // the forecast then draws from the screen's left edge (forecast_update_proc).
    if (forecast_axis_opts() & GRAPH_OPT_NUMS_MASK) {
        bottom_view_report_label_w(BOTTOM_VIEW_SRC_FORECAST, 0);
        return;
    }

    int content_w = numbers_size(s_buffer_hi).w;
    const int w_lo = numbers_size(s_buffer_lo).w;
    if (w_lo > content_w)
    {
        content_w = w_lo;
    }
    content_w += TEMP_LABEL_PAD;

    // Report the measured content width (pre-floor); bottom_view applies the MIN_W floor.
    // The strip is the forecast's own: a health graph's wider step marks never widen it.
    bottom_view_report_label_w(BOTTOM_VIEW_SRC_FORECAST, content_w);
}

#if defined(PBL_PLATFORM_EMERY)
// emery: the clip takes the frame's rows from the window's left edge to the frame's right end
// (the screen's right edge: a graph runs to it, layout.c); the layer sits in it where the
// window frame puts it.
void forecast_layer_set_frame(GRect frame)
{
    layer_set_frame(s_forecast_clip,
                    GRect(0, frame.origin.y, frame.origin.x + frame.size.w, frame.size.h));
    frame.origin.y = 0;
    layer_set_frame(s_forecast_layer, frame);
}
#endif

void forecast_layer_create(Layer *parent_layer, GRect frame)
{
#if defined(PBL_PLATFORM_EMERY)
    // emery: the layer sits LAYOUT_PAD_X in from the screen's left edge, and with the left
    // axis's numbers On graph or Off the plot starts at that edge, left of the layer's frame
    // (forecast_update_proc's screen_left). So the layer draws unclipped inside a clip of its
    // own rows widened to the window's left edge: the plot reaches columns 0 and 1, and every
    // row outside the frame stays clipped as before, the row above it too (a bold stroke's
    // spill row and a hanging fill's zero row, chart_flip.h, with no top stripe band).
    s_forecast_clip = layer_create(GRectZero);
    s_forecast_layer = layer_create(GRectZero);
    layer_set_clips(s_forecast_layer, false);
    forecast_layer_set_frame(frame);   // the bounds follow each frame (layer_set_frame)
#else
    s_forecast_layer = layer_create(frame);
#endif
    layer_set_update_proc(s_forecast_layer, forecast_update_proc);
#if defined(PBL_PLATFORM_EMERY)
    // emery: the first style until main_window renders a view (forecast_layer_set_style).
    graph_style_view_load(&s_style, 0);
#endif
    text_labels_refresh();
#if defined(PBL_PLATFORM_EMERY)
    layer_add_child(s_forecast_clip, s_forecast_layer);
    layer_add_child(parent_layer, s_forecast_clip);
#else
    layer_add_child(parent_layer, s_forecast_layer);
#endif
    MEMORY_LOG_HEAP("after_forecast_layer_create");
}

#if defined(PBL_PLATFORM_EMERY)
// emery: every render of a view reads its graph style's record again, the style already on screen
// too (graph_style_view_load says why). What changed re-measures the label strip it claims (its
// left axis's options) and repaints.
void forecast_layer_set_style(uint8_t k)
{
    if (!graph_style_view_load(&s_style, k)) { return; }
    text_labels_refresh();
    layer_mark_dirty(s_forecast_layer);
}

// emery: the days the graph on screen draws (style_days): 0 for an hourly graph.
int forecast_layer_days(void)
{
    return style_days();
}

// emery: Daily summary joined to a days graph of as many days, over or under it, names its days
// while it shows its weekdays, and with its screen's Weekdays off no one names them: the graph
// drops its own and keeps its ticks (docs/adr/0015, daily_summary_ticks_only). main_window sets it
// on every render.
void forecast_layer_set_weekdays(bool on)
{
    if (on == s_weekdays) { return; }
    s_weekdays = on;
    layer_mark_dirty(s_forecast_layer);
}

// emery: the line at midnight's colour (day_lines_draw): the night colours of the style on
// screen, or the ones the phone sent, read fresh.
GColor forecast_layer_day_line_color(void)
{
    uint8_t ink[NIGHT_COLOR_BYTES];
    if (s_style.len) {
        memcpy(ink, s_style.rec + GS_LINE_STYLE + GS_LS_NIGHT, NIGHT_COLOR_BYTES);
    } else {
        persist_get_night_colors(ink);
    }
    return theme_pick((GColor){ .argb = ink[NIGHT_INK_DAY_LINE] },
                      theme_is_light() ? GColorDarkGray : GColorLightGray);
}
#endif

void forecast_layer_refresh()
{
#if defined(PBL_PLATFORM_EMERY)
    // emery: the style on screen's record, re-read with everything else (a Clay message may
    // have replaced or deleted it).
    graph_style_view_load(&s_style, s_style.k);
#endif
    text_labels_refresh();
    layer_mark_dirty(s_forecast_layer);
#ifdef WW_ENABLE_MEMORY_LOGGING
    APP_LOG(APP_LOG_LEVEL_DEBUG, "MEM|forecast_refresh|entries=%d|free=%lu|used=%lu",
            persist_get_num_entries(),
            (unsigned long)heap_bytes_free(),
            (unsigned long)heap_bytes_used());
#endif
}

void forecast_layer_destroy()
{
    MEMORY_LOG_HEAP("forecast_layer_destroy:before");
    layer_destroy(s_forecast_layer);
#if defined(PBL_PLATFORM_EMERY)
    layer_destroy(s_forecast_clip);   // emery: the clip, emptied above
#endif
    MEMORY_LOG_HEAP("forecast_layer_destroy:after");
}

Layer *forecast_layer_get_root(void) {
    return s_forecast_layer;
}
