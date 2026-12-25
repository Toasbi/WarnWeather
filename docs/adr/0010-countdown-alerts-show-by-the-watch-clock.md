# Countdown alerts show by the watch's clock

> **Partly superseded** by [ADR 0020](0020-only-the-parts-that-changed-draw.md) (2026-12-25): a second
> of a countdown draws only the bar that counts, no longer the whole watchface.

A countdown alert counts down to a time a plugin on the phone serves: a timer's end, an event's
start, a train's departure. The phone sends each countdown as a window and a text with ADR 0011's
marks, in a message of its own, and the watch shows it, counts it down and takes it away by its own
clock. Countdown alerts are for emery for now, and for diorite and flint once they fit (the
amendment below). Show seconds is an app timer that runs only while a shown countdown counts in
seconds.

## Context

- The settings design: each countdown has a Show when (While it's active for Timer, from 30 min
  before the next event for Calendar), the slots ticked in order under Show in, Replace slot text
  (on for the countdowns), Show seconds (Never, Last minute by default, Always) and Check when
  (Automatic, On a schedule, All the time).
- A countdown appears and leaves at its own times: 30 minutes before an event, at a timer's end.
  The phone side (PKJS) runs only while the watchface is on screen and the phone is in reach, and
  stops when another app opens: opening the Timer app closes the watchface. A countdown that
  waits for the phone to show it shows late or not at all.
- Plugins serve times as epoch seconds (`timestamp`). A pause or a stop reaches a reader at the
  plugin's next run: Timer every 30 s, Pomodoro 60 s, Swiss Trains 180 s, Flights 300 s,
  Countdowns 900 s. The Pebble app's own Calendar pushes its changes.
- The heaviest weather bundle is 605 B of the 640 B inbox on basalt, diorite and flint (35 B
  left) and 1,097 B of 1,280 B on emery; the Clay bundle is 521 B of aplite's 536 B
  (`test/repo/inbox-size.test.js`). One countdown's text is up to 32 B.
- Room under each 64 KB watch's image ceiling (`mise check-64k-size`), measured at 3762e69a:
  basalt 444 B (54,357 of 54,801), diorite 1,116 B (52,141 of 53,257), flint 1,116 B (52,249 of
  53,365). The lowest free heap measured in November: basalt 5,264 B, diorite 7,340 B, flint
  7,300 B, against the 4.5 KB gate. Emery has 128 KB of app RAM for its 63,249 B image. Aplite is
  frozen (ADR 0001).
- The watch ticks each minute (`MINUTE_UNIT`), which AGENTS.md keeps for battery life. The
  firmware draws the whole window whenever any layer is marked dirty (PebbleOS `layer_mark_dirty`
  calls `window_schedule_render`, and `window_render` walks the whole layer tree), so a redraw
  each second costs a minute tick's redraw each second.
- The Plugin value's slot kind 11 already writes a text with ADR 0011's marks (`time_until.h`),
  and a row that holds a mark refreshes each minute (`status_row_ticks`).

## Decision

- **The phone sends windows, the watch shows them.** Each countdown is one or more entries: where
  it shows, a window (`from`, `until`) and a text. The watch shows an entry from `from` to `until`
  by its own clock (`time()`, UTC), counts its marks down (ADR 0011) and takes it away at `until`,
  with the phone in reach or not. A countdown with two phases is two entries: Calendar's before
  the start (from 30 min before it, counting to the start) and while it's on (counting to the
  end). One countdown's entries never overlap: the phone starts the next where the one before
  ends.
- **A message of its own.** `COUNTDOWN_ENTRIES_UINT8` goes alone, as the outbox's third message
  kind beside weather and Clay, through the same channel scheduler. It never rides a weather or
  Clay bundle, so it costs their headroom nothing, and a timer's stop goes out at once with no
  weather send. The watch keeps it in persist slot 68 (`COUNTDOWN_ENTRIES`, appended), written
  only when it changed, so the countdowns survive the watchface closing and show with the phone
  away.
