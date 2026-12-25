// The includes stay above the guard: waf's dependency scanner does not evaluate macros
// (night_light.c), and including a header emits no code, so aplite compiles this file to an
// empty object.
#include <pebble.h>
#include "paint.h"
#include "theme.h"

#if defined(PAINT_PARTS)

// A part's state, kept in its layer.
typedef struct {
    LayerUpdateProc draw;
    Layer *next;
    int16_t ink_y, ink_h;   // the rows it inks (paint_ink); ink_h 0: its whole frame
    bool marked;            // since the last render
    bool drawing;           // in this render
} Part;

static Layer *s_root;    // NULL while there is no window to draw
static Layer *s_first;   // the parts, last made first
static bool s_all;       // the next render draws the whole window

static Part *part_of(const Layer *layer) {
    return layer_get_data(layer);
}

static void part_update(Layer *layer, GContext *ctx) {
    const Part *const part = part_of(layer);
    if (part->drawing && part->draw) { part->draw(layer, ctx); }
}

// The screen's rows `layer` inks, as a rect of the window's width `w`.
static GRect rows_of(const Layer *layer, int16_t w) {
    const Part *const part = part_of(layer);
    const GRect frame = layer_get_frame(layer);
    int top = 0;
    int end = frame.size.h;
    if (part->ink_h > 0) {
        if (part->ink_y > top) { top = part->ink_y; }
        if (part->ink_y + part->ink_h < end) { end = part->ink_y + part->ink_h; }
        if (end < top) { end = top; }
    }
    return GRect(0, frame.origin.y + top, w, end - top);
}

// Whether a part that draws inks one of `rows`.
static bool meets_drawn(GRect rows) {
    for (const Layer *layer = s_first; layer; layer = part_of(layer)->next) {
        if (!part_of(layer)->drawing) { continue; }
        const GRect drawn = rows_of(layer, rows.size.w);
        if (rows.origin.y < drawn.origin.y + drawn.size.h
                && drawn.origin.y < rows.origin.y + rows.size.h) {
            return true;
        }
    }
    return false;
}

// The window's root, which the firmware draws before the parts: pick the parts that draw, and
// clear what is under them. A part draws whole, so it takes along each part it shares rows with.
static void root_update(Layer *root, GContext *ctx) {
    const GRect bounds = layer_get_bounds(root);
    graphics_context_set_fill_color(ctx, theme_bg());
    if (s_all) { graphics_fill_rect(ctx, bounds, 0, GCornerNone); }
    for (Layer *layer = s_first; layer; layer = part_of(layer)->next) {
        part_of(layer)->drawing = s_all;
    }
    for (bool more = !s_all; more;) {
        more = false;
        for (Layer *layer = s_first; layer; layer = part_of(layer)->next) {
            Part *const part = part_of(layer);
            if (part->drawing || layer_get_hidden(layer)) { continue; }
            const GRect rows = rows_of(layer, bounds.size.w);
            if (!part->marked && !meets_drawn(rows)) { continue; }
            part->drawing = more = true;
            graphics_fill_rect(ctx, rows, 0, GCornerNone);
        }
    }
    for (Layer *layer = s_first; layer; layer = part_of(layer)->next) {
        part_of(layer)->marked = false;
    }
    s_all = false;
}

void paint_start(Layer *root) {
    s_root = root;
    layer_set_update_proc(root, root_update);
    paint_all();
}

void paint_stop(void) {
    s_root = NULL;
    s_first = NULL;
}

Layer *paint_create(GRect frame) {
    Layer *const layer = layer_create_with_data(frame, sizeof(Part));
    *part_of(layer) = (Part) { .next = s_first };
    s_first = layer;
    layer_set_update_proc(layer, part_update);
    return layer;
}

void paint_set_draw(Layer *part, LayerUpdateProc draw) {
    part_of(part)->draw = draw;
}

void paint_mark(Layer *part) {
    part_of(part)->marked = true;
    if (!layer_get_hidden(part)) { layer_mark_dirty(part); }
}

void paint_show(Layer *part, bool shown) {
    if (layer_get_hidden(part) != shown) { return; }
    layer_set_hidden(part, !shown);
    paint_all();
}

void paint_all(void) {
    s_all = true;
    if (s_root) { layer_mark_dirty(s_root); }
}

void paint_ink(Layer *layer, int y, int h) {
    Part *const part = part_of(layer);
    if (part->ink_y == y && part->ink_h == h) { return; }
    part->ink_y = (int16_t) y;
    part->ink_h = (int16_t) h;
    paint_all();
}

bool paint_drawing(const Layer *part) {
    return part_of(part)->drawing;
}

#endif  // PAINT_PARTS
