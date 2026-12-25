// Host test for src/c/appendix/paint.c: which parts of the window draw, and in which rows. A fake
// window of character pixels is rendered as the firmware does it, the root first, then every layer
// that shows, in the order they were added. The rule under all of it: what a render leaves on
// screen is what a full draw of the same state would (random_changes_match_a_full_draw).

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "c/appendix/paint.h"

#define W 12
#define H 60
#define PARTS_MAX 6

struct GContext { int unused; };
struct Layer {
    GRect frame;
    LayerUpdateProc update_proc;
    bool hidden;
    void *data;
};

// What a part shows: its name on some pixels of the rows it inks, others for each version.
typedef struct {
    Layer *layer;
    char name;
    int version;
    int ink_y, ink_h;   // in its frame; ink_h 0: the whole frame
} Content;

static Layer s_root;
static Content s_parts[PARTS_MAX];   // in the order they were added to the window
static int s_count;
static char s_screen[H][W];
static bool s_render_wanted;
static char s_drawn[PARTS_MAX + 1];  // the parts the last render drew, in order
static bool s_cleared[H];            // the rows it cleared
static int s_failures;

static void expect_int(const char *name, int got, int want) {
    if (got != want) { printf("FAIL %s: got %d want %d\n", name, got, want); s_failures++; }
}

static void expect_drawn(const char *name, const char *want) {
    if (strcmp(s_drawn, want) != 0) {
        printf("FAIL %s: drew \"%s\" want \"%s\"\n", name, s_drawn, want);
        s_failures++;
    }
}

// --- SDK fakes ---------------------------------------------------------------

Layer *layer_create_with_data(GRect frame, size_t data_size) {
    Layer *const layer = calloc(1, sizeof(*layer));
    layer->frame = frame;
    layer->data = calloc(1, data_size);
    return layer;
}
void *layer_get_data(const Layer *layer) { return layer->data; }
void layer_destroy(Layer *layer) { free(layer->data); free(layer); }
void layer_set_update_proc(Layer *layer, LayerUpdateProc proc) { layer->update_proc = proc; }
GRect layer_get_frame(const Layer *layer) { return layer->frame; }
GRect layer_get_bounds(const Layer *layer) {
    return GRect(0, 0, layer->frame.size.w, layer->frame.size.h);
}
bool layer_get_hidden(const Layer *layer) { return layer->hidden; }
void layer_set_hidden(Layer *layer, bool hidden) { layer->hidden = hidden; }
void layer_mark_dirty(Layer *layer) { (void) layer; s_render_wanted = true; }
void graphics_context_set_fill_color(GContext *ctx, GColor color) { (void) ctx; (void) color; }

void graphics_fill_rect(GContext *ctx, GRect rect, uint16_t radius, GCornerMask corners) {
    (void) ctx; (void) radius; (void) corners;
    expect_int("fill.full_width", rect.origin.x == 0 && rect.size.w == W, 1);
    for (int y = rect.origin.y; y < rect.origin.y + rect.size.h; y++) {
        if (y < 0 || y >= H) { continue; }
        memset(s_screen[y], '.', W);
        s_cleared[y] = true;
    }
}

// --- the window --------------------------------------------------------------

static void ink(char screen[H][W], const Content *part) {
    const GRect f = part->layer->frame;
    const int h = part->ink_h ? part->ink_h : f.size.h;
    for (int y = part->ink_y; y < part->ink_y + h; y++) {
        if (y < 0 || y >= f.size.h || f.origin.y + y < 0 || f.origin.y + y >= H) { continue; }
        for (int x = f.origin.x; x < f.origin.x + f.size.w && x < W; x++) {
            if ((x * 5 + y * 3 + part->version * 7 + part->name) % 4 == 0) {
                screen[f.origin.y + y][x] = part->name;
            }
        }
    }
}

static void part_draw(Layer *layer, GContext *ctx) {
    (void) ctx;
    for (int i = 0; i < s_count; i++) {
        if (s_parts[i].layer != layer) { continue; }
        ink(s_screen, &s_parts[i]);
        strncat(s_drawn, &s_parts[i].name, 1);
    }
}

static void window_open(void) {
    s_root = (Layer) { .frame = GRect(0, 0, W, H) };
    s_count = 0;
    paint_start(&s_root);
}

static Content *add(char name, int x, int y, int w, int h) {
    Content *const part = &s_parts[s_count++];
    *part = (Content) { .layer = paint_create(GRect(x, y, w, h)), .name = name };
    paint_set_draw(part->layer, part_draw);
    return part;
}