- **The entries**, back to back, at most 256 B in all (one persist slot); an absent or empty tuple
  holds none. Each entry:
  - byte 0: the bar (bits 0-2, its `StatusLineId`), Replace slot text (bit 3), Show seconds
    (bits 4-5: 0 Never, 1 Last minute, 2 Always), Bold (bit 6), and an event's window while it's
    on (bit 7, the 2026-12-05 amendment).
  - byte 1: the slots in the order ticked, 2 bits each from bit 0 (1 left, 2 middle, 3 right; 0
    ends the list), and in bits 6-7 its After a flick (the 2026-12-05 amendment).
  - byte 2: the icon (`StatusIconId`; the text-only id for the Text look).
  - bytes 3-6 `from` and 7-10 `until`: seconds since the epoch, UTC, little-endian. `until` is
    also the second Show seconds counts to.
  - byte 11: the text's length, at most 32, then the text: UTF-8 with ADR 0011's marks, each
    counted at its widest text, seconds included; its elastic part (a value's Name) between two
    0x1F bytes.

  The phone sends the entries in the Alerts tab's order and leaves out the last ones that don't
  fit, and every entry the watch would refuse: it drops the whole tuple for one malformed entry.
  The phone packs them in `alerts/domain/countdown-wire.js`, and
  `scripts/check-countdown-wire-lockstep.js` has the watch's parser read what it packs.
- **Where it shows.** An entry that shows takes the first slot ticked for it that no earlier entry
  holds; with none free it waits. With Replace slot text on, it stands in for that slot, with its
  icon and text. With it off, it sits after the slot's text, at the end of the slot's suffix lane
  like the wind arrow (the amendment below). Where its text needs more room than its slot has, it
  takes the room of its next ticked slots in order, which show nothing while it does. The elastic
  part gives way first, shortened with "…" and then left out; the rest of the text gives way
  last: "Dentist appo… 25'", then "25'". An On demand item sits beside a countdown as beside any
  slot, and the rain alert's Replace slot text never takes a countdown's slot, since it covers a
  slot's own text.
- **Show seconds is an app timer, never `SECOND_UNIT`.** While a shown entry is in its seconds
  phase (the last 60 s before `until` for Last minute, the whole window for Always), a one-shot
  `AppTimer` (`windows/countdown_clock.c`) refreshes each second the bars that hold one and marks
  them dirty. The same timer wakes the watch at the second an entry starts, ends or starts its
  phase between two minute ticks, so a countdown shows and goes on its second. The minute tick, a
  message that changes the bars and a flick arm it (`countdown.h` `countdown_wake_in`); it stops
  when no shown entry is in its phase, while the watchface is out of focus (a notification over
  it: the window's one focus subscription, which the night light shares) and at unload. In the
  phase the text's marks of `until`'s minute write the seconds left: "42s" in the last minute, and
  with Always "24'30s" and "1h40'12s" before it.
- **On emery for now** (the amendment below). The phone sends entries only to a watch known to be
  one that shows them (`env.countdowns`, from `env.platform`), as kind 11 goes only to a known
  watch other than aplite.
  The watches that don't, compile none of it (`WW_COUNTDOWNS` in `wscript`), and the settings page
  says which watches show countdowns. A 64 KB watch's ceiling moves only after a new low-point
  measurement (`scripts/check-64k-size.sh`); November's 7,340 B and 7,300 B leave about 2.7 KB
  above the gate on diorite and flint.
- **The phone checks; the watch never asks.** Each countdown's plugin is a reader on the one read
  schedule (`plugin-read-schedule.js`), read once at a time (`plugin-reader.js` readOnce) and never
  subscribed, except the Pebble app's own Calendar, which pushes its changes (`watch()`). Its Check
  when sets its rhythm. Timer, Pomodoro and Calendar have no Check when (their dialogs have no
  Updates): the timers always check as Automatic does, and the Calendar pushes.
  - Automatic: the next check at a quarter of the time left, at most 6 h apart, twice a day with
    nothing coming, every 15 min while it shows (Flights every 5 min at most). Timer every 30 s and
    Pomodoro every 60 s while one is active; with none, one check at each start of the phone side
    (the watchface back on screen) and one every 15 min.
  - On a schedule: the user's days and hours, at the user's interval.
  - All the time: the user's interval.

  No check in the Battery saver hours unless the countdown shows then, or it is a timer's first
  check after a start of the phone side (leaving the Timer app starts it again), and none while
  it is disabled or has no slot ticked. A check the saver holds back waits for the end of the
  saver's hours, except On a schedule: there it waits for the first moment of the user's hours
  outside the saver's, or the first in them at which the countdown shows, whichever comes first
  (`countdown-reads.js` nextCheckAt), never for the saver's end outside the user's hours, and with
  neither in the coming week it checks as Automatic does with nothing coming. A check On a
  schedule that a gap left due (the phone side was off) is planned again from the time the phone
  side looks, so it waits for the user's hours too. A read that changes the entries sends them
  once the channel is free, 2 s after it at the soonest, through the outbox's dedupe and the
  channel's one message in flight (`channel-scheduler.js` onCountdownsChanged).

Considered and not chosen:

- **Bake the countdown into the bar's line on the phone**, at the window's start and each
  minute: a send and a flash write a minute, a phone side that must run at the window's start,
  and a bar that stands still with the phone away (ADR 0011).
- **The entries in the weather message's status category.** 35 B left on the 640 B watches, and
  every countdown change a weather send.
- **The Clay message.** It carries settings, and is sized at aplite's floor with 15 B left.
- **The watch asks the phone at the window's start.** The phone may be away and its PKJS stopped,
  and the entry already holds what the watch needs.
- **`SECOND_UNIT` ticks.** The tick handler would wake each second all day; the app timer runs
  only in a seconds phase.
- **The countdowns as On demand items only**, at a bar's edges: the design puts Calendar and the
  travel countdowns in the middle, and a name needs a slot's room.
- **A seconds mark in the text** (`0x1A` and 5 digits): `until` already is the second Show seconds
  counts to.
- **Countdowns on basalt.** 444 B under its ceiling, less than the feature's estimated 1 KB.
- **Beside as the first item of an edge's On demand run** (the decision as first written): the
  middle slot has no run, and the countdown would then fit by On demand's ladder and its short
  forms, apart from the slot it sits beside.

## Consequences

- A countdown shows, counts and goes with the phone out of reach. A pause or a stop reaches the
  watch with the next check that sees it, about 30 s for Timer while one runs; until then the
  watch counts on, and it ends the countdown at `until` by itself.
- The checks run only while the phone side does. With the watchface off screen nothing new
  arrives, and the watchface's start checks at once: leaving the Timer app brings it back.
- Flash: one persist slot, written when the entries change. Inbox: at most 7 + 256 B, alone, under
  every inbox that gets it (640 B, 1,280 B); the weather and Clay bundles don't change.
- Image: emery takes the feature in its 128 KB; basalt, diorite, flint and aplite don't change
  until diorite and flint get it (the amendment below).
- Show seconds: each second is a full redraw of the watchface, like the minute tick's. Last minute
  costs 60 a countdown, Always one a second while it shows, and Show seconds' hint says so.
- Each check runs the plugin's script on the phone, and the permission prompts that app's user
  hasn't answered come back with it (`plugin-reader.js`), one more reason the checks keep to the
  rhythm above.
- The Pebble app asks for the Calendar permission when its own Calendar is read. The settings page
  has it read while it is open, as the user enables the Calendar countdown
  (`countdown-page-read.js`), so the Pebble app asks there, not with a notification on the phone
  and the watch after Save. No other kind's plugin is read so.
- The Calendar countdown waits for that OK. Before it subscribes, its lane asks the Pebble app what
  reading would get (`plugin-reader.js` permissionOf, `Pebble.permissions.query`), which asks the
  user nothing and doesn't count as a use. It subscribes on `granted`, and where the Pebble app has
  no query or the query fails, as before. On `prompt` (the Pebble app would ask) or `denied` (the
  user refused it) it waits: no subscription and no value. It asks again at each start of the
  phone side, at each save and after each read of the settings page, never at the minute tick,
  and an answer that comes after the lane stopped, changed what it reads or asked again is
  ignored. The settings page's list of the plugins says which countdowns wait and why
  (`countdownWaits`). Where one waits on `prompt`, the page has it read as it opens, on any tab,
  so the Calendar countdown, which is enabled from the start, gets its OK the first time the
  settings open. Where it waits on `denied`, the dialog says where to allow it, with no read.
- The other alerts keep their sides until the next step gives every alert a Show in grid and
  Replace slot text; this ADR's placement is their model.

## Amendment, 2026-11-29: emery only for now, and a countdown beside a text is its tail

Building the bars showed that the feature costs more than the 64 KB watches have, and that a
countdown beside a slot's text fits better as the slot's own tail than as an On demand item.

- **Emery only for now.** Countdowns cost diorite and flint about 3.1 KB of image: 0.4 KB for the
  wire and the parser (ffbc8c62) and 2.7 KB for the bars, by their symbols' sizes against that
  commit's build. Every image byte is a heap byte (`scripts/check-64k-size.sh`), so that is more
  than the 1.1 KB under their ceilings and more than the 2.7 KB November's lowest free heap left
  above the 4.5 KB gate, before Show seconds' timer adds its own. The owner's rule for this step:
  build everything, leave out the older watches where it doesn't fit, and slim it down after. So
  only emery compiles the feature (`WW_COUNTDOWNS`), the phone sends entries only to a known emery,
  and diorite and flint get countdowns once the code is slimmer or a new low-point measurement
  moves their ceilings.
- **A countdown beside a text is the slot's tail.** With Replace slot text off, the countdown's
  icon and text sit after the slot's own text, at the end of its suffix lane, after the wind arrow
  where the slot has one, in each of the three slots alike. The row keeps a suffix lane while a
  text shrinks (`status_row_layout.h`), so where the row is short the slot's own text gives way
  after the countdown's name and before its count. An On demand short form that drops the wind
  arrow keeps the countdown.
- **How a countdown fits** (`countdown.h` `countdown_fit`, host-tested in
  `test/c/countdown_test.c`). Every countdown starts at its shortest text. Then the first entry
  takes its whole text, then the room of its next ticked slots that no countdown holds, while
  its slot doesn't get its whole width or another slot gets less than beside the countdown at its
  shortest, and last shortens its name; then the next entry does the same beside it. On demand
  then lays the row out as for any slot: a countdown that stands in for a slot is a member that
  On demand may shorten down to its text without the name, and its name shortens again to the
  width it gets.

## Amendment, 2026-12-05: big alerts answer a flick

On emery a countdown whose text names something answers a wrist flick: with After a flick set to
Icon a flick shrinks it to its icon, and two flicks in a row dismiss it until the next one
([ADR 0012](./0012-big-alerts-answer-a-flick.md)). Each entry carries it in bits it already had,
so the message keeps its size:

- byte 0 bit 7: the entry is an event's window while it's on, whose `from` is the event's start.
  The watch tells an event's two windows from the next event's by that start, or else by the
  window's `until` (`countdown.h` `countdown_anchor`).
- byte 1 bits 6-7, a fourth slot code no bar has, which the watch refused: After a flick, 0 for a
  countdown that is no big alert, 1 Keep, 2 Icon. The watch refuses 3.

## Amendment, 2026-12-05: a countdown after a text gives its name up before a slot hides

On a bar with an On demand item, a countdown after a slot's text kept its name in every member of
its slot's family, at the width `countdown_fit` gave it against the plain row, which knows no
items. Where an item needed that room, the ladder hid a slot, the countdown's own or another one,
where the countdown without its name would have left room for it: Timer in place of the left
slot's text and Calendar after the middle slot's lost the middle beside an item on the right, and
Timer beside one on the left.

- **The name gives way before a slot hides** (`layers/status_on_demand_slots.h`
  `status_od_nameless`). Where the layout hides a slot the plain row shows while a countdown after
  a slot's text still shows its name, the countdowns give their names up and the bar is laid out
  again. Each such slot gets its narrowest member again with the countdown's time alone, after its
  other members: on emery a slot brings one member more than any family has (`on_demand.h`
  `OD_MEMBERS`), so even the wind pair's "12/30" without the arrow keeps the name. Where the family
  ends in the city's elastic name, which stays last, that member drops the name, and the ladder
  takes it only ellipsized, below every rung (`on_demand.c` `pick_short`): whole it measures under
  the full form and would show before a rung that keeps the name. The full form keeps it. A
  countdown gives up its name only, never its time: it counts as showing a name only where its
  width without one was measured (`layers/status_row_slot.h` `status_row_cd_measure`).
- **Only for a slot it brings back** (`status_od_gains`): the bar keeps the layout again where it
  shows a slot more and everything the first layout showed (every slot and item, each look as
  long), and else the first layout, names and all (`status_od_name_back`). With an item on each
  side, giving the name up can make the ladder show another slot in place of one it showed.
- **A bar that hides no slot is laid out once**, as before: the name doesn't give way where the
  ladder only shortens a slot or moves the middle. Nor where the only countdown with a name sits in
  the left or the right slot while its side has no item: the ladder keeps that slot whole
  (`on_demand.c` `conf_of`), so its name makes room for nothing.
- `test/c/status_on_demand_countdown_test.c` lays its bars out through the watch's own code
  (`status_od_lay_out`, `status_row_cd_measure`): the bar above with one item and two, the
  families around it, and a sweep of nine bars under items of every width, held to what the user
  sees. No countdown loses its time, nothing the bar showed is lost, a bar laid out otherwise shows
  a slot more, and no slot shows a shorter form, or its countdown without its name, while a form
  with the name fits.
- Image: emery 69,893 B to 70,549 B (+656 B, text). `status_on_demand_layout`'s frame grows from
  264 B to 304 B: the second layout sits beside the first in the paint scratch. Aplite, basalt,
  diorite and flint stay byte for byte as they were.
