# Big alerts answer a flick

On the Pebble Time 2 an alert whose text takes a lot of room answers a wrist flick. With its After
a flick set to Icon, the flick that would switch screens shrinks it to its icon until the next
one; with Keep that flick switches screens as before. Two flicks in a row dismiss it until the
next one, three with Double flick on, while Double flick to dismiss is on (the amendments
below). The watch decides on its own clock and keeps what a flick left in one persist slot; the
wire carries 0 B more.

## Context

- The owner, 2026-12-05: "Hide leaves After a flick: Keep, Icon. Two flicks in a row dismiss a
  big alert until the next one; 3 with Double flick on." Before that: dismiss an alert with a
  double or triple flick, only for the alerts that take a lot of space, like the calendar and the
  rain alert's full text.
- A flick switches screens (`layout.h` `view_flick_accept`): a callback within 500 ms of the last
  accepted one is the same flick, and with Double flick a flick arms and the next one within 3 s
  switches. A face of one screen takes no tap events (`view_cycle_flickable`).
- A countdown alert's entry has a 12 B head (ADR 0010). Three of its bits were reserved: byte 0's
  bit 7, and byte 1's bits 6-7, a fourth slot code no bar has. The watch refused an entry that set
  them. The phone and the watch ship in one pbw, so no watch gets the bits before it reads them.
- The rain alert's look and Replaces the slot ride the thresholds blob (byte 34). A change to the
  Bold settings built beside this one takes the last free bits there, byte 34 bit 7 and byte 35
  bit 7. The Clay bundle is sized at aplite's 536 B inbox with a 10 B headroom floor
  (`test/repo/inbox-size.test.js`). Only a known emery's bundle carries `CLAY_OD_EXTRA_UINT8`,
  bars 4 to 6's On demand cells, one byte for each item, whose bit 6 nothing read.
- The phone side may be stopped or away when the user flicks, so only the watch can answer.
- Emery has 128 KB of app RAM. The 64 KB watches have 384 B (basalt) to 1,128 B (diorite, flint)
  under their image ceilings (`mise check-64k-size`), and none of them shows countdowns yet (ADR
  0010's amendment of 2026-11-29).

## Decision

- **Big alerts.** A countdown of a plugin that can name something, an event, a train's
  destination or a parcel's sender (`countdown-plugins.js` `flick`: Calendar, Countdowns, Flights,
  Swiss Trains, StroyCommute, La Liga Scores and Inpostor), while its card prints a value that
  does: one of the item's values besides the times it counts down to and ends at
  (`countdown-settings.js` `isBigAlert`). And the rain alert while its Look is Text. The timers
  ("24'") and Tide and UK Grid ("High 1h20'") name nothing, nor does a card that prints only its
  times ("25'", Inpostor's "Parcel 2d"), and a card of its icon alone is small already: none of
  them is a big alert, nor the rain alert's other looks, the metric alerts or the battery's.
- **After a flick: Keep or Icon**, Keep by default. A countdown keeps it as the 13th field of its
  packed setting ('' Keep, 'i' Icon). The rain alert keeps `rainAlertFlick`. The settings page
  shows the row only on emery (`platform.js` `env.alertFlick`), in the rain alert's dialog after
  Replaces the slot while its Look is Text, and in a big alert's countdown dialog, last in Show
  when. Its hint says what a flick does, with Double flick on or off, and on a watchface of one
  screen. Icon needs a card that draws an icon: on a card of text alone the row greys it out, its
  hint says to set Look to Icon + text, and the watch gets Keep (`countdown-settings.js`
  `flickOf`).
- **The router** (`layout.h` `flick_route` and `flick_act`, pure and host-tested) holds
  `view_flick_accept`'s gate on emery and passes it every flick it doesn't dismiss with, so it
  keeps its debounce and pairing. The flick, or Double flick's pair, that would switch screens
  shrinks the big alerts set to Icon that still show in full, and the screen stays; with none to
  shrink it switches screens. The next flick within 3 s of that action dismisses every big alert
  that showed at it, whatever shows by then; an echo of the action, inside the 500 ms debounce,
  leaves that run alone. It doesn't switch back: under Keep the screen the first flick brought
  stays. A flick after a dismissal starts afresh, and with no big alert on screen every flick is
  `view_flick_accept`'s. It routes in two steps (`flick_route`, then `flick_act` for a flick
  that acts), so an echo or Double flick's first reads neither the bars nor flash.
