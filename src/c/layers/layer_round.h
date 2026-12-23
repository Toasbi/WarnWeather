#pragma once
#include <pebble.h>

#if defined(PBL_ROUND)
#include "c/appendix/round_screen.h"

// round: the columns the circle leaves ink on rows `y0` to `y1` of `layer`, in the layer's own
// coordinates and within its bounds: the first in `*left`, the last in `*right`. For what a layer
// draws nearer the screen's top or bottom than the rows its frame was cut to the circle on
// (windows/layout_round.c frame_of): the graphs' hour labels.
static inline void layer_round_span(const Layer *layer, int y0, int y1, int *left, int *right) {
    const GPoint at = layer_convert_point_to_screen(layer, GPointZero);
    const int inset = round_inset_box(PBL_DISPLAY_WIDTH, at.y + y0, at.y + y1);
    const int w = layer_get_bounds(layer).size.w;
    *left = inset > at.x ? inset - at.x : 0;
    *right = PBL_DISPLAY_WIDTH - 1 - inset - at.x;
    if (*right > w - 1) { *right = w - 1; }
}
#endif
