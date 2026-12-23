# The graph's display belongs to the screen

On the Pebble Time 2 each screen sets how its forecast graph is shown: High and low, Grid lines,
Grid line values and Day / night shading. A sheet over the screen editor holds them, opened by
the forecast graph row's Edit. The graph's dialog keeps what the graph draws: its lines and their
styles, the rain bars and the colors. The phone lays each screen's values over its graph's in the
record it sends, so the watch doesn't change. This amends ADR 0013 and 0016.

## Context

- The owner, 11 Dec: "the graph settings allows changing ui elements, that we now started moving
  to the screen setting.. what do you think: move high/low and other settings like that out of
  the graph settings and mainly keep the metrics and colors there? but then we need an option to
  edit the moved out options per screen per graph.. like we do for the daily summary". And the
  same day: "we move the graph ui settings out of the graph tab. then we dont have to allow low
  and high on axis and we keep how it is now: 3 and 5 day dont allow it.. but now we can properly
  show it."
- High and low, Grid lines and Grid line values were each graph style's (ADR 0013), in the
  graph's dialog under Axis values, emery only. Day / night shading was each graph style's too,
  under Shading and colors on emery and under Other elsewhere. All four are governed keys
  (`graph-styles.js` GOVERNED), so one graph looked the same on every screen.
- Since ADR 0016 each screen sets the length its forecast graph draws. A days graph (3 or 5 days,
  ADR 0014) has no axis strip, so High and low offers On graph and Off there. The dialog drew its
  graph at the length of the screen it was opened from, so the one High and low of a graph shown
  at 24 h on one screen and at 5 days on another changed with the screen the dialog came from.
- The record carries all four: High and low in the flags byte [1] (and in the hours byte [0]: 26
  at 24 h without a left axis), Day / night shading in the flags byte, Grid lines and Grid line
  values in the grid byte [26] (`graph_style.h`, `graph-style-wire.js` `packRecord`). The flat
  Clay tuples carry the first graph's High and low and shading for screens without records.
- Daily summary's settings are each screen's, in a sheet over the screen editor (ADR 0015).
- "High/low includes feels-like & dew point" and "Larger graph fonts" sat in the same Axis values
  card. They are one setting for every graph (`graph-styles.js` SHARED): the first changes what
  the phone bakes into the weather data, the second the type of every graph's labels on the
  watch, the radar's and the health graph's too.

## Decision

### The setting

- Each screen's forecast graph has its own High and low, Grid lines, Grid line values and Day /
  night shading, on emery only (`env.graphStyles`): `viewHighLow<i>` ('axis', 'graph' or 'off'),
  `viewGridLines<i>` (a boolean), `viewGridValues<i>` ('auto', 'left', 'right', 'both' or 'off')
  and `viewShading<i>` (a boolean), next to `viewLength<i>` (`custom-layout-schema.js`,
  `view-cycle.js` `GRAPH_DISPLAY`). `src/pkjs/forecast-graphs/domain/graph-display.js` is the one
  module that reads and writes them.
- The forecast graph row's Edit in the screen editor opens a sheet over it, titled Forecast graph
  with the screen's name above (`custom-layout-schema.js` `graphSection`, `screens-page.js`
  `openGraphSheet`). The screen's picture is pinned on top and redrawn at each change. Under it:
  High and low, Grid lines, Grid line values and Day / night shading, then under More options
  "High/low includes feels-like & dew point", then Edit graph, which opens the graph's dialog over
  the sheet (its lines, rain bars and colors). × puts back what the sheet and the graph's dialog
  changed; Done keeps it. The row's length and size dropdowns stay as they are.
- High and low offers On axis, On graph and Off at an hourly length, and On graph and Off at 3 or
  5 days, by the screen's own length. A stored On axis on a days screen stays stored and shows as
  On graph, which the watch draws for it.
- The sheet's rows are page-only, set from what the screen shows as it opens. A value changed there
  becomes the screen's own at once, as Daily summary's editor stores its values. A value the screen
  has none of reads the one its graph stores.
- A template's graph (Add a screen's) is set in the sheet like one of yours, and stays a template
  until Edit graph makes it one of your graphs, as the row's Edit did before. With six graphs
  already, Edit graph does nothing and its line says why.
- The graph's dialog on emery has Lines, Rain bars, the Graph colors row and Show on. The four
  rows are gone from it, and so are its Axis values card and its Shading and colors card. Every
  other watch has one graph and no records: Day / night shading stays in the dialog's Other card
  there, and High and low and the grid never showed there.

### The shared rows

- "High/low includes feels-like & dew point" moved to the sheet, under More options, saying "Every
  screen shares this." while there are several screens. It qualifies High and low, so it belongs
  beside it, and it shows while the screen's High and low is not Off and its graph draws a
  feels-like or dew point line, as it did in the dialog.
