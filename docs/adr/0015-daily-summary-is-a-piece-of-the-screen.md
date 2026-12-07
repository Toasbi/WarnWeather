# Daily summary is a piece of the screen

On the Pebble Time 2, Daily summary shows each day's weekday, weather icon, and high and low. It
is a piece of the screen, as Calendar is: each screen places it anywhere in its order, with its
own days, Weather icons, Weekdays and Bold values, set in an editor of its own over the screen
editor. Beside a days graph of as many days it takes the graph's columns.

## Context

- The owner, on the settings canvas (row 8, versions 70 to 85, 6 Dec): "it should be its own
  element. it should be configured like the calender, very simple with day count and icons
  on/off"; "the daily summary and graph align perfectly if they are above each other or below each
  other with the same day count"; "the day lines need to connect with the graph"; "join these
  two, no divider in between them"; and in the plan doc: "could we use smaller icons when space is
  tight? Like the 15px version?", and for a day too wide, "first try the smaller icon and then"
  every day's high over its low.
- The owner, 7 Dec: "I want to be able to edit the daily summary in the screen edit where I also
  order the different elements. it should just open a screen with a preview like status Bars,
  where I can enable the icon, also set day count, disable the weekdays"; "I think we need to set
  some things automatically because I don't think users have time to tinker with everything like
  me"; and for 5 days with Bold values, "maybe we can just lower the weekday font size so it could
  fit?". On the Calendar screen: show Daily summary's chip, and a tap removes the Calendar to make
  room. At 3 days the weekday stands over the icon and the high and low.
- The owner, 7 Dec, later: "Can I set Bold values in the daily summary please? Currently I have
  bold values enabled, but it doesn't apply to my 5 day daily summary.. And makes the numbers much
  harder to read."; "Also if there is space there should be a little gap between min and max and
  the divider.. Without they sitting super tight". At 5 days, a new look where the bold pair has
  no room: the icon beside its high over its low.
- The layout engine (`src/c/windows/layout.c`, `STACK_ORDER`) always puts the body band last, so
  no piece can stand under the graph. Nothing tells one piece where another's columns are:
  `MainLayout` holds rectangles.
- The view's ext word (`view-cycle.js` `packExt`, `layout.h`) has bits 13 and 14 free; bit 15
  must stay clear. Every value of the `top` and `body` fields is taken.
- Emery has the condition drawings at 17, 15 and 13 px (`resources/data/PX_*_EMERY_<n>.grid`),
  streamed by `status_row_icons_draw` with no heap.

## Decision

### The settings

- Each screen holds Daily summary as a piece of its own in the screen editor, dragged by its
  handle to any place in the screen's order, as every other piece is (the owner, 7 Dec: "Why
  can't I freely drag the daily summary like other elements ... I want to change the count of
  days instead of changing the position"). The first version's place picker (over the clock, over
  the graph, under the graph) is gone. Emery only.
- Its row has an Edit and a ✕, as a status bar's row. Edit opens Daily summary's editor over the
  screen editor, as a bar's dialog: the screen's picture on top, a CSS pixel for each of the
  watch's, redrawn at each change, and under it the screen's Days (5 days, 3 days), Weather icons,
  Weekdays and Bold values (`screens-page.js` `openDaily`, `custom-layout-schema.js`
  `dailySection`). Each change lands on the screen at once, so the picture, the screen editor and
  Save see it; × puts back what the editor changed, Done keeps it. The row keeps a Days dropdown
  beside its Edit, as the forecast graph's row has its length (the owner, 7 Dec: "the daily
  summary should keep its drop down for the days in the screens settings").
- What the watch has no room for is greyed out, saying "Too tall for the watch", as the screen
  editor's Rows and Size picker does: 5 days, Weather icons, Weekdays or Bold values turned on
  where the screen would stop fitting. What makes Daily summary shorter (3 days, a row turned off)
  is never greyed out, even on a screen too tall already: it is how to make room. A screen too
  tall says so under the editor's picture, in the screen editor's words.
