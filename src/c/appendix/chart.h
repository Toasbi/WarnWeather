#pragma once
#include <pebble.h>
#include "c/appendix/slot_geometry.h"
#if defined(PBL_PLATFORM_EMERY)
// emery: the one slot/time -> x mapping (slot_x.h).
#include "c/appendix/slot_x.h"
#endif

// Chart engine — shared types and its two calls, chart_begin() and chart_layer().

// The layer records below hold px sizes, slot counts and value ranges in the narrowest
// type that fits them, pointers first: a ChartLayer is 28 B, and each graph keeps one in
// the paint scratch (paint_scratch.h), which is RAM on every watch.

// --- Frame ----------------------------------------------------------

// The graph's axis lines along its left and bottom edges, in one colour.
typedef struct {
    uint8_t left;     // px; 0 = no left line
    uint8_t bottom;   // px; 0 = no bottom line
    GColor  color;
} ChartFrameLayer;

// --- Ticks ----------------------------------------------------------

typedef struct {
    uint8_t length;      // px perpendicular to the side; 0 = side disabled
    GColor  color;
    uint8_t big_length;  // length for "big" ticks
    GColor  big_color;
} TickSide;

typedef enum {
    GRAPH_SIDE_LEFT,
    GRAPH_SIDE_RIGHT,
    GRAPH_SIDE_TOP,
    GRAPH_SIDE_BOTTOM,
} GraphSide;

typedef struct {
    int          anchor_x;  // outer.origin.x — THE column anchor
    GRect        content;   // rect inside the frame's borders
    SlotGeometry slots;     // num_slots, pitch, bar_dx, bar_w
} ChartGeometry;

// =====================================================================
// A chart is a ChartDef (grid) over a rect, and the ChartLayers drawn into it:
// chart_begin() sets up the grid, then each chart_layer() call draws one layer, so
// z-order IS call order, bottom first. A ChartLayer is NOT a Pebble Layer: no heap,
// no framebuffer, 28 B of the caller's memory describing one draw pass, which the
// caller may fill again for the next layer as soon as chart_layer() returns.

typedef struct {
    int num_slots;
    int tick_w;        // horizontal px of a tick column (feeds pitch)
    int bar_pad;       // px each side of a bar inside its slot
    int bar_w;         // bar width px
    // Content insets: rows/cols of `outer` reserved for chart chrome
    // (the FRAME layer paints borders there). Plot height/baseline are
    // derived from the content rect, so these are grid geometry, not
    // frame styling.
    int inset_left, inset_right, inset_top, inset_bottom;
} ChartDef;

// Pitch math lives here exactly once; callers size their outer rect from
// it (e.g. forecast: outer.w = num_slots * pitch + 1).
static inline int chart_def_pitch(const ChartDef *d) {
    return d->tick_w + 2 * d->bar_pad + d->bar_w;
}

#if defined(PBL_PLATFORM_EMERY)
// emery: the def's pitch in 1/256 px, the unit slot_x.h maps in: chart_def_pitch() px.
static inline int chart_def_pitch_q(const ChartDef *d) {
    return SLOT_X_PITCH_Q(chart_def_pitch(d));
}
// emery: slot i's tick column, px right of the def's anchor (slot_x.h, the one mapping).
static inline int chart_def_slot_x(const ChartDef *d, int i) {
    return slot_x(chart_def_pitch_q(d), i);
}
#endif

// Every renderer takes a slot's x from these two: slot i's tick column, and its bar bar_dx
// (tick + pad) right of it. Every pitch is whole px (emery: forecast_span.h), so every column,
// every bar (bar_w) and every gap (pad + tick + pad) is one width, and on emery these land
// exactly where slot_x.h puts the axis, the night shading and the numbers On graph.
static inline int chart_slot_tick_x(const ChartGeometry *g, int i) {
    return g->anchor_x + i * g->slots.pitch;
}
static inline int chart_slot_bar_x(const ChartGeometry *g, int i) {
    return g->anchor_x + i * g->slots.pitch + g->slots.bar_dx;
}

