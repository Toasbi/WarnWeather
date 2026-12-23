# WarnWeather

WarnWeather is a Pebble weather watchface: a C watchface (`src/c/`) driven by
phone-side PebbleKit JS (`src/pkjs/`), with a Clay config UI and a Supabase
telemetry backend. This file is its glossary: the canonical vocabulary, with pointers to
where each term lives in the code.

## Context map

The domain contexts, and which deployable holds which part of each. The rules each context follows
and the contracts between the deployables are in [ADR 0005](./docs/adr/0005-architecture-rules.md).

**Domain context**:
A part of the product with its own model and words: weather data, forecast graphs, status bars,
alerts, screens and layout, calendar, theme, health, settings, wire transport, app notices,
telemetry.
Its code sits in one folder per deployable, grouped by role inside (in the phone app,
`src/pkjs/<context>/<role>/`).
_Avoid_: module, feature (for the whole context).

| Context | Watchface (C) | Phone app (PKJS) | Settings page | Edge functions |
| --- | --- | --- | --- | --- |
| Weather data | draws what it is sent | fetches, maps and bakes it | previews it | `rainbow-nowcast` (radar) |
| Forecast graphs | draws the graphs | packs series and line styles | previews and edits styles | – |
| Status bars | draws the bars, makes room | bakes each bar's line | previews and edits slots | – |
| Alerts | draws them, replaces slots | decides when one fires | edits thresholds | – |
| Screens and layout | lays out each view | compiles screens to view specs | edits screens | – |
| Calendar | draws the calendar | packs the holiday mask | edits formats | – |
| Theme | palettes, night light | theme schedule | previews colours | – |
| Settings | reads the settings message | stores, migrates, sends them | the schema and pages | – |
| Wire transport | AppMessage inbox, persist | outbox, change detector, scheduler, battery saver | – | – |
| App notices | release toast | news, update check, feature tips, warnings | news panel, new-features card, warnings list | `news` |
| Health | reads the watch's health data | – | previews it | – |
| Telemetry | – | snapshot and upload | – | `telemetry-ingest` |

**Outbox (phone app)**:
The phone app's one sender to the watch. It bundles what changed into one message and counts it
as sent once the watch acknowledges it. It is a send queue; the term does not mean a
transactional outbox.

## Platform divergence

How aplite stays within its fixed 24 KB budget while the other platforms grow
(see [ADR 0001](./docs/adr/0001-aplite-frozen-lean-fork.md)).

**Lean twin**:
An aplite-only `foo_aplite.c` that implements the same declared interface as the
shared `foo.c`, cheaply and without color code. It is used only when aplite callers
must still call the interface, so the twin substitutes for `foo.c`.
_Avoid_: aplite variant, aplite fork (say "lean twin").

**Exclusion**:
A feature aplite does without. It lives in its own leaf file whose entry points are
guarded, so nothing on aplite references it and `--gc-sections` removes all of it.
It has no twin and no duplicate.
_Avoid_: aplite-disabled, stubbed-out.

**Shared contract file**:
A file whose wire format, on-flash format or config schema must stay identical
across platforms (`app_message.c`, `persist.c`, `config.c`). It is never forked.

**Frozen (of a lean twin)**:
Feature-frozen: a twin never gains new features, but it still receives
hand-ported bugfixes and interface updates.

**Emery class**:
The watches built with the Pebble Time 2's sizes, fonts, buffers, messages and features: the Pebble
Time 2 (`emery`) and the Pebble Round 2 (`gabbro`), which `wscript` builds with
`PBL_PLATFORM_EMERY` defined too (`config-ui/lib/platform.js` isEmeryClass). Where this file or a
decision record says "on emery", it means the class; the heart rate sensor and the RGB backlight
are the Pebble Time 2's alone.

## Layout

**Round screen**:
The Pebble Round 2's (`PBL_ROUND`, `env.round`). Its view specs, messages and settings are every
watch's. What differs is the order a view's bands stack in, the graph in the middle with two of the
order's bands above it and two below it (`layout.c` stack_walk, `view-cycle.js` roundWalk), and that
each band takes the columns the circle leaves on its rows (`src/c/windows/layout_round.c`,
`src/c/appendix/round_screen.h`, `src/pkjs/layout/domain/round-screen.js`). Nothing is bent to the
circle. The screen editor keeps the graph there too (`screens.js`, A ROUND SCREEN). See
`docs/adr/0019-a-round-screen-seats-the-graph-in-the-middle.md`.
_Avoid_: circular layout, ring.

**View spec**:
The small struct that describes what is on screen: top-band content, calendar
rows, body, status row(s), font tier and band size weights. Geometry and layer
visibility both derive from it. The phone compiles view specs (`view-cycle.js`)
from the layout preset or, with the custom layout, from the user's screens, and sends them;
the layout module reads them. On the watch the struct and its tier vocabulary live in
`src/c/appendix/view_spec.h`, below the layers that read them too; the decode and the geometry
are `src/c/windows/layout.c`.

**Preset (layout)**:
A named built-in view spec, keyed by the `layoutPreset` setting: `fullCal`,
`compactCal`, `compactDense` (which stays dense, with health and radar status paired,
even without a body) or `noCal`. Presets are compiled to view specs and have no
code path of their own.

**Stop (flick)**:
One position in the wrist-flick cycle: a view spec shown when the user flicks.
A layout preset sets its stops; the custom layout's stops are the user's screens, in
their order. Aplite has no flick cycle. With *Double flick* on, the cursor advances only on the
second accepted flick within the pairing window (layout.h `view_flick_accept`). On emery a big
alert on screen answers the flick first (layout.h `flick_route`; *After a flick*).

**Screen (settings page)**:
One view of the flick cycle as the settings page edits it: a list of rows, top to bottom
(`src/pkjs/layout/domain/screens.js`), compiled to the custom layout's per-view keys. It is called
by its place, Default, Flick 1 or Flick 2 (`screens.js` nameOf), and has no name of its own: one
moved to another place takes that place's name. The top screen is the Default, the one the watch
returns to, and it always shows the clock. On emery a screen sets its forecast graph's Forecast
length (`viewLength{i}`, ADR 0016) and its **Graph display** (ADR 0017). A screen moved there gets the clock, or stays where
it was when the clock does not fit (`src/pkjs/page/layout/screens-page.js` moveScreen).
_Avoid_: view (the watch's word for what it draws).

**Status bar (named)**:
One of the bars a screen can show besides the Watch bar ("your bars"): the Forecast, Radar and
Health bars (`on-demand.js` BARS, `STATUS_LINE_1`/`_2`/`_4`), and on emery bars 4 to 6 once New
bar made them (`STATUS_LINE_5..7`). Each holds what its three slots hold, whatever its kind. Its
name belongs to the page (`<prefix>Name`: never compiled, sent or in telemetry); '' reads as its
kind's name (`screens.js` barName). The Watch bar keeps its name. Any screen can show any of
them, and the watch draws each without radar or health data (`layout.c` view_spec_resolve).
On a custom layout the radar and health modes therefore follow what the shown bars hold, and
which bar is shown does not matter (`screens.js` deriveModes). A bar no screen shows costs
nothing: the phone sends it no line and fetches nothing for its slots (`status-line-catalog.js`
bakedLines), and the watch never reads it (`status_bar.c` status_bar_set_in_use). The Watch
bar's line is always sent, because a Timeline Quick View peek shows the strip on every screen.
_Avoid_: naming a bar by its source ("the radar row") where its name is meant.

**Made bar (bars 4 to 6)**:
One of emery's three extra bars (`view-cycle.js` EXTRA_BARS: `bar4`..`bar6`, prefixes
`statusBar4`..`6`). It exists from New bar (`<prefix>Made` true, `view-cycle.js` barMade;
`screens.js` makeBar makes an empty bar with its slots off, named for its kind unless another
bar has that name) until Delete bar (`screens.js` unmakeBar turns off every screen's row that
names it). The phone bakes its line while a screen shows it and sends its On demand cells
(`CLAY_OD_EXTRA_UINT8`) to a known emery only. A screen row names it with an ext bit over the
first three bars' sources (`view-cycle.js` packExt, `layout.h` VIEW_EXT_UPPER_BAR_HI), and every
other watch, an unknown one included, turns such a row off.
_Avoid_: calling bars 4 to 6 "custom bars" or "user bars"; they are your bars like the first three.

**Screen preset**:
A screen that Add a screen offers as a card, also for Change layout: Blank (the Watch bar and the
clock), then a group for each graph, each a row that scrolls sideways: the 24-hour, the 3-day and
the 5-day forecast, Rain radar and Health (`src/pkjs/page/layout/screen-presets.js` KINDS, GROUPS;
`docs/adr/0018-add-a-screen-shows-the-combinations.md`), each only where the watch can draw it. A
round screen has a few cards of its own and none named for a place it doesn't have.
A forecast card picks its graph next: one of yours or a template. On emery a 3-day or 5-day card,
and Daily summary above the clock, brings a **card graph**: a template graph at the card's length,
with the card's rain bars, Grid lines, Grid line values and High and low. Setup adds its screens
from the same rows. A screen preset is one screen, while a layout preset (`layoutPreset`) is a
whole cycle.
_Avoid_: calling it a layout preset, or a template (a template is where a graph starts).