- Per screen: `viewDailyDays<i>` ('3' or '5'), `viewDailyIcons<i>` and `viewDailyWeekdays<i>`
  (booleans, on unless stored false), and `viewDailyBold<i>` (a boolean). A screen with no Bold
  values of its own reads the Bold values switch (`statusBoldAll`) as stored (`view-cycle.js`
  `dailyBoldOf`), as 3 days did, so a 3-day summary stays bold where it was, and a 5-day one turns
  bold where the switch is on (the owner's ask, Context). With the icons, 3 days bold count room
  for the icon beside its high over its low (What it draws). The settings page stores the
  switch's value for each screen at its first visit (`screens-page.js` `keepDailyBold`, a load
  hook, so the page holds nothing to save), and from then on the switch no longer moves a summary:
  its Bold values is its own. Only on a known emery. The Watchface tab's Daily summary card is
  gone with its one Weather icons for every screen (`dailySummaryIcons`): a screen with no Weather
  icons of its own reads that as it was stored (`view-cycle.js` `dailyIconsOf`), and the page
  keeps it stored, a hidden key, so no first-build install loses its choice. The first dev builds'
  places ('clock', 'over', 'under') still read in theirs.
- On a screen with the Calendar where Daily summary fits only without it, its Add chip shows
  anyway, with "Adding Daily summary removes the Calendar to make room." under the chips; a tap
  removes the Calendar and adds Daily summary at 5 days, or 3 where only 3 fit (`screens-page.js`
  `dailyAdded`). Daily summary takes the screen's Bold values; where only 3 days without it fit,
  the tap turns it off, before it removes the Calendar (the Calendar is a row, Bold values a
  style). Where it fits neither way, no chip: only a screen too tall already is like that (3
  calendar rows, two bars and a 4-row graph). The Calendar's own chip only adds: it shows where
  the Calendar fits beside Daily summary, as before.
- A drag that leaves the screen too tall is kept, as every move in the screen editor is, and the
  editor says "Too tall for the watch" under its picture. Nothing new is made for Daily summary.
- On the wire: `CLAY_DAILY_SUMMARY`, an int on the Clay message, a known emery's bundle only: 4
  bits a screen (screen i at bits 4i to 4i + 3): bits 0-2 its place, 0 none, else p - 1 is how
  many of the screen's bands, in the order the watch stacks them (the body last), stand above it;
  bit 3 set for 3 days, clear for 5. Bit 13 + i set: screen i's Weather icons off; bit 16 + i set:
  its Weekdays off; bit 19 + i set: its Bold values on; each only for a screen that shows Daily
  summary, so a screen as it ships sends no bit more. The watch reads the summary's bold from its
  bit, no longer from the graph's flag (`daily_summary_bold`); a word stored before the bit reads
  every screen regular until the phone sends again, which it does at its next start, the word
  having changed. Bit 12, the first builds' Weather icons for every screen, is retired: never
  sent, never read (the phone sends each screen's own; a first build's stored word reads as icons
  on until the phone sends again). The same 4 B int carries them (bits 0-11 and 13-21), 11 B with
  its tuple header, so the Clay bundle doesn't grow (`test/repo/inbox-size.test.js`); the watch
  keeps the word in a `uint32_t` of its config (60 B of 64 on emery). The view's ext bits 13-14 go
  back to clear.

### Where it stands

- Daily summary is a band of the stack, at its own height, wherever its place puts it: under the
  strip, between any two pieces, right over the graph or right under it. The height is a pure
  function of the days, the icons and their size, the weekdays and Bold values, shared by the
  engine and the phone's `stackNeed`, held together by `scripts/check-fit-lockstep.js`. It stands
  beside a calendar, a radar or any other piece; the editor's fit check keeps the screen's pieces
  on the screen.
- Right over or right under a forecast graph (the body's, or a top graph's) it joins it, as the
  first version's over and under did: flush on the graph's top edge over it, under a 4 px gap
  under it. Beside a days graph of as many days, the screen's Weekdays decide: on, the summary
  draws them and the graph drops its own and keeps its ticks, over it or under it alike; off, the
  summary draws none and the graph keeps its own (`daily_summary.h` `daily_summary_ticks_only`),
  as it does where the fit drops the summary's weekdays (What it draws). The weekdays never show
  twice, and never go missing. The lines between the days run the summary's height on into the
  graph's midnight lines. Beside an hourly graph or another day count both keep their weekdays,
  and the lines stay in the summary's rows.
