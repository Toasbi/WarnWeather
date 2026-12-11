# Add a screen shows the combinations

On the Pebble Time 2, Add a screen lists its cards in a group for each graph: the 24-hour, the
3-day and the 5-day forecast, Rain radar and Health. Each group is a row of cards that scrolls
sideways, so a user sees Daily summary in each place, the calendars and the graph lengths side by
side. A 3-day or 5-day card brings a graph of its own. Setup offers 24 hours, 3 days and 5 days,
a days graph with Daily summary or a calendar. This amends ADR 0016 (setup's second forecast
screen).

## Context

- The owner, 11 Dec: "the actual main goal is to show most available options and combinations,
  because the user doesnt know all the combinations. important is the mix between different daily
  summary or the different calender sizes and the different graph sizes".
- On the rain bars: "it should only be multi color when the precipitation percentage is in a top
  or bottom stripe, so it doesnt clash with the color there. otherwise solid is okay". On the
  5-day graph: "the 5 day should also show an option without the cloud stripe because they're
  pretty dominant".
- On setup: "the onboarding wizard needs to allow adding the 5 daily summary + 5 day graph as long
  graph version.. so basically only the 24h graph or the 5 day with the daily summary or with a
  calendar, instead of showing the version with 66h graph", then "also add the 3 days".
- Add a screen had Blank, the forecast screen on each calendar and four other screens, two to a
  row. Daily summary (ADR 0015) and the days graphs (ADR 0014, 0016) were only in the screen
  editor, where nobody finds them by accident.
- Grid lines, Grid line values and High and low are moving from the graph to the screen in
  parallel work.

## Decision

- **The groups** (`screen-presets.js` KINDS, GROUPS), Blank first:
  - 24-hour forecast: No calendar, Compact, Full calendar and Dense; Daily summary above the clock.
  - 3-day forecast: Daily summary under the graph (Clean, Stripes), above the clock, and the
    compact and full calendar.
  - 5-day forecast: Daily summary over the graph, the Forecast bar at the bottom (Clean, Stripes,
    Stripes without clouds), above the clock, and the two calendars.
  - Rain radar and Health: the graph under the clock (2 rows over a forecast graph), above the
    clock (3 rows in the calendar's seat), and alone.
- **The rows** scroll sideways with scroll snapping, out to the sheet's edges. A card is 42 % of
  the width, so a bit of the third shows. Margins space the cards: old WebViews drop a flex gap.
  The first two pictures of each row draw as the sheet opens, the others a few a frame after.
- **A card graph.** The 3-day and 5-day cards, and Daily summary above the clock, bring a template
  graph (Clean or Stripes) at their length: 24 hours, 3 or 5 days. Over the template:
  - the rain bars Multicolor where the rain chance draws as a stripe, Solid elsewhere;
  - Grid lines on, Grid line values on both sides, and High and low On graph on a 3-day graph,
    Off on the others;
  - Stripes without clouds: the rain chance alone as the top stripe.

  `writeDisplay` writes the three display values onto the screen's forecast graph row, the
  screen's own (ADR 0017); the template graph keeps its look's.
- **Daily summary** on a card: Weather icons and Weekdays on, Bold values on with 3 days and off
  with 5, as the owner's cards have them.
- **Names.** A card with a graph of its own names its template under its name. Its screen is
  named after the length ("3-day forecast"), and a screen of two graphs after both ("Radar +
  forecast").
- **Who gets them.** The card graphs need graph styles and a Forecast length: a known Pebble Time
  2. An unknown watch might draw no Daily summary, so it isn't offered them. The other watches get
  the 24-hour, Rain radar and Health groups. aplite has no screens.
- **Setup** offers 24 h, 3 days and 5 days. A look whose own length setup doesn't offer starts on
  24 hours (Clean). A length picked stays through the looks picked after it.
  - At 3 or 5 days the Layout step offers Daily summary (under a 3-day graph, over a 5-day one),
    Summary on top, Compact and Full calendar. No calendar becomes Daily summary at a days length,
    and turns back at 24 hours.
  - The second forecast screen beside a 24-hour Default is the 5-day graph with Daily summary
    over it, the same graph at 5 days. Beside a 3-day or 5-day Default it is the 24-hour forecast
    on the Default's calendar.
  - Nothing is migrated: a finished setup keeps its screens.

## Rejected

- Classic cards. Under the card's rules (Solid bars without a stripe, the card's own High and
  low) Classic draws exactly as Clean.
- Two cards sharing one template graph. A template graph goes with its screen, and a shared one
  would change both screens when one is edited.
- 12 hours and the long span in setup (the owner).

## Consequences

- Add a screen shows 23 cards on the Pebble Time 2 and 11 on the other watches with screens.
- Change layout to a card with a graph of its own brings the card's length, not the screen's
  (ADR 0016 keeps the screen's for the other cards).
- The display values are the screen's (ADR 0017): Edit on the screen's graph row changes them, and
  the template graph, once it is one of your graphs, carries none of the card's.
