# Daily summary is a piece of the screen

On the Pebble Time 2, Daily summary shows each day's weekday, weather icon, and high and low. It
is a piece of the screen, as Calendar is: each screen places it anywhere in its order, with its
own days, Weather icons and Weekdays, set in an editor of its own over the screen editor. Beside a
days graph of as many days it takes the graph's columns.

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
  watch's, redrawn at each change, and under it the screen's Days (5 days, 3 days), Weather icons
  and Weekdays, each on unless turned off (`screens-page.js` `openDaily`, `custom-layout-schema.js`
  `dailySection`). Each change lands on the screen at once, so the picture, the screen editor and
  Save see it; × puts back what the editor changed, Done keeps it. The row's Days picker is gone.
- What the watch has no room for is greyed out, saying "Too tall for the watch", as the screen
  editor's Rows and Size picker does: 5 days, Weather icons or Weekdays turned on where the
  screen would stop fitting. What makes Daily summary shorter (3 days, a row turned off) is never
  greyed out, even on a screen too tall already: it is how to make room. A screen too tall says
  so under the editor's picture, in the screen editor's words.
- Per screen: `viewDailyDays<i>` ('3' or '5'), `viewDailyIcons<i>` and `viewDailyWeekdays<i>`
  (booleans, on unless stored false). The Watchface tab's Daily summary card is gone with its one
  Weather icons for every screen (`dailySummaryIcons`): a screen with no Weather icons of its own
  reads that as it was stored (`view-cycle.js` `dailyIconsOf`), and the page keeps it stored, a
  hidden key, so no first-build install loses its choice. The first dev builds' places ('clock',
  'over', 'under') still read in theirs.
- On a screen with the Calendar where Daily summary fits only without it, its Add chip shows
  anyway, with "Adding Daily summary removes the Calendar to make room." under the chips; a tap
  removes the Calendar and adds Daily summary at 5 days, or 3 where only 3 fit
  (`screens-page.js` `dailyAdded`). Where it fits neither way, no chip: only a screen too tall
  already is like that (3 calendar rows, two bars and a 4-row graph). The Calendar's own chip
  only adds: it shows where the Calendar fits beside Daily summary, as before.
- A drag that leaves the screen too tall is kept, as every move in the screen editor is, and the
  editor says "Too tall for the watch" under its picture. Nothing new is made for Daily summary.
- On the wire: `CLAY_DAILY_SUMMARY`, an int on the Clay message, a known emery's bundle only:
  4 bits a screen (screen i at bits 4i to 4i + 3): bits 0-2 its place, 0 none, else p - 1 is how
  many of the screen's bands, in the order the watch stacks them (the body last), stand above
  it; bit 3 set for 3 days, clear for 5. Bit 13 + i set: screen i's Weather icons off; bit 16 + i
  set: its Weekdays off; both only for a screen that shows Daily summary, so a screen as it ships
  sends no bit more. Bit 12, the first builds' Weather icons for every screen, is retired: never
  sent, never read (the phone sends each screen's own; a first build's stored word reads as icons
  on until the phone sends again). The same 4 B int carries them, 11 B with its tuple header, so
  the Clay bundle doesn't grow (`test/repo/inbox-size.test.js`); the watch keeps the word in a
  `uint32_t` of its config (60 B of 64 on emery). The view's ext bits 13-14 go back to clear.

### Where it stands

- Daily summary is a band of the stack, at its own height, wherever its place puts it: under the
  strip, between any two pieces, right over the graph or right under it. The height is a pure
  function of the days, the icons and their size, and the weekdays, shared by the engine and the phone's
  `stackNeed`, held together by `scripts/check-fit-lockstep.js`. It stands beside a calendar,
  a radar or any other piece; the editor's fit check keeps the screen's pieces on the screen.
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
  icons, 38 without the weekdays, 18 with neither; at 3 days 38, 35, 21 and 18. Bold values add
  nothing (What it draws). The watch never draws taller than that.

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
- Bold values print the summary bold, its weekdays with its numbers, at 3 days only
  (`daily_summary_bold`); at 5 days it stays regular, the summary's own rule, set for the user.
  Measured in Gothic 24, a pair of two-digit numbers fits a 5-day column regular (45|37 is 39 px,
  of the 39 a 40 px column leaves with its 1 px) and not bold (44 px). Bold, each high would print
  over its low: 72 px with the icons, and on the common screen (Clock, Forecast bar, Daily
  summary, Forecast graph) the room is 60 px. A smaller weekday (the owner's ask) doesn't make it
  fit: 69 px with the weekday in Gothic 18, 67 in Gothic 14. So 5 days take regular numbers
  whatever Bold values says, and fit wherever they fit without it.
- 3 days print bold, as the first builds did. Beside the icon a day needs the icon, 4 px and
  its pair, of the 65 px a 66 px column leaves (63 in a 3-day graph's 64 px columns). A bold 12|6
  is 34 px and keeps every icon (the cloud at 15 px in a 64 px column). Two two-digit numbers are
  44 px bold and 39 regular: beside the 23 px partly cloudy icon or the 26 px cloud they don't fit
  even regular, and bold they fit only beside the 15 px sun or rain in a 66 px column. There the
  fit leaves the icons out (next point), on all three days: with a pair of two-digit numbers, as
  in °F, one cloudy day takes the icons off.
- A day whose high|low doesn't fit its column: the summary takes the first of these that fits
  and is no taller than the screen's look. At 3 days the 15 px icon (it stands beside the
  numbers, so a smaller icon gives them room); then the icons go, the weekdays kept; then every
  day drops its weekday and prints its high over its low in the weekday's row, the icon kept (as
  tall at 5 days, 55 px; 35 at 3); then the icons go with each high over its low. At 5 days the
  icons going gives no room (the icon stands over the numbers), so 5 days take the order the
  first version had. If none fits, the last of them no taller is drawn: a day may run past its
  column, never past the summary's height. `test/c/daily_summary_test.c` (`test_never_taller`)
  checks every look a screen sets against random widths, and
  `scripts/check-daily-summary-lockstep.js` holds the phone's looks and every fit to the
  watch's.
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
  `dailySummary2`: 0 without it, else its place, as sent, times 1000, its days times 100, 10 with
  Weather icons and 1 with Weekdays). The settings header's cap went from 4096 to 4608 B with them,
  on the phone (`telemetry-settings.js`) and in the ingest (`handler.ts`), which deploys first.

## Amendment, 2026-12-07: the days beside it are the screen's (ADR 0016)

Whether the forecast graph beside Daily summary is a days graph of as many days follows the length
the screen draws the graph at (ADR 0016), not the length its graph style stores: both are set in
the screen editor now. The watch reads it as before, off the record in the screen's slot, and the
settings page's picture of the screen reads the same (`preview-watch.js`).
