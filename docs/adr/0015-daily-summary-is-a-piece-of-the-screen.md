# Daily summary is a piece of the screen

On the Pebble Time 2, Daily summary shows each day's weekday, weather icon, and high and low. It
is a piece of the screen, as Calendar is: each screen places it anywhere in its order, with its
own days, Weather icons, Weekdays, Bold values and Stack high and low, set in an editor of its own
over the screen editor. Beside a days graph of as many days it takes the graph's columns.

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
- The owner, 7 Dec, on the icons: "regarding the icons: can you choose for now the next smaller
  size of the icon if it does not fit?" (narrower drawings of the clouds waited on the owner's
  pick; on 12 Dec the owner chose them, so that a cloudy day no longer drops the band's weekdays:
  Icons, below). And the owner OK'd the proposal "at 3 days with Bold values, always draw the tall
  look. Every day looks the same and nothing jumps."
- The owner, 11 Dec: "Grey min temp needs darker color on the light themes", and, told that the
  low was already the darkest grey (#555555, dark gray) and that the next darker is black: "black
  it is then". And: "When weekdays are disabled and it's sitting above/below the graph, then the
  weekdays of the graph should not be shown".
- The owner, 11 Dec, later, of 5 days with Bold values in °C (12 over -1, 9 over -1 and 3 over -2,
  each number centered whole, so a digit stood up to 3 px off the one over it): "in the daily
  summary the digits should be aligned above each other when there is a - sign before.. currently it
  centres including the minus sign.. but that looks off".
- The owner, 11 Dec, once 3.6.0 had shipped with 5 days in Gothic 18: "i dont like that the 5 day
  forecast has the smaller font size now.. can we add an option to stack the high low number
  instead?!" (Amendment, 2026-12-11: Stack high and low).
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
  Weekdays, Bold values and Stack high and low (`screens-page.js` `openDaily`,
  `custom-layout-schema.js` `dailySection`). Each change lands on the screen at once, so the
  picture, the screen editor and Save see it; × puts back what the editor changed, Done keeps it.
  The row keeps a Days dropdown beside its Edit, as the forecast graph's row has its length (the
  owner, 7 Dec: "the daily summary should keep its drop down for the days in the screens settings").
- What the watch has no room for is greyed out, saying "Too tall for the watch", as the screen
  editor's Rows and Size picker does: 5 days, Weather icons, Weekdays, Bold values or Stack high and
  low turned on where the screen would stop fitting, and a row turned off that makes it taller (Bold
  values off, Amendment, 2026-12-12: each pick weighed by the height it gives). What leaves the
  screen no taller (3 days, a row turned off, nearly always) is never greyed out, even on a screen
  too tall already: it is how to make room. A screen too tall says so under the editor's picture,
  in the screen editor's words.
- Per screen: `viewDailyDays<i>` ('3' or '5'), `viewDailyIcons<i>` and `viewDailyWeekdays<i>`
  (booleans, on unless stored false), `viewDailyBold<i>` (a boolean), and `viewDailyStack<i>` (a
  boolean, off unless stored true: `view-cycle.js` `dailyStackOf`). A screen with no Bold values of
  its own reads the Bold values switch (`statusBoldAll`) as stored (`view-cycle.js` `dailyBoldOf`),
  as 3 days did, so a 3-day summary stays bold where it was, and a 5-day one turns bold where the
  switch is on (the owner's ask, Context). With the icons, 3 days bold always draw the icon beside
  its high over its low (What it draws). The settings page stores the switch's value for each screen
  at its first visit (`screens-page.js` `keepDailyBold`, a load hook, so the page holds nothing to
  save), and from then on the switch no longer moves a summary: its Bold values is its own. Only on
  a known emery. The Watchface tab's Daily summary card is gone with its one Weather icons for every
  screen (`dailySummaryIcons`): a screen with no Weather icons of its own reads that as it was
  stored (`view-cycle.js` `dailyIconsOf`), and the page keeps it stored, a hidden key, so no
  first-build install loses its choice. The first dev builds' places ('clock', 'over', 'under')
  still read in theirs.
- On a screen with the Calendar where Daily summary fits only without it, its Add chip shows anyway,
  with "Adding Daily summary removes the Calendar to make room." under the chips; a tap removes the
  Calendar and adds Daily summary at 5 days, or 3 where only 3 fit (`screens-page.js` `dailyAdded`).
  Daily summary takes the screen's Bold values and Stack high and low; where only 3 days without
  them fit, the tap turns Bold values off, then Stack high and low, before it removes the Calendar
  (the Calendar is a row, the two a style). Where it fits neither way, no chip: only a screen too
  tall already is like that (3 calendar rows, two bars and a 4-row graph). The Calendar's own chip
  only adds: it shows where the Calendar fits beside Daily summary, as before.
- A drag that leaves the screen too tall is kept, as every move in the screen editor is, and the
  editor says "Too tall for the watch" under its picture. Nothing new is made for Daily summary.
- On the wire: `CLAY_DAILY_SUMMARY`, an int on the Clay message, a known emery's bundle only: 4 bits
  a screen (screen i at bits 4i to 4i + 3): bits 0-2 its place, 0 none, else p - 1 is how many of
  the screen's bands, in the order the watch stacks them (the body last), stand above it; bit 3 set
  for 3 days, clear for 5. Bit 13 + i set: screen i's Weather icons off; bit 16 + i set: its
  Weekdays off; bit 19 + i set: its Bold values on; bit 22 + i set: its Stack high and low on; each
  only for a screen that shows Daily summary, so a screen as it ships sends no bit more. The watch
  reads the summary's bold from its bit, no longer from the graph's flag (`daily_summary_bold`); a
  word stored before the bit reads every screen regular until the phone sends again, which it does
  at its next start, the word having changed. Bit 12, the first builds' Weather icons for every
  screen, is retired: never sent, never read (the phone sends each screen's own; a first build's
  stored word reads as icons on until the phone sends again). The same 4 B int carries them (bits
  0-11 and 13-24), 11 B with its tuple header, so the Clay bundle doesn't grow
  (`test/repo/inbox-size.test.js`); the watch keeps the word in a `uint32_t` of its config (60 B of
  64 on emery). The view's ext bits 13-14 go back to clear.

### Where it stands

- Daily summary is a band of the stack, at its own height, wherever its place puts it: under the
  strip, between any two pieces, right over the graph or right under it. The height is a pure
  function of the days, the icons and their size, the weekdays, Bold values and Stack high and
  low, shared by the engine and the phone's `stackNeed`, held together by
  `scripts/check-fit-lockstep.js`. It stands beside a calendar, a radar or any other piece; the
  editor's fit check keeps the screen's pieces on the screen.
- Right over or right under a forecast graph (the body's, or a top graph's) it joins it, as the
  first version's over and under did: flush on the graph's top edge over it, under a 4 px gap
  under it. Beside a days graph of as many days, over it or under it alike, the graph drops its
  weekdays and keeps its ticks while the summary draws its own, so the weekdays never show twice,
  and while the screen's Weekdays are off, so none show (the owner, 11 Dec: "When weekdays are
  disabled and it's sitting above/below the graph, then the weekdays of the graph should not be
  shown"; until then the graph kept its own there). Where the fit drops the summary's weekdays
  for room (What it draws), the screen's Weekdays on, the graph keeps its own, so the days stay
  named. The fitted look's no-weekdays bit is the same either way, so the watch reads the
  screen's look beside the fitted one (`daily_summary.h` `daily_summary_ticks_only`; on the
  settings page `daily-summary-look.js` `ticksOnly`). The lines between the days run the
  summary's height on into the graph's midnight lines. Beside an hourly graph or another day
  count both keep their weekdays, and the lines stay in the summary's rows.