// The vertical rule every value-mapped renderer shares (Bottom | Top, chart_flip.h).
#include "c/appendix/chart_flip.h"

typedef struct {
    GContext       *ctx;
    const ChartDef *def;
    GRect           outer;
    ChartGeometry   geo;
#if defined(WW_LINE_STYLE)
    int16_t         zero;   // the current layer's zero row and direction (chart_flip.h),
    int8_t          dir;    // set by chart_layer from ChartLayer.from_top
#endif
} ChartRender;

// The zero row and direction of a layer that hangs from the top of `r`'s content
// (`from_top`) or stands on its bottom: what chart_layer() gives each layer, and what a
// caller's own drawing between layers hangs by (the radar's nearby-area bars, the
// forecast's day lines). CHART_ZERO/CHART_DIR are the layer being drawn's, for every
// renderer. aplite has no Top (WW_LINE_STYLE): the bottom edge and -1, constant-folded,
// which is today's "baseline minus height" there.
#if defined(WW_LINE_STYLE)
#define CHART_FLIP_ZERO(r, from_top) ((int16_t)chart_flip_zero((from_top), \
    (r)->geo.content.origin.y, (r)->geo.content.origin.y + (r)->geo.content.size.h))
#define CHART_FLIP_DIR(from_top) ((int8_t)chart_flip_dir(from_top))
#define CHART_ZERO(r) ((r)->zero)
#define CHART_DIR(r)  ((r)->dir)
#define CHART_VERTEX_Y(zero, dir, h, held) chart_flip_vertex_y((zero), (dir), (h), (held))
#else
#define CHART_FLIP_ZERO(r, from_top) ((void)(from_top), \
    (r)->geo.content.origin.y + (r)->geo.content.size.h)
#define CHART_FLIP_DIR(from_top) ((void)(from_top), -1)
#define CHART_ZERO(r) ((r)->geo.content.origin.y + (r)->geo.content.size.h)
#define CHART_DIR(r)  (-1)
#define CHART_VERTEX_Y(zero, dir, h, held) ((void)(dir), (void)(held), (zero) - (h))
#endif

typedef enum { TICK_NONE, TICK_SMALL, TICK_BIG } ChartTickKind;

typedef struct {
    char          label[4];  // "" = no label
    ChartTickKind tick;
} ChartAxisSlot;

// Each slot's tick and label sit on the slot's start (chart_slot_tick_x).
typedef struct {
    const ChartAxisSlot *slots;       // exactly def->num_slots entries
    TickSide             style;       // small/big tick length+color
    GraphSide            side;        // GRAPH_SIDE_BOTTOM / GRAPH_SIDE_TOP
} ChartAxisLayer;

typedef struct { int16_t from; GColor color; } ChartColorStop; // value-space threshold
// Bars, each in a 1 px theme_bg() halo in every theme, with the bar outline inside it in
// every theme but colour-dark: a 1 px theme_fg() silhouette (chart.c).
typedef struct {
    const int16_t        *values;
    const ChartColorStop *stops;      // >=1, ascending, stops[0].from <= lo: a negative
                                      // stop-0 threshold is a palette's "Bars from: Top"
                                      // flag (chart_flip_palette_top); the renderer
                                      // clamps every stop under lo to the zero row
    int                   lo, hi;     // linear range map; lo = baseline value. An int:
                                      // the step bars' top passes 32767 (step_scale_hi)
    uint16_t              count;      // clamped to def->num_slots
    uint8_t               num_stops;
} ChartBarsLayer;

// CHART_ABSENT and the solid line's gap/run kernel live in chart_runs.h — an
// SDK-free header so the host suite can pin them (chart.h itself pulls in
// pebble.h and cannot host-compile; the hr_scale.h param-passing precedent).
#include "c/appendix/chart_runs.h"
#if defined(WW_LINE_CURVE)
// The rounded corners every SOLID line, the area under it and that area's re-shade draw at their
// vertices (Pebble 2, Pebble 2 Duo and Pebble Time 2: wscript): pure, beside the run kernel.
#include "c/appendix/chart_corner.h"
// A contour HATCH layer's closing points in its literal, after its last field, where the watch
// rounds corners (nothing on aplite and basalt).
#define CHART_CONTOUR_TAIL(n) , .contour_tail = (n)
#else
#define CHART_CONTOUR_TAIL(n)
#endif