- **Who answers.** The bars on screen report the big alerts they show as of their last refresh
  (`status_row_flick_shown`: a bit for each countdown entry, two for the rain alert), gathered
  over the visible bars and the strip. The window holds the tap service while one shows, even on
  a face of one screen (`main_window.c` `tap_follow_cycle`; with Double flick to dismiss off, only
  while a flick can shrink one, the amendment below), and takes a snapshot of them at each action
  (`alert_flick_snap`), which the dismissing flick acts on (`windows/flick_alerts.c`). The
  countdown entries are read from flash only for an action with a big alert on screen and for a
  dismissal, and the flush that follows the bars reads them only while a countdown's record is
  held.
- **What a flick left** (`appendix/alert_flick.{h,c}`): a 56 B store, one copy in RAM, saved
  where it changed in persist slot 69 (`ALERT_FLICK`, appended) and read at launch, so a
  dismissed alert stays away through a relaunch.
  - A countdown alert is its entries' anchor, icon and name: the event's start for its window
    while it's on (byte 0 bit 7), else the window's `until`, so the event's two windows are one
    alert and the next event another; and a 1-byte checksum of the first 8 bytes of the name, the
    text between the two ELASTIC bytes (0 without one), in the record's spare byte, so two alerts
    of the same start and icon, Swiss Trains' and StroyCommute's trains leaving at the same
    minute, stay apart. The first 8 bytes only: the phone fits a long name to each window's card,
    shorter while it's on ("Quarterly pl…" against "Quarterly plannin…" before it, with Time
    left and Show seconds Always), so the whole name would split the event's two windows. Up to
    6 records. A flick records only the alerts an unended
    entry of the message still answers to, and where all are taken, the record of the earliest
    anchor among those the flick's snapshot doesn't name gives way, so a dismissal keeps every
    alert it dismisses. A record goes once no unended entry of the message answers to it. An Icon
    record reads as in full while the countdown's After a flick is Keep.
  - The rain alert is a spell of rain: its end and whether it had rained, followed at every rescan
    of the radar and every minute (`rain_countdown_follow`). A segment that starts before the
    recorded end is the same spell, unless it had rained and the segment starts later (the rain
    stopped and comes again); its end is followed. Any other spell clears the state, and with no
    rain the state stays to the recorded end, then goes.
- **Wire: 0 B more.** A countdown entry's byte 0 bit 7 is its window while it's on, and byte 1
  bits 6-7 its After a flick: 0 no big alert, 1 Keep, 2 Icon; the watch refuses 3. The rain
  alert's Icon is bit 6 of the Rain item's byte in `CLAY_OD_EXTRA_UINT8`, set only with the Text
  look (`status-wire.js` `OD_EXTRA_RAIN_FLICK_ICON_BIT`); every other watch is never sent the
  tuple, and draws no After a flick. Double flick to dismiss off is bit 6 of the Battery item's
  byte (the amendment below).
- **How the bars draw them.** A dismissed countdown is left out where the entries are placed, so
  its slot shows its own text or an entry that waited. A shrunk countdown shows its icon alone
  where it stood: before the slot's own content where it replaced the slot (or the slot was
  empty), after the slot's text where it sat beside it. It takes no other slot's room, and no
  other countdown takes its slot. A shrunk rain alert draws its Icon look and gives the slot on
  its side back, even with Replaces the slot on; a dismissed one is not shown until the next
  spell.
- **Emery only** (`WW_ALERT_FLICK` in `wscript`, which needs `WW_COUNTDOWNS`, `WW_VIEW_CYCLE` and
  `WW_ON_DEMAND`). The other images stay byte for byte as they were.

Considered and not chosen:

- **Hide as a third choice**: the owner's words leave After a flick with Keep and Icon, and two
  flicks in a row dismiss any big alert.
- **Under Keep, the dismissing flick switches back** to the screen the alert showed on: the owner
  kept it simple; the screen the first flick brought stays.
- **The rain alert's bit in the thresholds blob (byte 34 bit 7)**, the first plan: the Bold change
  takes it, and the blob has no other free bit.
- **A Clay tuple of its own**: at least 8 B, where one bit of a byte emery is sent already does. A
  50th blob byte would cost every watch's Clay bundle a byte for a setting only emery reads, and
  `CLAY_VIEW_RESET_MIN`'s spare bit would put an alert's setting in the screens' word.
- **Records by entry index**: the phone sends the entries again, in another order and with other
  windows; the anchor, icon and name stay the same while the event does.