**Daily summary**:
On emery, a piece of the screen that shows each day's weekday, weather icon, and high and low, for 3
or 5 days. Each screen holds it as a row of its own in its editor, dragged anywhere under the Watch
bar; the row's Edit opens **Daily summary's editor** over it, the screen's picture over its Days,
Weather icons, Weekdays, Bold values and **Stack high and low** (`viewDaily<i>`, `viewDailyDays<i>`,
`viewDailyIcons<i>`, `viewDailyWeekdays<i>`, `viewDailyBold<i>`, `viewDailyStack<i>`; a screen
without Weather icons of its own reads the first builds' one for every screen, `dailySummaryIcons`,
and one without Bold values of its own reads **Bold values**, which the settings page stores for
each screen at its first visit; Stack high and low is off unless stored true). Its **place** is 1 +
how many of the screen's bands stand above it (0: none), four bits a screen in `CLAY_DAILY_SUMMARY`,
its Weather icons off, Weekdays off, Bold values on and Stack high and low on a bit each beyond
them; the watch stacks it as a band of its own (`STK_DAILY`) before that walk slot. Where a day
doesn't fit its column beside its icon, that day's icon alone takes the next smaller box (15 px,
then 13); where it doesn't fit at 13 either, the watch picks a look that keeps more (the icon beside
its high over its low) before one that drops the icons or the weekdays. At 3 days with Bold values
it always draws the icon beside its high over its low, so its band is as tall every day. With Stack
high and low every look stacks each high over its low, beside the icon at 3 days and at 5, as Bold
values draws it. A high over its low stands by its digits,
one over the other, a minus hanging to their left (a day's icon takes a box smaller where that keeps
them aligned beside it). Each band draws the most gap it has room for either side of its '|' (2 px,
else 1, else none), never at the cost of a day's icon box or its digits' alignment. Right over or
under a forecast graph it joins it; beside a days graph of as many days it takes the graph's
columns, its day lines run on into the graph's, and the graph shows its ticks alone while the
summary shows its weekdays or the screen's Weekdays are off; only where the watch drops the
summary's weekdays for room does the graph keep its own. Beside it the screen's status bars take the
size a 2-row calendar gives them (`status_tier_for`). Its data is `DAILY_SUMMARY_UINT8` (weather
category `daily`). Being built: `docs/adr/0015-daily-summary-is-a-piece-of-the-screen.md`.
_Avoid_: daily forecast row, day strip, forecast summary.

**Tier push**:
Per-view layout facts (calendar rows, the date slot's full-date mode, graph gap,
status tier and line id) flow one way: view spec → window → owning layer →
consumed state (a layer static or a per-instance row field). Layers never read
tier facts from config; config's `top_view_mode` exists only for wire and flash compatibility.

## Settings pipeline

**Clay bundle**:
The settings AppMessage on the wire: all watch-bound settings keys
(`CLAY_*`, the packed holidays and the palettes) sent atomically in one message.
`sendClay` never splits it. The weather message is different: it is split per category.

**Guarded key (of the Clay bundle)**:
A key in `config_parse_wire`'s all-or-nothing presence chain
(the `CORE_KEY_LIST` rows in `src/c/appendix/config_wire.c`). The chain is the category detector: it tells a
message that carries no config (normal for weather messages) from one that carries
config. Holidays and palettes are left unguarded on purpose. They have their own
handlers and dirty flags, so a parse problem there cannot take the whole config down.

**Graph-options word (emery)**:
The `CLAY_LARGE_GRAPH_FONT` int read as bits on emery: bit 0 is *Larger graph
fonts*, and bits 2, 3 and 5 are the first graph's High and low and the scale: high/low numbers
on the graph, numbers off, and numbers naming the temperature scale (a screen's own High and low
rides its record, ADR 0017). Bits 1 and 4 are reserved: the axis line is drawn exactly
when the numbers are on the axis, and their outline exactly when they are on the graph. The
layout is `config.h`'s `GRAPH_OPT_*`, kept in lockstep with `src/pkjs/forecast-graphs/domain/forecast-axis.js` `BIT`,
and the watch keeps bits 1-7 in `Config.forecast_axis`. The phone packs a dormant option as its
default, so the axis bits are all zero exactly when every axis option is at its
default. While they are zero the tuple is a bare boolean, and a known non-emery
watch never gets more than that. Emery and an unknown watch get the number once an axis
option leaves its default. The scale option is the only one that also touches the weather
message: on a known emery, `TEMP_MIN`/`TEMP_MAX` carry the scale's ends instead of the air's.
_Avoid_: a new message key per graph option.

**Saved preset**:
A named snapshot of how the watch looks, which the settings page saves, applies, copies as text
and adds from text: the switcher over the Watchface tab's watch, whose arrows and swipes apply
each preset of My presets, and the Presets card under the Screens card, with My presets, Discover
presets and New preset (`src/pkjs/page/settings/saved-presets-page.js` and
`saved-presets-window.js`; its shape and its text, a header line and the preset packed in letters
and digits, `src/pkjs/settings/domain/saved-presets.js`, where the dev builds' text, the JSON itself,
still reads). There are at most 100, which the phone hands the settings page packed, in the room its
URL leaves them, the same on every watch, and apart from them the watch's App's presets
(`saved-presets.js` ROOM and APP_ROOM, `lib/text-pack.js`).
A preset is on while an Apply of it would change none of the page's settings
(`saved-presets-on.js`); with none on, the page's look is Your
settings, not saved as a preset. It holds how the watch looks and nothing else (the owner,
12 Dec: "just the looks"): the settings of the Watchface, Status bars and Graphs tabs and of the
bars' On demand items that are off their default, but for those that say how the watch behaves
(screen switching, the battery saver, the dim backlight, the night theme's hours) or hold the
user's own values (the goals, the heart-rate scale, a slot's countdown date, the week's first day,
12h or 24h) (`saved-presets-look.js` lookKeys, the one place that says which, pinned per watch by
`test/saved-presets-look.golden.json`). It never holds a private setting
(`src/pkjs/settings/domain/private-settings.js`: the API keys, the location, the user's own words,
another app's data). Apply sets what it holds, puts the look it left out back to its default and
leaves the rest of the page; a watch other than the one it was saved on takes only the settings
both have. Apply and Import take its values as the app holds the look now: a colour whose built-in
moved after it was saved is moved in it too, as in the stored settings
(`src/pkjs/settings/domain/migrations/saved-presets.js`). The phone keeps the presets apart from
the settings (`settingsPresets`, `src/pkjs/settings/adapter/saved-presets-store.js`), so they
never reach the watch, the Clay bundle, the logs or telemetry, and Reset watchface keeps them, as
it keeps the API keys. `scripts/load-preset.js` loads a preset's text for a developer (DEV.md).
_Avoid_: preset alone, which is a layout's (Preset (layout), Screen preset); export, for its text
(its Copy).

**My presets**:
The user's own Saved presets, the list the phone stores: those New preset saved, Import preset
added and Add to My presets copied from Discover presets, in the window of that name, which lists
the one on first, each with its pictures, Apply, Copy, its pencil and its ×. A new install's is
empty, and with it empty the switcher shows nothing. The switcher's stops are My presets' and Your
settings'.
_Avoid_: All presets, the window's name in the dev builds before 3.7.0.

**Discover presets**:
The window of presets to try, in sections, each under its heading: From WarnWeather, the watch's
App's presets, for now (`saved-presets-page.js` sections). Its Apply tries a preset: it puts the
preset's look on the page as an arrow does, saves nothing to My presets, and the switcher names it
with "Not in My presets" until the look changes or an arrow goes on, from Your settings' place; a
preset tried is no stop. Add to My presets copies one into My presets. A watch with no App's presets
(aplite) has no Discover presets row on its Presets card.

**App's presets**:
The Saved presets WarnWeather comes with, each watch its own
(`src/pkjs/settings/domain/app-presets.js` forWatch), shown in Discover presets under From
WarnWeather. First come those its owner made on the watch and marked `first`: the Pebble Time 2's
WarnWeather creator's daily. Then come those made for the watch (`app-presets.generated.js`, which
`scripts/gen-app-presets.js` makes on the settings page itself): the look of the owner's Keep it
simple with screens from Add a screen's cards, a Default of each forecast length the watch has
(where it has 24 hours alone, one without the calendar too), alone and with a Health screen, a Rain
radar screen or both to flick to, each named for them ("24 hours + Health"), then a few of them
again with the Bitham clock and Bold values off ("Elegant 24 hours"). Then come the others its owner
made on the watch, the Pebble Time 2's other four (each one's text as its Copy gives it, or as the
dev builds' Copy gave it). aplite gets none, and a watch the page doesn't know those made for one.
Each has an id that never changes, even when it is renamed, the same for the same idea on every
watch; one that takes another's place takes a new id. They are never in My presets by themselves:
Add to My presets copies one there, under its name (with a number where My presets has it already),
where it is the user's own to apply, copy, rename and delete, counted towards the hundred. The copy
keeps the id and the watch it was made for, so Discover presets on that watch says it is in My
presets, renamed or not; a copy saved on another watch holds that watch's preset and doesn't count.
A list a dev build stored keeps the App's presets it started with.
_Avoid_: ready-made (the owner, 12 Dec: "keep it real"); built-in or default presets (a built-in
preset is a layout's, Preset (layout); a default is a setting's value).

