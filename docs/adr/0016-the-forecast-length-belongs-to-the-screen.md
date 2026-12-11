# The forecast length belongs to the screen

On the Pebble Time 2 each screen sets its forecast graph's Forecast length (12 h, 24 h, the long
span, 3 days or 5 days) in the screen editor, on the graph's row. A graph has no length of its own
any more: one graph draws 24 hours on one screen and 5 days on another. The phone sends a record
for each graph and length the screens show, in the watch's three slots, so the watch doesn't
change. This amends ADR 0004 (Graph styles), 0013, 0014 and 0015.

## Context

- The owner, 7 Dec: "I want to set the forecast length of the graph in the screen edit screen,
  like the daily summary. we can then remove it from the graph settings and simplify that (like I
  need to create a graph once, and then switch the actual forecast length in the screen where I
  add it"; and the same day, on Daily summary: "I think we need to set some things automatically
  because I don't think users have time to tinker with everything like me".
- Forecast length was a setting of each graph style (`forecastHours`, a governed key:
  `graph-styles.js`), in the graph's dialog under Other, emery only. A length per screen was the
  graph styles' first goal (ADR 0004, Graph styles), so the same lines at two lengths took two
  graphs, kept in step by hand. Setup's second forecast screen made such a copy.
- Daily summary's days, Weather icons and Weekdays are each screen's own, set in the screen
  editor (ADR 0015).
- The watch reads a graph's hours off its record's byte [0] (`graph_style.h` `GS_HOURS`), in one
  of three slots that a view names in its view word's ext bits 9-10 (`layout.h`
  `view_ext_graph_style`). The ext word has bits 13 and 14 free, and bit 15 must stay clear (ADR
  0015). Five lengths take 3 bits.
- Three screens show three forecast graphs at most.
- Emery's heaviest Clay bundle is 697 B of its 1536 B inbox, three records among it
  (`test/repo/inbox-size.test.js`). The heaviest telemetry header was 4160 B of the ingest's
  4608 B cap.

## Decision

### The setting

