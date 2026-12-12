// Host raster of the chart engine (appendix/chart.c, over hatch.c and the theme's own accessors
// in theme.c, which read the theme from a fake config): each case draws one layer onto a small
// canvas through the SDK calls the engine makes, and compares every pixel with the picture the
// watch draws. The canvas models those calls pixel for pixel: a rect fills its whole pixels, a
// pixel is one, and a 1 px line runs from end to end, both ends in. Any other drawing call fails
// the case, so a picture holds everything the layer drew. Built as basalt and emery are: colour
// watches with the light polarity and the line styles.
#include <stdio.h>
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

void graphics_fill_rect(GContext *ctx, GRect rect, uint16_t corner_radius, GCornerMask corner_mask) {
    (void) ctx;
    if (corner_radius != 0 || corner_mask != GCornerNone) { unmodelled("a rounded rect"); }
    for (int y = rect.origin.y; y < rect.origin.y + rect.size.h; ++y) {
        for (int x = rect.origin.x; x < rect.origin.x + rect.size.w; ++x) { plot(x, y, s_fill); }
    }
}

void graphics_draw_pixel(GContext *ctx, GPoint point) {
    (void) ctx;
    plot(point.x, point.y, s_stroke);
}

void graphics_draw_line(GContext *ctx, GPoint p0, GPoint p1) {
    (void) ctx;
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

static ChartLayer bars(const ChartColorStop *stops, int num_stops, bool gaps, bool from_top) {
    return (ChartLayer){ CHART_LAYER_BARS, .from_top = from_top, .bars = {
        .values = BAR_VALUES, .stops = stops, .lo = 0, .hi = 100, .count = 4,
        .num_stops = (uint8_t) num_stops, .gaps = gaps } };
}

// The dark colour theme's tiered bars with gaps (the forecast's over its fill): a ring of the
// background a pixel wide on each side and a row past the free end, under the bar, and no
// outline. The anchored end stays open.
static const char *const DARK_GAPS[CANVAS_H] = {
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
static const char *const DARK_GAPS_HANGING[CANVAS_H] = {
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

// The dark colour theme's bars of one colour, or without gaps: the bars alone.
static const char *const DARK_ONE_TIER[CANVAS_H] = {
    "...........................",
    ".........111...............",
    ".........111...............",
    ".........111...............",
    ".........111.........111...",
    ".........111.........111...",
    ".........111.........111...",
    ".........111.........111...",
    "...111...111.........111...",
    "...111...111.........111...",
    "...111...111.........111...",
    "...........................",
};

static const char *const DARK_NO_GAPS[CANVAS_H] = {
    "...........................",
    ".........555...............",
    ".........555...............",
    ".........444...............",
    ".........444.........444...",
    ".........333.........333...",
    ".........333.........333...",
    ".........222.........222...",
    "...222...222.........222...",
    "...111...111.........111...",
    "...111...111.........111...",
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
    ChartLayer l = bars(FIVE_TIERS, 5, true, false);
    draw(THEME_DARK, &l);
    expect_picture("dark, tiered bars with gaps", DARK_GAPS);
    l = bars(FIVE_TIERS, 5, true, true);
    draw(THEME_DARK, &l);
    expect_picture("dark, tiered bars with gaps, hanging", DARK_GAPS_HANGING);
    l = bars(ONE_TIER, 1, true, false);
    draw(THEME_DARK, &l);
    expect_picture("dark, bars of one colour with gaps", DARK_ONE_TIER);
    l = bars(FIVE_TIERS, 5, false, false);
    draw(THEME_DARK, &l);
    expect_picture("dark, tiered bars without gaps", DARK_NO_GAPS);
    l = bars(FIVE_TIERS, 5, false, false);
    draw(THEME_LIGHT, &l);
    expect_picture("light, tiered bars", LIGHT_BARS);
    l = bars(BW_BARS, 1, false, false);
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
}

int main(void) {
    test_bars();
    test_contour_hatch();
    if (s_failures) {
        printf("%d chart raster failure(s)\n", s_failures);
        return 1;
    }
    printf("chart raster OK\n");
    return 0;
}