## Channel

**Half-duplex channel**:
The phone↔watch AppMessage link. It carries one message at a time: a second
send issued before the ACK collides and is dropped. Every send-ordering rule
on the phone side follows from this.

**Channel scheduler**:
The module that decides when anything is sent over the channel: the startup handshake,
config-close chaining, the day-change resend and the minute tick. The tick resends a
NACKed settings message after 1, 2, then every 4 minutes until a settings ACK, so settings
saved while the watch was out of reach arrive at most 4 minutes after it answers again. A
NACKed status re-send is owed again and backs off the same way (`nack-backoff.js`). The
outbox decides what is sent (dedupe, one-message bundling, ACK-gated cache commit).
_Avoid_: send queue.

**Ride-along (outbox)**:
Fresher values a weather message takes along once it goes out anyway, for bytes and never
a wake-up of their own (`outbox.js` setRideAlong). The phone battery's is its exact
reading (`phone-battery.js` statusRideAlong).

**Shown reading (phone battery)**:
The phone's charge as the watch was last sent it: what a weather fetch's bake shows, so
the charge drifting inside its 5-point bucket changes nothing by itself. A bucket move and the
ride-along make the exact reading the shown one; so does the first reading after a PKJS restart
when it lands in another bucket (`phone-battery.js` readShown). The reading comes from the Pebble
app's Phone plugin, or from the Android WebView's battery API where the app has no plugins.

**Look (battery slots)**:
How a battery slot draws, the first row of the dialog its slot's Edit button opens
(`slot-text.js` batteryLook, phoneBatteryLook). The Watch battery's has the weather
condition's three options: the battery the watch draws and its charge as text after it
(Icon + text), the text alone (Text) or the battery alone (Icon). The Phone battery's has two:
the phone's icon before its charge (Icon + text), or the charge alone (Text). The Phone
battery's Look is each slot's own setting, like a countdown's date, so two slots can differ,
and each slot opens a Phone battery dialog of its own (`status-line-catalog.js`
phoneBatterySheet); the Watch battery's Look is the item's, so every slot that holds it shows
it alike, at an edge slot's bytes (the watch keeps one mark of its days). One slot
item each: the bake picks the wire kind or the icon id by the Look (`status-lines.js`
packLine, iconFor; the Watch battery's Icon + text is its text's kind with the id of the
battery the watch draws, `status_line.h` STATUS_ICON_DRAWN_BATTERY).
_Avoid_: battery percentage slot, phone battery (no icon), which were items of their own
until 3.3.0.

**Plugin read**:
Reading a value another app's plugin serves for a status slot: the watch battery's days left
and the Plugin value. Once at a time, never subscribed, since the Pebble app would run the
plugin's script again at every refresh interval for as long as anything were, and every run
brings back the permissions that app asked for and the user has not answered. Each slot's
reader says when the next read is due; the rest is one schedule (`plugin-read-schedule.js`):
the record of the last read, stamped as the read starts and kept in storage, so neither a
restart nor a settings save reads again before the next is due, though a save after the first
read that failed does; a read at once when another source is picked or a value no slot wanted
is wanted again, though a Plugin value whose bar the watch is not sent keeps its read and its
value while a slot picks it; one read at a time; inside the Night battery saver's window only the read a save asks
for, with none before it or after the first that failed; sooner after a failure, and at the
next tick, once, after a save's read that timed out or failed without a reason; and the value
last heard, kept, with the watch owed a status send when what the slot shows of it changes and
at a start while it shows one. The next tick pays it; when a save asked for the read, two
seconds after the answer, inside the Night battery saver's window too. A read takes the first
answer that brings the value asked for; one without it is the answer only after a few seconds
without a fuller one, since a built-in plugin of the Pebble app answers with what the phone
knows at once and with the rest as it comes in (`plugin-reader.js` readOnce).
_Avoid_: poll, fetch (a fetch is the weather's).

**Days left (watch battery)**:
What the Watch battery's text (its Text and Icon + text looks) can show in place of the
percentage, or beside it: the days the watch has left, an estimate the Muninn app makes at
its watch app's wakeups, every 6 hours, and serves as a plugin of the Pebble app.
`battery-estimate.js` reads each estimate once (a plugin read), about 20 minutes after the
wakeup that makes it, worked out from the time Muninn stamped on the estimate before
(`estimate-reads.js`): about four reads a day. Never more, since every read runs Muninn's
plugin script, and while it runs the Pebble app brings back the permissions Muninn asked for
that the user has not answered. Switching the days on reads at once; a restart or a settings
save reads nothing before the next read is due. The phone bakes Muninn's figure into the
slot as it was made and drops it once it is a day old (`battery-days.js`, the one live kind
that carries text). It never counts the figure down, since the watch takes any change of the
text for a new estimate. Beside the percentage it bakes the pair's separator and the place
of the percentage too (the percentage mark), since only the watch knows its charge of the
moment. The watch shows the days only while they can be current: the phone in reach, the
watch not charging, and not charged since the days arrived (`status_row.c`
shows_battery_days). Otherwise the slot shows the percentage alone. For the last of the
three the watch keeps a mark of the carried text and the lowest charge since it arrived
(`status_line.h` StatusBatteryDaysMark): an estimate from before a charge stays hidden until
another one arrives, after Muninn's next wakeup and the read that follows it, up to about six
and a half hours (longer when that read falls in the Night battery saver's window). A new
estimate is owed to the watch, not sent at once: the re-bake's next tick sends it
(`status-rebake.js` oweStatus).

**App slot**:
A slot item of its own for an app WarnWeather supports, in the slot list's group of what it shows,
with the app's name on the line under it: Weather station (Netatmo Weather), Tide, Smart home (Hue
and Google Home) and Stock (Stocks) (`status-bars/domain/app-slots.js` APPS). Each is a Plugin value
slot with its app fixed: the same settings of the slot, reads and bake, and a dialog of its own,
which picks what the slot shows by a Show row in the app's words (the Tide's Next; the Weather
station's Reading; the Smart home's Show) in place of Add value (`app-slots-schema.js`,
`app-slots-page.js`). On the 3.5.0 update a Plugin value slot whose values all come from one such
app becomes that app's slot, with its values, text, Look and icon (`migrations/status-slots.js`),
and Add value leads such an app to its slot. Not on aplite, and only where the Pebble app runs
plugins. The phone's calendar has none (the owner, 6 Dec 2026): a Plugin value slot shows its
events, and a slot that held the Next event of 3.5.0's test builds is Empty.
_Avoid_: app value, supported slot.

