// Host tests for layers/clock_glyphs.c: the clock's glyph images, which stay loaded between
// draws while the heap has room. Over a fake SDK: images made of every alpha level in a shuffled
// palette, as the SDK may pack them, a heap that counts them, and a screen to compare with what
// the firmware's own blending (GCompOpSet) would have drawn. Built for basalt and for emery,
// whose kept images take a byte a pixel.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include <pebble.h>
#include "c/appendix/config.h"

enum {
    RESOURCE_ID_CLOCK_ROBOTO_0 = 100, RESOURCE_ID_CLOCK_ROBOTO_10 = 110,
    RESOURCE_ID_CLOCK_BITHAM_0 = 200, RESOURCE_ID_CLOCK_BITHAM_10 = 210,
};
#include "c/layers/clock_glyphs.c"

static int s_failures;
static void expect(const char *name, long got, long want) {
    if (got != want) { printf("FAIL %s: got %ld want %ld\n", name, got, want); s_failures++; }
}

// ── The settings the clock's colours come from ───────────────────────────────────────────
static Config s_config;
const Config *config_get(void) { return &s_config; }

// ── The heap and the images on it ────────────────────────────────────────────────────────
struct GBitmap {
    GSize size;
    GBitmapFormat format;
    uint16_t row;
    GColor palette[4];
    int bytes;
    uint8_t data[];
};
enum { PLENTY = 40000, HEADER = 40 };
#if defined(PBL_PLATFORM_EMERY)
enum { PER_GLYPH = 2 };   // the allocations a glyph takes: emery's image, and its copy
#else
enum { PER_GLYPH = 1 };
#endif
static int s_heap, s_heap_low;   // free now, and the least since reset()
static int s_loads, s_live, s_live_most;
static int s_fail_from;          // allocations before they start to fail; negative: none fails
static int s_fail_count;         // how many fail from there

static GBitmap *make(GSize size, GBitmapFormat format) {
    const int row = format == GBitmapFormat8Bit ? size.w : (size.w + 3) / 4;
    const int bytes = HEADER + row * size.h;
    if (s_fail_from == 0 && s_fail_count > 0) { s_fail_count--; return NULL; }
    if (s_fail_from > 0) { s_fail_from--; }
    if (bytes > s_heap) { return NULL; }
    GBitmap *bitmap = calloc(1, sizeof(GBitmap) + (size_t)(row * size.h));
    bitmap->size = size;
    bitmap->format = format;
    bitmap->row = (uint16_t)row;
    bitmap->bytes = bytes;
    s_heap -= bytes;
    if (s_heap < s_heap_low) { s_heap_low = s_heap; }
    if (++s_live > s_live_most) { s_live_most = s_live; }
    return bitmap;
}

// The glyph a resource holds, and the alpha level of its pixel (x, y): every glyph its own
// pattern of all four levels.
static const ClockGlyph *glyph_of(uint32_t id, int *ink_h) {
    const bool roboto = id < RESOURCE_ID_CLOCK_BITHAM_0;
    *ink_h = roboto ? CLOCK_GLYPHS_ROBOTO_INK_H : CLOCK_GLYPHS_BITHAM_INK_H;
    return roboto ? &CLOCK_GLYPHS_ROBOTO[id - RESOURCE_ID_CLOCK_ROBOTO_0]
                  : &CLOCK_GLYPHS_BITHAM[id - RESOURCE_ID_CLOCK_BITHAM_0];
}
static int alpha_at(uint32_t id, int x, int y) {
    return (int)((id * 7 + (uint32_t)(x * 5 + y * 3 + x * y)) % 4);
}

GBitmap *gbitmap_create_with_resource(uint32_t id) {
    int ink_h;
    const ClockGlyph *g = glyph_of(id, &ink_h);
    GBitmap *bitmap = make((GSize){ g->w, (int16_t)ink_h }, GBitmapFormat2BitPalette);
    if (!bitmap) { return NULL; }
    s_loads++;
    // Entry k holds alpha level (k + id) % 4, the colour bits white as the generator's.
    for (uint32_t k = 0; k < 4; k++) {
        bitmap->palette[k].argb = (uint8_t)((((k + id) % 4) << 6) | 0x3F);
    }
    for (int y = 0; y < ink_h; y++) {
        for (int x = 0; x < g->w; x++) {
            const uint32_t k = ((uint32_t)alpha_at(id, x, y) + 4 - id % 4) % 4;
            bitmap->data[y * bitmap->row + x / 4] |= (uint8_t)(k << (6 - 2 * (x % 4)));
        }
    }
    return bitmap;
}
GBitmap *gbitmap_create_blank(GSize size, GBitmapFormat format) { return make(size, format); }
void gbitmap_destroy(GBitmap *bitmap) {
    s_heap += bitmap->bytes;
    s_live--;
    free(bitmap);
}
GRect gbitmap_get_bounds(const GBitmap *b) { return GRect(0, 0, b->size.w, b->size.h); }
GBitmapFormat gbitmap_get_format(const GBitmap *b) { return b->format; }
GColor *gbitmap_get_palette(const GBitmap *b) { return (GColor *)b->palette; }
uint8_t *gbitmap_get_data(const GBitmap *b) { return (uint8_t *)b->data; }
uint16_t gbitmap_get_bytes_per_row(const GBitmap *b) { return b->row; }
size_t heap_bytes_free(void) { return (size_t)s_heap; }

