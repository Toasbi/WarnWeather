// Host raster of the chart engine (appendix/chart.c, over hatch.c and the theme's own accessors
// in theme.c, which read the theme from a fake config): each case draws one layer onto a small
// canvas through the SDK calls the engine makes, and compares every pixel with the picture the
// watch draws. The canvas models those calls pixel for pixel: a rect fills its whole pixels, a
// pixel is one, and a 1 px line runs from end to end, both ends in. Any other drawing call fails
// the case, so a picture holds everything the layer drew. Built as basalt is (colour, the light
// polarity and the line styles: straight lines), as Pebble 2 and Pebble 2 Duo are (black and
// white, with the rounded corners: WW_LINE_CURVE; the curves' cases alone, the bars and the
// re-shade being the colour watches' pictures) and as emery is (colour, with the corners). A
// line's strokes the canvas records point by point instead, each with its colour (a slanted
// stroke is the SDK's to draw). How chart.c inks a curve, most of its columns by rects of its own,
// is held to the firmware's strokes pixel by pixel (test_curve_strokes).
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "c/appendix/chart.h"
#include "c/appendix/theme.h"

// The canvas: 4 slots of a 6 px pitch (tick 1, pads 1, bars 3), their ticks at x 1, 7, 13, 19
// and 25, over a plot whose content rows are 1 to 10. A layer stands on row 11 or hangs from
// row 0.
#define CANVAS_W 27
#define CANVAS_H 12
static const ChartDef DEF = { .num_slots = 4, .tick_w = 1, .bar_pad = 1, .bar_w = 3 };
#define OUTER GRect(1, 1, 25, 10)

// The colours, each with the letter a picture shows it by. UNDER is the canvas before the layer
// (the forecast's fill under its bars).
#define UNDER    0xC2
#define BLACK    0xC0
#define WHITE    0xFF
#define TIER1    0xC1
#define TIER2    0xC4
#define TIER3    0xC8
#define TIER4    0xD0
#define TIER5    0xE0
#define UNDERLAY 0xC6
#define INK      0xDB
#define MILD     0xDC
#define COLD     0xCB
static const struct { uint8_t argb; char letter; } LEGEND[] = {
    { UNDER, '.' }, { BLACK, 'k' }, { WHITE, 'w' }, { TIER1, '1' }, { TIER2, '2' },
    { TIER3, '3' }, { TIER4, '4' }, { TIER5, '5' }, { UNDERLAY, 'u' }, { INK, 'h' },
};

static uint8_t s_px[CANVAS_H][CANVAS_W];
static GColor s_fill, s_stroke;
static uint8_t s_stroke_width;
static const char *s_unmodelled;   // the first call the canvas doesn't model, if any
static int s_failures;

static void unmodelled(const char *what) {
    if (!s_unmodelled) { s_unmodelled = what; }
}

static void plot(int x, int y, GColor color) {
    if (x >= 0 && x < CANVAS_W && y >= 0 && y < CANVAS_H) { s_px[y][x] = color.argb; }
}

void graphics_context_set_fill_color(GContext *ctx, GColor color) {
    (void) ctx;
    s_fill = color;
}

void graphics_context_set_stroke_color(GContext *ctx, GColor color) {
    (void) ctx;
    s_stroke = color;
}

void graphics_context_set_stroke_width(GContext *ctx, uint8_t stroke_width) {
    (void) ctx;
    s_stroke_width = stroke_width;
}

// A line's strokes, recorded: each from the point the last one ended on, in its colour.
#define MAX_STROKES 64
static GPoint s_stroke_from[MAX_STROKES], s_stroke_to[MAX_STROKES];
static uint8_t s_stroke_ink[MAX_STROKES];
static int s_strokes;
static bool s_record;

static void record_stroke(GPoint p0, GPoint p1, GColor color) {
    if (s_strokes < MAX_STROKES) {
        s_stroke_from[s_strokes] = p0;
        s_stroke_to[s_strokes] = p1;
        s_stroke_ink[s_strokes] = color.argb;
    }
    s_strokes++;
}

// A 1 px curve's columns in one row, which chart.c fills (chart_draw_curve), as the strokes they
// stand for: the step of one row from where the last stroke ended, and one level stroke a column.
static void record_row(GPoint p, int w) {
    if (s_strokes > 0 && s_strokes <= MAX_STROKES) {
        const GPoint end = s_stroke_to[s_strokes - 1];
        if (end.x == p.x - 1 && abs(end.y - p.y) == 1) { record_stroke(end, p, s_fill); }
    }
    for (int i = 1; i < w; ++i) {
        record_stroke(GPoint(p.x + i - 1, p.y), GPoint(p.x + i, p.y), s_fill);
    }
}

#if defined(WW_LINE_CURVE)
static bool s_firmware;   // strokes are inked and a colour's fill dithered as on the watch
static void firmware_stroke(GPoint a, GPoint b);
#endif

// A black-and-white screen fills a colour in a pattern of black and white, though it strokes one
// plain: only so in a curve's pixels (the pictures show a colour by its letter there too).
static GColor dithered(int x, int y, GColor color) {
#if defined(WW_LINE_CURVE) && !defined(PBL_COLOR)
    if (s_firmware && color.argb != BLACK && color.argb != WHITE) {
        return (x + y) % 2 ? GColorWhite : GColorBlack;
    }
#endif
    (void) x; (void) y;
    return color;
}

// A radius of 1 leaves out the corner's own pixel, on a screen that doesn't antialias.
void graphics_fill_rect(GContext *ctx, GRect rect, uint16_t corner_radius,
                        GCornerMask corner_mask) {
    (void) ctx;
    if (corner_radius > 1) { unmodelled("a corner of more than 1 px"); }
#if defined(PBL_COLOR)
    if (corner_radius) { unmodelled("an antialiased corner"); }
#endif
    const GCornerMask cut = corner_radius ? corner_mask : GCornerNone;
    const int x0 = rect.origin.x, x1 = x0 + rect.size.w - 1;
    const int y0 = rect.origin.y, y1 = y0 + rect.size.h - 1;
    if (s_record) {
        if (rect.size.h != 1) { unmodelled("a rect of more than one row in a 1 px line"); }
        record_row(rect.origin, rect.size.w);
        return;
    }
    for (int y = y0; y <= y1; ++y) {
        for (int x = x0; x <= x1; ++x) {
            if ((x == x0 && y == y0 && (cut & GCornerTopLeft))
                    || (x == x1 && y == y0 && (cut & GCornerTopRight))
                    || (x == x0 && y == y1 && (cut & GCornerBottomLeft))
                    || (x == x1 && y == y1 && (cut & GCornerBottomRight))) { continue; }
            plot(x, y, dithered(x, y, s_fill));
        }
    }
}

void graphics_draw_pixel(GContext *ctx, GPoint point) {
    (void) ctx;
    plot(point.x, point.y, s_stroke);
}