**Plugin value (status slot)**:
A slot item that shows values other apps' plugins serve, such as the Phone plugin's Wi-Fi or a
room's lights, and the user's complications (Complication). Each slot that holds it shows up to
four values of its own in its Slot text, and opens the one Plugin value dialog for itself (the
slot is the dialog's argument, `config-ui/lib/schema-walk.js`; `plugin-value-slots.js` slotOf).
A value is one property of one of a plugin's items, at a List position or an Exact item (Pick
by), written in its Format and Decimals. The dialog's Add value lists the phone's plugins:
the complications first, then the other plugins, then the apps with a slot of their own, whose
pick turns the slot into the app's (App slot; `plugin-value-page.js` addPlugins, ownSlotIn), from `Pebble.enumeratePlugins()`, which runs no plugin (`plugin-value-list.js`
listOf), at most 64 plugins of 24 values each. The page asks the phone for that list over its
line as it opens, so the slot's Edit button waits until it is in (`plugin-value-page-list.js`,
`plugin-value-page.js` loadPlugins); where the page has no line to the phone, Add value is
greyed out. Listed is each property a source declares as a text, a timestamp, a number or a
boolean, of a source this app may read without being asked for a permission it never declared
(judged by the Pebble app's keys: Internet for each domain on its own, and never a permission
another app's plugin defines: `plugin-reads.js` declares) and that does nothing when it is read
(Find My Phone rings the phone: `plugin-reads.js` actsWhenRead), of any plugin but this app's
own, and never what is no value to show: an id, a link, an account, a position, a machine's
code, the name of a source's one instance, the Index's note, reminder and chat places
(`plugin-values.js` notAValue). The values of one plugin's item are read in one read, so its
plugin runs once for every slot that shows them, after each of the plugin's Updates intervals
(15 minutes to 6 hours, one setting per plugin for every slot: `plugin-value-slots.js` EVERY_KEY)
or once the plugin's own word on when it has something new runs out (`plugin-value-source.js`,
`plugin-value-reads.js`), and once a minute after a time a value shows passes (a tide, a
departure, an event's end), so the next one shows then (`plugin-value-reads.js` passedReadAt);
adding a value reads at once. A value of the Pebble app's own plugins
(its calendar, the phone's state) is read live instead, each change the Pebble app pushes
(`plugin-value-live.js`), and the dialog shows a note in place of their Updates. What a read
brings is the value's reading: a short text, a moment, a number with its unit, a state and a
long text, each of them or none (`plugin-reader.js` readingOf). The moment is a timestamp's, or
a number's whose name says it is one (ends in At, Time, _at or _time) and that counts epoch
seconds or milliseconds, as Muninn's updatedAt does (`plugin-value-reads.js` momentOf). A value
shows for three Updates intervals, three hours at least, or while the plugin says it holds,
twelve hours at most; then its place in the text prints -- (`plugin-values.js` shownFrom). The
slot's Look (its dialog's Look row) prints the Slot text alone, where a slot starts, with an icon
id that loads no drawing (`status_line.h` STATUS_ICON_PLUGIN_TEXT); the text after the icon its
Icon row picks (Icon + text); or that icon alone (Icon), which only a slot with a value the phone
lists as on or off can take (`plugin-value-list.js` onOff). The Icon row is a grid of 48
pictures: Switch, Wi-Fi, Bluetooth and Stopwatch turn with the slot's first such value and show
their off form while it is off, too old or not read (the Stopwatch's is a paused stopwatch);
Plug, Phone, Calendar, Tide, the six countdown icons (Pomodoro, Flag, Plane, Train, Football,
Parcel) and the other slots' own drawings (the weather's, the sun's and the moon's, Health's)
stay the same (`plugin-values.js` ICON_FORMS, iconId). On a countdown alert's card, an icon that
turns follows the countdown rather than a value: on while it runs, off while it is paused. Its
Icon look takes any of the 48 icons, which shows alone while the countdown does. The first value
of an empty slot starts it on the Look and the icon WarnWeather picks for that value (Supported
value). Telemetry records how many slots, values and plugins, the Looks, the icons and the formats,
never a plugin, a value or the user's words. Not on aplite, and only where the Pebble app runs
plugins.
_Avoid_: custom slot; complication, which is one of the user's in the Pebble app.

**Supported value**:
A Plugin value WarnWeather has checked, by the shared vocabulary's category, item and property
whichever plugin serves it (`status-bars/domain/known-values.js` SUPPORTED): it says something the
watchface shows nowhere else, and changes slowly enough for the slot's Updates, such as
today's high, the next event, a weather station's own readings (Netatmo's) or the next high tide
(Tide's estimate), and a share price, the owner's call, which shows as of the slot's last read.
Each has WarnWeather's name for it, and the Look and the icon a slot starts on for it (a light:
the Switch icon alone; a tide: the Tide icon beside it), which the first value of an empty slot
starts it on. Each is a Preset in Add values where its app has no slot of its own (App slot).
Every other value is a raw value, which Add values lists under More options: named after its
property, starting on the text alone, and printed by the slot's own rules (a number that does
not fit rounded, a text cut with an ellipsis, a bearing as its compass point, Muninn's -1 as --).
_Avoid_: official value, built-in value.

**Complication**:
One of the readings the user picks in the Pebble app for every watchface to show (its Settings
› Plugins › Complications), in five places, which the Pebble app's Preferences plugin serves
(`preferences/complications`): each place that holds one names a property of a source, and
which of its instances, read from whichever plugin the Pebble app picks for that source
(`complications.js`). The Plugin value can show one by its place. Its Add value lists the
Preferences plugin first, as Complications, with the complications in place of values of its
own, each by its place and what it shows ("1 · Temperature (weather)"), and one this app may
not read or show greyed out with why
(`plugin-value-list.js` complicationsFor): its source would ask for a permission this app never
declared, reading it does something, or the slot cannot show it (a series, a picture, or what
is no value to show: `plugin-values.js` notAValue). None of the Preferences plugin's own readings, which
this app never reads (`plugin-reads.js` neverRead): its units are plumbing, and its weather
locations' coordinates are the user's position; a pick of one from before the complications
shows --. The phone watches the list where the slot is offered, a built-in source that sends
each change by itself, and keeps it in storage for the settings page (`complication-list.js`).
The slot reads the reading the complication at its place names: a new one there is read as the
list changes, a value of the reading the place named before is never shown for it, on the watch
or in the dialog, and an empty place shows -- (`plugin-value-source.js`).
_Avoid_: slot, for a complication's place (a slot is a status bar's).

**Slot text**:
A Plugin value slot's text: the user's words with a token for each of its values, '{1}' to
'{4}', which the settings page shows as a chip with the value's name; '{{' and '}}' write a
brace. At most 48 characters; where none is set, '{1}', the first value alone
(`plugin-value-slots.js` textOf). Add value puts the values it adds where the cursor is, and
the line under the field says what the watch shows and how many of the slot's characters it takes
(`value-cards.js`). The phone writes each token in
its value's Format and Decimals and fits the text to the slot's room, one rule after another
while it is still too long: the numbers drop decimals, then units; the longest text value is
cut with an ellipsis; the user's words are cut from the end; then the last token goes with the
words before it, down to the first. A Time until is never cut (`plugin-value-text.js`
fitPieces). Telemetry records only whether the text holds words of the user's.
_Avoid_: template, label, Shows.

**Select by**:
A Plugin value's choice on its screen, for an item of several entries (a room's lights, a
stock, the modules of a weather station): by List position or by Exact item
(`value-cards.js` pickByHtml). The screen lists the item's entries as the page last read them on
the phone (Refresh reads them once more), each with what the value shows of it. An item whose
entries come in their own order, the calendar's events, has none: its entries are by position.
_Avoid_: Which (the row in test builds of 3.5.0).

**List position**:
A value's entry by its place in its item's list, 1st to 16th: whichever entry is there at each
read. The 1st is the first entry the plugin sends that has the value, and then that one while
the plugin lists it, so a module off the air shows -- (`plugin-reader.js` instanceFor, firstOf);
the calendar's 1st is always the next event.
_Avoid_: index, slot (a slot is a status bar's).

**Exact item**:
A value's entry by its id: the same one whatever its place, such as one stock or one room. Its
name (at most 32 characters) is kept with it, for the page to show before the plugin is read;
an entry the plugin no longer sends shows --, never another in its place.
_Avoid_: instance (the plugin system's word, in code only).

**Format (Plugin value)**:
How a value is written in its Slot text, by its reading's shape (`value-format.js` FORMATS):
Auto, as the plugin writes it; a number or an amount without its unit, or as a Short number; a
percentage without its sign; a moment as a clock time (14:30), a weekday and time (Sat 14:30),
a date (28 Nov), a date and time, or Time until; an all-day date as a date or Time until. A state
and a text have Auto alone. Time until is counted on the watch each minute from the moment the
phone sends ('2d', '1h20'', '25'', 'now' while an event is on, then 'done' until the plugin sends
its next time; a date 'today', 'tomorrow', '3d': `time_until.h`, ADR 0011), not on aplite.
_Avoid_: unit, style.

**Decimals**:
A number's digits after the point, on its screen beside its Format: As sent, the digits the
plugin sends, or 0 to 3, rounded half away from zero with the plugin's separators; in the Short
number form 0 to 2.
_Avoid_: precision.

**Preset (Plugin value)**:
A ready pick in Add values, which opens on a plugin's presets where it has some, with each value
at each place under More options: one Supported value, such as a weather plugin's Today's high,
shown as its own preset does, with its decimals (`known-values.js` presetsOf), or a pair of
them, such as the next event and its start. The other apps whose values came in pairs (a stock's
ticker and today's change) have slots of their own now (App slot), whose Show row offers those
pairs.
_Avoid_: preset alone, which is a layout's (Preset (layout), Screen preset).

**Short number**:
A Format of a number or an amount: 1,000 and up in thousands and a million and up in millions
(1.2k, 12.3k, 2.3M), As sent with one decimal under 100 of its unit and none from 100 up, a whole
one without '.0' (5k, as the Steps slot prints a count), rounded half away from zero
(`value-format.js`).
_Avoid_: short form, which is a bar's shorter text (Short form (status slot)).

**Short form (status slot)**:
The shorter text a slot draws where its bar has no room for its own. Two items have one, and a
third on the Pebble Time 2. The weather condition's is a shorter spelling of its name, in mixed
case ("P.cldy" for Partly cloudy, "Cldy" for Cloudy, "Storm" for Thunderstorm; `condition.js`),
which the phone bakes after the name (`status_line.h` STATUS_TEXT_ALT_SEP). The date's is the
shorter format of the list its format falls back to, which the watch formats with the date
(`date_format.h` date_format_slot): the month names drop the year ("Nov 2026" to "Nov"), the
numeric month and year take the two-digit year ("11.2026" to "11.26"), the numeric full dates
take the day and month alone ("21.11.26" and "2026-11-21" to "21.11.") and the written-out date
drops its year ("21. Nov 2026" to "21 Nov"). A format with none shorter has none, and no short
form is a bare day. Today's high and low's is its high alone ("▲21"), which the watch reads off
the pair (`status_text_marks.h` status_text_high_alt). The row swaps a short form in before it
cuts a text with an ellipsis (`status_row_layout.h` status_row_swap_short_forms): a side slot's
condition gives way as soon as any text in its row is cut, while the date and the pair give way
only where their own text is cut (`status_text_marks.h` status_slot_swap_form settles each slot's
short form and which way it gives way), so a side slot's date keeps its width as every side slot does;
the pair tries its steps first, and takes its high alone only where its room holds none.
On demand takes the short form as the slot's first short member, and the pair's as its last,
after the pair without its spaces or its last unit (`status_short_text.h`); the settings page's
pictures swap in the same ones (`preview-watch.js` swapShortForms). The Classic's lean row swaps in none: the phone sends it
the condition's short form alone, and it cuts the date.
_Avoid_: abbreviation.

**Bold values**:
The one Bold setting, a switch, the last row of the Watchface tab's Screens card (`statusBoldAll`;
the owner, 5 Dec: all bold, or off), on for a new install (the owner, 11 Dec: "its easier to
read"), while an existing install keeps what it had: off unless it was turned on
(`clay-settings.js` upgradeBackfill). On, every value the status bars and the alerts
print shows in bold, and so do the forecast graph's high and low, On axis or On graph (the owner,
6 Dec); the health graph's labels stay regular. Off, a value prints bold once it reaches its warn
level (for a goal, once you get close), as by default before: in a slot while its Alert
highlighting or Goals switch is on, and next to an alert's icon. The phone packs it into every
kind's bold cell, the rain, Battery and countdown alerts' bold bits (`status-thresholds.js`
boldAll, `status-wire.js` buildSettingsBlob) and a bit of the forecast graph's line styling
(`forecast-axis.js` numbersBold, `graph-wire.js`); the watch reads no setting of its own. The bold
digits are 1 px wider, so the graph's label strip widens and the long Forecast length can name an
hour fewer. Daily summary has a Bold values of its own on each screen, in its editor, which reads
the switch until the settings page stores it at its first visit (ADR 0015); from then on the
switch doesn't move it. No slot or alert has a Bold row of its own since 3.5.0: a
migration turned the Bold card's All (its choice in 3.5.0's test builds) on, and its Off and Each
off. Not on aplite.
_Avoid_: Bold all values (its name in 3.5.0's test builds), Bold row (each slot's and alert's own,
retired), master bold.

**Sun and moon slots**:
The status slots the phone works out from the clock and the place, with no weather fetch
(`sky-slots.js`): Sunrise/sunset whose Shows is Dawn and dusk (the next civil dawn or dusk) or
Both (dawn, sunrise, sunset and dusk in turn, each until it passes); Day length, today's time
from sunrise to sunset; and Moon phase, tonight's phase by its name, how much of the moon is lit
or the day of the next full moon, from the date alone. South of the equator the moon's picture is
mirrored, as the moon looks there. Not on aplite, where Sunrise/sunset has no Shows.
_Avoid_: sky slots, in what users read; twilight, the code's name for Dawn and dusk.

**Shows (Sunrise/sunset)**:
Which turns of the sun a Sunrise/sunset slot shows, each slot its own: Sunrise and sunset (the
default, the forecast's sun events), Dawn and dusk, or Both. Set in the Sun dialog, which each
slot's Edit opens for that slot. There is no Dawn/dusk slot of its own.
_Avoid_: Dawn/dusk slot; twilight slot.

**Moon phase (On demand item)**:
The moon at a bar's edge on the days its Show names: every day, at full moon (the default), at
new moon or at both, each the calendar day `moon.js` phaseOfDay names. With Today + tomorrow it
also shows on the day before such a moon, with Tomorrow's mark left of the moon (`moon-item.js`).
The phone sends the day's picture and mark in the levels word (`status-wire.js`
packWeatherLevels), and the watch draws them (`on_demand.h` od_moon_of). Not on aplite.

**Today's high and low**:
The status slot that shows the day's highest and lowest temperature, the high first. The phone
puts a mark before each value (`status_line.h` STATUS_TEXT_MARK_HIGH and _LOW), and the watch
draws a small filled triangle in its place, pointing up before the high and down before the low
(`status_text_marks.h`), as do the settings page's pictures (`watch-text.js` markShape). Between
them stands the slot's separator, the bar by default; its Show unit puts the degree after each
value, off by default. A pair too long for its slot drops its spaces, then its units, then its
separator (`status-pair.js` formatHighLow), so the units fit only a middle slot. Where the
Battery saver's window runs past midnight, the slot shows tomorrow's pair, marked with ». Its
Short form is its high alone ("▲8"): where a bar leaves the pair too little room, the watch shows
the widest its room holds of the pair without its spaces, then without the low's unit too
(`status_short_text.h` status_short_step), and else that, never a cut separator or a cut low,
and cuts it only where even it doesn't fit (`status_text_marks.h` status_text_high_alt). On
demand takes the same steps, its high alone last. On the Pebble Time 2 alone
(`platform.js` isHighLowPlatform; the watch draws the triangles under `WW_HIGH_LOW`): a slot
stored on another watch shows empty there. It draws no icon until one is picked (*Icon pick*),
where the thermometer is Temperature.
_Avoid_: high/low, min/max, day range (the payload's TEMP_DAY_RANGE).

**Icon pick (status slot)**:
The icon every slot of an item draws in place of the item's own, picked in the Icon row of the
item's dialog: Default, the item's own, or none for Today's high and low (`status-line-catalog.js`
noIconByDefault); None, no icon, so the slot shows its value alone, its text where the icon stood;
or one of the Plugin value's icons that has one form (the icons that turn have no value to turn
with here). None is the value the Plugin value's own Icon row offers as its
None, which turns that slot's Look to Text (`slot-icons.js` NONE). Each item with a fixed icon has
one: Temperature, Today's high and low, Humidity, Dew point, Wind speed, Wind gusts, Precipitation
amount, UV index, Air quality, Pollen, Day length, Steps, Walked distance, Heart rate and Sleep, and
Air pressure, which has no icon of its own (`status-line-catalog.js` iconPick). Not the items whose
drawing shows the reading (Weather condition, Moon phase, Sunrise/sunset), City, the batteries, the
countdown, or a slot with values, which has an Icon row of its own. The row is under its card's
More options, but in view where it is its card's only row. The phone bakes the pick into the slot's
line at no byte (`slot-icons.js` packed, `status_line.h` STATUS_KIND_DRAWN), None as
STATUS_ICON_NONE, which loads no drawing: the slot keeps its item's own id, which says whose slot it
is, so its bold, its short forms and a merged alert don't change. Not on aplite.
_Avoid_: custom icon.

**Countdown alert**:
An alert that counts down to a time a plugin on the phone serves: a timer's end, an event's
start, a train's departure. It shows only while its Show when holds, in the first free slot of
those ticked for it under Show in, and covers that slot's text (Replace slot text) or sits after
it. The watch shows it, counts it down and takes it away by its own clock, in seconds at the end
where Show seconds says so; the phone checks the plugin at the rhythm its Check when sets. Timer,
Pomodoro and Calendar have no Check when: the timers keep a rhythm of their own, and the Pebble
app's Calendar sends its changes as they come
(`docs/adr/0010-countdown-alerts-show-by-the-watch-clock.md`). On emery for now (the ADR's
amendment).
_Avoid_: countdown slot (the Date countdown is a status slot of its own), timer (one of the
plugins it counts from).

**Big alert**:
An alert whose text takes a lot of room, which a flick can shrink to its icon or dismiss: a
countdown alert whose card prints a value that names something (an event, a train's
destination, a parcel's sender: `countdown-settings.js` isBigAlert, for the plugins
`countdown-plugins.js` `flick` marks), and the rain alert in its Text look. A card that prints
only its times ("25'", "Parcel 2d") names nothing. Each bar reports the big alerts it shows
(`status_row_flick_shown`). On emery only (`WW_ALERT_FLICK`,
`docs/adr/0012-big-alerts-answer-a-flick.md`).
_Avoid_: long alert, text alert.

**After a flick**:
A big alert's setting, Keep (the default) or Icon: what the flick that would switch screens does
to it. Icon shrinks it to its icon and the screen stays; Keep lets that flick switch screens. The
next flick in a row dismisses every big alert that showed at that flick, three flicks with
*Double flick* on (layout.h `flick_route`), while *Double flick to dismiss* is on. A shrunk or
dismissed alert stays so until the next one, the next event for a countdown (another start, icon
or name, of which the watch compares the first bytes) and the next spell of rain for the rain
alert, through a relaunch too (`alert_flick.h`). Icon needs a card that draws an icon: on a card
of text alone the watch gets Keep (`countdown-settings.js` flickOf). A crowded bar also takes an
alert's shorter looks, down to its icon alone, but only while it lacks the room (`on_demand.c`,
the make-room ladder); a flick's shrink is the user's and lasts until the next one.
_Avoid_: hide, snooze (the Battery saver's word: its On demand item is `snooze`, and the radar
snoozes in its hours).

