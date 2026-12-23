# A round screen seats the graph in the middle

On the Pebble Round 2 (`gabbro`, a round 260 px screen) the graph stands in the middle of the
screen, where the circle is widest: the clock and its bar above it, the second bar and the calendar
under it. The graph stays straight. The views, the wire and the stored settings are the ones every
watch has; what differs is the order a view's pieces stack in and the columns each of them gets.

## Context

- The owner, 23 Dec: "I want to see if this watchface could work at a round watch but I don't want to
  add the graph in circle.. Maybe somewhere in the middle?"
- Every other watch stacks the graph last (`layout.c` `STACK_ORDER`: the body band). On a circle the
  last rows are the narrowest: 20 rows over the bottom edge 136 of the 260 columns are left, 40 rows
  over it 186. A graph there loses its first and last hours and its hour labels.
- How round watchfaces show a forecast (looked up 23 Dec): most draw a straight graph across the
  middle of the screen, the clock over it and short lines in the narrow top and bottom (Just Graph,
  Weathergraph and Forecast Curve on Garmin watches, IW Hourly Forecast on Wear OS, Time Graph
  Weather on round Pebbles). The others bend it into a ring round the dial (Isobar and Carbon Ion on
  round Pebbles), which the owner doesn't want.
- SDK 4.44 has the watch as `gabbro`: 260 × 260 px, round, 64 colours, 128 KB for an app as on the
  Pebble Time 2, about the same pixels an inch. It has no heart rate sensor and no colour backlight.
- A view word has 4 bits for its order, and 12 of the 16 codes are taken (`view-cycle.js`
  `STACK_ORDERS`).

## Decision

### The Pebble Time 2's class

`wscript` builds `gabbro` with `PBL_PLATFORM_EMERY` defined too, so it has every feature the Pebble
Time 2 has, the same fonts, drawings and messages, and the same 1536 B inbox. What a round screen
does differently stands behind `PBL_ROUND`. On the phone, `config-ui/lib/platform.js` says which
watches are of that class (`isEmeryClass`) and which are round (`isRoundPlatform`, `env.round`). What
needs the RGB backlight stays the Pebble Time 2's.

### The order

- A round watch stacks the graph after two of the order's other pieces and before the other two
  (`layout.c` `stack_walk`, `view-cycle.js` `roundWalk`). Codes 1 to 11 are read letter by letter: an
  order `T C A B` stacks the top area, the clock, the graph, the upper bar and the lower bar. A piece
  the view doesn't have leaves no gap.
- Code 0, every preset's and an untouched view's, is the round screen's own: the clock, a bar, the
  graph, the other bar, the top area. A lone bar stands under the clock whichever row it is stored
  in, and a radar or graph in the top area takes the graph's place where the view has no body.
- Code 12 is new and round only: `T A G C B`, code 0's letters as they stand. The settings store it
  as `TAGCB`, the graph's place spelled out, which any other watch reads as an unknown order, so as
  its own first one.
- Nothing on the wire changes: the phone sends the same words, and the watch knows its own shape.

### The columns

- `round_screen.h` and its mirror `round-screen.js` say how many columns the circle takes at either
  end of a row. A piece gets the columns the circle leaves on its outermost rows with ink, so the
  middle ones run nearly from edge to edge. Nothing is bent to the circle.
- The stack starts and ends where the screen is wide enough for its first and last piece
  (`layout_round.c`), so a calendar ends lower than a graph does. A filling graph takes what the
  others leave.
- A graph's frame fits its plot; its hour labels, the last rows, are drawn where the circle leaves
  them room, as are a days graph's weekdays. A days graph's frame is a whole number of columns a day.
- Daily summary right over a days graph of as many days takes its columns, as on the Pebble Time 2,
  but only under the clock, where the circle is as wide as the graph. Under a graph it stands apart:
  the rows there are narrower than the graph.
- The Watch bar and the calendar draw in Gothic 18, and so does a bar with fewer than 196 columns.
- An hourly graph's hours fill its own width, so the settings page counts the long Forecast length
  screen by screen: 60 hours on the default screen, where the Pebble Time 2 shows 66.

### The settings page

- A round screen's list has one rule: the graph stays in the middle, with up to 2 rows above it and 2
  below, the Watch bar and Daily summary aside (`screens.js`, A ROUND SCREEN). Everything else goes
  anywhere. A row added goes to its natural place, or to the nearest one that keeps the graph there.
- Its pictures are discs, cut where the watch's screen ends (`screen-frame.js`).
- Add a screen has cards of its own for what fits a round screen, and leaves out the ones named after
  a place it doesn't have: a graph above the clock and Daily summary under its graph.

## Rejected

- A ring of hours round the dial (the owner).
- The graph last, as on the other watches: the default screen's would have 224 × 69 px there, its
  hour labels on the last rows wide enough for them, instead of the 242 × 89 px it has in the middle.
- An order of its own for each round place of the graph: more codes than the word has left, and every
  screen shared as a preset would need two orders.
- Reading codes 1 to 11 as the look nearest the rectangular screen: which one that is depends on the
  pieces a view has, so one code would mean a different order on each screen.
- The Pebble Time Round (`chalk`) for now: with 180 px and 64 KB it is of no other watch's class and
  needs sizes and a feature set of its own.

## Consequences

- An order stored on another watch is read around the graph: a screen from a Pebble Time 2 with the
  calendar over the clock keeps it there, and its bars go under the graph. The app's own presets are
  made for each watch (`scripts/gen-app-presets.js`).
- `scripts/check-fit-lockstep.js` holds the page's geometry to the watch's for a third screen family,
  and `scripts/check-forecast-span-lockstep.js` the hours for the round widths.
  `test/c/layout_round_test.c` checks that no piece of a view that fits leaves the circle.
- The app's file grows by one more watch: `scripts/build.sh` still holds it under the store's limit.
- It was built and tried in the SDK's emulator, not on a watch.
