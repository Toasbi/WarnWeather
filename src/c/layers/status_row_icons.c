#include "status_row_icons.h"
#include "faded_pixel.h"

// Not built on aplite: its lean status row (status_row_aplite.c) draws bit masks.
#if !defined(PBL_PLATFORM_APLITE)

#include "status_pixel_icons.generated.h"

// Every status icon is drawn once for every height a bar draws it at (scripts/pixel-icons/README.md)
// and built as the watch draws it, pixel by pixel: its pixel drawing, or the old icon or a line
// drawing with its lines smoothed (the black and white watches get a file of their own where
// they draw it otherwise). Drawn 1:1, nothing is scaled; each drawing carries its size and seat
// (status_icon_size.h).
//
// A drawing's file (gen_watch_icons.js gridFile): its box's width and rows; the grid's left column
// and top row in the box, signed; the grid's width and rows; its bits a pixel, 1 or 2; then the
// grid's pixels row by row, the first in a byte's low bits: 0 blank, 1 and 2 a third and two
// thirds of the way from the paper to the ink, 3 (or 1 at one bit) the ink. It is read a few
// bytes at a time as it is drawn, so a drawing on the screen holds no heap.
#define GRID_HEAD 7
#define GRID_CHUNK 32

StatusIcon status_row_icons_load(uint8_t icon_id, int target_h) {
    StatusIcon icon = { 0, 0, 0 };
    if (target_h <= 0) { return icon; }
    const uint16_t resource = status_icon_drawing(s_status_pixel_icons, STATUS_PIXEL_ICON_COUNT,
                                                  icon_id, status_icon_rows(target_h));
    if (resource == 0) { return icon; }
    uint8_t box[2];
    if (resource_load_byte_range(resource_get_handle(resource), 0, box, sizeof(box)) != sizeof(box)) {
        return icon;
    }
    icon.resource = resource;
    icon.w = box[0];
    icon.h = box[1];
    return icon;
}

void status_row_icons_draw(GContext *ctx, StatusIcon icon, int16_t x, int16_t cap_cy,
                           StatusPaint paint) {
    if (!icon.resource) { return; }
    const ResHandle res = resource_get_handle(icon.resource);
    uint8_t buf[GRID_CHUNK];
    if (resource_load_byte_range(res, 0, buf, GRID_HEAD) != GRID_HEAD) { return; }
    const int gw = buf[4];
    const int bits = buf[6];
    const int n = gw * buf[5];
    // The box's top, its middle row on the cap centre: one row short of the box, as the seat
    // is built (status_row_icons_width).
    const int16_t left = (int16_t)(x + (int8_t)buf[2]);
    const int16_t top = (int16_t)(status_icon_top_y(cap_cy, icon.h - 1) + (int8_t)buf[3]);
#if defined(PBL_COLOR)
    const GColor shades[4] = { paint.paper, faded_pixel_shade(paint.ink, paint.paper, 1),
                               faded_pixel_shade(paint.ink, paint.paper, 2), paint.ink };
#endif
    uint32_t from = 0;   // the offset buf holds, `held` bytes of it
    size_t held = 0;
    int stroke = -1;
    for (int i = 0; i < n; i++) {
        const uint32_t bit = (uint32_t)(i * bits);
        const uint32_t at = GRID_HEAD + (bit >> 3);
        if (at >= from + held) {
            from = at;
            held = resource_load_byte_range(res, from, buf, GRID_CHUNK);
            if (held == 0) { return; }
        }
        int thirds = (buf[at - from] >> (bit & 7)) & ((1 << bits) - 1);
        if (bits == 1) { thirds *= 3; }
#if defined(PBL_COLOR)
        if (thirds == 0) { continue; }
        if (thirds != stroke) {
            graphics_context_set_stroke_color(ctx, shades[thirds]);
            stroke = thirds;
        }
#else
        // The black and white watches have no shade between the paper and the ink.
        if (thirds != 3) { continue; }
        if (stroke < 0) {
            graphics_context_set_stroke_color(ctx, paint.ink);
            stroke = thirds;
        }
#endif
        graphics_draw_pixel(ctx, GPoint(left + i % gw, top + i / gw));
    }
}

#endif