**Double flick to dismiss**:
The switch, on the Alerts tab's About alerts card, by which flicks in a row dismiss a big alert
(*After a flick*): one for every big alert, on by default. Its label says how many flicks it
takes, two, or three while *Double flick* is on, when the page calls it Triple flick to dismiss
(`alerts-page.js` alertFlickDismissLabel). Off, no flick dismisses one, a flick still shrinks
one set to Icon, and the ones dismissed before show again while it stays off: the watch reads a
dismissal as in full (`alert_flick.h`). Sent as bit 6 of the Battery item's byte in the extra On
demand cells, set while it is off (`status_threshold.h` `THRESH_OD_EXTRA_NO_DISMISS_BIT`;
`docs/adr/0012-big-alerts-answer-a-flick.md`, its amendment of 2026-12-06). On emery only.
_Avoid_: Flick to dismiss (its name until 6 Dec), dismiss on flick, flick dismissal.

**Sky turn**:
The next instant a bake's sun and moon slots, or the On demand Moon phase, change by
themselves: a turn of the sun a slot shows coming (a dawn, sunrise, sunset or dusk), the day
before it leaving the text, or local midnight (`sky-slots.js` and `moon-item.js` turnAt). The
phone bakes the status bars again then, between fetches (`status-rebake.js`).

