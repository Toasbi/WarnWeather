#pragma once

#include <pebble.h>

// Draw only the parts that changed (docs/adr/0020).
//
// The window's layers are its parts. The firmware keeps the app's picture between renders, but
// one marked layer, a hidden one too, makes it clear the window and run the update proc of every
// layer that shows. So the window's root layer decides instead (paint.c root_update): it clears
// the rows of the parts marked since the last render, and only these draw, with every part whose
// rows meet theirs. The others return at once and keep their pixels.
//
// So a part that shows something new and is not marked stays as it was on screen:
//  - what one part shows changed (its data, its text): paint_mark, and only then;
//  - parts moved, came or went, or the settings changed: paint_all (main_window.c
//    render_active_view), or paint_show for one part;
//  - what a draw reads off the clock: main_window.c's minute_handler draws all once an hour.
// Nothing else marks a layer (test/architecture/c-includes.test.js).
//
// aplite draws the whole window on every mark, as it always did: its calls are the SDK's.
#if !defined(PBL_PLATFORM_APLITE)
#define PAINT_PARTS
#endif

#if defined(PAINT_PARTS)

// The window draws by parts from here on (its load), and its parts go (its unload).
void paint_start(Layer *root);
void paint_stop(void);

// A new part, and what draws it. One without: a layer inside it draws, while paint_drawing.
Layer *paint_create(GRect frame);
void paint_set_draw(Layer *part, LayerUpdateProc draw);

// What `part` shows changed. Nothing draws while it is hidden.
void paint_mark(Layer *part);

// Show or hide `part`: a change draws the whole window, and the same again does nothing.
void paint_show(Layer *part, bool shown);

// The whole window draws.
void paint_all(void);

// The rows of its frame `part` inks, where the others stay blank whatever it shows: a part that
// meets it on those alone draws without it. Its whole frame until the first call; other rows than
// before draw the whole window.
void paint_ink(Layer *part, int y, int h);

// Whether `part` draws in this render.
bool paint_drawing(const Layer *part);

#else

#define paint_start(root) ((void) 0)
#define paint_stop() ((void) 0)
#define paint_create(frame) layer_create(frame)
#define paint_set_draw(part, draw) layer_set_update_proc((part), (draw))
#define paint_mark(part) layer_mark_dirty(part)
#define paint_show(part, shown) layer_set_hidden((part), !(shown))
#define paint_all() ((void) 0)

#endif
