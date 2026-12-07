# Daily summary is a piece of the screen

On the Pebble Time 2, Daily summary shows each day's weekday, weather icon, and high and low. It
is a piece of the screen, as Calendar is: each screen places it anywhere in its order, with its
own days, and a card of its own sets whether with the icons. Beside a days graph of as many days
it takes the graph's columns.

## Context

- The owner, on the settings canvas (row 8, versions 70 to 85, 6 Dec): "it should be its own
  element. it should be configured like the calender, very simple with day count and icons
  on/off"; "the daily summary and graph align perfectly if they are above each other or below each
  other with the same day count"; "the day lines need to connect with the graph"; "join these
  two, no divider in between them"; and in the plan doc: "could we use smaller icons when space is
  tight? Like the 15px version?", and for a day too wide, "first try the smaller icon and then"
  every day's high over its low.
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
  handle to any place in the screen's order, as every other piece is, with its own Days (3 days,
  5 days) in the row's picker (the owner, 7 Dec: "Why can't I freely drag the daily summary like
  other elements ... I want to change the count of days instead of changing the position"). The
  first version's place picker (over the clock, over the graph, under the graph) is gone.
- The Daily summary card on the Watchface tab, under Calendar's, keeps Weather icons. Emery only.
- On the wire: `CLAY_DAILY_SUMMARY`, an int on the Clay message, a known emery's bundle only:
  4 bits a screen (screen i at bits 4i to 4i + 3): bits 0-2 its place, 0 none, else p - 1 is how
  many of the screen's bands, in the order the watch stacks them (the body last), stand above
  it; bit 3 set for 3 days, clear for 5. Bit 12: Weather icons on. The view's ext bits 13-14 go
  back to clear.

### Where it stands

- Daily summary is a band of the stack, at its own height, wherever its place puts it: under the
  strip, between any two pieces, right over the graph or right under it. The height is a pure
  function of the days, the icons and their size, shared by the engine and the phone's
  `stackNeed`, held together by `scripts/check-fit-lockstep.js`. It stands beside a calendar,
  a radar or any other piece; the editor's fit check keeps the screen's pieces on the screen.
- Right over or right under a forecast graph (the body's, or a top graph's) it joins it, as the
  first version's over and under did: flush on the graph's top edge over it, under a 4 px gap
  under it. Beside a days graph of as many days, the graph drops its weekdays (the summary over
  it) and keeps its ticks, or the summary drops its own (under it), and the lines between the
  days run the summary's height on into the graph's midnight lines. Beside an hourly graph or
  another day count both keep their weekdays, and the lines stay in the summary's rows.
- Anywhere else it stands alone: its lines stay in its rows, 1 px in from its top and bottom.

### Its columns

- With a days graph of as many days on the same screen, the summary takes the graph's columns
  (ADR 0014's column rule): each day stands over its own day, wherever the summary stands. 3 days
  over a 3-day graph: three 64 px columns from the left edge; the graph's run-on into the 4th day
  has no column.
- Otherwise: equal whole-pixel columns from the left edge, floor(200 / days).

### What it draws

- 5 days: each day's weekday, its icon under it, its high|low under that, centered. 3 days: the
  icon, and beside it the weekday over the high|low. Weather icons off: the weekday over the
  high|low. Gothic 24 (the owner, 7 Dec: "a step bigger would be good"), bold with Bold values; the weekday and the high in the text color, the
  '|' and the low light gray (dark gray on a light theme), the lines between the days in the
  graph style's midnight-line color.
- Icons: 17 px; 15 px where 17 px would leave the screen's forecast graph's plot under 20 px.
- In Gothic 24 a pair of two-digit numbers fits a 5-day column (45|37 is 39 px of 40); with Bold
  values it doesn't (44 px), so 5 days with Bold values print each high over its low.
- A day whose high|low doesn't fit its column: at 3 days first the 15 px icon (it stands beside
  the numbers, so a smaller icon gives them room); if the day still doesn't fit, and at 5 days
  at once, every day prints its high over its low, a row more.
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