**Feature tip**:
One entry of the settings page's "New in this update" card: a feature the user has to switch
on, or a few switched on in the same place, how to do it, and the dialog its Show me opens or
the card it brings into view (`notices/domain/feature-tips.js`). An install is shown the tips it
has not seen, kept by id (`feature-tips-seen.js`), until the card's Got it is saved. A fresh
install has seen them all. A shipped tip that a later release drops keeps its id retired
(`RETIRED_IDS`).
_Avoid_: news (the server's changelog rows behind the bell), release toast (the watch's
notification after an update).

**Warning**:
Something that keeps the watch from showing what the user set up, as the settings page lists it
behind the circled "!" in its header: a failed weather fetch's notice (no location, a place outside
the provider's area, the provider refusing or not answering), a key missing or refused, a typed place LocationIQ can't find, plugins
off in the Pebble app, a plugin or an entry a slot or a countdown reads no longer on the phone, a
plugin or a countdown that may not be read, and notifications refused. Each says what's wrong,
what it means on the watch and how to fix it, and shows at the top of the dialog its fix opens
too. The phone derives the warnings from what it knows as the page opens
(`notices/domain/warnings.js`, their words in `warning-texts.js`) and keeps only a record of each:
when it came, whether the user saw it (OK) or hid it (Don't show again, for a kind it is fair to
live with). A warning whose fact is fixed leaves the list by itself. Telemetry counts them by kind,
the hidden ones aside.
_Avoid_: notice (the phone's record of a failed fetch, one source of warnings, and its line on
the watch), alert (the watch's weather and countdown alerts), error (some warnings are amber).

**Battery saver**:
The night window (`sleepStartHour` to `sleepEndHour`) in which the phone fetches no weather and
sends the watch no phone-battery updates and no sunrise or sunset re-bakes, so the Bluetooth
link stays quiet; what it held back goes out once the window ends, with the fetch due then
when there is one. While a Today's high and low slot shows, the status goes out once as the
window opens, since it shows until the window ends: tomorrow's pair, marked with », where the
window runs past midnight. A countdown alert's check On a schedule waits instead for the first moment of
its own hours that is outside the window or at which the countdown shows. The watch is told
through `IS_SLEEPING`. It shares the Nighttime card's hours with the night theme and the
backlight dim, but owns its own pair.
_Avoid_: sleep window, sleep mode (the stored keys keep the sleep names).

**Fetch cycle**:
The module that runs one weather fetch from trigger to record
(`src/pkjs/shell/fetch-cycle.js`): the refresh gates (marker, slot, sleep pause,
failure backoff), the single-flight rule and its queued force, the watchdog and
late-completion guard, the attempt counter, the sleep commit and the
success and failure records. The scheduler asks it two things, `shouldFetchNow`
and `start(force)`, and everything it depends on (clock, timer, provider,
settings, outbox) is injected.
_Avoid_: fetch orchestrator, refresh loop.

## Weather

**Fetch options**:
The one per-fetch value that every adapter and auxiliary fetch reads its settings from
(`provider.options`, built by `weather/domain/fetch-options.js` from the settings):
which optional series are wanted (UV, AQI, pollen, feels), the feels formula,
the day-max codes, the wind unit, the AQI scale, source and token, and the forecast
span (hours, emery only). Every default lives there, and nothing downstream has
a fallback of its own.
_Avoid_: provider flags, per-fetch knobs.

**Day record**:
A reading's forecast for today's hours already begun, kept on the phone across fetches, one
per reading, for one feed around one place (`src/pkjs/weather/domain/day-peaks.js`). UV's,
the wind's, the gusts' and AQI's tell a slot's day max whether today's peak is ahead, running
or behind. The temperature's gives today's high and low the hours the forecast no longer
holds, and the temperatures seen now today; it is the place's, whatever feed brought it, and a
commute keeps it. A record keeps the place it began at, so a trip ends it once it has gone
the record's radius from there, in steps or at once. A missing hour (install day, a trip)
narrows the range to the hours known. Each is kept only while a slot shows it or its alert is
placed.
_Avoid_: history, past weather.

**Graph style**:
A named set of the forecast graph's settings on emery: its four lines (metric,
style, Draw from, Visible values), the main metric's fill, the rain bars and the graph colors
(`src/pkjs/forecast-graphs/domain/graph-styles.js`
GOVERNED). There are up to six. The first is the flat settings keys; the others live in
the `graphStyles` item. Each screen's forecast graph names its style
(`viewStyle{i}`) and draws it at the screen's Forecast length (`viewLength{i}`, ADR 0016) with
the screen's **Graph display** (ADR 0017); a style's stored length (`forecastHours`) and its
stored High and low, Grid lines, Grid line values and Day / night shading (governed keys too)
are only what a screen without values of its own draws.
The settings that shape the data the phone bakes stay one setting for
every style (SHARED). All the styles the screens show draw at most five series
together, which is the weather message's five trend rows. A series is a metric, its
stripe or line and its Visible values, so a wind line drawn All on one graph
and Alert on another takes two rows. There is one row per line, plus a spare row
that is none of a style's own lines (a style keeps its four lines; the spare has no
picker, `src/pkjs/forecast-graphs/domain/line-style.js` SPARE_LINE). A new style starts from one of Setup's
forecast looks (Classic, Clean, Stripes: `src/pkjs/page/settings/wizard/wizard-forecast.js` LOOKS).
The settings page calls a style a graph ("Your graphs"; "Graph 2" until it is renamed)
and calls the look it starts from a template. A template never changes and is never one
of the graphs (`src/pkjs/page/forecast-graphs/graph-styles-page.js`).
_Avoid_: graph profile; calling a look a style (a look is where a style starts).