void graphics_draw_line(GContext *ctx, GPoint p0, GPoint p1) {
    (void) ctx;
    if (s_record) {
        record_stroke(p0, p1, s_stroke);
        return;
    }
#if defined(WW_LINE_CURVE)
    if (s_firmware) {
        firmware_stroke(p0, p1);
        return;
    }
#endif
    if (s_stroke_width != 1) { unmodelled("a line wider than 1 px"); }
    if (p0.x != p1.x && p0.y != p1.y) { unmodelled("a slanted line"); }
    const int x0 = p0.x < p1.x ? p0.x : p1.x, x1 = p0.x < p1.x ? p1.x : p0.x;
    const int y0 = p0.y < p1.y ? p0.y : p1.y, y1 = p0.y < p1.y ? p1.y : p0.y;
    for (int y = y0; y <= y1; ++y) {
        for (int x = x0; x <= x1; ++x) { plot(x, y, s_stroke); }
    }
}

bool gcolor_equal(GColor8 x, GColor8 y) {
    return x.argb == y.argb;
}

// What the engine draws with that no case here reaches.
void gpath_draw_filled(GContext *ctx, GPath *path) {
    (void) ctx; (void) path;
    unmodelled("a filled path");
}

void gpath_draw_outline_open(GContext *ctx, GPath *path) {
    (void) ctx; (void) path;
    unmodelled("an open path");
}

GFont fonts_get_system_font(const char *font_key) {
    (void) font_key;
    unmodelled("a font");
    return NULL;
}

void graphics_context_set_text_color(GContext *ctx, GColor color) {
    (void) ctx; (void) color;
    unmodelled("a text colour");
}

void graphics_draw_text(GContext *ctx, const char *text, GFont const font, const GRect box,
                        const GTextOverflowMode overflow_mode, const GTextAlignment alignment,
                        GTextAttributes *text_attributes) {
    (void) ctx; (void) text; (void) font; (void) box; (void) overflow_mode; (void) alignment;
    (void) text_attributes;
    unmodelled("a text");
}

// The theme (appendix/theme.c reads it): dark 0, light 1, bw 2.
enum { THEME_DARK = 0, THEME_LIGHT = 1, THEME_BW = 2 };
static Config s_config;

const Config *config_get(void) {
    return &s_config;
}

// Draw `l` alone over a canvas of UNDER, in `theme`.
static void draw(uint8_t theme, const ChartLayer *l) {
    s_config.theme = theme;
    memset(s_px, UNDER, sizeof(s_px));
    s_fill = s_stroke = (GColor){ .argb = 0 };
    s_stroke_width = 0;
    s_unmodelled = NULL;
    ChartRender r;
    chart_begin(&r, NULL, &DEF, OUTER);
    chart_layer(&r, l);
}

static char letter(uint8_t argb) {
    for (size_t i = 0; i < sizeof(LEGEND) / sizeof(LEGEND[0]); ++i) {
        if (LEGEND[i].argb == argb) { return LEGEND[i].letter; }
    }
    return '?';
}

// The canvas against `want`, row by row; on a difference both pictures side by side.
static void expect_picture(const char *name, const char *const want[CANVAS_H]) {
    char got[CANVAS_H][CANVAS_W + 1];
    bool same = true;
    for (int y = 0; y < CANVAS_H; ++y) {
        for (int x = 0; x < CANVAS_W; ++x) { got[y][x] = letter(s_px[y][x]); }
        got[y][CANVAS_W] = '\0';
        if (strcmp(got[y], want[y]) != 0) { same = false; }
    }
    if (s_unmodelled) {
        printf("FAIL %s: the engine drew %s, which the canvas doesn't model\n", name, s_unmodelled);
        s_failures++;
    }
    if (!same) {
        printf("FAIL %s (drawn | the watch's):\n", name);
        for (int y = 0; y < CANVAS_H; ++y) { printf("  %2d %s | %s\n", y, got[y], want[y]); }
        s_failures++;
    }
}

#if defined(PBL_COLOR)
// --- Bars -----------------------------------------------------------------------------------
// Four slots: 30, 100 (the plot's full height), nothing, and 70 of 100, so 3, 10, 0 and 7 px
// tall. Five tiers from 0, 20, 40, 60 and 80 take 2 rows each; one tier colours a whole bar.
static const int16_t BAR_VALUES[] = { 30, 100, 0, 70 };
static const ChartColorStop FIVE_TIERS[] = {
    { 0, { .argb = TIER1 } }, { 20, { .argb = TIER2 } }, { 40, { .argb = TIER3 } },
    { 60, { .argb = TIER4 } }, { 80, { .argb = TIER5 } },
};
static const ChartColorStop ONE_TIER[] = { { 0, { .argb = TIER1 } } };
// A black-and-white theme's bars: the phone sends the background as the palette.
static const ChartColorStop BW_BARS[] = { { 0, { .argb = BLACK } } };

static ChartLayer bars(const ChartColorStop *stops, int num_stops, bool from_top) {
    return (ChartLayer){ CHART_LAYER_BARS, .from_top = from_top, .bars = {
        .values = BAR_VALUES, .stops = stops, .lo = 0, .hi = 100, .count = 4,
        .num_stops = (uint8_t) num_stops } };
}

// The dark colour theme: every bar in a ring of the background a pixel wide on each side and a
// row past the free end, under the bar, and no outline. The anchored end stays open.
static const char *const DARK_TIERS[CANVAS_H] = {
    "........kkkkk..............",
    "........k555k..............",
    "........k555k..............",
    "........k444k.......kkkkk..",
    "........k444k.......k444k..",
    "........k333k.......k333k..",
    "........k333k.......k333k..",
    "..kkkkk.k222k.......k222k..",
    "..k222k.k222k.......k222k..",
    "..k111k.k111k.......k111k..",
    "..k111k.k111k.......k111k..",
    "...........................",
};

// Hanging from the top (Bars from: Top): the same bars mirrored, the ring past the free end at
// the bottom.
static const char *const DARK_TIERS_HANGING[CANVAS_H] = {
    "...........................",
    "..k111k.k111k.......k111k..",
    "..k111k.k111k.......k111k..",
    "..k222k.k222k.......k222k..",
    "..kkkkk.k222k.......k222k..",
    "........k333k.......k333k..",
    "........k333k.......k333k..",
    "........k444k.......k444k..",
    "........k444k.......kkkkk..",
    "........k555k..............",
    "........k555k..............",
    "........kkkkk..............",
};

// Bars of one colour (Solid, the radar's and the health graph's): the same ring.
static const char *const DARK_ONE_TIER[CANVAS_H] = {
    "........kkkkk..............",
    "........k111k..............",
    "........k111k..............",
    "........k111k.......kkkkk..",
    "........k111k.......k111k..",
    "........k111k.......k111k..",
    "........k111k.......k111k..",
    "..kkkkk.k111k.......k111k..",
    "..k111k.k111k.......k111k..",
    "..k111k.k111k.......k111k..",
    "..k111k.k111k.......k111k..",
    "...........................",
};

// The light colour theme: the ring in its background, white, and over the bar's outer pixels
// the outline in its ink, black: the free end and the side walls, the anchored end open.
static const char *const LIGHT_BARS[CANVAS_H] = {
    "........wwwww..............",
    "........wkkkw..............",
    "........wk5kw..............",
    "........wk4kw.......wwwww..",
    "........wk4kw.......wkkkw..",
    "........wk3kw.......wk3kw..",
    "........wk3kw.......wk3kw..",
    "..wwwww.wk2kw.......wk2kw..",
    "..wkkkw.wk2kw.......wk2kw..",
    "..wk1kw.wk1kw.......wk1kw..",
    "..wk1kw.wk1kw.......wk1kw..",
    "...........................",
};