- Anywhere else it stands alone: its lines stay in its rows, 1 px in from its top and bottom.
- Beside it the screen's status bars take the size a 2-row calendar gives them (the owner, 7 Dec:
  Gothic 24 and 5 days on Clock, Forecast bar, Daily summary, Forecast graph). A screen with no
  calendar or a 1-row one counts its rows over the clock as 2 (`layout.c` `status_tier_for`,
  `view-cycle.js` `rowTier`): its one bar under the clock takes the compact 20 px pitch in place
  of the 30 px row, and a pair of bars squeezes as beside a 2-row calendar. A screen without Daily
  summary keeps its sizes. So Clock, Forecast bar, 5 days and a forecast graph fit, with 5 px
  to spare (60 px of room); Calendar (2 rows), Clock, Forecast bar and a forecast graph leave
  21 px, room for 3 days without their weekdays only, so Daily summary's chip takes the
  Calendar's place there (The settings).
- The fit check counts the look the screen sets (`daily_summary.h` `daily_wire_look`,
  `view-cycle.js` `dailyLookOf`): at 5 days 55 px with the icons and the weekdays, 35 without the
  icons, 38 without the weekdays, 18 with neither; at 3 days 38, 35, 21 and 18. With Bold values
  and the icons it counts room for the icon beside its high over its low too (`daily_summary_h`,
  What it draws): 52 px with the weekdays, 35 without, so 3 days count 52 and 35, and 5 days
  stay at 55 and 38. The watch never draws taller than that. On the common screen 5 days and 3
  days fit bold; with a second bar 3 days fit regular (38 px) and not bold (52), and beside the
  2-row calendar's 21 px 3 days without their weekdays fit regular, or bold without the icons.

### Its columns