**Forecast span**:
The forecast graph's Forecast length option. On emery each screen sets it for its forecast graph,
on the graph's row in the screen editor (`viewLength{i}`; a screen without one draws its graph
style's stored `forecastHours`: `docs/adr/0016-the-forecast-length-belongs-to-the-screen.md`):
12 h, 24 h or the long span (stored as '12' / '24' / '48'. '48' is the long
span's token, and its label is the whole hours the watch will show for the provider's
feed and the layout: `src/pkjs/weather/domain/forecast-span-hours.js`), or 3 or 5 days (a days
graph). Everywhere else, and on an unknown watch, it is 24 h
(`src/pkjs/weather/domain/forecast-span.js`). The phone decides how many hours it sends
for it: 14, 24 or 68, and 26 for 24 h when the graph has no left axis (the screen's High and low
On graph or Off on a known emery) (`hours()`; `WeatherProvider#payloadEntries`, fewer when a
feed is shorter). The watch fits its grid to the count it receives (`NUM_ENTRIES`,
`src/c/appendix/forecast_span.h`: 2..14 the 12 h grid, 15..26 the 24 h grid, 27..68 the long
one) and to its own plot width. Each screen has its own span: the phone sends the hours needed
by the longest hourly graph the screens show, and each screen draws its own length's hours of
them, off the record of its graph at that length. See `docs/adr/0004-forecast-span-is-the-data.md`.
_Avoid_: a watch-side forecast hours setting; calling the sent hours the span.

**Visible hours**:
The hours the emery forecast draws on screen: those of the n hours sent whose tick column
lies on the plot of width W, through the one slot→x mapping
(`src/c/appendix/slot_x.h`, in 1/256 px: min(n, ceil(W · 256 / pitch_q))). W
runs from the plot's left edge to the screen's right edge, so the label strip
(or its absence, with no left axis) sets it. On a round screen it runs to the graph's own right
edge, so each screen's place for the graph sets it too. Every grid runs the data to the right
edge or past it, so there is no blank tail; every pitch is whole px, so every bar
and every gap is one width, and the hours past the edge are cut. How many hours show for each class,
feed and layout is set by the rule in `src/c/appendix/forecast_span.h` (see
`docs/adr/0004-forecast-span-is-the-data.md`). The settings page labels the long
option with the whole hours (`forecast_span_whole`, mirrored by
`src/pkjs/weather/domain/forecast-span-hours.js`).
The temperature scale and the hi/lo labels fit the visible hours, and ignore the other
hours sent (`forecast_layer.c` fit_entries, `forecast_numbers.h`
forecast_numbers_relabel). The stripe bands and the curve's anchored edges
read the hours whose bar starts on screen. The hour axis labels only what fits whole on
screen: a label that either edge would cut is dropped (its tick stays), and with no left
axis the current hour (slot 0) is never labelled. Each label names its slot's own local
hour, across a daylight-saving change too. The long grid marks the clock: a label every 6
hours, every 3 once 3 hours span 18 px, and a small tick on the other 3-hour marks.
_Avoid_: forecast span (that is the option).

