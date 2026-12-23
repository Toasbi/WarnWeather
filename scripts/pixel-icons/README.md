# Pixel icons

The status icons (weather, weather values, the sun and moon, phone and health, Bluetooth and quiet
time) and the rain alert's icons, drawn once for every box the watch draws them in. A drawing the watch shows
at its own size is crisp: nothing gets scaled, so no line lands between two pixels and turns grey.
Each drawing carries its size and its seat: the watch centres it on the text and knows nothing
else about it ([ADR 0006](../../docs/adr/0006-status-icons-carry-their-size-and-seat.md)). The icon
set of the icon creator (WarnWeatherTools) draws them all, each icon from one shape at every size
([ADR 0019](../../docs/adr/0019-one-shape-per-status-icon.md)).

| File | What it does |
|---|---|
| `resources/pixel-icons.json` | The source of truth: every drawing of every icon, its pixels and faded pixels, its size and seat drawn in. The watch draws these and nothing else |
| `icons.json` | The icons: each one's key and the watch icon ids its drawings serve |
| `gen_watch_icons.js` | Builds the drawings into the watch |
| `THIRD_PARTY.md` | The licences of the two icon libraries some drawings started from |

## Changing an icon

1. **Change its shape** in WarnWeatherTools, `icon-creator/server/domain/icon-set/shapes/`, and draw
   it into this checkout, in `icon-creator/`: `node scripts/icon-set/draw-icon-set.ts --app <this
   checkout> <KEY>`. `check-icon-set.ts` there, called the same way, measures every drawing. The
   command writes `resources/pixel-icons.json`; a size edited by hand there, or exported from the
   creator's editor, holds until it draws that icon again. A drawing is keyed by its watch family
   and box: `basalt-11` is the 144 px watches' 11-row box, `emery-17`
   the Pebble Time 2's 17-row one (Which boxes, below). Its `pixels` are the box's rows, `#` for a
   lit pixel and `.` for a blank one: how tall the ink is, is the icon's size; the blank rows above
   and below it are its seat. The box has an odd number of rows, so it has a middle row the watch
   puts on the text's cap centre; it may be taller than the bar's box, to sit the ink higher or
   lower. A size is its pixels and its faded pixels (below) alone: the build refuses an entry that
   keeps lines or a version, as the icons from before the pixel drawings and drawings in lines
   once did; the icon creator exports a line drawing as the pixels the watch draws of it.
2. **Build.** `node scripts/pixel-icons/gen_watch_icons.js` builds the drawings into the watch
   (below).
3. **Check and commit.** `mise build`, check the icons in the emulator, and commit
   `resources/pixel-icons.json` with the files the script wrote. `gen_watch_icons.js --check`
   fails while they are stale, and so does `test/pixel-icons.test.js`.

A new icon id needs its drawings before it can show: add it to `icons.json` (a new icon, or the
`ids` of the one whose drawings it shares), give it a drawing for every box the watch draws it in,
and list the id in `test/c/status_icon_drawings_test.c`, which fails while any box a bar asks for
has no drawing. `scripts/check-icon-sizes.js` (run by `scripts/test-c.sh`) holds the boxes the
watch asks for (`status_icon_size.h`) to the drawings `resources/pixel-icons.json` has, both ways,
so neither a box without its drawing nor a drawing no box asks for gets built.

## What became of the old icons and the line drawings

Sizes were once built in a version: 3.1.1's icons scaled the old way (old), kept as their lines,
and drawings in lines (drawing), whose lines the colour watches smoothed and whose pixels the
black and white watches drew. Every one of them is its pixels now, drawn as the watch drew it:
its ink the black and white watches' ink, its smoothing faded pixels, a third or two thirds
([ADR 0009](../../docs/adr/0009-status-icons-as-pixel-grids.md)). A slanted line's look is in its
faded pixels, which the icon creator works out as the watch smooths a 1 px line.

`"smoothed": true` in a size's entry is the icon creator's: the size's faded pixels are its own, and
the creator's Fade adds none to them (the creator's ADR 0035). Every drawing of the icon set has
it, as a size drawn in lines the colour watches smoothed had. The watch draws a size the same with
it or without; the build refuses any other value, and the mark on a Pebble Classic and Steel mask.

## Faded pixels

A size may carry faded pixels (`faded` in its entry): single pixels the colour watches draw a
third or two thirds of the way from what is behind the icon to its ink, beside the ink or on it.
They soften an outline's steps and its small dots as smoothing softens a slanted line, and at 17
rows they make a 1 px line about 1.5 px wide. The icon set draws them with the rest; the creator's
Fade and touch-ups set those of a size exported from its editor
([ADR 0007](../../docs/adr/0007-status-icons-draw-faded-pixels.md)).

`faded` is rows over the ink and a pixel round it: `1` a third, `2` two thirds, `.` none. The first row and column
are the pixels above and left of the ink. The build refuses rows of another size, and faded
pixels on a mask.

`gen_watch_icons.js` writes each faded pixel into the drawing's grid as its thirds, over its
pixels (What the watch does with a drawing, below). The watch paints them in their shade whenever it draws the drawing
(`src/c/layers/faded_pixel.h`): on the bar, in a filled highlight box, and in the Bluetooth icon's
blue or red. The black and white watches cannot shade them and draw a file's ink alone; where a
faded pixel lies on an ink pixel, which they draw as ink, they get a file of their own (`_BW`).