- **A checksum of the whole name**: it would make an event two alerts wherever the phone cuts
  its name differently in its two windows, which a name longer than about 12 bytes is.
- **A record grown for the name** (the store past 56 B): a checksum fits the record's spare
  byte, and two alerts it can't tell apart also share their start, their icon and the first 8
  bytes of their name.
- **The 64 KB watches now**: they show no countdowns yet, and the feature costs emery 2.7 KB of
  image.

## Consequences

- A big alert can be put away for the rest of its event or spell without the phone. A
  countdown that shows in seconds counts no seconds while shrunk, so its watch wakes less.
- A delay is news: a train or flight whose time moves comes back in full, shrunk or dismissed
  before, because its new time is a new anchor.
- Two alerts of the same start and icon whose names agree on their first 8 bytes, or whose
  checksums meet (1 in 256), are one alert: a flick left on one holds for the other. And an
  event whose card leaves its name fewer than 8 bytes in one window (a wordy text card) is two
  alerts: dismissed before it starts, it shows again while it's on.
- Two flicks in a row no longer switch screens twice while a big alert shows at the first: the
  second dismisses it (with Double flick on, the third no longer arms a new pair). The rain
  alert's Look is Text and After a flick is Keep by default, so this holds on emery with no
  setting changed.
- Flash: one persist slot of 56 B, written only when it changed: at a shrink or a dismissal, and
  when a record goes or the rain spell moves on. Inbox: +0 B on every watch.
- Image: emery 67,241 B to 69,893 B (+2,652 B: text +2,524, bss +128). Aplite, basalt, diorite
  and flint unchanged.
- On emery the tap service is held while a big alert shows, also on a face of one screen, which
  took no tap events before.
- Every emery bar reads and signs the extra On demand cells, where the rain alert's After a flick
  rides, so a change to bars 4 to 6's cells redraws every bar.
- A second flick within 500 ms is the same flick (the debounce), so two quick flicks read as one.
- The fixture build's rain twin (`rain_countdown_fixture.c`) has no spell, so a fixture's canned
  rain alert takes no flick.
- Telemetry reports the rain alert's After a flick while a bar shows it in its Text look
  (`rainAlertFlick`), and the choices the countdowns that are big alerts take (`countdownFlicks`),
  on emery only, and Double flick to dismiss while it is off (`alertFlickDismiss`, the amendment
  below).

## Amendment, 2026-12-06: Flick to dismiss, a switch

The owner, 2026-12-06: "the flick to dismiss option in the alerts needs it's own option where I
can disable it as well." Flicks in a row dismissed a big alert with no way to turn that off, so a
flick the wearer didn't mean could take an alert away until its next one.

