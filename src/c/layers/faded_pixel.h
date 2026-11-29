#pragma once
#include <pebble.h>
#include "../appendix/color_mix.h"

// A faded pixel (scripts/pixel-icons/README.md, Faded pixels): a pixel of a status icon the colour
// watches draw a third or two thirds of the way from what is behind the icon to its ink, beside
// its own pixels or over one, so its steps and dots look smoother. gen_watch_icons.js writes each
// drawing as a grid of its pixels, a faded pixel as its thirds, which status_row_icons.c shades
// with faded_pixel_shade; a slanted line's smoothing is faded pixels too. The black and white
// watches have no shade between ink and paper and draw a drawing's ink alone.

#if defined(PBL_COLOR)
// The colour `thirds` of the way from `paper` to `ink`, each two-bit channel rounded to the
// nearest (gcolor8_mix): a third of white ink on black paper is dark grey, two thirds light grey.
// The icon creator's previews shade the same, and its watch test draws with this header.
static inline GColor faded_pixel_shade(GColor ink, GColor paper, int thirds) {
    return (GColor){ .argb = gcolor8_mix(paper.argb, ink.argb, thirds, 3) };
}
#endif
