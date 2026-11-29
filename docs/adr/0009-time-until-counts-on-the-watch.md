# Time until counts on the watch

A Plugin value can show how long until a time or a day: a tide, the next event, a bin day. The
phone sends the moment once, inside the slot's text, and the watch writes the countdown itself
each minute. The Plugin value's slots get a slot kind of their own for it, which also lets them
draw any drawing as their icon.

## Context

- A countdown changes every minute. Baked on the phone, every change is a weather message: PKJS
  would wake each minute, the AppMessage channel (half-duplex) would carry a send a minute, and
  the watch would write the line to flash each time (`persist_set_status_line`).
- The phone may be out of reach or its PKJS stopped for hours. A countdown baked on the phone
  stands still then, and says something false: "25'" an hour after the tide.
- The watch already ticks each minute (`MINUTE_UNIT`), and every row it shows is refreshed on
  that tick while it holds something that moves (the On demand items, `status_row_ticks`).
- A slot's text is phone-baked UTF-8 of at most 8 bytes at an edge and 19 in the middle
  (`status_line.h`). The weather and Clay bundles have about 10 B of headroom
  (`test/repo/inbox-size.test.js`), so the countdown must fit the slot's own bytes.
- The Plugin value's slots were `SLOT_TEXT`, told from the city and the other text slots by their
  icon id (`STATUS_ICON_PLUGIN_TEXT`, `STATUS_ICON_PV_*`). The settings page's new icon picker
  offers 41 pictures, each with a drawing on the watch already. As a text slot's icon most of them
  would take that slot's bold kind, levels and short forms (`status_threshold.c`,
  `status_short_text.h`): the wind's drawing would make the slot the wind speed.

## Decision

- **The phone sends the moment, the watch writes the text.** A mark inside the slot's text
  carries the moment; the watch writes each mark as its countdown whenever it resolves the slot
  (`status_row.c` `resolve_slot_text`, `time_until.h` `time_until_expand`), and the words around
  it as they came.
- **Three marks**, each a control byte and base 95 digits from `' '` (0) to `'~'` (94), every byte
  below 0x80, so the line stays well-formed UTF-8 and the walker (`status_line.c`) needs no
  change:
  - `0x1D` + 4 digits: a minute since the epoch, UTC. "2d", "1h20'", "25'", "now" in its own
    minute, then "done". 4 digits reach November 2124.
  - `0x1C` + 4 + 2 digits: a start and the minutes it stays "now" (an event while it is on).
    2 digits hold 6 days 6 hours. While a longer event is on, the phone moves its start on by
    half that each time half has passed (`plugin-value-text.js` `momentMark`): the mark changes,
    so the slot is baked again with 3 days to spare.
  - `0x1B` + 4 digits: a day, as days since the epoch of the date on the phone's calendar.
    "today", "tomorrow", "3d", then "done", by the watch's own calendar (`time_until_day_of`,
    from `localtime()`'s year and day of the year). 3 digits would do until about 4317, but the
    slot keeps 8 B for a day mark's "tomorrow" anyway, and one width for every mark keeps the
    reader short.
  Minutes count on the minute grid (the moment's minute less now's), so the text turns on the
  minute tick and the settings page shows what the watch does.
- **One pure header, one table.** `time_until.h` is static inline integer code with no
  `<pebble.h>`, host-compiled by `scripts/test-c.sh` (`test/c/time_until_test.c`), like
  `status_row_direction.h`. Its texts go through one `snprintf` per writer; `snprintf`, `strcpy`,
  `strlen` and `memcpy` are the firmware's own (libpebble), so each costs the image a call.
  `value-format.js` `untilText` and `dayUntilText` write the same texts on the phone;
  `test/status-bars/domain/value-format.test.js` reads the C test's tables and holds them to it.
- **The phone keeps the room.** A mark counts in the slot as the larger of its bytes and the widest
  text it writes ("23h59'", 6 B; "tomorrow", 8 B), so the written text fits the slot's cap, and
  the phone never cuts inside a mark. The watch stops before a mark cut short or a text that does
  not fit whole, should one arrive.
- **The phone writes no control byte of its own text.** The marks are the only bytes below 0x20 in
  the slot: the phone removes any a plugin's text or the user's words hold.
- **A slot kind of its own: `SLOT_PLUGIN_TEXT = 11`.** The kind says the slot is the Plugin
  value's, so its icon is any drawing (its text-only id, `STATUS_ICON_PLUGIN_TEXT`, for the Text
  look), its bold kind is the Plugin value's whatever it draws (`LIVE_KIND`), it has no short
  form, and only it reads marks: a `SLOT_TEXT` never does. Kind 11 was the Alerts slot on the
  unreleased 1.24 branch, which no install holds.
- **The row ticks while it holds a mark.** `status_row_refresh` notes it (`counts_down`), and
  `status_row_ticks` (renamed from `status_row_ticks_on_demand`) answers true, so
  `status_bar_tick` (renamed from `status_bar_tick_on_demand`) refreshes the band bar each minute.
  The top strip refreshes every minute already. The refresh folds the written text into the row's
  signature, so the bar repaints only when the countdown moved.
- **Not on aplite.** Its lean row (`status_row_aplite.c`) knows no kind 11 and draws no countdown,
  and the phone never sends one there: aplite's Plugin value stays `SLOT_TEXT` with the Plugin
  value's own ids, baked on the phone. Kind 11 goes only to a watch known to be another
  (`slot-text.js` `countsMarks`): while PKJS has no word from the watch of which it is, the slot
  goes as `SLOT_TEXT` with its countdowns written at the bake. The header costs aplite nothing,
  since nothing it compiles includes it.

Considered and not chosen:

- **Bake the countdown on the phone each minute.** A send and a flash write a minute, and it stands
  still whenever PKJS does.
- **A new message key for the moments.** Inbox bytes on every platform, a persist slot, and the
  slot would need an index into it; the mark rides bytes the slot already pays for.
- **Seconds since the epoch in 5 digits.** A byte more per mark for a precision the minute tick
  never shows.
- **Keep `SLOT_TEXT` and reserve icon ids for the Plugin value's pictures.** 41 more ids, each a
  copy of a drawing another slot owns, and the marks would still need a way to tell a Plugin
  value's text from the city's.

## Consequences

- A Plugin value can count down to a time or a day with no message and no flash write after the
  first; the countdown keeps moving with the phone out of reach, and reads "done" once it passed.
  The phone reads the value's plugin once a minute after the time passes (an event's end where it
  has one), so the next one replaces "done" then (`plugin-value-reads.js` `passedReadAt`).
- Flash: `time_until.h` adds about 610 B to `status_row.c` on every platform but aplite, and each
  byte of the image is a byte less of the app's heap. Measured at this change: basalt keeps 444 B
  under its ceiling (`mise check-64k-size`), diorite and flint 1,116 B; aplite is unchanged. No
  allocation: the text is written into the slot's existing buffer (`StatusRowSlot.text`). Inbox:
  +0 B.
- A row with a mark is refreshed every minute, a day mark's too, though it turns only at
  midnight. A refresh is a few flash reads (the line, the thresholds, the levels word) and repaints
  only when the text moved.
- The watch's clock is the countdown's: a watch whose time is wrong counts wrong. The moment marks
  read `time()` as UTC, as the rain countdown does; the day mark counts by the watch's local date.
- A fixture build (`WW_FIXTURE_NOW_YEAR`) counts from the fixture's time, while the phone packs
  marks from its own clock.
- The JS side packs the marks in the next step (`plugin-value-text.js`, `status-lines.js`), with a
  lockstep test of the mark bytes against `time_until.h`.