// A black-and-white theme: the ring in the background, black, the outline in the ink, white,
// round the bar's own black.
static const char *const BLACK_AND_WHITE[CANVAS_H] = {
    "........kkkkk..............",
    "........kwwwk..............",
    "........kwkwk..............",
    "........kwkwk.......kkkkk..",
    "........kwkwk.......kwwwk..",
    "........kwkwk.......kwkwk..",
    "........kwkwk.......kwkwk..",
    "..kkkkk.kwkwk.......kwkwk..",
    "..kwwwk.kwkwk.......kwkwk..",
    "..kwkwk.kwkwk.......kwkwk..",
    "..kwkwk.kwkwk.......kwkwk..",
    "...........................",
};

static void test_bars(void) {
    ChartLayer l = bars(FIVE_TIERS, 5, false);
    draw(THEME_DARK, &l);
    expect_picture("dark, tiered bars", DARK_TIERS);
    l = bars(FIVE_TIERS, 5, true);
    draw(THEME_DARK, &l);
    expect_picture("dark, tiered bars, hanging", DARK_TIERS_HANGING);
    l = bars(ONE_TIER, 1, false);
    draw(THEME_DARK, &l);
    expect_picture("dark, bars of one colour", DARK_ONE_TIER);
    l = bars(FIVE_TIERS, 5, false);
    draw(THEME_LIGHT, &l);
    expect_picture("light, tiered bars", LIGHT_BARS);
    l = bars(BW_BARS, 1, false);
    draw(THEME_BW, &l);
    expect_picture("black and white", BLACK_AND_WHITE);
}

// --- A hatch under a contour (the forecast's night re-shade of its fill) ----------------------
// A contour falling one row a pixel from (1, 10) to (7, 4), level to (13, 4) and rising to
// (19, 10), level past it; two bands, x 3 to 10 and 15 to 21. Hanging, its mirror.
static GPoint s_contour[4];
static const ChartBand BANDS[] = { { 3, 11 }, { 15, 22 } };

static ChartLayer contour_hatch(int spacing, bool from_top) {
    const GPoint standing[] = { GPoint(1, 10), GPoint(7, 4), GPoint(13, 4), GPoint(19, 10) };
    for (int i = 0; i < 4; ++i) {
        s_contour[i] = from_top ? GPoint(standing[i].x, 11 - standing[i].y) : standing[i];
    }
    return (ChartLayer){ CHART_LAYER_HATCH, .from_top = from_top, .hatch = {
        .bands = BANDS, .num_bands = 2, .contour = s_contour, .contour_count = 4,
        .spacing = (uint16_t) spacing, .hatch_color = { .argb = INK },
        .underlay_color = { .argb = UNDERLAY } } };
}

// Spacing 0: the underlay alone, in the bands' columns from the zero row up to the contour.
#if defined(WW_LINE_CURVE)
// The contour takes 3 px corners at (7, 4) and (13, 4) (chart_corner.h), each cutting inside its
// vertex: both vertices' columns lie a row inside them, on row 5. The fall reaches the level's row
// 4 a column past its vertex (rows 6, 5 and 5 at x 5 to 7, then 4), and the two corners meet at
// x 10, halfway along the level. The header's walk (chart_corner_row) draws the same rows.
static const char *const CONTOUR_UNDERLAY[CANVAS_H] = {
    "...........................",
    "...........................",
    "...........................",
    "...........................",
    "........uuu................",
    "......uuuuu................",
    ".....uuuuuu....u...........",
    "....uuuuuuu....uu..........",
    "...uuuuuuuu....uuu.........",
    "...uuuuuuuu....uuuu........",
    "...uuuuuuuu....uuuuuuu.....",
    "...........................",
};

static const char *const CONTOUR_HATCH[CANVAS_H] = {
    "...........................",
    "...........................",
    "...........................",
    "...........................",
    "........huu................",
    "......uhuuh................",
    ".....uhuuhu....h...........",
    "....uhuuhuu....uu..........",
    "...uhuuhuuh....uhu.........",
    "...huuhuuhu....huuh........",
    "...uuhuuhuu....uuhuuhu.....",
    "...........................",
};

static const char *const CONTOUR_HATCH_HANGING[CANVAS_H] = {
    "...........................",
    "...uuhuuhuu....uuhuuhu.....",
    "...uhuuhuuh....uhuu........",
    "...huuhuuhu....huu.........",
    "....uhuuhuu....uu..........",
    ".....uuhuuh....u...........",
    "......huuhu................",
    "........huu................",
    "...........................",
    "...........................",
    "...........................",
    "...........................",
};
#else
static const char *const CONTOUR_UNDERLAY[CANVAS_H] = {
    "...........................",
    "...........................",
    "...........................",
    "...........................",
    ".......uuuu................",
    "......uuuuu................",
    ".....uuuuuu....u...........",
    "....uuuuuuu....uu..........",
    "...uuuuuuuu....uuu.........",
    "...uuuuuuuu....uuuu........",
    "...uuuuuuuu....uuuuuuu.....",
    "...........................",
};

// Spacing 3: the hatch over the underlay, its dots where (x + y) % 3 is 0, inside it only.
static const char *const CONTOUR_HATCH[CANVAS_H] = {
    "...........................",
    "...........................",
    "...........................",
    "...........................",
    ".......uhuu................",
    "......uhuuh................",
    ".....uhuuhu....h...........",
    "....uhuuhuu....uu..........",
    "...uhuuhuuh....uhu.........",
    "...huuhuuhu....huuh........",
    "...uuhuuhuu....uuhuuhu.....",
    "...........................",
};

// Hanging, from the zero row at the top down to the mirrored contour; the dots keep their
// diagonal, the picture's own (x + y) % 3.
static const char *const CONTOUR_HATCH_HANGING[CANVAS_H] = {
    "...........................",
    "...uuhuuhuu....uuhuuhu.....",
    "...uhuuhuuh....uhuu........",
    "...huuhuuhu....huu.........",
    "....uhuuhuu....uu..........",
    ".....uuhuuh....u...........",
    "......huuhu................",
    ".......uhuu................",
    "...........................",
    "...........................",
    "...........................",
    "...........................",
};

#endif

static void test_contour_hatch(void) {
    ChartLayer l = contour_hatch(0, false);
    draw(THEME_DARK, &l);
    expect_picture("contour, spacing 0", CONTOUR_UNDERLAY);
    l = contour_hatch(3, false);
    draw(THEME_DARK, &l);
    expect_picture("contour, spacing 3", CONTOUR_HATCH);
    l = contour_hatch(3, true);
    draw(THEME_DARK, &l);
    expect_picture("contour, spacing 3, hanging", CONTOUR_HATCH_HANGING);
    // The phone's "no hatch" (line-style.js nightAreaHatch): the hatch in the underlay's own
    // colour, at its stride, draws the underlay alone.
    l = contour_hatch(3, false);
    l.hatch.hatch_color = l.hatch.underlay_color;
    draw(THEME_DARK, &l);
    expect_picture("contour, spacing 3 in the underlay's colour", CONTOUR_UNDERLAY);
}
#endif

