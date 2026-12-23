# Grid lines ride the graph style

On the Pebble Time 2 every forecast graph can draw grid lines for its temperature: dotted lines at
fixed steps, dashed ones at 0 and every 20 °C or 40 °F, and their numbers at the left, the right,
both edges or nowhere. Each graph style carries its own choice in one new byte of its record. Left
axis values is renamed High and low, and works beside every Grid line values.

## Context

- The owner, on the settings canvas (row 8, versions 70 to 85, 6 Dec): grid lines "should be
  available for all graphs. but we need to consider how high the actual graph is"; "lets keep
  this temp for this first version"; "0 and then every 20 should be solid lines. both positive
  and negative. same pattern for fahrenheit", then every 40 °F; the numbers "inside the graph and
  not outside", at the left, the right or both; "grid lines and high/low needs [not] to be
  exclusive"; "skip the 70 in cases like these so there is more space. same pattern of course for
  celcius and other combination". `settings-mockups/decisions.md` round 51 in WarnWeatherTools has
  every step.
- A graph style's record (`src/c/appendix/graph_style.h`) carries everything on the graph's
  dialog that draws the graph. Its flags byte has two free bits (0x40, 0x80); grid lines need
  three (on, and four places for the numbers) and later a metric.
- The phone sends the records only while a screen shows a style other than the first. With one
  style, every screen draws the look the other Clay tuples carry.
- The watch draws no temperature grid today. The health graph's `step_grid_draw`
  (`health_graph_layer.c`) is the nearest model: dashed lines with labels.

## Decision

### The setting

- Per graph, in the graph's dialog, a card Axis values: Grid lines (a switch), Grid line values
  (Left, Right, Both, Off; muted while Grid lines is off) and High and low (the renamed Left axis
  values: On axis, On graph, Off). Both are governed keys of a graph style
  (`forecast-graphs/domain/graph-styles.js`): `gridLines` and `gridValues`.
- Grid line values starts as Auto, stored `'auto'` until the user picks a side: Left with High
  and low On axis or Off, Right with it On graph. The phone resolves Auto before it packs.
- Temperature only in this version. Wind and pressure come later, with a scale of their own.

### The wire