## The Pebble Classic and Steel masks

Pebble Classic and Steel draw seven icons (thermometer, wind, gusts, UV, air quality, pollen,
countdown) from bit masks in `src/c/layers/status_row_aplite.c`, one size each; every other icon
is text only on those watches. The mask is the icon's size keyed `A`: its pixels in black and
white, at most 13 rows (the tallest mask the 14 px text's band draws uncut) and 16 columns (a mask
row is a `uint16_t`), seated in the Classic bars as `status_mask_draw` seats a mask. The build
refuses a larger one, and an `A` for an icon the Classic draws no mask of.

A mask is as wide as its ink, so the text sits right beside it, and as tall as its box: its blank
rows above and below stay and seat it, as `status_mask_draw` puts the box's middle by the text.
Its ink is at most 13 rows and its box at most 17. A size that keeps 3.1.1's mask (`mask` in its
entry: the mask's rows and width, blank columns included) is written as it is instead, whatever
its pixels; take out `mask` to build it from its pixels.

## What the watch does with a drawing

`gen_watch_icons.js` writes, for every icon:

| File | What |
|---|---|
| `resources/data/PX_<ICON>_<FAMILY>_<box>.grid` | Each drawing as the colour watches draw it, pixel by pixel: its pixels, its faded pixels over them. The file is its box (as tall as the drawing's, as wide as its ink), and the smallest grid round what it lights, each pixel 2 bits (blank, a third, two thirds, the ink), or 1 bit when the drawing is all ink. The watch reads it from the resource as it draws, a few bytes at a time, so a shown icon holds no heap ([ADR 0009](../../docs/adr/0009-status-icons-as-pixel-grids.md)) |
| `resources/data/PX_<ICON>_<FAMILY>_<box>_BW.grid` | The drawing for the black and white watches where theirs differs: they draw a file's ink, so this one where a faded pixel lies on an ink pixel, which they draw as ink. Any other drawing is one file for all three 144 px watches |
| `package.template.json` | One resource per drawing, only on its family's watches |
| `src/c/layers/status_pixel_icons.generated.h` | Which drawing each icon uses at each box, one table per watch family: the Pebble Time 2, the colour 144 px watch and the black and white ones |
| `src/c/layers/status_row_aplite.c` | The Pebble Classic and Steel bit mask, for the seven icons that have one |
| `src/pkjs/settings/status-pixels.generated.js` | Every drawing's pixels, its seat rows kept, and the Classic's masks: the settings page's pictures of the watch draw the status icons with them (`src/pkjs/page/weather/pixel-icon.js`), at each bar's box and seat, without their faded pixels |

The settings page's labels do not draw these: its icons there are outlines of its own
(`src/pkjs/page/weather/condition-icons.js`, `src/pkjs/page/status-bars/status-slot-icons.js`).

The watch draws each drawing 1:1 wherever a bar asks for the box it was drawn for
(`status_row_icons.c`; `status_icon_size.h` works out the box), its box's middle row on the text's
cap centre (`status_icon_top_y`). Nothing is scaled, and nothing is known about one icon or
another: a drawing's size and seat are its own. A box without a drawing takes the icon's next
smaller drawing, and an icon id without any (the text-only ids) draws no icon. Icons draw in the
theme's foreground colour, their faded pixels shaded towards what is behind them.

The rain alert draws the Drizzle, Rain or Heavy rain drawing from the same table, in the
foreground like every other icon (`status_icon_size.h` `status_rain_glyph`: the condition icons'
Drizzle and Rain, and Heavy rain's own id, which only the Pebble Time 2 draws). A colour of its
own reads too faintly on a thin outline; it would need filled drops.

## Which boxes an icon gets

The watch picks a bar's icon height from its text (`status_row.c` `icon_target_h`: 6/9 of the
font's content height in a bar, 5/9 in the top bar). A height `h` paints `h + 1` rows when `h` is
even and `h + 2` when odd (ADR-0002 §3), so a box is always odd, and every icon in a bar gets the
same box:

| Watch | Bar | Text | Icon height | Box | Drawing |
|---|---|---|---|---|---|
| Pebble Time, Pebble 2 | bars with 14 px text | Gothic 14 | 9 | 11 | `basalt-11` |
| Pebble Time, Pebble 2 | top bar | Gothic 18 | 10 | 11 | `basalt-11` |
| Pebble Time, Pebble 2 | bars with 18 px text | Gothic 18 | 12 | 13 | `basalt-13` |
| Pebble Time 2 | bars with 18 px text | Gothic 18 | 12 | 13 | `emery-13` |
| Pebble Time 2 | top bar | Gothic 24 | 13 | 15 | `emery-15` |
| Pebble Time 2 | bars with 24 px text | Gothic 24 | 16 | 17 | `emery-17` |

The two 11-row bars of the 144 px watches share one drawing. `test/c/status_icon_drawings_test.c
--sizes` prints the box every bar asks each icon for. Wind speed (`WIND`) and the Windy weather
icon (`WINDY`) have drawings of their own.