// --- Lines ----------------------------------------------------------------------------------
static bool same_point(GPoint a, GPoint b) {
    return a.x == b.x && a.y == b.y;
}

// A line's colours by height: INK, ink[0] under row[0] and ink[1] under row[1], the later over the
// earlier. NO_ROW: no row of the canvas, so nothing changes there.
#define NO_ROW 1000
typedef struct {
    int     row[2];
    uint8_t ink[2];
} Shades;
static const Shades ONE_COLOUR = { { NO_ROW, NO_ROW }, { INK, INK } };

// The recorded strokes against the points at[0 .. n) the line runs through: one from each point
// to the next, each in the colour of its height. A step over a row where the colour changes is cut
// there: its strokes meet on the row, less than a column off the straight way on.
static void expect_through(const char *name, const GPoint *at, int n, const Shades *shades) {
    int k = 0;
    for (int i = 0; i + 1 < n; ++i) {
        GPoint from = at[i];
        const GPoint end = at[i + 1];
        for (bool last = false; !last; ++k) {
            if (k >= s_strokes || k >= MAX_STROKES) { break; }
            int cut = NO_ROW;   // the next row on the way
            for (int s = 0; s < 2; ++s) {
                const int row = shades->row[s];
                const bool over = (from.y < row && row < end.y) || (end.y < row && row < from.y);
                if (over && abs(row - from.y) < abs(cut - from.y)) { cut = row; }
            }
            last = cut == NO_ROW;
            const GPoint to = s_stroke_to[k];
            const int dx = end.x - from.x, dy = end.y - from.y;
            const int off = (to.x - from.x) * dy - (to.y - from.y) * dx;   // columns * dy
            const bool lands = last ? same_point(to, end)
                                    : to.y == cut && off < abs(dy) && off > -abs(dy);
            const int low = from.y > to.y ? from.y : to.y;
            const uint8_t ink = low > shades->row[1] ? shades->ink[1]
                                : low > shades->row[0] ? shades->ink[0] : INK;
            if (!same_point(s_stroke_from[k], from) || !lands || s_stroke_ink[k] != ink) {
                printf("FAIL %s: stroke %d of %d is (%d, %d) -> (%d, %d) in %02X, on the way from "
                       "(%d, %d) to (%d, %d)\n", name, k, s_strokes, s_stroke_from[k].x,
                       s_stroke_from[k].y, to.x, to.y, s_stroke_ink[k], at[i].x, at[i].y, end.x,
                       end.y);
                s_failures++;
                return;
            }
            from = to;
        }
    }
    if (k != s_strokes || s_unmodelled) {
        printf("FAIL %s: %d strokes, want %d%s%s\n", name, s_strokes, k,
               s_unmodelled ? ", and it drew " : "", s_unmodelled ? s_unmodelled : "");
        s_failures++;
    }
}

static GPoint s_line_pts[6];

// A 1 px SOLID line over `values`, 0 to 100.
static ChartLayer line_layer(const int16_t *values, int count, int zero_absent) {
    return (ChartLayer){ CHART_LAYER_LINE, .line = {
        .values = values, .points = s_line_pts, .count = (uint8_t) count, .lo = 0, .hi = 100,
        .color = { .argb = INK }, .width = 1, .style = CHART_LINE_SOLID,
        .zero_absent = (uint8_t) zero_absent } };
}

// Draw `l`, recording its strokes.
static void draw_recorded(const ChartLayer *l) {
    s_strokes = 0;
    s_record = true;
    draw(THEME_DARK, l);
    s_record = false;
}

static void draw_line(const int16_t *values, int count, int zero_absent) {
    const ChartLayer l = line_layer(values, count, zero_absent);
    draw_recorded(&l);
}

#if defined(WW_LINE_CURVE)
// --- Curves (chart_corner.h) -----------------------------------------------------------------
// The pictures and strokes below are drawn by the header's walk (chart_corner_row), so they hold
// what chart.c walks: each run's and each contour's own vertices, the samples past their ends and
// the closing tail. The walk's rows themselves are pinned where the checks below name them, and
// held to the settings page's by scripts/check-chart-corner-lockstep.js.

// The area under 20, 80, 80 and 90 of 100 (rows 9, 3, 3 and 2), filled per column from the curve
// down to the zero row, then straight down to the closing vertex on slot 4's tick (25, 11), as the
// GPath closed it. The pictures here are drawn for 3 px corners.
_Static_assert(CHART_CORNER_R == 3, "the curved pictures are drawn for CHART_CORNER_R 3");
static const int16_t AREA_VALUES[] = { 20, 80, 80, 90 };

// The picture of a fill under the curve through v[0 .. n), its last `tail` points joined straight
// and no corner past its ends: columns x0 to x1 in `ink`, each from the walk's row down to the
// zero row 11, over a canvas of UNDER. `rows` holds it, row by row, and `want` points at them.
static void fill_picture(char rows[CANVAS_H][CANVAS_W + 1], const char *want[CANVAS_H],
                         const GPoint *v, int n, int tail, int x0, int x1, char ink) {
    for (int y = 0; y < CANVAS_H; ++y) {
        memset(rows[y], '.', CANVAS_W);
        rows[y][CANVAS_W] = '\0';
        want[y] = rows[y];
    }
    for (int x = x0; x <= x1; ++x) {
        const int top = chart_corner_row(v, n, tail, CHART_CURVE_NO_END, CHART_CURVE_NO_END, x);
        for (int y = top; y < 11; ++y) { rows[y][x] = ink; }
    }
}

static void test_curved_area(void) {
    GPoint pts[6];
    ChartLayer l = (ChartLayer){ CHART_LAYER_AREA, .area = {
        .values = AREA_VALUES, .points = pts, .count = 4, .lo = 0, .hi = 100,
        .fill_color = { .argb = TIER1 } } };
    draw(THEME_DARK, &l);
    // Its tail, from (19, 2) to the closing vertex (25, 11): straight, no corner at its ends.
    const GPoint v[] = { GPoint(1, 9), GPoint(7, 3), GPoint(13, 3), GPoint(19, 2), GPoint(25, 11) };
    char rows[CANVAS_H][CANVAS_W + 1];
    const char *want[CANVAS_H];
    fill_picture(rows, want, v, 5, 1, 1, 25, '1');
    expect_picture("a curved area", want);
    // Its corner cuts inside its vertex: the steep rise into the plateau rounds the plateau's
    // first vertex (7, 3) down to row 4, and the plateau's row 3 starts a column on, at x 8.
    // Straight pieces would fill the vertex's own row 3 at x 7.
    if (rows[3][7] != '.' || rows[4][7] != '1' || rows[3][8] != '1') {
        printf("FAIL a curved area: its corners are not rounded inside their vertices\n");
        s_failures++;
    }
    // Its last vertex (19, 2) peaks before the fall to the closing vertex but takes no corner
    // there: the fill reaches the vertex's own row 2.
    if (rows[2][19] != '1' || rows[1][19] != '.') {
        printf("FAIL a curved area: its last vertex takes a corner\n");
        s_failures++;
    }
}