- **One switch, Flick to dismiss** (Double flick to dismiss since the next amendment), on by
  default, so nothing changes until it is turned off. It
  sits on the Alerts tab's About alerts card, before Reset alert settings, on the watches where
  After a flick shows (`env.alertFlick`, emery). One switch for every big alert, the rain alert's
  and the countdowns' alike, as the owner's words name one option: the tab's first card is the
  one place that is about every alert. Its hint says how many flicks in a row dismiss a big alert
  (2, 3 with Double flick to switch), or while it is off that none does and the dismissed ones
  show again, and which alerts are big ("A big alert is the rain alert with Look set to Text, or
  a countdown that names something, such as an event."); the next amendment shortens it. After a
  flick's hints leave the
  dismissal out while it is off. Reset alert settings puts it back on.
- **Off, nothing dismisses** (`windows/flick_alerts.c`, which then hands the router no big alert
  for the next flick: `layout.h` `flick_act`'s `big`). The flick, or Double flick's pair, that
  would switch screens still shrinks the big alerts set to Icon that show in full, and every other
  flick is `view_flick_accept`'s. Under Keep a big alert answers no flick. The bars report an Icon
  alert in full (`STATUS_ROW_FLICK_SHRINKS`, bit 29 of `status_row_flick_shown`, below the rain
  alert's two), so the window holds the tap service for big alerts only while a flick can still
  do something to one (`windows/flick_alerts.c` `flick_alerts_answer`, which `main_window.c`
  `tap_follow_cycle` asks), and a flick that can do nothing to one reads no entries from flash.
- **The alerts dismissed before show again while it is off.** The records stay, and the watch
  reads a dismissed one as in full while dismissing is off (`alert_flick_skip`,
  `alert_flick_rain`), as it reads an Icon record in full under Keep. A flick under Icon can
  shrink one that shows again; its record then holds the shrink. Turned on again before their
  next one, the ones still dismissed are away again. Why: the switch is for flicks the wearer
  didn't mean, so turning it off brings back what such a flick took; and a rule that reads the
  setting at each draw needs no write of the store when the setting changes.
- **Wire: 0 B more.** Bit 6 of the Battery item's byte, the first, in `CLAY_OD_EXTRA_UINT8`, set
  while it is off (`status-wire.js` `OD_EXTRA_NO_DISMISS_BIT`, `status_threshold.h`
  `THRESH_OD_EXTRA_NO_DISMISS_BIT`). One switch for every big alert sits in no alert's own byte,
  and nothing read that bit. Set for off, so a phone from before the switch, which never sets it,
  leaves dismissing on. A flick reads it from persist's copy of the cells
  (`persist_get_od_extra_cells`, RAM on emery), and every bar reads it behind its blob at a
  refresh and signs it, so turning it off redraws the bars and a dismissed alert shows at once.
  The tuple keeps its 11 B and goes to a known emery alone: every bundle in
  `test/repo/inbox-size.test.js` is unchanged.
- **Telemetry: a field of its own**, a boolean as Double flick to switch has (`doubleFlick`).
  `alertFlickDismiss` is false while it is off and the watch is sent a big alert, and absent
  otherwise: the switch changes nothing while the watch is sent no big alert, and while it is sent
  one, `rainAlertFlick` or `countdownFlicks` is there, each with its choices alone.
- **Emery only**, as the rest (`WW_ALERT_FLICK`). Outside it only two prototypes in
  `alert_flick.h` and an include of `flick_alerts.c`, which compiles to an empty object there,
  change: the other images keep their bytes.

Considered and not chosen:

- **A switch in each big alert's dialog**: the owner's words name one option, and one for each
  alert would ask the same question in every big alert's dialog.
- **Dismissed alerts stay away while it is off**, the switch only stopping new dismissals: an
  alert a stray flick took would stay away after the wearer turned dismissing off to stop just
  that.
- **Clearing the records when it goes off**: the watch would have to learn the change at a
  settings message and write the store then, and an alert dismissed on purpose would be back for
  good, not only while dismissing is off.
- **',off' after both After a flick fields** ('icon,off', 'keep,icon,off'), the amendment's first
  telemetry while the heaviest header had 19 B left of its 4,096: it packs the switch into two
  fields that every reader would have to split, and reports it twice. The Next event slot's field,
  gone the same day, left room for a field of its own.

Consequences:

- With it off, two flicks in a row switch screens twice again while a big alert set to Keep shows,
  as before this ADR, and a face of one screen takes no tap events while no flick can shrink one.
- A dismissed alert's record stays while dismissing is off, until its event or its spell has gone
  (the prune), so turning dismissing on again before then hides it again.
- Flash: a change of the setting writes the extra cells' slot, as a change of any of their bits
  does, and never the flick's store, which is written as before.
- Telemetry: with the field, and the Next event slot's field gone the same day, the heaviest
  header is 4,082 of 4,096 B, headroom 14.
- Image: emery grows by 172 B, from 71,769 to 71,941 B (text, data and bss, built at 78c56a35);
  aplite, basalt, diorite and flint stay byte for byte as they were.

## Amendment, 2026-12-06: the switch named for its flicks

The owner, 2026-12-06, asked for the switch to say in its name how many flicks it takes, Double
flick to dismiss or Triple, with a hint that only says what it dismisses, a countdown or the rain
alert, and for a change to the settings page alone ("i just want ui changes").

- **Its label counts the flicks**: Double flick to dismiss, and Triple flick to dismiss while
  Double flick to switch is on, when the watch takes the pair's second flick as the action and the
  third as the dismissal (`alerts-page.js` alertFlickDismissLabel, a label resolver over
  `doubleFlick`). The label follows Double flick to switch as the watch does, whether or not the
  page shows that row.
- **One short hint, the same on and off**: "Dismisses a countdown or the rain alert until its
  next one." The label counts the flicks, and the hint no longer explains which alerts are big,
  or that the dismissed ones show again while it is off (they still do, as above). It says "a
  countdown", not "any countdown": one that prints only its times is no big alert and answers no
  flick.
- **Settings page only.** The setting's key (`alertFlickDismiss`), its default, its wire bit,
  telemetry and the watch stay as they were: the images keep their bytes.