- Anywhere else it stands alone: its lines stay in its rows, 1 px in from its top and bottom.
- Beside it the screen's status bars take the size a 2-row calendar gives them (the owner, 7 Dec:
  Gothic 24 and 5 days on Clock, Forecast bar, Daily summary, Forecast graph). A screen with no
  calendar or a 1-row one counts its rows over the clock as 2 (`layout.c` `status_tier_for`,
  `view-cycle.js` `rowTier`): its one bar under the clock takes the compact 20 px pitch in place
  of the 30 px row, and a pair of bars squeezes as beside a 2-row calendar. A screen without Daily
  summary keeps its sizes. So Clock, Forecast bar, 5 days and a forecast graph fit, with 5 px
  to spare (60 px of room); Calendar (2 rows), Clock, Forecast bar and a forecast graph leave
  21 px, room for 3 days without their weekdays only, so Daily summary's chip takes the
  Calendar's place there (The settings). Those count the forecast graph at its full 3 rows, as
  the chip still does; what the user picks counts it at 2, which leaves 20 px more (Amendment,
  2026-12-12: the forecast graph gets smaller to make room).
- The fit check counts the look the screen sets (`daily_summary.h` `daily_wire_look`,
  `view-cycle.js` `dailyLookOf`): at 5 days 55 px with the icons and the weekdays, 35 without the
  icons, 38 without the weekdays, 18 with neither; at 3 days 38, 35, 21 and 18. With Bold values and
  the icons it counts room for the icon beside its high over its low too (`daily_summary_h`, What it
  draws): 52 px with the weekdays, 35 without, so 3 days count 52 and 35, which they draw every day,
  and 5 days stay at 55 and 38. With Stack high and low it counts each high over its low: at 5 days
  72 px with the icons and the weekdays, 55 without the weekdays, 52 without the icons, 35 with
  neither; at 3 days 52 and 35, with the icons or without, bold or regular (since 2026-12-19, at 5
  days with the icons what Bold values counts, 55 and 38: the last amendment). The watch never draws
  taller than that. On the common screen 5 days and 3 days fit bold, 3 days fit stacked, and 5 days
  stacked fit without their weekdays (55 px) or their icons (52), not with both (72); with a second
  bar 3 days fit regular (38 px) and not bold (52), and beside the 2-row calendar's 21 px 3 days
  without their weekdays fit regular, or bold without the icons. Those are the rooms with the
  forecast graph at its full 3 rows; for what the user picks it may be 2 rows, 20 px more
  (Amendment, 2026-12-12: the forecast graph gets smaller to make room).

### Its columns