#if defined(PBL_COLOR)
// A contour's closing points join straight (ChartHatchLayer.contour_tail: the area's closing
// vertex, under forecast_layer.c's night re-shade), so the re-shade's top meets the area's, whose
// columns close the same way (test_curved_area): the level's last vertex (13, 4) before them takes
// no corner, and its column keeps the vertex's row 4, where a corner would cut a row inside it
// (CONTOUR_UNDERLAY's (7, 4)). Over a band from x 11 to 14.
static void test_contour_tail(void) {
    static const ChartBand TAIL_BAND[] = { { 11, 15 } };
    ChartLayer l = contour_hatch(0, false);
    l.hatch.bands = TAIL_BAND;
    l.hatch.num_bands = 1;
    l.hatch.contour_tail = 1;
    draw(THEME_DARK, &l);
    char rows[CANVAS_H][CANVAS_W + 1];
    const char *want[CANVAS_H];
    fill_picture(rows, want, s_contour, 4, 1, 11, 14, 'u');
    expect_picture("a contour's closing points", want);
    if (rows[4][13] != 'u' || rows[3][13] != '.') {
        printf("FAIL a contour's closing points: the vertex before them takes a corner\n");
        s_failures++;
    }
}
#endif

// The points of columns x0 to x1 of the curve through v[0 .. n), `before` and `after` the rows of
// the vertices past its ends: what a curved line's strokes run through, a column a stroke.
static int curve_points(GPoint *at, const GPoint *v, int n, int before, int after, int x0,
                        int x1) {
    for (int x = x0; x <= x1; ++x) {
        at[x - x0] = GPoint(x, chart_corner_row(v, n, 0, before, after, x));
    }
    return x1 - x0 + 1;
}

// A curved line's strokes against the points the header puts its curve through: from each
// vertex of each run one column at a time to the run's last vertex.
static void expect_strokes(const char *name, const GPoint *v, int n, int before, int after,
                           int x0, int x1) {
    GPoint at[CANVAS_W];
    expect_through(name, at, curve_points(at, v, n, before, after, x0, x1), &ONE_COLOUR);
}

