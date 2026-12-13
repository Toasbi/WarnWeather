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
- The owner, 11 Dec, after seeing the cards: "The rain radar bars should be drawn top to
  bottom..", "the daily summary should also show options where the weekdays are disabled and
  where the bold values are disabled" and "Also the stripe template should add another layout
  where the bars come from the bottom for the 3 and 5 day forecast". Then: "daily summary over the
  graph with stripes: this daily summary should be without weekdays enabled...just so we have more
  variety", and on the order: "no calendar options should come last... first compact and then
  daily summary in the columns layouts".
- The owner, 11 Dec: "the columns scroll really slow when swiping fast". Measured in headless
  Chromium at a phone's size (360 × 780 px, pixel ratio 3) with the CPU 4 times slower: a row
  scrolls on the compositor, but the WebView repaints the sheet each time a fling settles on a
  card, and the header's steam and bell, hidden under the sheet, repainted the page every frame.
  The graph roll picked each graph it passed, and the picture's transition that marks it stopped
  the fling at the next graph.
- The owner, 11 Dec, after that: "the scrolling inside the layout columns still is slow.. when i
  swipe and want to scroll quickly it always stops very fast". Two things held a row back:
  - Chrome ends a fling in a scroll container that snaps on a curve of its own, to the snap
    position it guesses from the fling's first frames (`cc`'s SnapFlingController; on Android each
    frame goes 0.9 of the one before, so the curve is 90 % done in about 350 ms). It often guessed
    the next card or the one after.
  - The Weather tab's touchmove listener, which cancels the move for the tab's pan and pull,
    listened on the document on every tab. A WebView hands every touch on a page with such a
    listener to the main thread and waits for it before anything scrolls, so a row swiped while the
    sheet's pictures drew waited for them.
- The owner, 11 Dec, on the Health row: "the layout for health should show first: a compact
  calender layout, where instead of the forecast graph the health graph is shown.. then the no
  calender view with health, then health graph above the clock WITHOUT watch bar and the forecast
  graph below the clock".

## Decision