- "Larger graph fonts" moved to the Watchface tab's Screens card, under More options, after Bold
  values. It sets the type of every graph's labels on every screen: the forecast graphs', the rain
  radar's and the health graph's. A sheet opens only from a forecast graph's row, so a watch whose
  screens show the rain radar or the health graph and no forecast graph could not reach it there.
  It says "Every graph shares this." while there are several graphs, as it did in the dialog. Bold
  values, which also bolds the graph's high and low, sits in the same card.
- Both stay one setting each (`graph-styles.js` SHARED), stored and sent as before.

### Settings stored before

- A screen without values of its own (every screen stored before, and a layout preset's) draws
  the ones its graph stores, as before (`graph-display.js` `over`). The four stay in each graph,
  hidden, read only as that fallback, with the defaults they had. No migration, so stored
  settings send the watch the same bytes.
- Setup's looks write their High and low, shading and the Days look's grid lines onto the screen
  the forecast step shows, as they write the length there (ADR 0016), and into the graph as
  before. Its second forecast screen takes them too. Setup also turns Grid lines on there (the
  owner, 18 Dec: "the on-boarding wizard should show the grid line values on both sides for time
  ranges of 3 and 5 days. For lower ranges only in the right"): Grid line values Both at 3 and 5
  days, Right at 24 hours, set again with each length picked, each screen at its own length
  (`wizard-forecast.js` SETUP'S GRID LINES). "Your own" shows the graph as the screen
  showed it, and puts back each as it was: the graph's values into the graph, the screen's own onto
  the screen.
- A template's graph put on a screen by Add a screen carries its look's values onto the screen.
  Switch graph, Show on and Delete keep what the screen drew as its own, as they keep its length.
  Change layout keeps the screen's own values, with a template's look's in their place where it
  picks a template. A forecast graph newly added in the editor has none of its own: it draws its
  graph's.

### The wire

- Nothing new reaches the watch: no message key, no persist key, no C change. The graphs the
  screens show are a graph at a length with a display (`graph-styles.js` `graphsShown`): two
  screens with the same graph and length but another display take a slot each. Three screens show
  three graphs at most, so every one has a slot. `pairSettings` lays the display over the graph's
  values, and `packRecord` packs it.
- The records ride while a shown graph's display differs from the flat keys' as well
  (`recordsRide`), since only a record carries a screen's own. Otherwise none rides, and the
  watch draws the flat look, as before. (Since December 2026 one also rides for a graph whose High
  and low is Off with High/low includes feels-like & dew point on: only its scale byte tells the
  watch which bytes `TEMP_MIN` and `TEMP_MAX` stand on, `forecast-axis.js` `scaleUnsaid`.)
- Emery's heaviest Clay bundle stays 697 B: three records, as before
  (`test/repo/inbox-size.test.js`).

### Telemetry

- `graphDisplay0` to `graphDisplay2`: what each screen's forecast graph shows, on emery only. 0
  for a screen without one, else High and low (1 On axis, 2 On graph, 3 Off, as chosen) times
  100, plus the grid (0 off, else 1 + Grid line values' choice: Auto, Left, Right, Both, Off)
  times 10, plus 1 with Day / night shading. They replace `forecastAxisNumbers` and `grid`, and
  on emery `dayNightShading`, a graph's stored values, which no longer say what a screen shows.
  The ingest (`handler.ts`) takes the three and keeps the old ones for older apps. The heaviest
  header is 4145 B of 4608 (it was 4149).

## Rejected

- Display rows in the graph's dialog that write the screen it was opened from. The dialog edits a
  graph that screens share, and the Graphs tab opens it with no screen (ADR 0016's reason for the
  length).
- High and low On axis at 3 or 5 days. A days graph has no axis strip (ADR 0014); the owner keeps
  it that way.
- Writing the four values of every graph into its screens at the update (a migration). It would
  write every user's settings for no change on the watch.
- Moving the two shared rows to a card of their own on the Graphs tab. The scale would then read
  High and low, which is each screen's, from nowhere in particular, and the Graphs tab is where
  the owner wants mainly the metrics and colors.
- Larger graph fonts in the sheet, beside the scale. A watch whose screens show no forecast graph
  could not reach it, though it sets the rain radar's and the health graph's labels too.

## Consequences

- One graph on two screens with two displays takes two of the watch's three slots.
- A graph keeps stored display values that nothing shows: what a screen without its own draws.
- The "New in this update" tips of 3.6.0: Grid lines joined Daily summary's tip, as both are set
  in the screen editor now (`feature-tips.js`).

## Amendment, 2026-12-11: Grid line values beside On axis

While a screen's High and low is On axis, the sheet's Grid line values offers Right and Off alone,
and picking On axis stores Right in place of Left, Both or Auto (ADR 0013's amendment of the same
day: "it would clash with the values on the graph on the left side"). `graphDisplay<i>` still
reports Grid line values as chosen.