static void test_curved_lines(void) {
    // A JOIN line (rain chance): from a zero up to 90 and down to a zero, one run, its zeros on
    // the zero row: no corner at either end (nothing past them), and the peak's corner cuts
    // inside it, its column (13) a row short of the vertex's row 2.
    static const int16_t JOIN[] = { 0, 30, 90, 0 };
    draw_line(JOIN, 4, CHART_ZERO_JOIN);
    const GPoint join[] = { GPoint(1, 11), GPoint(7, 8), GPoint(13, 2), GPoint(19, 11) };
    expect_strokes("a curved JOIN line", join, 4, CHART_CURVE_NO_END, CHART_CURVE_NO_END, 1, 19);
    if (chart_corner_row(join, 4, 0, CHART_CURVE_NO_END, CHART_CURVE_NO_END, 13) != 3
            || chart_corner_row(join, 4, 0, CHART_CURVE_NO_END, CHART_CURVE_NO_END, 1) != 11) {
        printf("FAIL a curved JOIN line: its peak is not cut a row, or its end has a corner\n");
        s_failures++;
    }
    // A GAP line (pressure) with a missing reading: two vertices, a gap, a lone reading (its small
    // square, no stroke). A missing reading is no vertex (a GAP line's absent sample, chart_runs.h
    // chart_sample_absent): the run before it takes no corner there and ends on its last vertex's
    // own row, at (7, 5), where a corner towards the zero row would end it a row under, on row 6.
    static const int16_t GAP[] = { 50, 60, 0, 40 };
    draw_line(GAP, 4, CHART_ZERO_GAP);
    const GPoint gap[] = { GPoint(1, 6), GPoint(7, 5) };
    expect_strokes("a curved GAP line", gap, 2, CHART_CURVE_NO_END, CHART_CURVE_NO_END, 1, 7);
    if (s_strokes < 1 || s_strokes > MAX_STROKES
            || !same_point(s_stroke_to[s_strokes - 1], GPoint(7, 5))) {
        printf("FAIL a curved GAP line: it ends off its last vertex\n");
        s_failures++;
    }
    // And a run after a missing reading starts on its first vertex, (13, 5), where a corner
    // towards the zero row would start it on row 6.
    static const int16_t GAP_FIRST[] = { 50, 0, 60, 40 };
    draw_line(GAP_FIRST, 4, CHART_ZERO_GAP);
    const GPoint gap_first[] = { GPoint(13, 5), GPoint(19, 7) };
    expect_strokes("a GAP line's second run", gap_first, 2, CHART_CURVE_NO_END, CHART_CURVE_NO_END,
                   13, 19);
    if (s_strokes < 1 || !same_point(s_stroke_from[0], GPoint(13, 5))) {
        printf("FAIL a GAP line's second run: it starts off its first vertex\n");
        s_failures++;
    }
    // A JOIN line's zero is a reading of zero, a vertex on the zero row: past a run's end it gives
    // that end its corner, as the fill under the line reads it. 80, then a zero and a dry spell:
    // the run comes down to its zero (7, 11) and ends on that vertex's corner, a row over it, at
    // (7, 10).
    static const int16_t JOIN_SPELL[] = { 80, 0, 0, 0 };
    draw_line(JOIN_SPELL, 4, CHART_ZERO_JOIN);
    const GPoint spell[] = { GPoint(1, 3), GPoint(7, 11), GPoint(13, 11) };
    expect_strokes("a JOIN run before a dry spell", spell, 3, CHART_CURVE_NO_END,
                   CHART_CURVE_NO_END, 1, 7);
    if (s_strokes < 1 || s_strokes > MAX_STROKES
            || !same_point(s_stroke_to[s_strokes - 1], GPoint(7, 10))) {
        printf("FAIL a JOIN run before a dry spell: the zero past it gives its end no corner\n");
        s_failures++;
    }
    // And the zero before a run after a dry spell gives its start its corner: a dry spell, then a
    // zero and 80: the run starts on its zero's (13, 11) corner, a row over it, at (13, 10).
    static const int16_t JOIN_AFTER_SPELL[] = { 0, 0, 0, 80 };
    draw_line(JOIN_AFTER_SPELL, 4, CHART_ZERO_JOIN);
    const GPoint after_spell[] = { GPoint(7, 11), GPoint(13, 11), GPoint(19, 3) };
    expect_strokes("a JOIN run after a dry spell", after_spell, 3, CHART_CURVE_NO_END,
                   CHART_CURVE_NO_END, 13, 19);
    if (s_strokes < 1 || !same_point(s_stroke_from[0], GPoint(13, 10))) {
        printf("FAIL a JOIN run after a dry spell: the zero before it gives its start no corner\n");
        s_failures++;
    }
    // A sentinel (CHART_ABSENT: the HR line's hour without a reading, or off its scale) is no
    // vertex: the end of a run beside it takes no corner there, as no fill runs under it. 90, 50
    // and 70 dip to (7, 6), whose corner the run keeps (its column a row inside it, at row 5),
    // and end on (13, 4), the stroke reaching that vertex's own row 4: a corner towards the
    // sentinel's vertex on the zero row would bend it down to row 5.
    static const int16_t SENTINEL_END[] = { 90, 50, 70, CHART_ABSENT };
    draw_line(SENTINEL_END, 4, CHART_ZERO_DATA);
    const GPoint sentinel_end[] = { GPoint(1, 2), GPoint(7, 6), GPoint(13, 4) };
    expect_strokes("a run before a sentinel", sentinel_end, 3, CHART_CURVE_NO_END,
                   CHART_CURVE_NO_END, 1, 13);
    if (s_strokes < 1 || s_strokes > MAX_STROKES
            || !same_point(s_stroke_to[s_strokes - 1], GPoint(13, 4))
            || chart_corner_row(sentinel_end, 3, 0, CHART_CURVE_NO_END, CHART_CURVE_NO_END,
                                7) != 5) {
        printf("FAIL a run before a sentinel: it ends off its last vertex, or its dip is sharp\n");
        s_failures++;
    }
    // And a run after one starts on its first vertex, (7, 4), not on a corner bent towards it.
    static const int16_t SENTINEL_START[] = { CHART_ABSENT, 70, 50, 90 };
    draw_line(SENTINEL_START, 4, CHART_ZERO_DATA);
    const GPoint sentinel_start[] = { GPoint(7, 4), GPoint(13, 6), GPoint(19, 2) };
    expect_strokes("a run after a sentinel", sentinel_start, 3, CHART_CURVE_NO_END,
                   CHART_CURVE_NO_END, 7, 19);
    if (s_strokes < 1 || !same_point(s_stroke_from[0], GPoint(7, 4))) {
        printf("FAIL a run after a sentinel: it starts off its first vertex\n");
        s_failures++;
    }
#if defined(PBL_PLATFORM_EMERY)
    // emery: a days graph's temperature in two parts reads the samples past its ends. The layer
    // holds 20, 80 and 40 of five values; 50 before and 60 after give its end vertices corners:
    // the trough (1, 9) and the dip (13, 7) each a row inside their vertices.
    static const int16_t TWO_PARTS[] = { 50, 20, 80, 40, 60 };
    ChartLayer l = line_layer(TWO_PARTS + 1, 3, CHART_ZERO_DATA);
    l.line.ends = CHART_CURVE_BEFORE | CHART_CURVE_AFTER;
    draw_recorded(&l);
    const GPoint parts[] = { GPoint(1, 9), GPoint(7, 3), GPoint(13, 7) };
    expect_strokes("a line in two parts", parts, 3, 6, 5, 1, 13);
    if (chart_corner_row(parts, 3, 0, 6, 5, 1) != 8
            || chart_corner_row(parts, 3, 0, 6, 5, 13) != 6) {
        printf("FAIL a line in two parts: its ends take no corners\n");
        s_failures++;
    }
    // Without the ends' samples the same vertices take no corners at the ends: other strokes.
    draw_line(TWO_PARTS + 1, 3, CHART_ZERO_DATA);
    expect_strokes("a line in one part", parts, 3, CHART_CURVE_NO_END, CHART_CURVE_NO_END, 1, 13);
    // A sample past an end gives that end its corner only where the line's kind has a vertex
    // there, as past a run's end: a JOIN line's zero, on the zero row; never a sentinel or a GAP
    // line's byte 0 (chart_runs.h chart_sample_absent), where that end joins straight. 70, 50 and
    // 70 between two such start on (1, 4) and end on (13, 4), where corners towards the floor's
    // row would bend both ends a row down, to row 5, as between a JOIN line's zeros.
    static const int16_t SEAM_ZEROS[] = { 0, 70, 50, 70, 0 };
    static const int16_t SEAM_SENTINELS[] = { CHART_ABSENT, 70, 50, 70, CHART_ABSENT };
    static const struct { const char *name; const int16_t *vals; int zero; int row; } SEAMS[] = {
        { "a line in two parts between sentinels", SEAM_SENTINELS, CHART_ZERO_DATA, 4 },
        { "a GAP line in two parts between its bytes 0", SEAM_ZEROS, CHART_ZERO_GAP, 4 },
        { "a JOIN line in two parts between its zeros", SEAM_ZEROS, CHART_ZERO_JOIN, 5 },
    };
    const GPoint seam[] = { GPoint(1, 4), GPoint(7, 6), GPoint(13, 4) };
    for (size_t k = 0; k < sizeof(SEAMS) / sizeof(SEAMS[0]); ++k) {
        l = line_layer(SEAMS[k].vals + 1, 3, SEAMS[k].zero);
        l.line.ends = CHART_CURVE_BEFORE | CHART_CURVE_AFTER;
        draw_recorded(&l);
        const int past = SEAMS[k].zero == CHART_ZERO_JOIN ? 11 : CHART_CURVE_NO_END;
        expect_strokes(SEAMS[k].name, seam, 3, past, past, 1, 13);
        if (s_strokes < 1 || s_strokes > MAX_STROKES
                || !same_point(s_stroke_from[0], GPoint(1, SEAMS[k].row))
                || !same_point(s_stroke_to[s_strokes - 1], GPoint(13, SEAMS[k].row))) {
            printf("FAIL %s: its ends are not on row %d\n", SEAMS[k].name, SEAMS[k].row);
            s_failures++;
        }
    }
#endif
}

// --- A curve's pixels ------------------------------------------------------------------------
// chart.c inks most of a curve itself (chart_draw_curve) and leaves the firmware's line the rest:
// pixel for pixel the curve that one of the firmware's strokes per column draws.

// What such a stroke inks, 3 px wide (as the firmware draws 2 px too), from (x, y) to the next
// column: columns x - 1 to x + 2, rows from y - 1 on, or from y - 2 for a step up. # is the line's
// colour, 2 two thirds of it over what is there (black and white: the colour). Read off the
// firmware's own drawing code, built for a colour and for a black-and-white screen.
static const char *const STROKE_INK[3][4] = {
    { ".2#.", "2###", "###.", ".#2." },   // a row up
    { ".##.", "####", ".##.", "...." },   // level
    { ".#2.", "###.", "2###", ".2#." },   // a row down
};

static void ink(int x, int y, GColor color, char how) {
    if (how == '.' || x < 0 || x >= CANVAS_W || y < 0 || y >= CANVAS_H) { return; }
#if defined(PBL_COLOR)
    if (how == '2') {
        uint8_t mixed = 0xC0;
        for (int channel = 0; channel < 6; channel += 2) {
            const int under = s_px[y][x] >> channel & 3, over = color.argb >> channel & 3;
            mixed |= (uint8_t) ((under + 2 * over) / 3 << channel);
        }
        color.argb = mixed;
    }
#endif
    s_px[y][x] = color.argb;
}