- **The groups** (`screen-presets.js` KINDS, GROUPS), Blank first. In each row the compact
  calendar comes first, then Daily summary (beside the graph, then above the clock), then the full
  calendar, Dense and No calendar last (`screen-presets.js` CARD_RANK):
  - 24-hour forecast: Compact calendar, Daily summary above the clock, Full calendar, Dense and No
    calendar.
  - 3-day forecast: the compact calendar; Daily summary under the graph (Clean, Stripes, Stripes
    with the rain bars from the bottom), under it again with its Weekdays off and with its Bold
    values off (Clean), above the clock; the full calendar.
  - 5-day forecast: the compact calendar; Daily summary over the graph, the Forecast bar at the
    bottom (Clean, Stripes with its Weekdays off, Stripes with the rain bars from the bottom,
    Stripes without clouds, Clean with its Weekdays off), above the clock; the full calendar.
  - Rain radar, as Health (the owner's: "i want a compact calendar rain radar version similar to
    the health and calendar as well"): the radar alone on the compact calendar, then with no
    calendar (its Calendar still picked after either card), then above the clock (3 rows in the
    calendar's seat), then under the clock (2 rows over a forecast graph).
  - Health, in the owner's order: the health graph alone on the compact calendar, then with no
    calendar (its Calendar still picked after either card), then above the clock without the
    Watch bar, the Health bar between it and the clock (the owner's: "health graph above the clock
    should also show the health bar between health graph and clock"), the forecast graph under the
    clock (3 rows in the calendar's seat), then under the clock. The Rain radar above the clock
    has no Watch bar either (the owner: "yes remove it there too").
- **The rows** scroll sideways, out to the sheet's edges, and fling freely: they don't snap. A
  card is 42 % of the width, so a bit of the third shows. Margins space the cards: old WebViews
  drop a flex gap. The first two pictures of each row draw as the sheet opens, the others a few a
  frame after.
- **Scrolling.** Nothing runs while a row or the roll moves:
  - A card contains its layout and paint (`contain: layout paint`), so the repaint as a fling
    settles redraws it from what it drew before, not its picture anew. Its ring is its own
    box-shadow, which its containment doesn't clip.
  - The rows don't snap: a fling carries on as far as the finger threw it, and a row rests where
    its fling ends, a card cut at the edge. Their scroll-padding still brings a card the keyboard
    focuses in 16 px from the edge.
  - The Weather tab's touch listeners are on the document only while the tab is on screen
    (`weather-tab-interact.js` `listen`, from the tab's render hook); its mouse, scroll, focus and
    resize listeners stay, as they hold no scroll. On the other tabs no touch waits for the main
    thread: the page's other touch listeners on the document are a passive touchstart and a
    touchend, which Chrome doesn't wait for once a scroll has begun.
  - The roll keeps mandatory snapping: the graph under its caret is the one picked. Chrome cuts
    some of its flings short the same way (measured below).
  - The roll picks its graph once it comes to rest: at the WebView's `scrollend`, else 150 ms after
    its last scroll. A tap's graph is picked at once, as before.
  - While the editor is open (`body.se-open`), the animations in the page under it pause: the
    header, the page and its tabs, never the editor's own or a dialog's.
- **A card graph.** The 3-day and 5-day cards, and Daily summary above the clock, bring a template
  graph (Clean or Stripes) at their length: 24 hours, 3 or 5 days. Over the template:
  - the rain bars Multicolor where the rain chance draws as a stripe, Solid elsewhere;
  - Grid lines on, Grid line values on both sides, and High and low On graph on a 3-day graph,
    Off on the others;
  - Stripes without clouds: the rain chance alone as the top stripe;
  - Stripes with the rain bars from the bottom: the template's bars stand on the graph's bottom
    instead of hanging from its top, Multicolor still, as the rain chance is a stripe.

  `writeDisplay` writes the three display values onto the screen's forecast graph row, the
  screen's own (ADR 0017); the template graph keeps its look's.
- **Daily summary** on a card: Weather icons and Weekdays on, Bold values on with 3 days and off
  with 5, as the owner's cards have them. A card with its Weekdays off (3 and 5 days) or its Bold
  values off (3 days: the 5-day cards have them off already) draws the Clean graph and comes after
  the group's other Daily summary cards beside the graph. The 5-day Stripes card has its Weekdays
  off too; the 5-day Clean card with them off stays, as its graph is another. No two cards add the
  same screen with the same graph. Right over or under its days graph, Daily summary takes the
  weekdays off the graph (ADR 0015), so a card with its Weekdays off names no day at all: the
  graph keeps only its ticks.
- **The rain radar hangs its bars from the top.** A new install's Bars from (Rain radar) is Top;
  an existing install keeps what it had, Bottom unless it picked Top (`clay-settings.js`
  `upgradeBackfill`, as with Bold values). The Rain radar cards draw the radar's bars from the
  top, and picking one sets Bars from to Top. The radar is one graph for every screen, so while
  yours stand on the bottom, a line under Add screen (or Use this layout) says: "The rain radar
  draws its bars from the top on all your screens." Setup's Rain radar screen sets nothing: it
  draws the radar as the install has it, Top on a new one.
- **Names.** A card with a graph of its own names its template under its name, and what sets it
  apart from the card of that template beside it: "Stripes, bars from the bottom", "Stripes, no
  weekdays", "Clean, no weekdays", "Clean, no bold values". Its screen is named after the length
  ("3-day forecast"), and a screen of two graphs after both ("Radar + forecast"). The health graph
  alone is named after its calendar, as the forecast's layouts are ("Compact calendar", "No
  calendar" under the Health heading); its screen is called Health. So is the radar alone, under
  the Rain radar heading; its screen is called Rain radar. (The cards keep their names; the screens
  they add are called by their places since the amendment below.)
- **Who gets them.** The card graphs need graph styles and a Forecast length: a known Pebble Time
  2. An unknown watch might draw no Daily summary, so it isn't offered them. The other watches get
  the 24-hour, Rain radar and Health groups. aplite has no screens.
- **Setup** offers 24 h, 3 days and 5 days. A look whose own length setup doesn't offer starts on
  24 hours (Clean). A length picked stays through the looks picked after it.
  - The Layout step offers its layouts in the order of Add a screen's cards: at 24 hours Compact,
    Full calendar and No calendar; at 3 or 5 days Compact, Daily summary (under a 3-day graph,
    over a 5-day one), Summary on top and Full calendar. No calendar becomes Daily summary at a
    days length, and turns back at 24 hours.
  - The second forecast screen beside a 24-hour Default is the 5-day graph with Daily summary
    over it, the same graph at 5 days. Beside a 3-day or 5-day Default it is the 24-hour forecast
    on the Default's calendar.
  - Its Health screen stays the health graph on the Default's calendar: the screen of the Health
    row's first card beside a compact calendar, of its second beside none. Setup offers no other
    Health layout, so the row's order changes nothing there.
  - Nothing is migrated: a finished setup keeps its screens.

## Rejected

- Classic cards. Under the card's rules (Solid bars without a stripe, the card's own High and
  low) Classic draws exactly as Clean.
- Two cards sharing one template graph. A template graph goes with its screen, and a shared one
  would change both screens when one is edited.
- 12 hours and the long span in setup (the owner).
- A layer of its own for each card or graph (`will-change: transform`): no faster than the
  containment in the measurement, and a layer for each card at a phone's pixel ratio costs memory.
- Proximity snapping for the rows: Chrome snaps to a card within a third of the row's width of
  where the fling would end, and with a card every 43 % of the width there always is one, so a
  fling ends as with mandatory snapping (measured below).
- Lining a row up with its nearest card once its fling rests (in script): a pull back at the end
  of every fling.
- The Weather tab's touch listeners on its own elements: a pull to refresh starts anywhere on the
  page, its header too, and the page's body (`#scroll`) holds every tab.
- No transition on the roll's graphs: once nothing is picked while it moves, a transition still
  running at rest doesn't slow the next fling (measured).

## Consequences

- Add a screen shows 29 cards on the Pebble Time 2 and 12 on the other watches with screens.
- An existing install's Rain radar opens its More options in the settings, as its Bars from
  (Bottom) now differs from the default.
- Change layout to a card with a graph of its own brings the card's length, not the screen's
  (ADR 0016 keeps the screen's for the other cards).
- The display values are the screen's (ADR 0017): Edit on the screen's graph row changes them, and
  the template graph, once it is one of your graphs, carries none of the card's.
- Measured as above (the header animating, as on the phone), six fast flings of the 3-day row:
  paint from 0.8 to 1.0 s down to 22 to 40 ms, main-thread frames over 16.7 ms from 6 to 11 down
  to 1 to 6, and the main thread's frame work from 2.4 to 2.9 s down to 0.8 to 0.95 s. The roll
  carries a fast fling two graphs instead of one, its paint from 1.0 to 1.1 s down to 0.35 to
  0.4 s. A WebView without `scrollend` picks the roll's graph 150 ms after it stops.
- Measured in headless Chromium at a Pixel 7's size (412 × 839 px, pixel ratio 2.625), flinging
  with a finger at 1.5, 3 and 5 px/ms, five times each (the row also with the CPU 4 times slower):
  - The 3-day row (8 cards, 5.8 cards of travel): of 30 fast flings (3 and 5 px/ms), snapping
    let none reach the row's end and stopped 13 after 2 cards; proximity snapping stopped 10 of
    20 after 2 cards and let 7 reach the end. Without snapping all 30 reached the end. A slow
    fling (1.5 px/ms) went 2.3 to 3.7 cards, where snapping stopped it after 2 or 4.
  - With a 200 ms task on the main thread as the finger goes down, the row's first scroll frame
    came, in the median, 192 to 199 ms after the finger's first move while the Weather tab's touch
    listeners were on the document, 1 to 3 ms without them, and 201 to 205 ms with a listener that
    does nothing in their place. Swiped 100 ms after Add a screen opened, its pictures still
    drawing, with the CPU 4 times slower: 27 ms with them, 8 ms without. With the main thread
    idle, both took 5 to 8 ms. DevTools holds a touch it injects until the main thread is free, so
    these touches came from the mouse, which it turns into touches.
  - The graph roll (16 graphs), 20 fast flings: its snapping took them 1.9 to 9.4 graphs, 3 of
    them under 2; without snapping they went 7.6 to 7.8, one 4.9.
  - A phone's Chrome flings on a curve of its own and ends a snap sooner (each frame 0.9 of the
    last, 0.92 on a desktop). The phone wasn't measured.

## Amendment, 2026-12-12: a screen is called by its place

The owner, 12 Dec: "just remove the name in the ui and just call in default, flick 1 and flick 2".
A screen has no name of its own: every label calls it by its place, Default, Flick 1 or Flick 2
(`screens.js` `nameOf`), on every watch with screens, and the screen editor's title has no pencil.
A card no longer names the screen it adds, nor does setup; a screen moved takes its new place's
name. The `viewName<i>` keys are gone from the schema and from a preset's look: a name stored
before is read by nothing and left out of the settings the page saves, and Import drops one an old
preset's text holds.

## Amendment, 2026-12-13: the app's presets' screens

The owner, 12 Dec: "Also make the screens in the presets selectable in the layouts selection if
they don't already exist there".

- Every screen of the app's presets (the owner's five, made on a Pebble Time 2) is one of Add a
  screen's cards. A card shows a screen when it has the same rows in the same order (the Watch bar
  or not, the calendar, the clock, the bars, the graphs, Daily summary's place, days and values) at
  a length of the same group (hours, 3 days or 5 days), whatever the graph draws.
- Four of their screens had no card, and each has one now, as the preset shows it:
  - 24-hour forecast, after Daily summary above the clock: the same without the Watch bar, its
    Bold values and Stack high and low on, Grid lines without their values and High and low On
    graph ("Clean, bold values, no Watch bar").
  - 5-day forecast, after the owner's cards over the graph: Daily summary over the graph without
    its Weather icons, its Bold values and Stack high and low on ("Clean, no icons, stacked bold
    values"), then the same with the Health bar in the Watch bar's place ("Clean, Health bar at
    the top"; only on a watch with health).
  - Health, after the owner's four: the health graph over the Health bar, in the calendar's seat
    ("Health bar under the graph").
- Their forecast graphs draw the presets' graph, which is Clean (the rain chance's line over its
  shaded area, Solid bars from the bottom), so the cards bring Clean.
- A bar 4 to 6 on a preset's screen stands for the card's bar in its place: only New status bar
  makes one, and no card brings it. A preset's Rain radar under the clock with bar 5 over it is the
  Rain radar under the clock card's.
- None of them is a layout of setup's Layout step.
- Add a screen shows 33 cards on the Pebble Time 2 and 13 on the other watches with screens.
- `test/page/layout/app-preset-screens.test.js` holds every screen of the app's presets to a card.