- A new byte in the graph style record, `GS_GRID` at [26]; the palette moves to [27..]
  (`GS_PALETTE 27`, `GRAPH_STYLE_MIN_BYTES 27`). Lockstep: `graph_style.h` and
  `graph-style-wire.js` `packRecord`, pinned by `test/forecast-graphs/domain/graph-style-wire.test.js`
  and `test/c/graph_style_test.c`.
  - bit 0: Grid lines on.
  - bits 1-2: Grid line values: 0 Left, 1 Right, 2 Both, 3 Off.
  - bits 3-5: the metric: 0 the temperature. Wind and pressure take 1 and 2 later.
  - bits 6-7: 0. The watch refuses a record that sets them. (Bit 6 says since December 2026 that the
    record ends on the temperature line's three colors, up to 45 B: ADR 0003 §10.)
- The phone sends the records while a screen shows a style other than the first, or while a
  shown style draws grid lines or is a days graph (ADR 0014). Without records the watch draws no
  grid lines, as today.
- A record stored by 3.5.0 (26 + 3k bytes) fails `graph_style_valid` under the new length and
  reads as no record until the phone resends it. The phone resends: the record's bytes differ from
  its last-sent cache.

### What the watch draws

The rules live in a pure header beside `temp_axis_pad.h`, host-tested in `test/c/`, and in a JS
mirror the settings page's preview draws with, held to the header by a dump-and-compare script
like `scripts/check-forecast-span-lockstep.js`.

- Steps: dotted lines every 5 °C or 10 °F; dashed lines at 0 and every 20 °C or 40 °F, below 0
  too. Where lines would stand under 8 px apart, the step doubles (5, 10, 20 °C; 10, 20, 40 °F),
  at every graph height. 32 °F gets no line of its own.
- Which lines: those between the low and the high the graph names, and every dashed line (0, and
  every 20 °C or 40 °F) whose row lies in the plot, past the high or the low too (the owner,
  7 Dec, on a 5-day graph whose low rounded to 1 °C: "the 0 degree line is not showing.. Would
  be nice if at least that is showing"). Only on the plot's rows from its top + 2 to its zero
  row - 3.
- Two lines at least (the owner, 7 Dec: "to make gridlines work, we probably have to show always
  two? Otherwise it's hard to get a feel for it", and on halving the step: "Noo, don't half the
  time steps.. Stay at 5"): the step stays at 5 °C or 10 °F. Where fewer than two lines would
  show, the graph's temperature scale widens to the nearest line past its low or its high (both
  when no line lies between them), so the curve keeps its shape on a slightly taller scale and two
  lines show. Only a graph with Grid lines on widens; the high and low still print the hours'
  own values. (Amended 2026-12-14: one line is enough; see below.)
- The lines follow the curve's temperature scale (`fit_temp_axis`) and stand over the fill and
  under the rain bars and the curve (the owner, 7 Dec: "I want rain bars drawn over the grid
  lines, not behind it"). A dotted line is 1 px every 3 px from the plot's left edge + 1; a dashed
  one is 3 px on and 3 px off from the edge itself, each dash centred on every other dot column,
  the last one cut at the plot's right end. The lines at 0 and every 20 °C or 40 °F were solid
  until the owner found them "taking too much attention" (7 Dec: "can we make it dashed maybe
  instead of solid?? - - - - instead of . . . . like the dotted ones?"): a dashed line inks half
  its columns, a dotted one a third. Both patterns are anchored to the plot's left edge, so they
  stand still from one redraw to the next. Both in light gray in this version, and black in the
  light themes (the owner, 11 Dec: "for the light themes we need to switch the grid lines to black
  color.. its barely visible when its grey"; `theme_furniture`, as the axis and the health graph's
  lines); a Graph colors entry can come later.
- The numbers: in the high and low's font, Gothic 24 (the owner, 6 Dec, on the first dev pbw:
  "I'd expect the line number font size to be larger.. Maybe it needs the same size as the
  min/max"), bold with Bold values, outlined in black as the high and low are On graph, centered
  on their line, 2 px in from the plot's left or right edge (right of the axis strip where High
  and low is On axis). On a 5-day graph in Gothic 18 instead, whatever Larger graph fonts says:
  the size the high and low take with Larger graph fonts off (the owner, 7 Dec: "the grid line
  values are too large when it's 5 days. 5 days should force the smaller font size for the grid
  line values"). 3 days and the hourly graphs keep Gothic 24.
- A number keeps 6 px of ink from the next. Where the lines stand closer, every other line has its
  number, counted from a dashed line; every fourth where that is still too close. The spacing,
  the centring and the giving way below reckon with the digits' ink of the size the numbers
  print in: 14 rows in Gothic 24, 11 in Gothic 18.
- A number gives way where it would come within 2 px beside or 3 px over or under the high's or
  the low's ink.
- With Larger graph fonts off, the high and low print in Gothic 24 while the lines' numbers show,
  the lines' numbers' size. (The first dev pbw printed the lines' numbers in Gothic 18, a size
  under the high and low; the owner found them too small.) On a 5-day graph, whose lines' numbers
  print in Gothic 18, the high and low follow Larger graph fonts alone, as they did before grid
  lines.

## Consequences

- Grid lines ship before the days graph, as a release of their own, on emery only. Every other
  watch hides the setting.
- The records ride the Clay message more often: a single style with grid lines now sends its
  record (up to 42 B). Emery's Clay bundle has the room (683 B of 1280 before this change).
- The record format change forces a resend after the update; until then a screen draws the
  base look.

## Amendment, 2026-12-07: the length is the screen's (ADR 0016)

A record is a graph style at a screen's Forecast length now, and the records also ride while the
screens show the first style at two lengths. What this ADR says of a 5-day graph follows the length
a screen draws the graph at: one style with grid lines prints their numbers in Gothic 24 on a
screen at 24 hours and in Gothic 18 on a screen at 5 days, each from its own record. The graph's
dialog previews the length of the screen it was opened from, and 24 hours from the Graphs tab.

## Amendment, 2026-12-11: the display is the screen's (ADR 0017)

Grid lines, Grid line values and High and low are each screen's now, set in the sheet the forecast
graph row's Edit opens in the screen editor, and the graph's dialog has no Axis values card. A
graph's stored `gridLines`, `gridValues` and High and low are what a screen without values of its
own draws. A record is a graph at a screen's length with that screen's display, so one graph drawn
with grid lines on one screen and without them on another is two records. Grid line values' Auto
reads the screen's High and low.

## Amendment, 2026-12-11: beside the axis, Right or Off

The owner, on a screen whose high and low stood on the axis beside the lines' numbers at the left
(11 Dec): "when the high low is shown on the axis, then the gridline values should only [offer]
none or right, because it would clash with the values on the graph on the left side".

- Beside High and low On axis, Grid line values is Right or Off (`forecast-axis.js`
  `GRID_ON_AXIS`). The phone draws and packs a stored Left, Both or Auto there as Right
  (`gridValues`); Off stays Off. Auto now reads Right with High and low On axis or On graph, and
  Left with it Off. The watch draws the place the grid byte names and needs no change.
- The screen's forecast graph sheet offers Right and Off alone while its High and low is On axis,
  with Right selected for a Left, Both or Auto, and the row's hint says why: "With High and low set
  to On axis, values show on the right." With On graph or Off it offers all four.
- Picking On axis in the sheet stores Right in place of the Left, Both or Auto the screen reads,
  its own or its graph's (`graph-display.js` `axisPicked`), and so does a setup look that sets On
  axis (Classic). A later On graph or Off keeps Right. A side stored before that no pick touches
  stays stored, and draws as Right while High and low is On axis.
- A days graph draws a stored On axis On graph (ADR 0014), so all four stay there. No Add a screen
  card sets On axis.

## Amendment, 2026-12-11: two numbers, not just two lines

(Amended 2026-12-14: one number is enough; see below.)

The owner, on a 24 h graph in °F (Oslo; High and low On axis at 31 and 22, the lines' numbers on
the right) whose lines at 30 and 20 showed while only 30 carried its number (11 Dec): "only one
grid value at 30 degree is showing.. but i think there should be the 25 degree one visible as
well". The step stays 10 °F (7 Dec: "Stay at 5"), so that line is 20. On how (11 Dec): "could
this be fixed by adding more padding to the bottom, basically how close the temp line gets to the
bottom axis? i think there is already something like that set that ensures the temp line doesnt
touch the axis".

- While the lines print their numbers (Grid line values not Off), two numbers show wherever the
  plot has room for two, not just two lines. With Grid line values Off nothing changes.
- The curve's margins (`temp_axis_pad.h` THE MARGINS) are then at least the rows a number needs
  with its line on a margin row: its ink and its 1 px outline inside the plot, 7 rows over the
  line and 9 under it to the zero row in Gothic 24, 6 and 7 in Gothic 18, so the outline stays
  off the bottom axis line. Only Gothic 24's bottom margin grows, from the 7 px inset to 9, and an
  anchored edge keeps its larger margin.
- Two lines at least counts numbers then, as they are placed, and widens to the nearest line past
  the low or the high whose number the rhythm names (every line's, every other's or every
  fourth's), so that line takes a margin row and its number fits. Where that end alone still
  leaves one number, both ends widen.
- The fit widened for numbers is exact. The owner's 20 line stood a row past its margin row,
  because the fit rounded a byte under the wire's 0 towards 0; it rounds down now, so the widened
  line lands on its margin row or a row inside it.
- Where neither shows two numbers (two Gothic 24 numbers need a plot of 34 rows, two Gothic 18
  ones 28), the graph keeps the fit it takes without numbers and shows what fits.
- A number still gives way to the high's or the low's ink On graph where it is drawn, so with High
  and low On graph a graph can still show one number (with Both, the other side's copy stays).
  Those labels stand clear of the curve near their points, which each fit moves, so the fit
  doesn't count them.
- `temp_grid.h` THE TWO NUMBERS has the rule, `temp-grid.js` mirrors it for the settings page's
  preview, and `scripts/check-temp-grid-lockstep.js` holds the two together without numbers and
  in both sizes.

## Amendment, 2026-12-14: one line, one number

(Amended 2026-12-15: a second line where it is cheap; see below.)

The owner, on a Pebble Time 2 photo of a 24 h graph in °C (Miami: high 27, low 24) whose curve lay
in the plot's bottom rows under the 25 and 30 lines, the scale widened to 30 for a second line
(14 Dec): "is there a rule that always has to show 2 grid lines? It looks kind of bad when there's
so much space above it. It should be okay that there's only one, but it's in the better centered
or spaced".

- One line is enough. Where the curve's own fit, the one it takes with Grid lines off, shows a
  line (between the low and the high, or a dashed one past them), the scale doesn't widen: the
  curve keeps that fit and its spacing, and the plot shows the lines that fall in it.
- Where it shows none (26 .. 29 °C holds no multiple of 5), the scale widens to the one nearest
  line past the low or the high, the nearer (the lower on a tie), so one line shows. It never
  widens at both ends any more, but for a flat curve, which still lies between the lines either
  side of it.
- While the lines print their numbers, one number is enough too. Where the curve's own fit
  prints one, nothing changes from Grid line values Off. Where it prints none (its one line too
  near the plot's top or bottom for a number, or no line), the numbers' margins of 11 Dec make
  room for one: the scale as it is, or widened at the nearer end to the line whose number the
  rhythm names. Those margins apply only where they leave the curve at least 6 rows
  (`temp_axis_pad.h` SHORT GRAPHS). Where neither fit prints a number, the graph keeps the fit it
  takes without numbers and shows what fits. Two fits at most, so it never loops.
- The curve's own margins come first: with the numbers' margins on whenever the numbers show,
  as from 11 Dec, Gothic 24's 9-row bottom margin lifts the curve 2 rows even where its number
  fits on the 7 px inset, and the owner asked for the curve's spacing.
- The step stays 5 °C or 10 °F (7 Dec: "Stay at 5"), doubling where lines stand under 8 px
  apart. The high and low keep printing the hours' own values; the dashed lines, the numbers'
  placement and their giving way stay as they were.
- A number shows only where its 1 px outline fits in the plot too, as 11 Dec meant (the code
  review, 14 Dec): on the curve's own 7 px inset a Gothic 24 number's ink could end on the row
  over the zero row, its outline on the axis line (24.9 .. 27 °C, the numbers on the right). A line
  that near the plot's bottom or top is too near for its number now, and the numbers' margins
  make room for it.
- With one number, giving way can leave none: On graph, where the one number would come too near
  the high's or the low's ink, its line shows without it (with Both, the other side's copy stays).
  As on 11 Dec, the fit doesn't count those labels.
- The owner's 5-day graph of 7 Dec (0.6 .. 5 °C) shows its 5 line and no longer widens to 0 °C,
  whose line shows wherever the plot's rows hold it, as "Which lines" says.
- `temp_grid.h` THE ONE LINE and THE ONE NUMBER have the rule, `temp-grid.js` mirrors it, and
  `scripts/check-temp-grid-lockstep.js` holds the two together, the Miami day and a day without a
  line among its cases.

## Amendment, 2026-12-15: a second line where it is cheap

The owner, on the 3- and 5-day graphs after 14 Dec (15 Dec): "it's kind of hard to understand where
how much the temperature changes without the second line", asking for two lines "without messing
up the scale of the line". Of a finer step, dotted lines in the curve's margins and widening only
where it is cheap, the owner picked the last. A rule in degrees (widen where the next line is under
3° away) was mocked up first: its worst case left the curve 44 % of its height, flatter than the
Miami graph's 50 % of 14 Dec. The owner took two thirds instead (on the mockup's 4 .. 8 °C week,
66 %: "yes that sounds good"), on every graph: "lets do it for both" (3 and 5 days, and 24 hours).

- Where the fit of 14 Dec (THE ONE LINE, THE ONE NUMBER) shows one line, the range widens to the line
  a step past it, at the step that line shows at (doubled on a short plot), under it or over it,
  whichever widens the curve's fit range less (the lower on a tie). It widens only where the curve
  keeps at least two thirds of its height: the curve's own fit range, the one it takes with Grid
  lines off, is at least two thirds of the widened one, counted in the wire's bytes. A line that
  widens nothing (it stands inside a fit range that a feels-like or dew point line took past the
  air's) always joins. Never both ends. The step stays 5 °C or 10 °F.
- Miami (24 .. 27 °C) keeps its one line: 30 would leave the curve half its height. Oslo of 11 Dec
  (22 .. 31 °F) shows 20 beside 30, as the owner asked then, and the owner's 5-day graph of 7 Dec
  (0.6 .. 5 °C) shows 0 beside 5.
- While the lines print numbers, the widened fit takes the numbers' margins of 11 Dec (where they
  leave the curve `TEMP_AXIS_CURVE_MIN` rows), exact, so the new line stands on its margin row with
  room for its number. Gothic 24's 9-row bottom margin costs the curve 2 rows more, so a graph
  widened at its bottom in that size can keep a little under two thirds (65 % on the mockup's
  4 .. 8 °C day).
- The widened fit stays only where it shows two lines and prints no fewer numbers than the fit
  before it. Else the graph keeps its one line: on a short plot the two lines can stand under 8
  rows apart, so the step doubles and one shows. Where two lines stand too close for a number each,
  the rhythm prints one, as before.
- Two lines or more on the fit of 14 Dec: nothing changes. No line on it: THE ONE LINE widens first,
  then this. THE FLAT BAND keeps both its ends.
- `temp_grid.h` THE SECOND LINE has the rule (`temp_grid_second` after `temp_grid_fit_one`), and
  `temp-grid.js` mirrors it (`second`, `secondEnd`, `fitOne`). The preview widens on its own scale,
  in degrees. `scripts/check-temp-grid-lockstep.js` holds the watch and the mirror together over
  every case of the dump.

## Amendment, 2026-12-19: Auto is Both on a days graph

Setup drew grid lines with their values on both sides at 3 and 5 days and on the right at 24 hours
(the owner, 18 Dec), by storing that side on each screen, again at every length picked. The owner,
19 Dec, asked for Auto to do it everywhere: on every 3- and 5-day graph, Grid line values' Auto
draws Both.

- `forecast-span-hours.js` `axisDrawn`, which every reader of a days graph's settings goes through
  before `gridValues` (the packer, `graph-style-wire.js` `packRecord`, the settings page's pictures,
  the sheet's selected side), reads a stored Auto as Both on a days graph, as it reads
  a stored On axis as On graph there (ADR 0014). An hourly graph's Auto is as before: Right beside
  High and low On axis or On graph, Left beside Off. A side the user picked stays where it is.
- So a 3- or 5-day graph whose Grid line values the user never set now prints them on both sides,
  New graph's Days template (High and low Off) among them, with nothing stored changed. The sheet
  shows Both selected there. Add a screen's 3- and 5-day cards already stored Both.
- Setup stores Auto (`wizard-forecast.js` `setupGrid`), with the grid lines on, on the step's screen
  with a look, again with each length picked under one (the look the picker marks too: the owner,
  19 Dec), and on its second forecast screen; the side follows each screen's length.
- The watch draws the place the grid byte names and needs no change; no wire, persist or inbox
  change.