static int s_firmware_strokes;
static void firmware_stroke(GPoint a, GPoint b) {
    s_firmware_strokes++;
    const int d = b.y - a.y, top = a.y - (d < 0 ? 2 : 1);
    if (abs(d) <= 1 && s_stroke_width == 1) {
        ink(a.x, a.y, s_stroke, '#');
        ink(b.x, b.y, s_stroke, '#');
    } else if (abs(d) <= 1 && s_stroke_width <= 3 && a.x > 0 && top >= 0) {
        for (int k = 0; k < 16; ++k) {
            ink(a.x - 1 + k % 4, top + k / 4, s_stroke, STROKE_INK[d + 1][k / 4][k % 4]);
        }
    } else {
        // A steeper or a wider stroke, or one at the left or top edge, is a shape of the firmware's
        // own. A box with a blended border stands in for it here, so chart.c shows other pixels
        // where it inks such a stroke itself, and other blends where it draws one out of turn.
        const int y0 = (d < 0 ? b.y : a.y) - 1, y1 = (d < 0 ? a.y : b.y) + 1;
        for (int y = y0; y <= y1; ++y) {
            for (int x = a.x - 1; x <= b.x + 1; ++x) {
                const bool border = y == y0 || y == y1 || x < a.x || x > b.x;
                ink(x, y, s_stroke, border ? '2' : '#');
            }
        }
    }
}

// emery's bitmap of a step's blended pixels, a byte each, its rows without padding as the SDK
// keeps them, and a heap that can be full.
struct GBitmap {
    GSize size;
    uint32_t data[4];
};
static bool s_heap_full;
static int s_bitmaps;

GBitmap *gbitmap_create_blank(GSize size, GBitmapFormat format) {
    static GBitmap bitmap;
    if (format != GBitmapFormat8Bit || size.w * size.h > (int) sizeof(bitmap.data)) {
        unmodelled("another bitmap");
    }
    if (s_heap_full) { return NULL; }
    memset(&bitmap, 0, sizeof(bitmap));
    bitmap.size = size;
    s_bitmaps++;
    return &bitmap;
}

uint8_t *gbitmap_get_data(const GBitmap *bitmap) {
    return (uint8_t *) bitmap->data;
}

void gbitmap_destroy(GBitmap *bitmap) {
    if (bitmap) { s_bitmaps--; }
}

static GCompOp s_compositing;
void graphics_context_set_compositing_mode(GContext *ctx, GCompOp mode) {
    (void) ctx;
    s_compositing = mode;
}

void graphics_draw_bitmap_in_rect(GContext *ctx, const GBitmap *bitmap, GRect rect) {
    (void) ctx;
    if (s_compositing != GCompOpSet || rect.size.w != bitmap->size.w
            || rect.size.h != bitmap->size.h) { unmodelled("a bitmap another way"); }
    const uint8_t *data = (const uint8_t *) bitmap->data;
    for (int k = 0; k < rect.size.w * rect.size.h; ++k) {
        const int alpha = data[k] >> 6;
        if (alpha == 1) { unmodelled("a pixel of one third"); }
        ink(rect.origin.x + k % rect.size.w, rect.origin.y + k / rect.size.w,
            (GColor){ .argb = (uint8_t) (data[k] | 0xC0) }, ".?2#"[alpha]);
    }
}

// One column of a curve as chart.c left it all to the firmware: a stroke, cut where it crosses a
// row the line changes its colour on (chart_line_piece).
static void old_piece(const ChartLineLayer *l, int floor, const GPoint *p) {
    GColor color = l->color;
#if defined(PBL_COLOR)
    for (int i = 0; i < 2; ++i) {
        if (l->steps.under[i].argb == color.argb) { continue; }
        const int row = floor - l->steps.under_h[i];
        const int a = p[0].y - row, b = p[1].y - row;
        if (a * b < 0) {
            const int x = p[0].x + (p[1].x - p[0].x) * a / (a - b);
            const GPoint half[] = { p[0], GPoint(x, row), p[1] };
            old_piece(l, floor, half);
            old_piece(l, floor, half + 1);
            return;
        }
        if (a + b > 0) { color = l->steps.under[i]; }
    }
#else
    (void) floor;
#endif
    s_stroke = color;
    firmware_stroke(p[0], p[1]);
}

static uint32_t s_seed = 1;
static int any(int from, int to) {   // a number of a fixed series, from `from` to `to`
    s_seed = s_seed * 1103515245u + 12345u;
    return from + (int) ((s_seed >> 16) % (uint32_t) (to - from + 1));
}

static GColor any_color(void) {
#if defined(PBL_COLOR)
    return (GColor){ .argb = (uint8_t) (0xC0 | any(0, 63)) };
#else
    // Black or white, and seldom a colour, which a black-and-white screen's fill dithers.
    return any(0, 9) ? any(0, 1) ? GColorWhite : GColorBlack : (GColor){ .argb = 0xC7 };
#endif
}

// 40,000 lines of every width a style has and a wider one, level, gentle and steep, standing and
// hanging, in one colour and in three, over the canvas's edges and over any ground.
static void test_curve_strokes(void) {
    int strokes = 0, columns = 0;   // of the level and the gentle ones chart.c may draw
    s_firmware = true;
    for (int n = 0; n < 40000; ++n) {
        const int pad = any(0, 1), bar = any(1, 6);
        const ChartDef def = { .num_slots = 6, .tick_w = 1, .bar_pad = pad, .bar_w = bar };
        const GRect outer = GRect(any(-3, 3), any(-3, 3), 6 * (1 + 2 * pad + bar) + 1, any(6, 12));
        const int swing = any(0, 3) ? any(0, 30) : 100;
        int16_t values[6];
        values[0] = (int16_t) any(0, 100);
        for (int i = 1; i < 6; ++i) {
            const int v = values[i - 1] + any(-swing, swing);
            values[i] = (int16_t) (v < 0 ? 0 : v > 100 ? 100 : v);
        }
        GPoint pts[6];
        ChartLayer l = { CHART_LAYER_LINE, .line = {
            .values = values, .points = pts, .count = (uint8_t) any(2, 6), .lo = 0, .hi = 100,
            .color = any_color(), .width = (uint8_t) any(1, 4), .style = CHART_LINE_SOLID,
            .zero_absent = CHART_ZERO_DATA } };
        l.from_top = any(0, 1);
#if defined(PBL_COLOR)
        for (int i = 0; i < 2; ++i) {
            l.line.steps.under_h[i] = (uint8_t) any(0, 12);
            l.line.steps.under[i] = any(0, 1) ? any_color() : l.line.color;
        }
#endif
        uint8_t ground[CANVAS_H][CANVAS_W], drawn[CANVAS_H][CANVAS_W];
        for (int k = 0; k < CANVAS_W * CANVAS_H; ++k) {
            ground[k / CANVAS_W][k % CANVAS_W] = any_color().argb;
        }
        memcpy(s_px, ground, sizeof(s_px));
        s_config.theme = THEME_DARK;
        s_unmodelled = NULL;
        s_compositing = GCompOpAssign;
        s_heap_full = any(0, 15) == 0;
        ChartRender r;
        chart_begin(&r, NULL, &def, outer);
        s_firmware_strokes = 0;
        chart_layer(&r, &l);
        const int left = s_firmware_strokes;
        memcpy(drawn, s_px, sizeof(s_px));
        memcpy(s_px, ground, sizeof(s_px));
        const int last = l.line.count - 1;
        const int floor = r.geo.content.origin.y + r.geo.content.size.h;
        if (swing <= 10 && l.line.width <= 3 && !s_heap_full && outer.origin.x > 0
                && outer.origin.y > 1) {
            strokes += left;
            columns += pts[last].x - pts[0].x;
        }
        for (int x = pts[0].x; x < pts[last].x; ++x) {
            GPoint p[2];
            curve_points(p, pts, last + 1, CHART_CURVE_NO_END, CHART_CURVE_NO_END, x, x + 1);
            old_piece(&l.line, floor, p);
        }
        if (s_unmodelled || s_bitmaps || s_compositing != GCompOpAssign
                || memcmp(drawn, s_px, sizeof(s_px)) != 0) {
            printf("FAIL curve %d, %d px wide: %s\n", n, l.line.width,
                   s_unmodelled ? s_unmodelled : "other pixels, or a bitmap or a mode left");
            s_failures++;
            break;
        }
    }
    s_firmware = false;
    // Most of their columns are chart.c's own, or a graph costs what the strokes always did.
    if (columns == 0 || strokes * 4 > columns) {
        printf("FAIL curves: the firmware strokes %d of %d columns\n", strokes, columns);
        s_failures++;
    }
}
#else
// --- Straight lines (Pebble Time: no WW_LINE_CURVE) --------------------------------------------
// A SOLID line's strokes run from vertex to vertex, as the SDK's open path strokes them.
static void test_straight_line(void) {
    static const int16_t VALUES[] = { 0, 30, 90, 0 };
    draw_line(VALUES, 4, CHART_ZERO_JOIN);
    const GPoint v[] = { GPoint(1, 11), GPoint(7, 8), GPoint(13, 2), GPoint(19, 11) };
    expect_through("a straight line", v, 4, &ONE_COLOUR);
}
#endif