static void window_close(void) {
    paint_stop();
    for (int i = 0; i < s_count; i++) { layer_destroy(s_parts[i].layer); }
}

// One pass of the firmware's event loop: a render when a layer was marked. False: none was.
static bool render(void) {
    GContext ctx = {0};
    s_drawn[0] = '\0';
    memset(s_cleared, 0, sizeof(s_cleared));
    if (!s_render_wanted) { return false; }
    s_render_wanted = false;
    s_root.update_proc(&s_root, &ctx);
    for (int i = 0; i < s_count; i++) {
        Layer *const layer = s_parts[i].layer;
        if (!layer->hidden) { layer->update_proc(layer, &ctx); }
    }
    return true;
}

static bool cleared_exactly(int from, int to) {
    for (int y = 0; y < H; y++) {
        if (s_cleared[y] != (y >= from && y < to)) { return false; }
    }
    return true;
}

// Whether the screen shows what a full draw would.
static bool screen_is_right(void) {
    char want[H][W];
    memset(want, '.', sizeof(want));
    for (int i = 0; i < s_count; i++) {
        if (!s_parts[i].layer->hidden) { ink(want, &s_parts[i]); }
    }
    return memcmp(want, s_screen, sizeof(want)) == 0;
}

// --- tests -------------------------------------------------------------------

static void the_first_render_draws_the_window(void) {
    memset(s_screen, '#', sizeof(s_screen));   // what the last app left
    window_open();
    add('a', 0, 0, W, 20);
    add('b', 0, 30, W, 20);
    expect_int("first.wanted", render(), 1);
    expect_drawn("first.all", "ab");
    expect_int("first.clears_all", cleared_exactly(0, H), 1);
    expect_int("first.screen", screen_is_right(), 1);
    expect_int("first.once", render(), 0);
    window_close();
}

static void a_mark_draws_that_part_alone(void) {
    window_open();
    add('a', 0, 0, W, 20);
    Content *const b = add('b', 0, 20, W, 10);   // meets a and c, shares no row with them
    add('c', 0, 30, W, 20);
    render();
    b->version++;
    paint_mark(b->layer);
    expect_int("mark.wanted", render(), 1);
    expect_drawn("mark.alone", "b");
    expect_int("mark.clears_its_rows", cleared_exactly(20, 30), 1);
    expect_int("mark.screen", screen_is_right(), 1);
    window_close();
}

// Parts that share a row draw together, bottom first as the window has them, whichever was
// marked, and one takes the next along. Rows alone decide: a clear is the window's full width.
static void overlapping_parts_draw_together_in_order(void) {
    window_open();
    Content *const a = add('a', 0, 0, W, 12);
    add('b', 0, 11, W / 2, 10);
    Content *const c = add('c', W / 2, 20, W / 2, 10);
    add('d', 0, 40, W, 10);
    render();
    c->version++;
    paint_mark(c->layer);
    render();
    expect_drawn("overlap.from_the_top", "abc");
    expect_int("overlap.clears", cleared_exactly(0, 30), 1);
    expect_int("overlap.screen", screen_is_right(), 1);
    a->version++;
    paint_mark(a->layer);
    render();
    expect_drawn("overlap.from_the_bottom", "abc");
    expect_int("overlap.bottom.screen", screen_is_right(), 1);
    window_close();
}

static void a_hidden_part_neither_draws_nor_asks(void) {
    window_open();
    Content *const a = add('a', 0, 0, W, 20);
    Content *const b = add('b', 0, 10, W, 20);
    b->layer->hidden = true;
    render();
    b->version++;
    paint_mark(b->layer);
    expect_int("hidden.no_render", render(), 0);
    paint_show(b->layer, false);
    expect_int("hidden.hidden_again", render(), 0);
    paint_mark(a->layer);
    render();
    expect_int("hidden.its_rows_stay", cleared_exactly(0, 20), 1);

    // Shown, it has what it was marked for, and what it covers draws under it.
    paint_show(b->layer, true);
    expect_int("shown.wanted", render(), 1);
    expect_drawn("shown.all", "ab");
    expect_int("shown.screen", screen_is_right(), 1);
    paint_show(b->layer, true);
    expect_int("shown.again", render(), 0);

    paint_show(b->layer, false);
    render();
    expect_drawn("hidden.uncovers", "a");
    expect_int("hidden.screen", screen_is_right(), 1);
    window_close();
}