- With a days graph of as many days on the same screen, the summary takes the graph's columns
  (ADR 0014's column rule): each day stands over its own day, wherever the summary stands. 3 days
  over a 3-day graph: three 64 px columns from the left edge; the graph's run-on into the 4th day
  has no column.
- Otherwise: equal whole-pixel columns from the left edge, floor(200 / days).

### What it draws

- 5 days: each day's weekday, its icon under it, its high|low under that, centered. 3 days: the
  weekday on top, centered, and under it the icon and, 4 px right of it, the high|low on the
  icon's middle row, the two centered in the column as one (the owner, 7 Dec). Weather icons off:
  the weekday over the high|low. Weekdays off: the rest as it is, without the weekday's row.
  Gothic 24 (the owner, 7 Dec: "a step bigger would be good"); the weekday and the high in the
  text color, the '|' and the low light gray (dark gray on a light theme), the lines between the
  days in the graph style's midnight-line color.
- Icons: 17 px; 15 px where 17 px would leave the screen's forecast graph's plot under 20 px.
- Bold values, the screen's, prints the weekday, the high and the low in Gothic 24 Bold, at 3
  days and at 5, in every look the fit takes (`daily_summary_bold`, read from the screen's look
  before the fit: the fitted look keeps no Bold bit). The 3-day summaries print bold as they did
  for a switch that was on; at 5 days the first version kept the numbers regular, which the owner
  found harder to read (Context).
- Measured in the watch's fonts (`watch-fonts.generated.js`, read out of the firmware): Gothic 24
  draws a digit 9 px across, '|' 3 px and '-' 6 px; Gothic 24 Bold a digit 10 px (8 of ink, 1 px
  either side), '|' 4 px and '-' 6 px. So 45|37 is 39 px regular and 44 bold, 12|6 30 and 34, a
  bold two-digit number 20. A day fits while it leaves its column 1 px: a 5-day column is 40 px
  (39 for the day), a 3-day one 66 (65), or 64 (63) in a 3-day graph's columns. At 5 days 45|37
  fits regular and not bold. At 3 days a day beside its icon needs the icon, 4 px and its pair:
  bold beside the 23 px partly cloudy icon, 23 + 4 + 44 = 71 px. The icons' widths at 17 px and at
  15 px: sun 19 and 16, moon 15 and 15, partly cloudy 23 and 23, partly cloudy at night 23 and 17,
  cloud 26 and 23, fog and haze 19 and 17, drizzle 18 and 18, rain 18 and 16, sleet 20 and 18,
  snow 19 and 18, hail and thunder 18 and 16, wind 15 and 13.
- The icon beside its high over its low (`DAILY_LOOK_BESIDE` with `DAILY_LOOK_STACKED` at 5 days;
  at 3 days the icon always stands beside the numbers): the weekday on top when on, under it the
  icon on the left and the high over the low on the right, the two centered in the column as one,
  each number centered on the wider, the low in the low's color. The numbers take 31 rows (two
  caps of 14 and 3 between), the icon centered on them: 52 px with the weekdays, 35 without, at 3
  days and at 5. At 5 days a day needs its icon, the band's gap (below) and the wider number: bold
  two-digit numbers fit beside the 17 px icons up to 19 px wide (the sun, fog, haze and snow with
  no gap; rain, drizzle, hail and thunder with 1 px; the moon and wind with 2), and beside every
  15 px icon but the cloud and the partly cloudy one, 23 px wide. At 3 days it stands 4 px from
  them, as beside a high|low, and fits beside every icon (26 + 4 + 20 = 50 px). It needs no
  smaller weekday (the owner's first ask, Context): with each high over its low under the icon, 5
  days were 72 px with the weekday in Gothic 24, 69 in Gothic 18 and 67 in Gothic 14, of the
  common screen's 60.
- A day that doesn't fit its column: the summary takes the first of these that fits and is no
  taller than the screen's look (`daily_summary_fit`). Up to 5 each keeps the weekdays: 2 to 4
  make the icon smaller or stack the numbers beside it, 5 drops the icons. 6 and 7 stack every
  high over its low, 6 keeping the icons in the weekdays' place and 7 the weekdays without the
  icons, the order the first version had. The numbers stay bold in all of them.
  1. The screen's look.
  2. At 3 days, the 15 px icons (they stand beside the numbers, so a smaller icon gives them room).
  3. The icon beside its high over its low.
  4. The same with the 15 px icons.
  5. The icons off, the weekdays kept.
  6. Every day's high over its low in the weekday's row, the weekdays off, the icon kept: over it
     at 5 days (55 px), beside it at 3 (35 px).
  7. The icons off, each high over its low.

  The look in 3 and 4 keeps the weekdays, the icons and the bold numbers, so it stands before any
  look that drops the icons. With Bold values the screen counts room for it. A regular summary takes
  it only where it is no taller than the screen's look: at 5 days, where a high|low doesn't fit its
  column (-10|-5 is 42 px) and every day's icon fits beside it; never at 3 days (52 px of 38). If
  none fits, the last of them no taller is drawn: a day may run past its column, never past the
  summary's height. The watch lays the band out at the height of the look the fit took
  (`main_window.c` fits before it lays out), so 3 days bold whose days fit side by side take 38 px
  and leave the rest of the 52 their screen counts to a graph that fills it.
  `test/c/daily_summary_test.c` (`test_never_taller`) checks every look a screen sets against random
  widths, and `scripts/check-daily-summary-lockstep.js` holds the phone's looks and every fit to the
  watch's.
- So with two-digit numbers, 5 days bold take the icon beside them: the 17 px icons where every
  day's fits, else the 15 px ones; a cloudy or partly cloudy day drops the weekdays (6). 3 days
  bold keep 12|6 beside the icons in a 66 px column, and take the icon beside its high over its low
  for two two-digit numbers.
- The gap (the owner, 7 Dec: "if there is space there should be a little gap between min and max
  and the divider"; "I think we need to set some things automatically"): each band draws 2 px of
  extra space either side of its '|', else 1, else 0, the most that lets every day of the band keep
  the look the fit took (`daily_summary_with_gap`). One gap for the whole band, so its days look
  alike. The look comes first: a gap never costs an icon, an icon's size or a weekday. In the icon
  beside its high over its low at 5 days the same gap stands between the icon and the numbers; at
  3 days the icon stands its 4 px from them. A high over its low under its icon has no '|' and no
  gap. There is no setting for it. The settings page's picture draws the same gap
  (`daily-summary-look.js` `withGap`, held to the watch's by the lockstep). Measured: 5 days
  regular, 5|2 and 12|6 take 2 px and 45|37 none; 5 days bold, 12|6 (34 px) 2 px, and beside the
  icon none by the 17 px sun, 1 px by rain, 2 px by the 15 px sun; 3 days regular, 45|37 beside the
  sun 1 px and 5|2 2 px; 3 days bold, 12|6 beside the cloud none in a 66 px column, and 1 px with
  the 15 px icons in a 3-day graph's 64 px.
- Without the day's data nothing is drawn, and its rows stay reserved.
- Days before today, by the watch's clock, drop out; the summary then shows fewer days until the
  phone sends again.

### The data

One tuple, `DAILY_SUMMARY_UINT8`, in a weather category of its own, `daily`, sent while a screen
shows Daily summary and only when its bytes change.

| Bytes | What |
| --- | --- |
| [0] | n, the days, 1 to 5 |
| [1..4] | the first day's local midnight, uint32 LE epoch seconds |
| [5..] | 3 bytes a day: the condition (`status_line.h` `STATUS_ICON_COND_SUN`..`COND_WIND` minus `STATUS_ICON_COND_SUN`, 0..13), the high and the low, int8 in the display unit |

- 20 B for 5 days, 27 B with its header.
- Today's high and low are the Today's high and low slot's: the temperatures seen today and the
  forecast to midnight (`day-peaks.js` `dayRange`). One domain module makes every day's pair, and
  the slot and the summary both read it, so they never disagree: the slot's tomorrow, shown past
  midnight, is the summary's second day. The slot keeps its text in its bar on every watch; the
  summary's bytes ride their own tuple on emery.
- The other days' high, low and condition come from the provider's own daily forecast where it
  has one: OpenWeatherMap's One Call `daily` and Open-Meteo's `daily`, in the responses already
  fetched, and Weather Underground's v3 `daily/5day` (its key answers it: ADR 0014), one request
  more while a screen shows Daily summary, read through `calendarDayTemperatureMax` / `Min`, which
  stay set all day. Else they come from the provider's hours, and past its reach from Open-Meteo
  (ADR 0014). A condition from hours is the worst from 6:00 to 20:00, the rule the Weather tab
  already uses (`weather-tab-model.js` `pickDailyIcon`, moved to a shared domain module).

## Consequences

- The layout engine and its phone mirror gain a fifth movable band, placed by the count of bands
  above it, so the 12 stack orders stay as they are.
- A screen can show Calendar and Daily summary together.
- The screen editor gains a fourth piece kind; the preview draws it in `preview-watch.js`.
- Daily summary's row opens an editor of its own over the screen editor, as a status bar's row
  and the forecast graph's do; the Watchface tab has no Daily summary card.
- Telemetry reports each screen's Daily summary while a screen shows it (`dailySummary0` to
  `dailySummary2`: 0 without it, else 10000 with Bold values, its place, as sent, times 1000, its
  days times 100, 10 with Weather icons and 1 with Weekdays). The settings header's cap went from
  4096 to 4608 B with them, on the phone (`telemetry-settings.js`) and in the ingest
  (`handler.ts`), which deploys first; the ingest takes open-ended ints, so Bold values' 10000
  needed no deploy (4160 of 4608 B at the heaviest).
- `DailyLook` is 16 bits (the Bold bit and the gap's two), on the watch and in `ViewSpec`.

## Amendment, 2026-12-07: the days beside it are the screen's (ADR 0016)

Whether the forecast graph beside Daily summary is a days graph of as many days follows the length
the screen draws the graph at (ADR 0016), not the length its graph style stores: both are set in
the screen editor now. The watch reads it as before, off the record in the screen's slot, and the
settings page's picture of the screen reads the same (`preview-watch.js`).