#if defined(PBL_COLOR)
// --- A line in three colours (the forecast's temperature: hot, normal, below freezing) ----------
// The points a line through v[0 .. n) runs through on this build: a curve's columns, or its
// vertices.
static int line_points(GPoint *at, const GPoint *v, int n) {
#if defined(WW_LINE_CURVE)
    return curve_points(at, v, n, CHART_CURVE_NO_END, CHART_CURVE_NO_END, v[0].x, v[n - 1].x);
#else
    memcpy(at, v, (size_t) n * sizeof(v[0]));
    return n;
#endif
}

static void test_three_colours(void) {
    // Down over rows 5 and 8 in one step, up over row 8 onto row 6 and on over row 5: 80, 20, 50
    // and 90 stand on rows 3, 9, 6 and 2.
    static const int16_t VALUES[] = { 80, 20, 50, 90 };
    const GPoint v[] = { GPoint(1, 3), GPoint(7, 9), GPoint(13, 6), GPoint(19, 2) };
    GPoint at[CANVAS_W];
    const int n = line_points(at, v, 4);
    ChartLayer l = line_layer(VALUES, 4, CHART_ZERO_DATA);
    // Each: the line's steps, the rows over the zero row 11 and the colours under them, and what
    // they draw. No row of the line lies under row 9, every one under row 1; 0 is no step, 255 a
    // row over it all. A step into the colour the line has there cuts nothing.
    const struct { const char *name; ChartLineSteps steps; Shades want; } CASES[] = {
        { "both rows in one step", { { 6, 3 }, { { MILD }, { COLD } } }, { { 5, 8 }, { MILD, COLD } } },
        { "a vertex on the lower row", { { 6, 5 }, { { MILD }, { COLD } } },
          { { 5, 6 }, { MILD, COLD } } },
        { "a vertex on each row", { { 8, 2 }, { { MILD }, { COLD } } }, { { 3, 9 }, { MILD, COLD } } },
        { "over the lower row", { { 6, 0 }, { { MILD }, { COLD } } }, { { 5, NO_ROW }, { MILD, INK } } },
        { "over both rows", { { 0, 0 }, { { MILD }, { COLD } } }, ONE_COLOUR },
        { "under the upper row", { { 10, 5 }, { { MILD }, { COLD } } }, { { 1, 6 }, { MILD, COLD } } },
        { "under the upper row, past the plot", { { 255, 5 }, { { MILD }, { COLD } } },
          { { -244, 6 }, { MILD, COLD } } },
        { "under both rows", { { 255, 255 }, { { MILD }, { COLD } } },
          { { -244, -244 }, { MILD, COLD } } },
        { "both on one row", { { 4, 4 }, { { MILD }, { COLD } } }, { { 7, 7 }, { MILD, COLD } } },
        { "one colour", { { 6, 3 }, { { INK }, { INK } } }, ONE_COLOUR },
        { "hot as normal", { { 6, 3 }, { { INK }, { COLD } } }, { { NO_ROW, 8 }, { INK, COLD } } },
        { "normal as cold", { { 6, 3 }, { { COLD }, { COLD } } }, { { 5, NO_ROW }, { COLD, INK } } },
        { "hot as cold", { { 6, 3 }, { { MILD }, { INK } } }, { { 5, 8 }, { MILD, INK } } },
    };
    for (size_t k = 0; k < sizeof(CASES) / sizeof(CASES[0]); ++k) {
        l.line.steps = CASES[k].steps;
        draw_recorded(&l);
        expect_through(CASES[k].name, at, n, &CASES[k].want);
    }
    // A level stretch on a row is not under it: the upper one's, then the lower one's.
    static const int16_t LEVEL[] = { 50, 50, 50, 50 };
    const GPoint level[] = { GPoint(1, 6), GPoint(7, 6), GPoint(13, 6), GPoint(19, 6) };
    const int level_n = line_points(at, level, 4);
    l.line.values = LEVEL;
    l.line.steps = (ChartLineSteps){ { 5, 2 }, { { .argb = MILD }, { .argb = COLD } } };
    draw_recorded(&l);
    expect_through("level on the upper row", at, level_n, &(Shades){ { 6, 9 }, { MILD, COLD } });
    l.line.steps.under_h[0] = 8;
    l.line.steps.under_h[1] = 5;
    draw_recorded(&l);
    expect_through("level on the lower row", at, level_n, &(Shades){ { 3, 6 }, { MILD, COLD } });
    // One that hangs from the top (a metric line's Draw from: Top) is in one colour, its rows
    // counted from the top edge: 80, 20, 50 and 90 on rows 8, 2, 5 and 9.
    const GPoint hung[] = { GPoint(1, 8), GPoint(7, 2), GPoint(13, 5), GPoint(19, 9) };
    ChartLayer top = line_layer(VALUES, 4, CHART_ZERO_JOIN);
    top.from_top = 1;
    draw_recorded(&top);
    expect_through("one colour, hanging", at, line_points(at, hung, 4), &ONE_COLOUR);
}
#endif

int main(void) {
#if defined(PBL_COLOR)
    test_bars();
    test_contour_hatch();
#endif
#if defined(WW_LINE_CURVE)
    test_curved_area();
    test_curved_lines();
    test_curve_strokes();
#else
    test_straight_line();
#endif
#if defined(WW_LINE_CURVE) && defined(PBL_COLOR)
    test_contour_tail();
#endif
#if defined(PBL_COLOR)
    test_three_colours();
#endif
    if (s_failures) {
        printf("%d chart raster failure(s)\n", s_failures);
        return 1;
    }
    printf("chart raster OK\n");
    return 0;
}
