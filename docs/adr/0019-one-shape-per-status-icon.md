# One shape per status icon, drawn at every size

Every status icon has one shape, kept in the icon creator (WarnWeatherTools), and one command draws
it at every size of `resources/pixel-icons.json`: 273 drawings of 55 icons. The drawings follow the
owner's own ten in their lines, corners and gaps, and the 14 weather icons look equally big side by
side. This changes how an icon is edited and who sets its seat ([ADR 0006](0006-status-icons-carry-their-size-and-seat.md)).
The watch, the file's format and the build stay as they are.

## Context

- The owner, 23 Dec 2026: "I need icons that look good in all required sizes. Use my first hand
  drawn icons like sun and moon, and maybe some cloud and other you can see manually adjusted form
  me to geenreate these automatically", with lines about 1.5 px at 17 rows and "the smaller ones
  need to be more Pixel alimged so you can actually see them". And: "I need evenly sized icons, that
  for into the daily summary and are easily recognizable".
- The drawings came from many hands: the owner's ten, sizes from 3.1.1, others from Lucide and
  Tabler, scaled by rules of the creator. Side by side in Daily summary, faded pixels included, they
  were 14 to 17 rows tall and 15 to 24 px wide, and sat up to 2 px higher or lower than each other.
- Measured as below, 163 of the 273 missed a point of the look: parts that faded pixels joined,
  lines too thin or too thick at 17 rows, too little full ink at the smaller sizes.

## Decision

- **One shape per icon.** The creator's icon set holds each icon's lines, arcs and fills once
  (WarnWeatherTools, icon-creator's ADR 0036). `node scripts/icon-set/draw-icon-set.ts --app
  <this checkout>` there fits every shape to the pixels of each size and writes all 273 drawings,
  or those of the icons it's given. The Pebble Classic and Steel masks stay as they were.
- **To change an icon, change its shape** and run the command. A size edited by hand, or exported
  from the creator's editor, holds until the command draws that icon again.
- **The look.** At 11 to 15 rows 1 px lines on whole pixels in full ink, a third only where it
  softens a corner. At 17 rows lines about 1.5 px wide: a full pixel all along, the rest on one
  side. A clear pixel between parts. `node scripts/icon-set/check-icon-set.ts --app <this checkout>`
  measures every drawing against that and exits 1 when one fails.
- **The weather icons are even.** Daily summary's 14 are as tall as their box or a row less, and 15
  to 18 px wide at 17 rows, so each keeps its 17 px drawing at 5 days beside any two digits (ADR
  0015).
- **The seat is a rule.** A drawing is centred on the digits beside it. Where half a row is left
  over, its foot goes nearer their baseline: up when it's taller than the digits, down when it's
  shorter. Beside Gothic 24's 14 rows of digits a drawing of 15 or 17 rows so stands a row higher
  than the box's middle, its box two rows taller (ADR 0006). That is where the owner had set nearly
  all of theirs on the Pebble Time 2: all ten at 15 rows, nine of ten at 13 and at 17.
- **Their faded pixels are their own.** Every drawing of the set carries `"smoothed": true`, so the
  creator's Fade adds none at an export.

## Consequences

- 256 of the 273 drawings have other pixels than before; the 17 that stay are the moon's phases and
  the plug at some sizes. No icon is wider than it was at any size, so no bar needs more room, and a
  few texts that a bar had shortened now fit in full.
- Some icons say what they mean another way: UV is a sun over the letters UV, pollen a flower with
  a heart and no stem, sleep two Z's, snow one flake under its cloud, hail three round stones, and
  what is off or muted has a cross beside it, no slash through it. Before, blind readers took the UV
  sun for the weather, the pollen for a leaf and the sleep icon for snoozed notifications.
- The settings page's labels keep outlines of their own (`condition-icons.js`,
  `status-slot-icons.js`). They still show UV without its letters, pollen on a stem, sleep as a
  pillow with a Z, snow as dots, and what is off struck through.
- The settings page's pictures of the watch draw the drawings without their faded pixels, as before
  ([ADR 0007](0007-status-icons-draw-faded-pixels.md)), so there a 17-row icon's lines are 1 px wide,
  without the half pixel the watch draws beside them.