- With a days graph of as many days on the same screen, the summary takes the graph's columns
  (ADR 0014's column rule): each day stands over its own day, wherever the summary stands. 3 days
  over a 3-day graph: three 64 px columns from the left edge; the graph's run-on into the 4th day
  has no column.
- Otherwise: equal whole-pixel columns from the left edge, floor(200 / days).

### What it draws

- 5 days: each day's weekday, its icon under it, its high|low under that, centered. 3 days: the
  weekday on top, centered, and under it the icon and, 4 px right of it, the high|low on the
  icon's middle row, the two centered in the column as one (the owner, 7 Dec); with Bold values
  the icon beside its high over its low, every day (below). Weather icons off: the weekday over
  the high|low. Weekdays off: the rest as it is, without the weekday's row.
  Gothic 24 at 3 days and at 5 (the owner, 7 Dec: "a step bigger would be good"; 3.6.0's Gothic 18
  at 5 days is gone again: Amendment, 2026-12-11); the weekday and the high in the text color, the
  '|' and the low light gray, and black on a light theme (the owner, 11 Dec, Context: dark gray,
  the darkest grey, wasn't dark enough there; `daily_summary_layer.h` `daily_summary_low_color`),
  the lines between the days in the graph style's midnight-line color.
- Icons: 17 px; 15 px where 17 px would leave the screen's forecast graph's plot under 20 px
  (`daily_summary_plot_look`). Beside its numbers, a day that doesn't fit its column takes the same
  icon a box smaller, 15 px, then 13 (the owner, 7 Dec: "can you choose for now the next smaller
  size of the icon if it does not fit?"; `daily_summary.h` `daily_day_icon_px`,
  `daily-summary-look.js` `dayIconPx`), as does a high over its low whose digits don't align there
  (The digits, below). Only that day: the others keep theirs. The smaller drawing stands centered in
  the look's 17 px icon row (15 beside a short graph, from which a day steps to 13), so the band
  keeps its height and is never taller than its look. That is the one-line look at 3 days and the
  icon beside its high over its low at 5. At 3 days with Bold values every icon fits at 17 px
  (below), and over its numbers, at 5 days, an icon keeps the look's box: the widest drawings, the
  cloud's and the partly cloudy icons' 18 px, fit a 40 px column. Only a day that doesn't fit at 13
  px either moves the band down the fallback order (below). Since 23 Dec (the last amendment) every
  icon fits at 17 px beside two digits, at 3 days and at 5, regular and bold, so only a number of
  three characters (-12, 105) takes a day a box down.
- Bold values, the screen's, prints the weekday, the high and the low in Gothic 24 Bold, at 3
  days and at 5, in every look the fit takes (`daily_summary_bold`, read from the screen's look
  before the fit: the fitted look keeps no Bold bit). The 3-day summaries print bold as they did
  for a switch that was on; at 5 days the first version kept the numbers regular, which the owner
  found harder to read (Context).
- Stack high and low, the screen's (the owner, 11 Dec, Context; Amendment, 2026-12-11: Stack high
  and low), prints every day's high over its low, in every look the fit takes (`DAILY_LOOK_STACKED`,
  set from the screen's bit by `daily_wire_look` and kept by the fit). At 5 days: the weekday on
  top, the icon under it and the high over the low under that, each number by its digits in the
  column (The digits): 72 px with the icons and the weekdays, 55 without the weekdays, 52 without
  the icons and 35 with neither (since 2026-12-19 the icon beside the pair, as Bold values draws it:
  the last amendment). At 3 days: the icon beside its high over its low, as 3 days bold
  draw it (52 px, 35 without the weekdays); without the icons the weekday over the high over the
  low (52, 35). No '|' and no gap, regular or bold. Off until the screen turns it on, so every
  summary stored before draws as it did.
- Measured in the watch's fonts (`watch-fonts.generated.js`, read out of the firmware): Gothic 24
  draws a digit 9 px across, '|' 3 px and '-' 6 px; Gothic 24 Bold a digit 10 px (8 of ink, 1 px
  either side), '|' 4 px and '-' 6 px. The watch measures a number's minus apart from its digits
  (`daily_summary_layer.c` `measure`: `DailyWidths` `hi_minus` and `lo_minus`, 0 for none), and the
  settings page's picture the same (`preview-watch.js` `dailyOf`). So 45|37 is 39 px regular and 44
  bold, 12|6 30 and 34, a bold two-digit number 20. A day fits while it leaves its column 1 px: a
  5-day column is 40 px (39 for the day), a 3-day one 66 (65), or 64 (63) in a 3-day graph's
  columns. At 5 days 45|37 fits regular and not bold. At 3 days a day beside its icon needs the
  icon, 4 px and its pair: 45|37 beside the partly cloudy icon, 18 + 4 + 39 = 61 px at 17 px. The
  icons' widths at 17, 15 and 13 px, since 23 Dec: the cloud and the partly cloudy icons, by day and
  at night, 18, 16 and 14, the moon 16, 15 and 12, wind 15, 13 and 11, every other 17, 15 and 13 (up
  to 23 px at 17 until then: the last amendment). `test/layout/domain/daily-summary-look.test.js`
  holds the list to the drawings: a new drawing changes them together.
- The icon beside its high over its low (`DAILY_LOOK_BESIDE` with `DAILY_LOOK_STACKED` at 5 days; at
  3 days the icon always stands beside the numbers): the weekday on top when on, under it the icon
  on the left and the high over the low on the right, the two centered in the column as one, each
  number by its digits (below), the low in the low's color. The numbers take 31 rows (two caps of 14
  and 3 between), the icon centered on them: 52 px with the weekdays, 35 without, at 3 days and
  at 5. At 5 days a day needs its icon, the band's gap (below) and the wider number, a pixel more
  where a minus hangs past the digits (below): bold two-digit numbers, 20 px, fit beside an icon up
  to 19 px wide, so beside every one at 17 px (the cloud and the partly cloudy icons, 18 px wide,
  with 1 px of gap, the others with 2). Each day takes the largest box it fits with its digits
  aligned (Icons). At 3 days it stands 4 px from them, as beside a high|low, and every icon fits at
  17 px (18 + 4 + 20 = 42 px of 63; a bold -12, 26 px, 48; a bold 105, 30 px, 52), so a day's icon
  never steps down there. At 3 days with Bold values and the icons
  it is the look, every day (the owner, 7 Dec, Context): never the one-line bold look, so the band
  is 52 px tall every day (35 without the weekdays), the height its screen counts, and nothing
  beside it moves when the numbers change. 3 days regular keep the one-line look, each day's icon in
  its own box. It needs no smaller weekday (the owner's first ask, Context): with each high over its
  low under the icon, 5 days were 72 px with the weekday in Gothic 24, 69 in Gothic 18 and 67 in
  Gothic 14, of the common screen's 60.
- The digits (the owner, 11 Dec, Context; `daily_summary.h` THE DIGITS): wherever a high stands over
  its low, at 3 days and at 5, regular and bold, °C and °F, each number stands by its digits, and a
  minus hangs to their left, outside them. 3 over -2 puts the 2 straight under the 3, and in 12 over
  -1 the 1 stands where a 1 stands under 12. A high|low on one line is centered whole, as it was.
  - Beside the icon the digits of both stand on one block as wide as the wider number's digits, each
    centered on it (`daily_digits_at`), a minus left of the block. The numbers' room is the block
    and the longest minus past it (`daily_aligned_need_at`), centered with the icon where the two
    numbers were: wider than the wider number by a pixel only for a number over one with a digit
    fewer and a minus (12 over -1: the block 20 px bold, the -1's minus 1 px past it, 21 px), else
    as wide. A day whose digits don't align beside the icon in its box takes the next box down where
    they do: at 5 days bold, an icon 19 px wide beside a two-digit high over a one-digit low below
    zero (12 over -1, 21 px) takes its 15 px drawing, as the sun, the cloud, fog, haze and snow did
    until 23 Dec; centered whole, the two numbers took 20 px and those icons 17 px. Beside today's
    drawings, 18 px wide at the most, the 21 px fit. Where no box aligns them, the
    day keeps the box it took before and the number with the longest minus shifts right just as far
    as it must, the other digits still on the block: a number a pixel off its digits' place, never
    a look dropped for them. No high and low the wire carries (-128 to 127) comes to that beside any
    of the watch's drawings; only widths the lockstep makes up do.
  - Over the icon or without it (fallbacks 4 and 5, below), each number's digits stand centered in
    the column, its minus to their left. Where the minus would come within 1 px of the column's left
    edge, the number shifts right just enough, never past where it stood centered whole
    (`daily_column_number_x`): only a bold number below -99 at 5 days, 2 px right of its place.
  - The looks the fit takes are the same as with each number centered whole, over every band the
    lockstep tries (43,920) and every day of -128 to 127 beside each drawing, so every height the
    screen counts is the same (`daily_summary_h`, `view-cycle.js` `dailySummaryH`), and nothing is
    taller than counted. What moves is the numbers, the boxes above, and the gap (below), which
    never costs the digits their alignment.
  - `test/c/daily_summary_test.c` (`test_digits`) and `daily-summary-look.test.js` hold 3 over -2,
    12 over -1, -5 over -12, -12 over -15, 9 over 0 and 105 over 82, and the lockstep checks every
    high over its low it draws: on one block beside the icon where it aligns, centered by its digits
    in the column or 1 px in, never on the icon or past the column.
- A day that doesn't fit its column, with its icon at 13 px where the icon stands beside the
  numbers (Icons): the summary takes the first of these that fits and is no taller than the
  screen's look (`daily_summary_fit`). In each, a day whose icon stands beside its numbers takes
  its own box first. Up to 4 each keeps the weekdays: 2 stacks the numbers beside the icon, 3 drops
  the icons, 4 drops them and stacks every high over its low. 5 stacks every high over its low in
  the weekdays' place, the icons kept: the weekdays go only after every look without the icons
  (Amendment, 2026-12-12: the icons go before the weekdays). With the screen's Weekdays off there
  are none to keep, and 4 and 5 trade places, the order the first version had, so nothing changes
  there. The numbers stay bold in all of them, and with Stack high and low every one of them stacks
  them: each keeps the screen's `DAILY_LOOK_STACKED`.
  1. The screen's look; at 3 days with Bold values and the icons, the icon beside its high over
     its low.
  2. The icon beside its high over its low.
  3. The icons off, the weekdays kept.
  4. The icons off, each high over its low, the weekdays kept: 52 px.
  5. Every day's high over its low in the weekday's row, the weekdays off, the icon kept: over it
     at 5 days (55 px), beside it at 3 (35 px).

  The look in 2 keeps the weekdays, the icons and the bold numbers, so it stands before any look
  that drops the icons. With Bold values the screen counts room for it. A regular summary takes it
  only where it is no taller than the screen's look: at 5 days, where a high|low doesn't fit its
  column (-10|-5 is 42 px) and every day's icon fits beside it, at 13 px where it must; never at 3
  days (52 px of 38). If none fits, the last of them no taller is drawn: a day may run past its
  column, never past the summary's height. The watch lays the band out at the height of the look
  the fit took (`main_window.c` fits before it lays out): 3 days bold with the icons take their
  52 px (35) every day, and a 5-day band beside its high over its low leaves the rest of its 55 to
  a graph that fills it.
  `test/c/daily_summary_test.c` (`test_never_taller`) checks every look a screen sets against random
  widths, and `scripts/check-daily-summary-lockstep.js` holds the phone's looks and every fit to the
  watch's.
- The first order had two band-wide steps more, every icon at 15 px: at 3 days the screen's look
  with them (2 px shorter: 36 px), and the icon beside its high over its low with them. Each day's
  own box leaves them nothing to decide: the screen's look tries each day at 15 px and at 13 at
  once, so it fits wherever every icon at 15 did, and the icon beside its high over its low is as
  tall with the 15 px icons as with the 17 (52 and 35 px). Put back into the order, neither was the
  first look that fit in 200,000 random bands (3 and 5 days, °C and °F, bold and regular, 40, 64
  and 66 px columns), where 18,449 had taken one before; so they are gone. A regular 3-day band
  that took the 15 px icons is 38 px again, the height its screen counts. `SMALL` stays for the
  short forecast graph (Icons).
- So with two-digit numbers, 5 days bold take the icon beside them, each day's at 17 px, and the band
  keeps its icons and its weekdays (until 12 Dec a cloudy day's 13 px drawing was 20 px wide, and the
  band dropped its weekdays; until 23 Dec sleet and both partly cloudy icons took 15 px, and beside
  12 over -1 the sun, the cloud, fog, haze and snow did too). 3 days bold always take the icon beside
  its high over its low, every icon at 17 px, and 3 days regular keep every two-digit pair beside its
  icon at 17 px. A band falls back only for a number of three characters (-12, 105): at 3 days
  regular, a pair too wide even beside the 13 px drawing drops the icons (-12|-18, 51 px, beside any;
  105|82, 48 px, in a 3-day graph's columns beside any but wind); at 5 days the icons go (4) where
  neither the pair under the icon (39 px) nor the wider number beside the 13 px drawing fits: bold,
  -12 (26 px) beside the cloud or a partly cloudy icon (14 px wide at 13), and every three-digit
  number; regular, a three-digit number (27 px) beside any icon but the moon and wind.
- The gap (the owner, 7 Dec: "if there is space there should be a little gap between min and max and
  the divider"; "I think we need to set some things automatically"): each band draws 2 px of extra
  space either side of its '|', else 1, else 0, the most that lets every day of the band keep the
  look the fit took, its icon in the box it takes with no gap, its digits aligned where they align
  with no gap (`daily_summary_with_gap`). One gap for the whole band, so its days look alike. The
  look, the boxes and the digits come first: a gap never costs an icon, an icon's box, a weekday or
  a day's digits their alignment. In the icon beside its high over its low at 5 days the same gap
  stands between the icon and the numbers; at 3 days the icon stands its 4 px from them. A high over
  its low under its icon has no '|' and no gap. There is no setting for it. The settings page's
  picture draws the same gap (`daily-summary-look.js` `withGap`, held to the watch's by the
  lockstep). Measured: 5 days regular, 5|2 and 12|6 take 2 px and 45|37 none; 5 days bold, 12|6 (34
  px, without the icons) 2 px, and two digits beside the icon 1 px by the cloud and the partly cloudy
  icons (18 + 1 + 20 = 39) and 2 by every other; beside 12 over -1 (21 px) none by those three (18 +
  21 = 39), 1 px by the icons 17 px wide and 2 by the moon and wind; 3 days regular, 45|37 beside its
  icon 1 px in a 3-day graph's 64 px column (2 by the moon and wind) and 2 in a 66 px one; 3 days
  bold stack each high over its low beside the icon: no '|' and no gap.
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
  `dailySummary2`: 0 without it, else 100000 with Stack high and low, 10000 with Bold values, its
  place, as sent, times 1000, its days times 100, 10 with Weather icons and 1 with Weekdays). The
  settings header's cap went from 4096 to 4608 B with them, on the phone (`telemetry-settings.js`)
  and in the ingest (`handler.ts`), which deploys first; the ingest takes open-ended ints, so Bold
  values' 10000 and Stack high and low's 100000 needed no deploy (4148 of 4608 B at the
  heaviest).
- `DailyLook` is 16 bits (the Bold bit and the gap's two), on the watch and in `ViewSpec`.

## Amendment, 2026-12-07: the days beside it are the screen's (ADR 0016)

Whether the forecast graph beside Daily summary is a days graph of as many days follows the length
the screen draws the graph at (ADR 0016), not the length its graph style stores: both are set in
the screen editor now. The watch reads it as before, off the record in the screen's slot, and the
settings page's picture of the screen reads the same (`preview-watch.js`).

## Amendment, 2026-12-11: 5 days in Gothic 18, then in Gothic 24 again

The owner, 11 Dec: "the daily summary for 5 days where each temp has two digits.. is just too
cramped.. could we change the font size and make it a notch smaller?!". 3.6.0 printed 5 days'
weekdays, highs and lows in Gothic 18 (Gothic 18 Bold with Bold values), one Gothic size under 3
days' Gothic 24: a two-digit high|low was 31 px, bold 36, and every 5-day look 3 to 9 rows shorter
(49 px with the icons and the weekdays).

The owner, 11 Dec, once 3.6.0 had shipped: "i dont like that the 5 day forecast has the smaller font
size now.. can we add an option to stack the high low number instead?!". So 5 days print in Gothic
24 again, as 3 days do and as before 3.6.0, at every temperature, so the font never changes with the
weather (`daily_summary.h` THE FONT; `daily_summary_layer.h` `daily_summary_font_key`, which
`test/c/daily_summary_font_test.c` holds to the Gothic 24 the rows are laid out for). The numbers
above are Gothic 24's again: 55 px with the icons and the weekdays, 35 without the icons, 38 without
the weekdays, 18 with neither, and the icon beside its high over its low 52 and 35. No message key,
persist slot or inbox byte changes.

## Pebble Classic (2026-12-11)

Daily summary is the Pebble Time 2's alone, so the lean twin `src/c/windows/layout_aplite.c` takes
none of it. Every line it adds to `src/c/windows/layout.c` stands behind `PBL_PLATFORM_EMERY` (its
sixth band, `STK_DAILY`, and the joins), and the lines both share reduce to what they were on the
other watches: `STK_BANDS` is 5, `IS_TOPLIKE` is the top band alone and the body's fill keeps no
tail. Reviewed for 3.6.0; no port.

## Amendment, 2026-12-11: Stack high and low

The owner, 11 Dec, once 3.6.0 had shipped: "i dont like that the 5 day forecast has the smaller font
size now.. can we add an option to stack the high low number instead?!". So 5 days print in Gothic
24 again (the amendment above), and each screen's Daily summary has a Stack high and low of its own,
in its editor under Bold values: "Shows each day's high above its low instead of **21|14**." It is
off on every screen, stored before or new, until the user turns it on (`viewDailyStack<i>`, read
true only: `view-cycle.js` `dailyStackOf`), and the ready-made screens bring it off.

It prints every day's high over its low in every look the fit takes (What it draws). At 5 days the
pair stands under the icon, each number with the column's 40 px to itself, so nothing beside it is
cramped: one line taller than the high|low, 72 px with the icons and the weekdays, which the common
screen (60 px of room) has only without the weekdays (55) or the icons (52). There the switch is
greyed out, "Too tall for the watch", until one of them is off or a row goes (until 2026-12-12: the
forecast graph now gets smaller to make room, the last amendment). The icon beside the
pair, the look 5 days bold already fall back to (52 px), would fit with both, but it puts most
icons a box smaller beside a two-digit pair in a 40 px column. At 3 days it is the look 3 days bold
draw: the icon beside the pair, 52 px. Bold values print it in Gothic 24 Bold at the same heights.

It rides bit 22 + i of `CLAY_DAILY_SUMMARY`, the int that carries the screen's other Daily summary
values, so no message key, persist slot or inbox byte is added: the watch stores the word as sent
(`DAILY_WIRE_MASK` 0x1FFEFFF). Telemetry reports it in the screen's code, 100000 more; the ingest
takes the open-ended int as is (4148 of 4608 B at the heaviest). `scripts/check-daily-summary-lockstep.js`
holds the phone's reading of the bit, its looks, rows and fits to the watch's (its `S` lines: every
screen's days, icons, weekdays, Bold values and Stack high and low), and `scripts/check-fit-lockstep.js`
lays every shape out with the 72 px band too.

## Amendment, 2026-12-12: Bold values always stack, at 5 days too

In the settings, Stack high and low read off at 3 days with Bold values and Weather icons, where
every day already stands beside its icon with its high over its low; turning it on changed
nothing. The owner: "the checkbox doesn't match watch on the screen". At 5 days bold, the watch
did the same whenever a bold pair was too wide for its column (nearly always: 45|37 is 44 px of
39), while the switch read off and "Too tall for the watch". The owner, 12 Dec: "lock stack on
with bold at 5 days too".

So with Bold values and Weather icons, every day's high is over its low beside the icon, at 3 days
and at 5, whatever the days measure (`daily_look_first`): the one-digit weeks that printed 5|-5
under the icon now stand as tall as the others, as 3 days have done since the start (nothing
jumps). The screen's Stack high and low has no say there (`daily_look_own`): it counts no room
for the icon over the pair (55 px with the weekdays, as before; a stored Stack with Bold values
counted 72), and the fit takes only the looks with each high over its low, in the same order, so
a week too wide beside its icons still drops the weekdays before the icons. The switch reads on
and greyed out there, "Always on with Bold values and Weather icons.", and keeps the screen's own
value for when Bold values or Weather icons go off. Without Bold values, or without the icons,
Stack high and low works as above. No wire, persist or inbox change: the watch reads the same
bits.

## Amendment, 2026-12-12: the forecast graph gets smaller to make room

The owner, 12 Dec, of Stack high and low greyed out on the common screen: "When I stack it says too
tall for the watch.. The forecast can't just get smaller?". It can, on the Pebble Time 2: the fit
check counts a filling forecast graph (hourly or days, the top graph or the body) at 2 rows, 40 px,
where it counted 3 (`view-cycle.js` `FIT_PX.fcFill`), so the screen leaves 20 px more for the
rest. On the common screen that is 80 px, and 5 days stacked under their icons with their weekdays
(72 px, Bold values off: the amendment above) fit, the graph 48 px tall; with a second bar 67 px (5
days fit, bold or not, and 3 days bold; 5 days stacked under the icons don't), and beside the 2-row
calendar 41 px (3 days with their weekdays, or 5 without them). A
graph sized in rows keeps 3 at least, its 2 rows still greyed out ("Too small for the high and low
temperatures": at 2 rows the high shows alone, below), and the 144 px watches keep 3 rows for a
filling one too: their high and low collide below that.

2 rows is the lowest whole number of the screen's rows that leaves the graph a plot: the axis with
its hours or weekdays takes 20 px of it, and Daily summary's 17 px icons need the 20 rows over it
(`daily_summary_plot_look`, Icons above). Below 3 rows the graph drops what has no room, on the watch
and in the settings page's pictures alike (`temp_axis_pad.h` SHORT GRAPHS; `preview-axis.js`
`shortMargins`, `loLabelShown`, `numbersFit`):

- High and low On axis: the high alone where the low's ink would come closer than a clear row to
  the high's: without a stripe under the curve, below 52 px in Gothic 18 and 58 in Gothic 24
  (Larger graph fonts). The high stays, the top of the scale. At 3 rows or more that happens only
  where the two touched: Gothic 24 over a bottom stripe. A days graph puts them On graph, as
  before (ADR 0014).
- The curve keeps 6 rows, or the whole plot where it has fewer: the room the high and low numbers
  ask for over and under it gives way evenly, so the curve never turns over.
- High and low On graph: none where the plot is shorter than a number's cap.
- Grid lines and Grid line values (Left or Right) show what fits, as they do at every height; the
  hours, the weekdays (bold with Bold values: Amendment, 2026-12-12, of ADR 0014), the axis, the
  Day / night shading and the rain bars keep their rows. Off draws nothing to give way.

No graph of 3 rows or more draws differently but for the touching labels. The page's pictures of a
Pebble Time 2 also draw the stripes at the watch's height and the curve's top on the plot's top row,
as the watch does (`preview-forecast.js`), where they had drawn 5 px stripes and the top 3 px lower.

What the page does by itself keeps the forecast graph its full 3 rows, so it makes the screens it
always made: Daily summary's chip (5 days, 3 days, Bold values off, Stack high and low off, then the
Calendar's place), the clock a screen moved to the top takes, and Add a screen's cards and setup's
screens, which the tests hold to their 3 rows (`stackFits`' `fullGraph`; `screens-page.js`
`fitsFullGraph`). What the user picks counts it at 2: rows and sizes in the screen editor, its Add
chips, Daily summary's editor and the forecast graph sheet. `test/c/fit_lockstep_dump.c` prints
both verdicts for every fill and `scripts/check-fit-lockstep.js` holds the phone to each. No message
key, persist slot or inbox byte changes; the watch's code is the Pebble Time 2's alone.

## Amendment, 2026-12-12: each pick weighed by the height it gives

Daily summary's editor took 3 days or a row turned off without the fit check, as what makes Daily
summary shorter. One doesn't: Bold values off at 5 days with the icons and the screen's own Stack
high and low takes each high over its low from beside its icon (55 px; Amendment, 2026-12-12: Bold
values always stack) to under it (72). Beside two bars the screen has room for 55 px and not 72
(67 px), so it stopped fitting and nothing said so.

Now every pick in Daily summary's editor, on or off, is weighed by the fit check's count
(`screens.js` `overBy`, `screens-page.js` `noTaller`): it is taken where it leaves the screen no
taller than it is (it fits after it, or misses by no more than before), and greyed out, "Too tall
for the watch", where it doesn't, so a switch can be greyed out while it is on (Bold values there).
A screen too tall already still takes whatever makes it no taller: it is how to make room. The
Forecast length picker weighs a length the same way (none changes a screen's height), and the Rows
and Size picker still takes only a size that fits. No wire, persist or watch change.

## Amendment, 2026-12-12: the settings page draws the watch's days

The settings page's pictures drew Daily summary with the sample's days (`forecast-sample.js`), and
the fit takes its look from what the days measure: the watch fits its own days, the picture fitted
the sample's. Where the two differ the picture showed another look than the watch. The owner: "the
combinations of bold/stack/weekdays etc show something else than what the watch actually
displays". On the owner's screen (5 days right over a 5-day graph, Bold values, Weather icons,
Stack high and low and Weekdays), a cloudy day's two-digit pair didn't fit beside its icon even at
13 px (20 + 20 px of a 39 px column), so the watch dropped the band's weekdays and the graph named
the days. The sample's one-digit days fit, so the picture kept the weekdays.

Now the phone hands the page the days the watch last took (`userData.dailySummary`:
`outbox.js` `lastSentWeather('daily')`, the ACKed DAILY_SUMMARY_UINT8, read by
`daily-summary-wire.js` `decode` and `forPage`, with the stored settings' unit), and the pictures
draw them as the watch does (`preview-watch.js` `sentDays`: none before today, each in its column,
named by its noon, the other unit converted as the phone will bake it), so they fit the look the
watch fits. The sample stands in where they don't fill the look's columns: none sent yet, a screen
set to more days than the phone sends (until Save), or days gone by. Nothing new is sent or stored:
the page reads what the phone keeps, at most 5 days (`settings-url-budget.test.js` counts them).

## Amendment, 2026-12-12: the icons go before the weekdays

On the owner's screen (5 days right over a 5-day graph, Bold values, Weather icons, Stack high and
low and Weekdays, 55 px counted) a cloudy day's two-digit pair fitted beside no box of its icon
(20 + 20 px of a 39 px column), and the fit took the next look in its order, every high over its
low under its icon with the weekdays dropped; the graph under it named the days instead. The owner
asked to keep the weekdays in the summary, and of the two fixes chose narrower cloud icons and,
where a look still doesn't fit across, "leave out all icons before the weekdays".

So while the screen shows its weekdays, every look without the icons that keeps them comes before
the one that drops them (`daily_summary_fit`, `daily-summary-look.js` `fit`; the list above).
Beside the narrower clouds a cloudy day's two-digit pair fits (Icons); where a day on the owner's
screen still fits beside no box of its icon (a bold -12, or a three-digit number), the summary
takes the weekday over each high over its low, without the icons (52 px of the 55), and the graph
keeps its ticks alone. The weekdays go only where even the looks without the icons don't fit, or
have no room: without the icons the weekday over the high over the low is 52 px, so a screen
counted lower (Weather icons off, 35 px; 3 days regular, 38) still stacks its numbers in the
weekdays' place, and the graph names the days, as before. With the screen's Weekdays off nothing
changes. Bold values with the icons still stack, every look stays no taller than counted, and the
gap is still picked last. No wire, persist, inbox or height change: the settings page counts the
same heights, and its pictures fit the same looks (`scripts/check-daily-summary-lockstep.js` holds
the order: no fit drops the weekdays where a look without the icons that keeps them fits).

## Amendment, 2026-12-19: Stack high and low stands beside the icon at 5 days too

At 5 days with Weather icons and Stack high and low, Bold values on drew each high over its low
beside the icon (Amendment, 2026-12-12: Bold values always stack), and Bold values off put the icon
over the pair (Amendment, 2026-12-11: Stack high and low). The owner, 19 Dec: "when i have 5 days
and bold enabled, then the min/,max is stacked above and the icon is on the left. when i disbale
bold, then the icon moves above the mmax".

So Stack high and low with the icons lays the band out as Bold values does, but for the numbers'
weight: the icon beside each high over its low at 5 days as at 3 (`daily_look_first`), the same
fallbacks in the same order, and the same height (`daily_summary_h`: 55 px with the weekdays, 38
without, room for the icon over the pair without the weekdays, the fit's last look). Turning Bold
values on or off moves nothing. The 72 px look is gone from every screen's setting, so Stack high
and low no longer makes 5 days taller: Daily summary's chip keeps 5 days stacked where 5 days fit,
and Bold values off is never greyed out for it (Amendment, 2026-12-12: each pick weighed by the
height it gives). The 3-day looks, and the looks without the icons, don't change. No wire, persist
or inbox change: the watch reads the same bits, and `scripts/check-daily-summary-lockstep.js` and
`scripts/check-fit-lockstep.js` hold the settings page's copies to it.

## Amendment, 2026-12-23: every weather icon keeps its 17 px drawing beside two digits

The owner, 23 Dec: "I need evenly sized icons, that for into the daily summary and are easily
recognizable". The status icons are drawn again, each from one shape at every size
([ADR 0019](0019-one-shape-per-status-icon.md)). In the 17 px box the 14 weather icons are now 16 or
17 rows tall and 15 to 18 px wide, faded pixels included, so side by side they look equally big.

From 12 Dec until then their widths at 17, 15 and 13 px were: sun 19, 16 and 15, moon 15, 15 and 11,
partly cloudy 23, 19 and 17, partly cloudy at night 23, 17 and 16, cloud 19, 18 and 16 (26, 23 and
20 before), fog and haze 19, 17 and 15, drizzle 18, 18 and 15, rain 18, 16 and 14, sleet 20, 18 and
15, snow 19, 18 and 15, hail and thunder 18, 16 and 14, wind 15, 13 and 11. At 5 days bold the partly
cloudy icons and sleet took their 15 px drawings beside two digits, and five others did beside 12
over -1.

Now an icon at 17 px, the band's gap and two bold digits always fit a 5-day column: 18 + 21 = 39 of
39 at the most. Every high over its low from -9 to 99, bold or regular, at 5 days and at 3, keeps
each day's 17 px drawing, its digits aligned and its weekday. A bold -12 stands beside the 13 px
drawing of every icon but the cloud and the partly cloudy ones, where until now only the moon and
wind had the room. The rules don't change, nor do the wire, the heights or the C: a wider icon and a
number of three characters still step down as before, and the cases of `test/c/daily_summary_test.c`
and `test/layout/domain/daily-summary-look.test.js` keep icons as wide as the old ones for it.