// ── The screen, and what it has to show ──────────────────────────────────────────────────
enum { W = 200, H = 60 };
static uint8_t s_screen[H][W];
static int s_drawn;   // images drawn since the last draw()

void graphics_context_set_compositing_mode(GContext *ctx, GCompOp mode) {
    (void)ctx;
    expect("mode", mode, GCompOpAssign);
}
void graphics_draw_bitmap_in_rect(GContext *ctx, const GBitmap *b, GRect r) {
    (void)ctx;
    expect("rect.w", r.size.w, b->size.w);
    expect("rect.h", r.size.h, b->size.h);
    for (int y = 0; y < r.size.h; y++) {
        for (int x = 0; x < r.size.w; x++) {
            const uint8_t *row = b->data + y * b->row;
            s_screen[r.origin.y + y][r.origin.x + x] = b->format == GBitmapFormat8Bit
                ? row[x] : b->palette[(row[x / 4] >> (6 - 2 * (x % 4))) & 3].argb;
        }
    }
    s_drawn++;
}

// The firmware's blend of `src` over `dst` at alpha level `a`: its lookup table, indexed by
// alpha, the screen's channel and the image's (PebbleOS, 8_bit/bitblt_private.c).
static uint8_t blended(uint8_t src, uint8_t dst, int a) {
    static const uint8_t LUMINANCE[64] = {
        0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 0, 0, 1, 1, 1, 1, 1, 2, 1, 2, 2, 2, 2, 2, 3, 3,
        0, 1, 1, 2, 0, 1, 2, 2, 1, 1, 2, 3, 1, 2, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3,
    };
    uint8_t out = 0xC0;
    for (int s = 0; s < 6; s += 2) {
        out |= (uint8_t)(LUMINANCE[a << 4 | ((dst >> s) & 3) << 2 | ((src >> s) & 3)] << s);
    }
    return out;
}

// Draw `text` in `font` and `ink` and compare the screen with the digits blended by the
// firmware, up to the first `digits` of them. Returns how many images it loaded.
static int draw_digits(const char *name, int font, const char *text, uint8_t ink, int digits) {
    static uint8_t want[H][W];
    const uint32_t first = font == TIME_FONT_ROBOTO ? RESOURCE_ID_CLOCK_ROBOTO_0
                                                    : RESOURCE_ID_CLOCK_BITHAM_0;
    const bool light = s_config.theme == 1 || s_config.theme == 3, bw = s_config.theme >= 2;
    const uint8_t ground = light ? 0xFF : 0xC0;
    memset(s_screen, ground, sizeof(s_screen));
    memset(want, ground, sizeof(want));
    int pen = 4;
    for (int n = 0; n < digits; n++) {
        const uint32_t id = first + (uint32_t)(text[n] == ':' ? 10 : text[n] - '0');
        int ink_h;
        const ClockGlyph *g = glyph_of(id, &ink_h);
        for (int y = 0; y < ink_h; y++) {
            for (int x = 0; x < g->w; x++) {
                int a = alpha_at(id, x, y);
                if (bw) { a = a >= 2 ? 3 : 0; }
                want[5 + y][pen + g->lsb + x] = blended(ink, ground, a);
            }
        }
        pen += g->adv;
    }
    const int before = s_loads;
    s_drawn = 0;
    clock_glyphs_draw(NULL, (int16_t)font, text, GPoint(4, 5), (GColor){ .argb = ink });
    char what[80];
    snprintf(what, sizeof(what), "%s \"%s\" pixels", name, text);
    expect(what, memcmp(s_screen, want, sizeof(want)), 0);
    snprintf(what, sizeof(what), "%s \"%s\" digits", name, text);
    expect(what, s_drawn, digits);
    return s_loads - before;
}
static int draw(const char *name, int font, const char *text, uint8_t ink) {
    return draw_digits(name, font, text, ink, (int)strlen(text));
}

static void reset(int heap) {
    clock_glyphs_release();
    expect("nothing left on the heap", s_live, 0);
    s_heap = s_heap_low = heap;
    s_live_most = 0;
    s_fail_from = -1;
    s_fail_count = 0;
    s_config.theme = 0;
}

