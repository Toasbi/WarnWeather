#pragma once

#include <pebble.h>

// Anti-aliased clock digits for the colour screens.
//
// The firmware's fonts are 1-bit, so on a colour screen the big clock digits step at every
// curve. Here the Roboto and Bitham faces draw from pre-rendered glyph images instead
// (scripts/gen-clock-glyphs.py): each glyph pixel carries one of the four GColor8 alpha levels
// in a 2-bit palette. As an image loads, each level becomes its colour on the theme's background,
// the one the firmware's own blending gives, so the digits then draw as plain copies. LECO stays
// on the system font — a segment face has no curves to smooth.
//
// PBL_COLOR only (the capability macro: a 1-bit screen has no alpha to blend with), so on the
// B/W platforms this header declares nothing, clock_glyphs.c compiles to an empty unit, and
// every call site is guarded the same way.
#if defined(PBL_COLOR)

// Whether `time_font` draws through the glyph images: Roboto and Bitham, not LECO. Their ink
// heights, which the layout solver seats the band with, are in clock_glyphs_ink.h. Asked at every
// refresh (time_layer_refresh), so a font without images frees the ones still loaded.
bool clock_glyphs_face(int16_t time_font);

// Pen advance of `text` in pixels: the digits' width for centring and for the AM/PM label.
int16_t clock_glyphs_width(int16_t time_font, const char *text);

// Draw `text` ('0'-'9' and ':' — anything else is skipped) with the pen starting at
// origin.x and the digits' first inked row at origin.y, in `color` on the theme's background,
// the only thing that may be under them — anti-aliased, except in a B&W theme (theme_is_bw()),
// where the edges snap to 1-bit like a B&W watch's.
//
// The image of each glyph in `text` stays loaded for the next draw, so most minutes load one
// digit at most. That takes up to 1.3 KB of heap on basalt and 2 KB on emery, and only while
// enough stays free (HEAP_ROOM): else a glyph loads, draws and is freed before the next, 0.3 KB
// at a time on basalt. A glyph that fails to load even then ends the digits there for this
// frame (no crash): the clock is cut short, never drawn with a gap that a later glyph could make
// read as a wrong time.
void clock_glyphs_draw(GContext *ctx, int16_t time_font, const char *text, GPoint origin,
                       GColor color);

// Free the images clock_glyphs_draw keeps loaded.
void clock_glyphs_release(void);

#endif
