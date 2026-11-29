# Status icons as pixel grids

A status icon is a grid of its pixels as the watch draws it, which the watch reads from its
resource a few bytes at a time as it draws. A shown icon holds no heap. This replaces the files
[ADR 0008](0008-status-icons-in-fewer-bytes.md) writes and how the watch loads them.

## Context

- The watch held each shown status icon's PDC file on its heap until the icon went. A status row
  holds up to three, the On demand bar up to eight. A PDC pays 9 bytes a line and 4 a point, so a
  pixel drawing cost what its runs cost: on basalt 169 B an icon at 11 rows and 207 B at 13, on the
  Pebble Time 2 up to 566 B.
- ADR 0008 packed those runs as tightly as it found, and the icon creator's Fitted strokes, which
  draws a size with wider lines and fixes, saved 3.5 % over all sizes at best (measured
  2026-11-29). A pixel drawing's file is smaller as its pixels.
- 43 of the 153 sizes are kept lines the colour watches smooth: their look is the firmware's
  line drawing, not their points. `scripts/pixel-icons/pebble-draw.js`, a port of PebbleOS'
  1 px line drawing that matched the Pebble Time 2 emulator pixel for pixel (its test), was
  taken out of the repo in b5e892f3 and comes back for this.

## Decision

- **Each drawing is built as the watch draws it, pixel by pixel** (`gen_watch_icons.js`): a pixel
  drawing's pixels, or an Old or Drawing size's kept lines drawn as the colour watches draw them
  (Wu's line, smoothed), its faded pixels over either. The black and white watches' drawing: the
  pixels, or an Old size's lines as they draw them (Bresenham's line).
- **The file** (`PX_*.grid`, a raw resource): the box's width and rows, the smallest grid round
  what the drawing lights (its left and top in the box, signed, as a faded pixel may lie at -1;
  its width and rows), the bits a pixel, then the grid's pixels row by row: 2 bits each (blank, a
  third, two thirds, the ink), or 1 when the drawing is all ink.
- **The black and white watches draw a file's ink alone.** One file serves all three 144 px
  watches where that is their drawing; where it is not (a Drawing size's pixels, an Old size's
  lines unsmoothed, a faded pixel on an ink pixel, which they draw as ink) they get a file of
  their own (`_BW`, 1 bit a pixel).
- **The watch reads the drawing as it draws it** (`status_row_icons.c`): a drawing is its
  resource and its box (`StatusIcon`, 4 bytes, held by value where a PDC pointer was), and each
  draw reads the file 32 bytes at a time and paints each pixel: the ink, or on the colour watches
  a third or two thirds of the way from the paper to the ink (`faded_pixel_shade`), as the
  firmware blends a smoothed line and as faded pixels were painted. The layout keeps its
  convention: an icon is laid out a column and a row short of its box.
- `pixel-paths.js`, which wrote a drawing's pixels as PDC paths in as few bytes as it found, goes.

Considered and not chosen:

- **The icon creator's Fitted strokes for every size**: lines wider than a pixel draw soft edges
  that each cost a fix; over WarnWeather's 153 sizes it came out larger on most, 3.5 % smaller at
  best taken where it wins.
- **Loading the grid onto the heap**, as the PDC was: simpler, but each shown icon still held
  40 to 90 bytes; read from the resource, it holds none, and the resource is read a few bytes at
  a time on the stack.
- **Keeping PDCs for the 43 smoothed sizes**: two formats and two draw paths on the watch for a
  look the build can draw itself.
- **Runs instead of single pixels** (graphics_draw_line per run of one shade): fewer calls, more
  code; an icon is 50 to 200 pixels.

## Consequences

- **The heap**, on the emulator in dev builds through the heavy fixture (`fixtures/heap-heaviest.json`
  at launch, three flicks, Quick View on and off, then the launcher, which ends the face and has
  the firmware log its high-water mark): basalt used 5,276 B at its peak before and 3,864 and
  3,944 B in two runs after, its lowest free heap 7,356 B before and 8,696 to 8,776 B after;
  diorite 4,928 B before and 3,864 B after, its lowest free heap 9,920 B before and 11,056 B
  after.
- **The files**, all sizes of a watch together: basalt 11,268 to 2,427 B, diorite and flint
  7,556 to 2,052 B, the Pebble Time 2 23,344 to 5,670 B; the largest 566 to 111 B. 175 files where
  there were 195, 22 of them the black and white watches' own where there were 42. The resource
  packs: basalt 20,045 to 11,342 B, diorite and flint 11,765 to 6,340 B, emery 35,654 to 18,052 B.
- **The image**: basalt 8 B and diorite and flint 76 B smaller (`mise check-64k-size`): the
  reading and painting code costs no more than painting the PDC's commands did.
- **The look is the same.** Each of the 213 drawings the watches had (every size on the colour,
  the black and white and the Pebble Time 2 watches), the old PDC drawn by `pebble-draw.js`, is
  the new file's, pixel for pixel and box for box. On the emulators, 24 screenshots (the heavy
  fixture's three screens, `berlin-health-all`, `rainy` and `condition`, on basalt, diorite,
  emery and flint) match the ones before the change pixel for pixel; with a third shaded as the
  ink instead, the same basalt and emery screens differ in 39 and 64 pixels.

- `test/pixel-icons.test.js` holds every committed file to its size: the colour watches' to its
  pixels and faded pixels (or its kept lines smoothed, its faded pixels over them), the black and
  white watches' ink to their drawing. `test/pixel-draw.test.js` holds the line drawing to the
  emulator's.
- Painted at draw time, a drawing no longer needs reloading for another paint; the caches still
  reload on a theme change, which is cheap now.
- In a paint other than the theme's (a highlight box, the Bluetooth icon's blue or red), a pixel
  where two smoothed lines overlap is shaded from the paper once, where the firmware blended the
  second line over the first: a channel may differ by a step there. Both themes come out alike.