- Each screen's forecast graph has a Forecast length of its own, `viewLength<i>` ('12', '24',
  '48', '72' or '120': `view-cycle.js` `GRAPH_LENGTHS`), on emery only (`env.forecastSpan`). The
  screen editor shows it on the graph's row as a dropdown before the size: "24 h", "66 h" (the
  long span, named by the hours it shows for the provider and that screen's graph) or "5 days".
  It opens the row's picker, titled Forecast length, each option with the words the dialog's row
  had (`screens-page.js` `LENGTH_DESC`). A length that would make a screen that fits too tall is
  greyed out, "Too tall for the watch", as in the Rows and Size picker. None does in practice: a
  days graph's weekdays stand where an hourly graph's hours do. On a screen too tall already every
  length can be picked, since none makes it taller (ADR 0015's rule for Daily summary).
- On a phone the graph's row can't hold its name, the length, the size, Edit and ✕ on one line:
  the name and the three controls take about 300 px, and the row's middle is 242 px wide at a
  360 px screen and 294 px at 412 px. The editor's own rule for a row whose controls don't fit
  beside its name puts them on a line under it, so the graph's row is 74 px tall where a row is
  53. At 460 px, the editor's widest, it keeps one line. At 320 px the size and Edit already went
  under the name.
- The graph's dialog has no Forecast length, and on emery its Other card, which held the length
  alone, is gone. Its intro says that each screen sets its own length, and where. The dialog draws
  its graph at the length of the screen it was opened from (the row's Edit), and at 24 h when it
  is opened from the Graphs tab: the preview, the hints that follow the length (the rain bars'
  "each 3-hour period") and High and low's options (no On axis at 3 or 5 days) all read it. The
  dialog never stores a length (`graph-styles-page.js` `lengthIn`, `normalize`).
- The Graphs tab names the screens a graph shows on after the length each draws it at: "24 h ·
  Default; 5 days · Week" (`cardLine`). Its pictures and New graph's copies draw at 24 h, a
  template at its own length.
- A forecast graph newly put on a screen comes at 24 h (`screens.js` `NEW_LENGTH`): the editor's
  Add, and Add a screen with one of your graphs, which offers every length. A template there keeps
  the length its look was made for and offers its own (Classic 24 h, Clean the long span, Days 5
  days: `wizard-forecast.js` `LOOKS`). Change layout keeps the screen's length. Show on, in the
  graph's dialog, puts the graph on a screen at the length the screen draws.
- Setup's Forecast length is the length of the screen that shows the forecast graph, and shows
  only while one does. Its second forecast screen is the same graph at the other length
  (`wizard-screens.js` `otherSpan`), not a copy.

### Settings stored before

- A screen without a length of its own (every screen stored before, and a layout preset's) draws
  the length its graph stores, as before (`graph-styles.js` `lengthOf`). So stored settings send
  the watch the same bytes: the Clay message, the records, the hours, the fetch options, the
  render signature and the weather payload of the berlin and custom-two-graphs fixtures and of
  stored graph styles at 12 h, 24 h, the long span, 3 days and 5 days are byte for byte f9aabc9d's,
  on emery and basalt. `forecastHours` stays in each graph, hidden, read only as that fallback,
  its default the long span, which a new install's preset draws, as before. No migration.
- Deleting a graph moves its screens to the first graph at the length they drew, kept as their
  own (`deleteStyle`).

### The wire

- Nothing new reaches the watch: no message key, no persist key, no C change. The graphs the
  screens show are pairs, a graph at a length (`graphsShown`). Each pair rides one record
  (`CLAY_GRAPH_STYLE_1..3_UINT8`) in a slot of its own (`graphsIn`): a style 1 to 3 keeps its own
  slot for its first length, and every other pair takes a free one. Three screens show three
  pairs at most, so every pair has a slot. The view word names the pair's slot (`wireCycle`), and
  the record's byte [0] carries the pair's hours.
- The records ride while the screens show a graph other than the first, the first at two lengths,
  or a graph that draws grid lines or the days (`recordsRide`). Otherwise none rides, and the watch
  draws the flat look, as before.
- The weather message carries the union of the shown graphs' series, as before. The hours sent are
  the longest hourly pair's (`graph-style-wire.js` `longestHourly`), and without a union the bake
  is the first graph at the screens' length (`soloLength`). The days series serves the days pairs
  (`daysShown`). The fetch options and the render signature read the same settings, so a screen's
  new length re-fetches, as a graph's did.
- Emery's heaviest Clay bundle stays 697 B: one graph at three lengths is three records, as three
  graphs are (`test/repo/inbox-size.test.js`).

### Telemetry

- `graphLength0` to `graphLength2`: the length each screen's forecast graph draws (12, 24, 48, 72
  or 120; 0 for a screen without one), on emery only. They replace `forecastHours`,
  `graphStyle2Hours` and `graphStyle3Hours`, a graph's stored length, which no longer says what a
  screen draws. The ingest (`handler.ts`) takes the three and keeps the old ones for older apps.
  The heaviest header is 4149 B of 4608.

## Rejected

- The length in the view word. Five lengths take 3 bits where the ext word has 2 free, and the
  watch would need code to read them, while the record's hours byte carries the length already.
- A copy of the graph for each length, which Setup made. The owner wants to make a graph once.
  Two graphs drift apart, and a copy takes one of the six.
- A Forecast length row in the graph's dialog that writes the screen it was opened from. The
  dialog edits a graph that screens share, so a row there reads as the graph's, and the Graphs
  tab opens the dialog with no screen.
- Copying each graph's length into its screens at the update (a migration). It would write every
  user's settings for no change on the watch, and a layout preset's screens have no keys to hold
  it. Reading the graph's length where a screen has none keeps every watch as it is and writes
  nothing.
- One dropdown for the size and the length, or a Forecast length row under the graph's row. The
  first hides one picker behind the other, and the second splits the graph's settings over two
  rows of the list. The row's second line costs 21 px on a phone.

## Consequences

- One graph on two screens at two lengths takes two of the watch's three slots, as two graphs did.
- Every graph keeps a stored length that nothing shows: what a screen without a length of its own
  draws. A length picked on a screen is that screen's from then on.
- On every other watch a newly added forecast graph stores '24', which nothing reads: those
  watches draw 24 hours.
- 3.6.0's tips: 3 or 5 days on graphs joined Daily summary's tip, both set in the screen editor,
  and the Graphs tab's tip is Grid lines alone (`feature-tips.js`).

## Amendment, 2026-12-11: the display is the screen's too (ADR 0017)

High and low, Grid lines, Grid line values and Day / night shading are each screen's too, so the
graphs the screens show are a graph at a length with a display, each in a slot of its own. The row's
Edit opens the screen's forecast graph sheet; its Edit graph opens the graph's dialog, which draws
the graph at the screen's length and with the screen's display and stores neither. Switch graph,
Show on and Delete keep a screen's display as they keep its length. 3.6.0's tips: Grid lines joined
Daily summary's tip, as both are set in the screen editor, and the Graphs tab has no tip of its own.