// How a LINE layer strokes its series. SOLID is the polyline (width = stroke
// px); DOTS and X are per-slot marks aligned to the bar columns (width = mark
// box px). STRIPE is not drawn by a LINE layer at all: the caller turns such a
// series into a CHART_LAYER_STRIPE (forecast_layer.c). The X and STRIPE arms
// are compiled out of aplite (WW_LINE_STYLE, wscript) — aplite's two lines only
// ever carry SOLID/DOTS. Values are also the wire/persist encoding's kind bits
// (persist.h LINE_STYLE_KIND_MASK), so never renumber.
typedef enum { CHART_LINE_SOLID = 0, CHART_LINE_DOTS = 1, CHART_LINE_X = 2,
               CHART_LINE_STRIPE = 3 } ChartLineStyle;

#if defined(PBL_COLOR)
// The steps of color of a standing SOLID line (the forecast's temperature: hot, normal, below
// freezing): under the row under_h[i] rows over the plot's bottom it draws in under[i], the later
// step over the earlier; on that row and over it in the color before. 0: no such step.
typedef struct {
    uint8_t under_h[2];
    GColor  under[2];
} ChartLineSteps;
#endif

typedef struct {
    const int16_t *values;            // the points are computed from these
    GPoint        *points;            // a SOLID line's vertices, count of them: the caller's
                                      // buffer (the engine keeps none; a point array is too
                                      // large for aplite's stack). Layers drawn one after
                                      // another may share one, since each computes its points
                                      // before it uses them; a contour HATCH reads the buffer
                                      // of the AREA drawn before it. The mark styles need none.
    uint8_t        count;             // a byte holds every graph's (at most FORECAST_MAX_ENTRIES)
#if defined(PBL_PLATFORM_EMERY)
    uint8_t        ends;              // emery: CHART_CURVE_BEFORE / CHART_CURVE_AFTER
                                      // (chart_corner.h), the samples past the layer's ends
                                      // that give its end vertices their corners: a line
                                      // drawn in two parts (a days graph's temperature).
#endif
    int16_t        lo, hi;
    uint8_t        inset_top;         // top margin px: value==hi lands at plot_top + inset_top
    uint8_t        inset_bottom;      // bottom margin px: value==lo lands at plot_bottom -
                                      // inset_bottom. Set larger than inset_top to lift the
                                      // baseline clear of a bottom band (e.g. the health
                                      // sleep stripe). Equal top/bottom = a symmetric inset.
                                      // Hanging (from_top), the two swap edges: inset_bottom
                                      // is the margin at the zero edge (the top), inset_top
                                      // the one at the full edge (the bottom). Only the
                                      // health HR line and aplite's temperature curve
                                      // carry insets, and they never hang.
    GColor         color;
    uint8_t        width;
    uint8_t        style;             // ChartLineStyle
    uint8_t        zero_absent;       // CHART_ZERO_* (chart_runs.h): GAP or JOIN, a value
                                      // at or below `lo` draws nothing — the SOLID path
                                      // breaks into runs there, matching the skip the mark
                                      // styles have always applied — and on a JOIN line the
                                      // stroke still comes down to such a zero next to a
                                      // reading. Set on the metric lines, whose wire
                                      // invariant reserves byte 0 for "nothing"
                                      // (forecast-series.js metricBytes); the temperature
                                      // curve and the HR line leave it DATA (0) — their
                                      // floor is real data.
#if defined(PBL_COLOR)
    ChartLineSteps steps;             // the colors under `color`, by row; {0}: one color
#endif
} ChartLineLayer;

