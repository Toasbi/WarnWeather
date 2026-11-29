#pragma once
#include <pebble.h>
#include "../appendix/status_line.h"
#include "../appendix/theme.h"
#include "status_icon_size.h"

// Not built on aplite: its lean status row (status_row_aplite.c) draws bit masks.

// What a status cell's glyph and text draw in, and what is behind them: the paper a status
// icon's faded pixels shade towards (faded_pixel.h). A highlight box hands back its own
// (status_highlight_paint).
typedef struct {
    GColor ink;
    GColor paper;
} StatusPaint;

// The theme's foreground on its background: a cell without a box, and every drawing as loaded.
static inline StatusPaint status_paint_theme(void) {
    return (StatusPaint){ theme_fg(), theme_bg() };
}

// A status icon's drawing: its resource, a grid of pixels (scripts/pixel-icons/README.md), and
// its box as the file's head gives it. It holds no heap: the drawing is read from the resource
// as it is drawn. A resource of 0 is no drawing.
typedef struct {
    uint16_t resource;
    uint8_t w;   // the box's width: as wide as the ink
    uint8_t h;   // the box's rows: the blank ones above and below the ink seat it
} StatusIcon;

// Icon id → its drawing for the box a bar's icon height `target_h` paints (status_icon_size.h),
// or no drawing when the id has none (NONE, the DRAWN_* sentinels, the text-only ids, a resource
// that does not read). No drawing degrades the slot to text only; never suppress the value for
// it. The drawing carries its own size and seat.
StatusIcon status_row_icons_load(uint8_t icon_id, int target_h);

// The width the row lays a drawing out at: a column less than its box, the convention the seat
// (status_icon_top_y) and the text gap are built on; 0 for no drawing.
static inline int16_t status_row_icons_width(StatusIcon icon) {
    return icon.resource ? (int16_t)(icon.w - 1) : 0;
}

// Draw a drawing `paint`ed, its left edge at `x`, its box centred on the digits' cap centre
// `cap_cy` as its seat says (status_icon_size.h): its ink pixels in the ink, and on the colour
// watches its other pixels shaded a third or two thirds of the way from the paper to the ink
// (faded_pixel.h), where its faded pixels and its smoothed lines lie. The black and white
// watches draw its ink alone.
void status_row_icons_draw(GContext *ctx, StatusIcon icon, int16_t x, int16_t cap_cy,
                           StatusPaint paint);