static void a_new_view_draws_the_window(void) {
    window_open();
    Content *const a = add('a', 0, 0, W, 20);
    Content *const b = add('b', 0, 20, W, 20);
    render();
    paint_all();
    a->layer->frame = GRect(0, 30, W, 20);
    b->layer->frame = GRect(0, 5, W, 10);
    render();
    expect_drawn("view.all", "ab");
    expect_int("view.clears_all", cleared_exactly(0, H), 1);
    expect_int("view.screen", screen_is_right(), 1);
    window_close();
}

// A part that inks only some of its frame's rows shares only those (the clock's band is taller
// than its digits and reaches into its neighbours').
static void ink_rows_keep_neighbours_apart(void) {
    window_open();
    Content *const a = add('a', 0, 0, W, 14);
    Content *const b = add('b', 0, 10, W, 20);
    Content *const c = add('c', 0, 40, W, 10);
    b->ink_y = 4;
    b->ink_h = 10;
    paint_ink(b->layer, 4, 10);
    render();
    b->version++;
    paint_mark(b->layer);
    render();
    expect_drawn("ink.alone", "b");
    expect_int("ink.clears", cleared_exactly(14, 24), 1);
    expect_int("ink.screen", screen_is_right(), 1);
    a->version++;
    paint_mark(a->layer);
    render();
    expect_drawn("ink.neighbour_alone", "a");

    paint_ink(b->layer, 4, 10);
    expect_int("ink.same_rows", render(), 0);

    // Rows outside the frame, on either side, are not the part's.
    paint_ink(c->layer, -300, 700);
    render();
    expect_drawn("ink.new_rows", "abc");
    paint_mark(c->layer);
    render();
    expect_int("ink.within_the_frame", cleared_exactly(40, 50), 1);
    paint_ink(c->layer, 500, 5);
    render();
    paint_mark(c->layer);
    render();
    expect_int("ink.none", cleared_exactly(0, 0), 1);
    window_close();
}

static void a_window_opened_again_starts_over(void) {
    window_open();
    add('a', 0, 0, W, 20);
    render();
    window_close();
    s_render_wanted = false;
    paint_all();
    expect_int("closed.no_render", render(), 0);

    window_open();
    Content *const b = add('b', 0, 0, W, 20);
    render();
    expect_drawn("reopened.all", "b");
    paint_mark(b->layer);
    render();
    expect_drawn("reopened.mark", "b");
    window_close();
}

// Random windows and changes, each render against a full draw of the same state.
static void random_changes_match_a_full_draw(void) {
    srand(20);
    int partial = 0;
    for (int window = 0; window < 300; window++) {
        window_open();
        const int parts = 2 + rand() % (PARTS_MAX - 1);
        for (int i = 0; i < parts; i++) {
            const int x = rand() % (W / 2);
            add((char) ('a' + i), x, rand() % (H - 5) - 2, 1 + rand() % (W - x), 1 + rand() % 25);
        }
        render();
        for (int step = 0; step < 40; step++) {
            for (int changes = 1 + rand() % 3; changes > 0; changes--) {
                Content *const part = &s_parts[rand() % parts];
                const int h = part->layer->frame.size.h;
                switch (rand() % 8) {
                    case 0:
                        paint_show(part->layer, part->layer->hidden);
                        break;
                    case 1:
                        part->layer->frame.origin.y = (int16_t) (rand() % (H - 5));
                        paint_all();
                        break;
                    case 2:
                        part->ink_y = rand() % h;
                        part->ink_h = 1 + rand() % h;
                        paint_ink(part->layer, part->ink_y, part->ink_h);
                        break;
                    default:
                        part->version++;
                        paint_mark(part->layer);
                }
            }
            render();
            partial += s_drawn[0] != '\0' && !cleared_exactly(0, H);
            if (!screen_is_right()) {
                printf("FAIL random.window_%d.step_%d: drew \"%s\"\n", window, step, s_drawn);
                s_failures++;
                window_close();
                return;
            }
        }
        window_close();
    }
    expect_int("random.some_drew_a_part_alone", partial > 1000, 1);
}

int main(void) {
    the_first_render_draws_the_window();
    a_mark_draws_that_part_alone();
    overlapping_parts_draw_together_in_order();
    a_hidden_part_neither_draws_nor_asks();
    a_new_view_draws_the_window();
    ink_rows_keep_neighbours_apart();
    a_window_opened_again_starts_over();
    random_changes_match_a_full_draw();
    if (s_failures) { printf("%d failure(s)\n", s_failures); return 1; }
    printf("paint_test: all passed\n");
    return 0;
}