typedef struct {
    const int16_t *values;
    GPoint        *points;            // the caller's buffer, count + 2 points (closing pts)
    uint16_t       count;
    int16_t        lo, hi;            // no insets: the contour maps lo..hi over the whole
                                      // plot, as an uninset line does (a temperature-axis
                                      // line's rows are fitted before it reaches a layer)
    GColor         fill_color;
} ChartAreaLayer;

typedef struct {
    int16_t x0, x1;            // absolute plot-x pixels (already clamped by the caller)
} ChartBand;

typedef struct {
    const ChartBand *bands;
    const GPoint    *contour;            // NULL => full-height hatch bands; else (colour
                                         // builds only) the underlay, per column from the
                                         // zero row to the contour's y, with the hatch over
                                         // it when spacing is not 0
    uint16_t         contour_count;
    uint16_t         spacing;            // hatch stride; 0: no hatch (a contour band's
                                         // underlay alone)
#if defined(WW_LINE_STYLE)
    int16_t          extend_top;         // full-height bands only: rows ABOVE the content
                                         // that the hatch covers too
                                         // (the forecast's top stripe band), so the night
                                         // shading runs to the top of the graph. aplite
                                         // compiles it out (no stripes).
#endif
    uint8_t          num_bands;
    GColor           hatch_color;
    GColor           underlay_color;     // contour bands only: their solid fill
#if defined(WW_LINE_CURVE)
    uint8_t          contour_tail;       // the contour's last points that close it (the area's
                                         // closing vertex), joined straight; the points before
                                         // them take their corners, as the fill's do
#endif
} ChartHatchLayer;

#if defined(WW_LINE_STYLE)
// A metric as a thin band of per-slot cells, `y_offset` px below the top of its
// chart's content (forecast_layer.c draws each stripe band as a chart of its own),
// each shaded by its value (chart_stripe.h): a colour ramp from the background toward
// `color`, or a B&W dither density. aplite compiles it out (WW_LINE_STYLE) — its lines
// have no selectable styles.
typedef struct {
    const int16_t *values;
    uint16_t       count;
    int16_t        lo, hi;
    int16_t        y_offset;          // px down from the top — stacks stripes sharing one
    int16_t        height;            // px
    GColor         color;             // the line colour; level 4 paints exactly this
} ChartStripeLayer;
#endif

typedef enum { CHART_LAYER_FRAME, CHART_LAYER_AXIS, CHART_LAYER_BARS,
               CHART_LAYER_LINE, CHART_LAYER_AREA, CHART_LAYER_HATCH,
               CHART_LAYER_STRIPE } ChartLayerType;

typedef struct {
    ChartLayerType type;
    uint8_t        from_top;   // nonzero: BARS, LINE, AREA and a contour HATCH hang from the
                               // content's top instead of standing on its bottom (chart_flip.h).
                               // FRAME, AXIS, STRIPE and a full-height HATCH ignore it. On
                               // every platform, in the padding after the short enum:
                               // rain_radar_layer.c still compiles on aplite, where nothing
                               // reads it.
    union {
        ChartFrameLayer  frame;
        ChartAxisLayer   axis;
        ChartBarsLayer   bars;
        ChartLineLayer   line;
        ChartAreaLayer   area;
        ChartHatchLayer  hatch;
#if defined(WW_LINE_STYLE)
        ChartStripeLayer stripe;
#endif
    };
} ChartLayer;

// Start a chart: `def`'s grid over `outer`, drawn into `ctx`, into `r` (the caller's).
void chart_begin(ChartRender *r, GContext *ctx, const ChartDef *def, GRect outer);

// Draw layer `l` into the chart `r` began, over the layers drawn before it.
void chart_layer(ChartRender *r, const ChartLayer *l);

#if defined(WW_LINE_STYLE) || defined(WW_RAIN_RADAR)
// One stripe cell at `level` (0..4, chart_stripe.h — 0 draws nothing): the
// shared look of the forecast's stripe style and the radar's sky rows.
void chart_stripe_fill_cell(GContext *ctx, GRect cell, GColor color, int level);
#endif