int main(void) {
    const uint8_t white = 0xFF, orange = 0xF5;

    // Each glyph of the text loads once, and only what a later text brings loads again.
    reset(PLENTY);
    expect("first", draw("first", TIME_FONT_ROBOTO, "12:34", white), 5);
    expect("same", draw("same", TIME_FONT_ROBOTO, "12:34", white), 0);
    expect("minute", draw("minute", TIME_FONT_ROBOTO, "12:35", white), 1);
    expect("minute.kept", s_live, 5);
    expect("shown already", draw("shown already", TIME_FONT_ROBOTO, "12:32", white), 0);
    expect("shown already.kept", s_live, 4);
    expect("one image, four digits", draw("one image", TIME_FONT_ROBOTO, "11:11", white), 0);
    expect("one image.kept", s_live, 2);
    expect("hour", draw("hour", TIME_FONT_ROBOTO, "12:59", white), 3);
    expect("shorter", draw("shorter", TIME_FONT_ROBOTO, "1:00", white), 1);
    expect("shorter.kept", s_live, 3);

    // Another colour, theme or face loads all of them again; the pixels stay the firmware's.
    expect("colour", draw("colour", TIME_FONT_ROBOTO, "1:00", orange), 3);
    s_config.theme = 1;
    expect("light", draw("light", TIME_FONT_ROBOTO, "1:00", orange), 3);
    s_config.theme = 0;
    expect("dark", draw("dark", TIME_FONT_ROBOTO, "1:00", white), 3);
    s_config.theme = 2;
    expect("bw", draw("bw", TIME_FONT_ROBOTO, "1:00", white), 3);
    s_config.theme = 3;
    expect("bw-light", draw("bw-light", TIME_FONT_ROBOTO, "1:00", 0xC0), 3);
    expect("bitham", draw("bitham", TIME_FONT_BITHAM, "1:00", 0xC0), 3);
    expect("bitham.kept", s_live, 3);
    for (int n = 0; n < 2 * 64; n++) {
        s_config.theme = (uint8_t)(n / 64);   // on black, then on white
        draw("every colour", TIME_FONT_BITHAM, "23:58", (uint8_t)(0xC0 | n % 64));
    }

    // A face without images, and the end of the clock, free them.
    expect("roboto has images", clock_glyphs_face(TIME_FONT_ROBOTO), true);
    expect("and keeps what is loaded", s_live > 0, true);
    expect("leco has none", clock_glyphs_face(TIME_FONT_LECO), false);
    expect("leco.kept", s_live, 0);
    reset(PLENTY);

    // No room: every digit still draws, one glyph at a time.
    reset(HEAP_ROOM);
    expect("tight", draw("tight", TIME_FONT_ROBOTO, "12:34", white), 5);
    expect("tight again", draw("tight again", TIME_FONT_ROBOTO, "12:34", white), 5);
    expect("tight.kept", s_live, 0);
    expect("tight.most", s_live_most, PER_GLYPH);

    // Room for some: as many stay as leave it, and the same ones the next time.
    reset(PLENTY);
    draw("two", TIME_FONT_ROBOTO, "12", white);
    const int two = PLENTY - s_heap;
    reset(HEAP_ROOM + two);
    expect("some", draw("some", TIME_FONT_ROBOTO, "12:34", white), 5);
    expect("some.kept", s_live, 2);
    expect("some again", draw("some again", TIME_FONT_ROBOTO, "12:34", white), 3);
    expect("some again.kept", s_live, 2);

    // The heap gets tight later: the next draw frees them all.
    reset(PLENTY);
    draw("later", TIME_FONT_ROBOTO, "12:34", white);
    s_heap -= PLENTY - HEAP_ROOM;
    expect("later.tight", draw("later tight", TIME_FONT_ROBOTO, "12:34", white), 5);
    expect("later.kept", s_live, 0);
    s_heap += PLENTY - HEAP_ROOM;

    // An allocation that fails beside kept images works once they are freed, wherever it fails.
    for (int at = 0; at < 12; at++) {
        reset(PLENTY);
        draw("fails", TIME_FONT_ROBOTO, "12:34", white);
        s_fail_from = at;
        s_fail_count = 1;
        draw("fails once", TIME_FONT_ROBOTO, "56:78", white);
        expect("fails.used", s_fail_count, at < 4 * PER_GLYPH ? 0 : 1);   // the colon stays
    }

    // One that fails even then ends the digits there: a cut-short time, not a wrong one.
    reset(PLENTY);
    s_fail_from = 2 * PER_GLYPH;
    s_fail_count = 100;
    draw_digits("cut short", TIME_FONT_ROBOTO, "21:11", white, 2);
    s_fail_count = 0;
    draw("whole again", TIME_FONT_ROBOTO, "21:11", white);

    reset(PLENTY);
    if (s_failures == 0) { printf("clock_glyphs: all tests passed\n"); }
    return s_failures != 0;
}
