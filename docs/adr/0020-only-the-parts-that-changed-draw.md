# Only the parts that changed draw

The window's layers are its parts: the clock, the calendar, the graphs, the radar, Daily summary,
each status bar and the "No data" overlay. A part is marked when what it shows changed, and a
render draws the marked parts, with every part whose rows meet theirs; the others keep their
pixels. So a minute tick draws the clock. A new view or new settings draw the whole window, and so
does each hour. aplite draws as before.

## Context

- The clock's text changes 1440 times a day, and each time its mark drew the whole window. PebbleOS
  has one mark for the window, none for a layer: `layer_mark_dirty` schedules a render, and a
  render clears the window and runs the update proc of every layer that isn't hidden
  (`pebble/subsys/graphics/ui/layer.c`). A mark on a hidden layer does the same, though two
  comments in `main_window` said it costs nothing.
- One minute tick from the tick to the drawn picture, on the QEMU emulators with the `berlin`
  fixture, in million instructions:

  | | basalt | diorite | flint | emery |
  | --- | --- | --- | --- | --- |
  | 3.9.0 | 9.6 | 16.2 | 6.1 | 8.5 |
  | by parts | 4.5 | 3.2 | 1.1 | 1.2 |

  On flint and emery two thirds of 3.9.0's went into the forecast graph, which changes when a
  forecast comes. The strip counted the minutes to the rain in this fixture, so it drew with the
  clock, and on the 144 px watches the calendar it touches too. About half of what is left on
  basalt and diorite is persist reads.
- The firmware keeps the app's picture between two renders: what no layer draws stays.
- Stack and heap are short: in the heaviest setup flint had 248 B of its 2 KB stack left, and the
  64 KB watches must keep 4.5 KB of heap free.

## Decision

- **The window's root decides** (`src/c/appendix/paint.c`). Its update proc, which the firmware
  runs before the parts', clears the rows of each marked part and lets only that part draw, then
  every shown part that shares rows with one that draws, until none joins. A part draws whole,
  never half, and the parts keep the order they were made in, so what stands over another still
  does.
- **By rows, full width.** The parts are bands of the screen. Two that lie side by side draw
  together.
- **The clock's ink** (`paint_ink`). Bands reach into the clock's, which is taller than its digits.
  The clock names the rows its digits ink, so a tick doesn't take those bands along.
- **What marks what:**
  - `paint_mark` when the content of one part changed, and only then. The clock compares its text,
    a status bar and the strip their content signature (`status_sig.h`), the overlay and the health
    graph a fold of what they show. All of these are asked every minute.
  - `paint_all` when parts move, come or go and when the settings change: `render_active_view`, the
    one place that places, shows and hides the bands, starts with it. `paint_show` does it for the
    one part that comes and goes on its own, the overlay.
  - Each hour and each day, `minute_handler` draws all. That covers what a draw reads off the
    clock: the days graph's past steps, which end on the hour, the calendar's today, the date and
    week slots, and the axis hours after a change of the time zone.
- **aplite draws the whole window on every mark**, as before: there `paint.h` names the SDK's
  calls, and its image doesn't change by a byte.
- **Tests hold it.** `test/c/paint_test.c` draws parts into rows and checks who draws, in which
  order and what is cleared. `test/architecture/c-includes.test.js` lets nothing but `paint.c` mark
  a layer, and frames, shows and hides the bands in the render of a view only.

Considered and not chosen:

- **The graph kept as a bitmap** and copied on each tick: about 10 KB on basalt, which has no such
  room to spare, and it would only help the graph.
- **Clipping a draw to the clock's rows**: the graph would still compute all it draws.
- **Each part clears itself and draws alone**: parts overlap (the overlay over the graph, the
  clock's band over its neighbours'), and one that clears would wipe the other.
- **No draw on the hour**: the 24 whole draws a day are under 2 % of what 3.9.0 drew, and they
  bound how long a forgotten mark can show an old picture.
- **Columns as well as rows**: nearly every band is as wide as the screen.

## Consequences

- A part that shows something new without a mark stays as it was, for an hour at most. In 3.9.0 the
  next minute mended it. A new value that a draw reads needs its mark, or a place in the signature
  of its part.
- A signature has 16 bits, so one change in 65,536 goes unseen until the next one or the hour. The
  status bars' marks already relied on it.
- Each part takes 16 B more of the heap, and the image grows by 0.9 to 1 KB. The deepest path on the
  stack is still a whole draw.
- The countdown clock (emery) draws the bar that counts, once a second, and not the window.