**Grid lines**:
A forecast graph's temperature lines on emery: dotted every 5 °C or 10 °F, dashed at 0 and every
20 °C or 40 °F (below 0 too), the step doubling where lines would stand under 8 px apart. They
show between the low and the high, and a dashed line past either while it stays clear of the
plot's edges. One line is enough: where the curve's own scale (as with Grid lines off) shows one,
it stays; where it shows none, the graph widens its temperature scale to the one nearest line
past the low or the high, the nearer. While they print their numbers, one number is enough too:
where none prints on that scale, the curve's margins make room for a number on a margin row, and
the scale widens at the nearer end to a line whose number shows where it has to (ADR 0013,
amendment of 14 Dec, one line, one number). Each
screen turns them on for its forecast graph, in its **Graph display** (`viewGridLines<i>`, else
its graph style's `gridLines`), and the record of its graph carries them in its grid byte. Being built:
`docs/adr/0013-grid-lines-ride-the-graph-style.md`.
_Avoid_: gridlines, temperature grid, scale lines.

**Grid line values**:
Where a graph's grid lines print their numbers: Left, Right, Both or Off, each screen's in its
**Graph display** (`viewGridValues<i>`, else its graph style's `gridValues`). Beside High and low
On axis it is Right or Off: the sheet offers those two, a stored Left, Both or Auto draws on the
right, and picking On axis stores Right in their place (ADR 0013, amendment of 11 Dec). It reads
'auto' until the user picks one: Both on a 3- or 5-day graph; else Left with the screen's High
and low Off, Right with it On axis or On graph. A number gives way where it would touch the high's
or the low's ink (ADR 0013).
_Avoid_: axis labels (the high and low are those).

**High and low**:
The graph's highest and lowest temperature, printed On axis (in the strip left of the plot), On
graph (on the curve) or Off. The setting was called Left axis values until ADR 0013; its key
stays `FORECAST_AXIS.KEYS.numbers`. On emery it is each screen's, in its **Graph display**
(`viewHighLow<i>`), and offers what the screen's length can draw: On graph and Off on a days
graph, where a stored On axis shows and draws as On graph.
_Avoid_: Left axis values (the old name), axis values (the graph dialog's card it sat in until ADR 0017).

**Graph display**:
How a screen shows its forecast graph on emery: High and low, Grid lines, Grid line values and
Day / night shading (`viewHighLow<i>`, `viewGridLines<i>`, `viewGridValues<i>`, `viewShading<i>`;
`view-cycle.js` `GRAPH_DISPLAY`). The forecast graph row's Edit in the screen editor opens the
**forecast graph sheet** over it: the screen's picture, the four, then under More options
"High/low includes feels-like & dew point" (one setting for every graph, `graph-styles.js`
SHARED), then Edit graph, which opens the graph's dialog (its lines, rain bars and colors). Larger
graph fonts, every graph's labels, sits in the Watchface tab's Screens card. A value the screen
has none of is its graph style's stored one, so settings stored before read as they did.
`src/pkjs/forecast-graphs/domain/graph-display.js` reads and writes them, and the phone lays them
over the graph's values in the record it sends for the screen: two screens with one graph and two
displays take two records. Every other watch has one graph, no records and no sheet: its Day /
night shading stays in the graph's dialog. See
`docs/adr/0017-the-graphs-display-belongs-to-the-screen.md`.
_Avoid_: the graph's UI settings, axis values; calling it the graph's (a graph is shared by screens).

**Days graph**:
A screen's forecast graph at a Forecast length of 3 days or 5 days (stored '72' / '120', emery
only): 3-hour steps in whole-pixel columns from the plot's left edge, a weekday under each day, and
the graph running on to the right edge into the next day; on a round screen it ends with its last
day. A record's hours byte over 68 makes it one. It draws the days series, never the hourly one. Being built:
`docs/adr/0014-the-days-graph-has-a-series-of-its-own.md`.
_Avoid_: daily graph, long forecast (the long span is 48 h's option).

**Days series**:
The 3-hourly forecast a days graph draws (`DAYS_SERIES_UINT8`, weather category `days`), from
today's midnight: up to 41 steps of each trend the shown days graphs draw. The phone sends it only
while a screen shows a days graph. Past the provider's own forecast it is filled from Open-Meteo,
the temperature eased into it over 12 hours (ADR 0014: the days fill, a step of the Source plan;
Daily summary reads the same hours).
_Avoid_: daily forecast (Daily summary's data is that).

**Mapped forecast**:
The plain object an adapter's `withProviderData` produces from its API
response(s): the series, scalars and feels inputs named by
`MAPPED_KEYS` (weather/domain/forecast-model.js). The adapter hands it to `adoptMapped`, which applies the
fetch options' gates and the one missing-value convention per field and writes
the instance. An adapter only maps; only adopt decides.
_Avoid_: normalized provider fields, provider instance shape.

**Reading**:
One of the fifteen parts a forecast is made of, each the mapped key one provider fills (the cloud
cover two: its hours and the whole sky's cover now): the four of the moment (the temperature,
the feels-like, the weather condition and the humidity now), then the hourly temperature,
feels-like, dew point, chance of precipitation, precipitation amount, wind speed, wind gusts, wind
direction, UV, cloud cover and air pressure. Each provider
computes its own feels-like from its own hours. `src/pkjs/weather/domain/provider-readings.js`
lists them, and per provider which readings it sends (Yandex sends no humidity, dew point, wind
direction, cloud cover or air pressure; DWD no UV;
Open-Meteo no precipitation amount with some weather models),
the setting that holds its key, the area it covers and the requests one fetch makes. Air
quality, pollen and the rain radar are no readings: each has its own source.
_Avoid_: metric (a metric is what a graph line or slot draws), field.

**Weather model**:
The forecast model the Open-Meteo Provider asks (`openMeteoModel`, the Weather dialog's Model
row under the Provider; `src/pkjs/weather/domain/open-meteo-models.js`): ECMWF IFS at 25 km by
default, two other worldwide models, or a national one. It applies only while Open-Meteo is the
Provider: for a reading pick Open-Meteo answers with the default, and its fills, UV and gusts
keep their own models. A model's
chance of precipitation is its own, ECMWF's or a coarser model's, and only a model whose chance is
its own brings a precipitation amount, since an amount beside another model's chance does not
match it. A model with no chance at all (Météo-France AROME, JMA MSM) takes ECMWF's, asked
first. A national model blends into a wider one beyond its area, but ČHMÚ ALADIN and MeteoSwiss
ICON answer only inside theirs: elsewhere the fetch takes the default's forecast and remembers
the place.
_Avoid_: best match, seamless (Open-Meteo's names for its blends; the ids keep `_seamless`).

**Pollen source**:
Where the Pollen slot and the pollen alert get today's and tomorrow's pollen band
(`pollenSource`; `src/pkjs/weather/domain/pollen-days.js` `sourceOf`). It follows the Provider:
with DWD it is the DWD's pollen index for Germany, which names each type's band in half steps
like "1-2"; with every other Provider it is the CAMS forecast for Europe, which Open-Meteo
serves. A CAMS type's band is its mean over the day put on the DWD's classes for that type
(olive's on the Spanish Aerobiology Network's), so it comes in whole levels. The band shown is
the worst type's. A refresh that brings no band for today takes the last good answer's, from the
same source at the same place, for each day it brings none.
_Avoid_: pollen provider (the Provider is the weather's).

**Source plan**:
What one fetch asks for, in order (`src/pkjs/weather/domain/source-plan.js`): its steps. The
Provider (the Weather dialog's first picker) is the fetch's anchor: its instance holds every reading at the end,
and the rest of the fetch (the sun events, air quality, pollen, the day records, the payload)
reads it. Its own forecast is the first step, and a fetch without it fails; it serves the
readings it sends, and a reading it lacks is a fill: it comes from Open-Meteo while the watch
draws it (a drawn reading). The precipitation amount a weather model goes without is never a
fill: only a reading pick brings it. DWD's UV comes by Open-Meteo's UV-only request, Yandex's
humidity now, dew point, wind direction, cloud cover and air pressure by one request for all
five. Last, while a screen shows a days graph or Daily summary, the days fill: where the
temperature stops short of the days' end (tomorrow.io's free plan and OpenWeatherMap's 3-hourly
forecast do in the night's first hours), one Open-Meteo request brings the hours past it, which
only the days read (`days-fill.js`).
`src/pkjs/weather/application/fetch-sources.js` runs the steps through the source ports. The
plan also counts the calls a day it comes to while no provider fails (`callsPerDay`: each
update's requests, outside the Battery saver's window, and the UV-only fill and the days fill
once their answer stops serving), which the settings page shows under the Provider and at the
end of Setup › Data sources, and the tomorrow.io budget counts its share by.
_Avoid_: provider chain, fallback provider.

**Reading pick**:
A reading's provider of its own: its row in the Weather dialog's Other sources list
(Setup › Data sources › Weather; `weatherSource<Reading>`, '' for the Provider's), where that
provider sends the reading, has its key and covers the place (`source-plan.js`
feedsOf). The list holds the readings with a pick, each fill the watch draws (with its source
and no ×) and, until it has a pick, the precipitation amount a weather model goes without; Use
another source adds a pick. A new Provider takes back the values picked to it or left at the
old one.
The Provider always serves the forecast and stays the fetch's anchor; each other provider a pick names is asked
once for its whole forecast, and the readings picked to it are laid on by time (a part:
`partSteps`, `forecast-model.js` adoptReadings). A part that fails, or whose hours do not line
up, leaves its readings the Provider's. The anchor's `feeds` name the provider each
reading came from, which the day records follow.
_Avoid_: Per reading, mixed mode, custom sources, override.

**Drawn reading**:
A reading only some screens draw that the watch draws now
(`src/pkjs/weather/domain/drawn-readings.js`): UV, the dew point and the air pressure on a
forecast line the watch draws, in a status slot or as a placed alert, the cloud cover on a forecast
line alone, the humidity now in a Humidity slot, and the wind direction as the wind and gust slots'
arrow. The fetch asks
for UV, fills a reading the provider lacks and asks a reading pick for one, only while it is
drawn; the Other sources list shows the fills by the same rule.
_Avoid_: wanted reading, used metric.

**Source ports**:
What a fetch's source plan runs through (`src/pkjs/weather/adapter/source-ports.js`): the
requests to providers other than the Provider and to Open-Meteo's fills, the forecast
snapshots, the clock and the update interval. Where the weather comes from (the reading picks,
the stored keys) rides the fetch options instead
(`source-plan.js` sourcesOf). The fetch cycle builds a set for each fetch (`shell/fetch-cycle.js`
prepareFetch) and hands it to `fetchWithCoordinates`.
_Avoid_: sources (the radar, air quality and plugins have sources of their own).

**Forecast snapshot**:
What a provider answered, kept so a fetch soon after (a start-up, a settings save) asks nobody
again (`src/pkjs/weather/domain/forecast-snapshot.js`, stored by
`src/pkjs/weather/adapter/forecast-snapshots.js`). It holds what its kind keeps of a valid
answer (a provider's whole forecast, a UV fill, the fill of the other readings a provider
lacks, or the days fill), the place, the time and what the request asked for (the hours, the day
maxima, the optional series, the feels-like formula, the key's fingerprint, the days' end). It
keeps one per provider and kind. A fetch reuses it for the same request at a place close by while
its kind serves it: a forecast or the other readings' fill as it was kept, for the rest of its
refresh slot within the hour it was kept in; the UV fill for a few hours, re-anchored to the hour
the new forecast starts at; the days fill for as long, with its own first hour.
Force weather fetch drops them, and a fetch on its way then keeps nothing it asked for before.
_Avoid_: forecast cache (the Weather tab has a cache of its own), response cache.

## Radar

**Radar source**:
The user-selected origin of the short-term rain nowcast, chosen independently of the
weather provider: DWD (best radar in Germany, exact spot and nearby area), Met.no (best
radar in the Nordics, exact spot), Rainbow (global satellite and radar nowcast, exact spot,
worldwide) or Tomorrow.io (ML nowcast on the user's own key, exact spot, worldwide). Every
source answers the same interface, and "off" is itself a source whose tuples clear the radar.
Rainbow is two sources, and the Radar provider picker (Graphs tab › Rain radar) offers both.
"Rainbow (limited)" (id `rainbow`) is shared Rainbow: it goes through the project's proxy
on the project's key and its monthly allowance, so it refreshes at most every
30 minutes. That is one request per UTC-aligned half-hour slot, wherever the watch is:
after a move within the slot, the watch keeps the slot's answer until the next slot. "Rainbow
(own key)" (id `rainbowkey`) fetches the same nowcast directly on the user's
own key at every update. On that key Rainbow's free plan covers 10,000 calls a month
and pauses at the limit; it needs no credit card. Both ids are
stored `radarProvider` values; a settings migration turns a stored `rainbow` plus a
`rainbowOwnKey` switch into `rainbowkey`.
Picked without a key, the own-key source clears the radar. Where the own key
can't be set, Rainbow is the limited source.
_Avoid_: radar provider in prose (the wire key `radarProvider` keeps its name).

**Radar tuples**:
The wire triplet every radar source produces: the exact-spot trend, the nearby-area
trend and the slot-0 start epoch. Empty trends with a zero start mean "clear
the radar on the watch".

**Radar limit notice**:
The third radar answer, besides a window and the clear: the source is up but
refuses us because a request limit is reached (HTTP 429 from the shared
Rainbow proxy, Rainbow on the user's own key or Tomorrow.io). It is sent alone as
`RAIN_RADAR_LIMITED`, the phone's line ("Radar limit reached"), never with the
radar tuples. The watch keeps its window and, where that window shows no rain,
shows that line instead of the no-rain line. With no window yet (a fresh
install, or right after a clear) the radar view still shows, with only the
notice. The next radar tuples (a window or the clear) end it.
_Avoid_: calling it transient (a transient failure sends no radar keys at all).

**Out of coverage (radar)**:
A place outside a regional radar source's area: DWD's composite around Germany or
Met.no's Nordic nowcast (weather/domain/radar/radar-coverage.js; Rainbow and Tomorrow.io
are worldwide). No request goes out. The answer is the clear, with the
source's line in `RAIN_RADAR_LIMITED` ("DWD radar: Germany only"), so the
watch's radar says why it is empty, and the settings show an amber note under
the Radar provider row that names a source covering the place.
_Avoid_: sending flat zeros for it, which draws a made-up "no rain".

**Slot (radar)**:
One five-minute bucket of the two-hour nowcast window. Slot 0 is pinned to the
most recent wall-clock five-minute boundary. Because slots are aligned, the
dedupe can treat a time-shifted but otherwise identical radar as unchanged.

**Sky rows (radar)**:
The radar graph's two thin stripes under its time axis, cloud and sun, with lightning
bolts, one cell per quarter hour (`weather/domain/radar/radar-sky.js`; Open-Meteo,
whatever the radar source). The phone asks for them once per UTC half hour, the fetches
in between re-serve that half hour's answer (after a move within the half hour, the rows
show the old place until the next one), and each sky carries ten quarter hours, one
past the window's nine, so the one the watch holds covers the window until the next
request: the outbox sends one per request at most. Only the radar graph draws them.
