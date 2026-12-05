#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "status_row_layout.h"
#include "status_line.h"

// On demand: the items a status bar shows at its left and right edges only while
// they matter — Battery, Bluetooth, Quiet time and Sleep (System info), then the
// weather alerts (rain, gusts, UV, AQI, pollen, wind), then the Moon phase. This is the
// pure half: the
// two-side layout and its make-room ladder, which decides how a bar's three slots
// give way to the items. Deliberately no <pebble.h>, so the module host-compiles
// (scripts/test-c.sh) with the row layout it places slots through. The SDK half —
// which items are active, their glyphs, measures and paint — is
// layers/status_on_demand.c.
//
// NOT LINKED ON APLITE: On demand is aplite-absent (WW_ON_DEMAND in wscript), so the
// .c body sits behind that macro and compiles to an empty object there. These
// declarations emit nothing.

// The items, in priority order, which is also the wire order of the thresholds
// blob's item cells (status_threshold.h, THRESH_ON_DEMAND_OFFSET) and the order the
// phone's item list keeps. Inside a side the items run in this order from the side's
// own slot inward, and the last one drops first.
typedef enum {
    OD_BATTERY = 0,
    OD_BLUETOOTH = 1,
    OD_QUIET_TIME = 2,
    OD_SLEEP = 3,
    OD_RAIN = 4,
    OD_GUST = 5,
    OD_UV = 6,
    OD_AQI = 7,
    OD_POLLEN = 8,
    OD_WIND = 9,
    OD_MOON = 10,
    OD_ITEM_COUNT = 11,
} OdItem;

// The form a slot takes. Numerically ordered by how much it gives up, so the
// harsher of two requests is the larger value.
typedef enum { OD_FULL = 0, OD_SHORT = 1, OD_HIDDEN = 2 } OdForm;

// The side of a bar an item sits on; also the value of its 2-bit wire cell.
typedef enum { OD_SIDE_NONE = 0, OD_SIDE_LEFT = 1, OD_SIDE_RIGHT = 2 } OdSide;

// Text lanes: 0 the chosen looks, 1 the rain Text shortened to its minutes, 2 the
// values off (a tomorrow alert keeps its mark).
#define OD_LANES 3
#define OD_SIDE_MAX OD_ITEM_COUNT
// The last row of the make-room ladder (STAGE[] in on_demand.c), which a side
// climbs once per look.
#define OD_LAST_STAGE 8
// A slot's members: [0] its full form, then its short family, widest first. The widest
// family has OD_VARIANTS - 1 members; test/c/status_short_text_test.c fails when one
// would have more.
#define OD_VARIANTS 4
// The members a slot can bring (OdSlotIn.m). emery: one more than any family has, for the
// member without the name of the countdown after the slot's text, after the narrowest
// (layers/status_on_demand_slots.h status_od_nameless).
#if defined(WW_COUNTDOWNS)
#define OD_MEMBERS (OD_VARIANTS + 1)
#else
#define OD_MEMBERS OD_VARIANTS
#endif
// The air between two items of a run, or less beside a boxed alert (whose padding
// already sits inside its footprint). Tighter than the row's group gap, which a run
// keeps from the slots beside it: a side's items read as one cluster of icons.
#define OD_ITEM_GAP 4
#define OD_PADDED_GAP 2
// A status glyph inks one column past its bounds: icon_load (status_row_icons.c)
// snaps its vertices to pixel centres 0.5 .. w + 0.5 px, and the 1-px stroke covers
// both end columns — w + 1 columns of ink for bounds w.
#define OD_GLYPH_INK_OVERHANG 1
// A text lane's measured width (graphics_text_layout_get_content_size) ends in the
// font's one blank column of letter spacing after its last glyph.
#define OD_TEXT_TRAIL_SPACING 1

// The pure decisions of the SDK half (layers/status_on_demand.c), header-inline so
// its calls cost what they did there, and here so the host tests pin them.

// Whether `item` is a metric alert (gusts, UV, AQI, pollen, wind): an entry the phone
// baked (alert_set.h), at a level.
static inline bool od_item_is_metric(int item) {
    return item >= OD_GUST && item <= OD_WIND;
}

// A metric alert is boxed at its level, so its padding is part of its footprint;
// rain, the system items and the Moon phase are never boxed.
static inline bool od_item_boxed(int item) {
    return od_item_is_metric(item);
}

// Whether `item` prints its text before its glyph: the Moon phase's tomorrow mark sits on
// the moon's left ("»" then the moon). Every other item prints after its glyph.
static inline bool od_item_text_first(int item) {
    return item == OD_MOON;
}

// Whether a bar holding `item` is refreshed on the minute tick (status_row_ticks):
// every item but the Moon phase, whose moon changes only with the levels word, which
// refreshes every bar as it arrives (app_message.c).
static inline bool od_item_ticks(int item) {
    return item != OD_MOON;
}

// The Moon phase item: bits 10-15 of the status levels word (STATUS_LEVELS_UINT8,
// status_threshold.h), which the phone bakes for the day. 0 while there is no moon to show
// (the item sits on no bar, or the day is none its Show names); else 1 + the moon's picture
// + 8 x its day. The picture is the phase as the place sees it, 0 new moon .. 7 waning
// crescent (status_line.h STATUS_ICON_MOON_NEW + picture); the day is alert_set.h's day
// code: STATUS_ALERT_DAY_TODAY for today's moon, else tomorrow's, as its mark's
// STATUS_ALERT_MARK_* code.
#define OD_MOON_SHIFT 10
#define OD_MOON_MASK 0x3F
#define OD_MOON_DAYS 6   // STATUS_ALERT_DAY_TODAY .. STATUS_ALERT_MARK_NONE

typedef struct {
    uint8_t picture;   // 0..7
    uint8_t day;       // 0..OD_MOON_DAYS - 1
} OdMoon;

// The moon the levels word `levels_word` shows into `out`; false (and `out` untouched) for
// none, and for a value past the last day code.
static inline bool od_moon_of(int levels_word, OdMoon *out) {
    const int v = (levels_word >> OD_MOON_SHIFT) & OD_MOON_MASK;
    if (v == 0 || v > 8 * OD_MOON_DAYS) { return false; }
    out->picture = (uint8_t)((v - 1) & 7);
    out->day = (uint8_t)((v - 1) >> 3);
    return true;
}

// The Rain item's look — bits 0-1 of the thresholds blob's alerts byte
// (status_threshold.h, status_threshold_rain_display). Here rather than there because
// the lane rule below reads it, and status_threshold.h includes this header.
typedef enum {
    THRESH_RAIN_DISPLAY_TEXT = 0,      // the full countdown, "Rain in 12'" (legacy)
    THRESH_RAIN_DISPLAY_ICON = 1,      // the drop alone
    THRESH_RAIN_DISPLAY_MINUTES = 2,   // the drop + "12'"
} ThreshRainDisplay;

// The looks of text lane `lane` (0..OD_LANES - 1), from the chosen rain look `chosen`
// (a ThreshRainDisplay): lane 0 as chosen; lane 1 the rain Text as its minutes (Icon
// and Icon + minutes keep theirs); lane 2 the rain icon alone. `values` (the metric
// alerts' values and the Battery's "8%") is off on lane 2 only — a tomorrow alert
// keeps its mark there (alert_set_lane). A chosen look that is neither Icon nor Icon +
// minutes reads as Text, as status_threshold_rain_display reads the reserved value 3.
static inline void od_lane_look(int chosen, int lane, int *rain_display, bool *values) {
    *values = lane < 2;
    *rain_display = lane <= 0 ? chosen
        : lane == 1 && chosen != THRESH_RAIN_DISPLAY_ICON ? THRESH_RAIN_DISPLAY_MINUTES
        : THRESH_RAIN_DISPLAY_ICON;
}

// Whether a slot of `kind` (a StatusSlotKind) shows the watch battery — the Watch
// battery glyph or the Battery % — and so counts in od_layout's `battery_slots`.
static inline bool od_slot_shows_battery(int kind) {
    return kind == SLOT_LIVE_BATTERY || kind == SLOT_LIVE_BATTERY_PCT;
}

// An item's footprint on one lane: its icon, then its text after
// STATUS_ROW_ICON_TEXT_GAP (no gap without an icon), a slot's group without the
// suffix (status_group_w); 0 with nothing to draw. A boxed
// item (od_item_boxed) adds `pad` on both sides and is measured by its ink — a last
// icon's one-column overhang in, a last text's trailing letter spacing out — so its
// air to the box stroke is equal on both sides.
static inline int16_t od_item_footprint(int16_t icon_w, int16_t text_w, bool boxed,
                                        int16_t pad) {
    int16_t fw = status_group_w(icon_w, text_w, 0);
    if (fw > 0 && boxed) {
        fw = (int16_t)(fw + 2 * pad + (text_w > 0 ? -OD_TEXT_TRAIL_SPACING : OD_GLYPH_INK_OVERHANG));
    }
    return fw;
}

// One of the bar's three slots, as measured: m[0] its full form, then its short
// family widest first (status_short_text.h). n == 0 is an empty slot, n == 1 a slot
// with no short form; n is never more than OD_MEMBERS (the members m[] holds), which
// od_layout() takes as given. A member counts as short only while it is narrower than
// the slot's width in the plain layout.
typedef struct {
    StatusSlotMeasure m[OD_MEMBERS];
    uint8_t n;
    // When > 0 the last member is elastic (the city): its text may ellipsize down to
    // this many px, its floor ("Fra…"), and the ladder measures it there.
    int16_t floor_w;
} OdSlotIn;

// One side's items, nearest the side's own slot first (ascending OdItem, so rank[]
// rises). Whether an item is boxed, and so the air beside it, is read off its rank
// (od_item_boxed). An item sits on one side only, so n is never more than OD_SIDE_MAX,
// which od_layout() takes as given.
typedef struct {
    uint8_t n;
    uint8_t rank[OD_SIDE_MAX];            // the item's OdItem
    // 1 + the index of the weather alert the side's own slot merged (that slot shows
    // the alert's metric, so it shows the alert's value and look itself): left out
    // while the slot shows, standing in at its place in the run where the layout hides
    // the slot. 0: none.
    uint8_t merged;
    int16_t w[OD_LANES][OD_SIDE_MAX];     // its footprint per lane (> 0)
} OdSideIn;

// The layout: each slot's member and place (content x), and per side the items
// kept, their lane and where they sit. A slot's form is in them: hidden where its
// place does not show, short where it draws a member past 0, else full. Side d draws
// its input items first[d] .. first[d] + n[d] - 1 (first is 1 only when the Battery
// item was left out beside a battery slot), all but item skip[d] - 1 (its merged
// alert while the own slot shows); item_x is indexed like the input. Index 0 of every
// per-side array is the left side, 1 the right.
typedef struct {
    uint8_t variant[3];                    // the member drawn: 0 full, else short
    StatusSlotPlace place[3];              // its fit: an elastic member's text_w is
                                           // its ellipsized width
    uint8_t first[2];                      // the first input item kept
    uint8_t n[2];                          // items kept (0: no run)
    uint8_t skip[2];                       // 1 + the kept item not drawn; 0: none
    uint8_t lane[2];                       // their lane
#if defined(WW_COUNTDOWNS)
    uint8_t plain;                         // emery: bit i, slot i shows in the plain row (its
                                           // full forms without items), which
                                           // layers/status_on_demand_slots.h reads
#endif
#ifdef OD_TEST_PROBES
    // Host tests only (scripts/test-c.sh): nothing on the watch reads it.
    uint8_t stage[2];                      // the ladder row the side ends on, at its
                                           // look lane[] (after the relax)
#endif
    int16_t item_x[2][OD_SIDE_MAX];        // each drawn item's left edge
} OdLayout;

// Lay a bar out: its three slots (`slots`, each with m[0] its full measure) and its
// two sides of items, in `content_w` px.
//  - With no item on either side the result IS status_row_layout() of the full
//    measures, byte for byte, and `bleed` is never read: a quiet bar draws as if On
//    demand did not exist.
//  - Otherwise a side's own slot keeps the bar's edge and its items line up inward
//    beside it, nearest the slot first (at the edge themselves where the slot does
//    not show), and each side climbs the make-room ladder (on_demand.c) while its own
//    claim is in the way: its slot shortens, the middle shortens, its slot hides, the
//    middle leaves the centre, the middle hides (its slot trying back beside it
//    gone); only then does the side's look shorten (the rain Text to its minutes,
//    then the values off), and finally its lowest-priority item drops.
//    Where a look shortened, both sides climb again from their first rows at the
//    looks they have, so the slots and the middle it leaves room for come back. Once
//    both have settled, each side in turn takes back the longest look, then the
//    fullest slot and middle, where its own claim is not in the way; the other side
//    gives way for it through its own ladder where its claim is — a claim that stays
//    inside its half is never pushed, and a slot a side gave up only for the middle
//    is whole again while the middle is hidden. The middle never costs a look: where
//    it shows beside a shortened look that hiding it would give back, it hides, and
//    where that would push a slot whose side stays inside its half, the bar is laid
//    out without the middle, that slot whole. And a hidden middle comes back wherever
//    it fits at no cost to either side's items, looks or own slot. The far slot of a
//    side with no items keeps its place. The ladder measures a short slot at its
//    narrowest member (an elastic one at its floor); once it has settled, each short
//    slot draws the widest member its room allows, the middle first, then the left
//    slot, then the right.
// `bleed[d]` is how far side d's run may reach past the content edge into the row
// margin while it sits at the edge (the top strip's left run then starts where the old
// indicator icons did). Slots never bleed. `battery_slots` (bit i: slot i shows the
// watch battery, the Watch battery glyph or the Battery %; nonzero only while the
// Battery item is on a side):
// the Battery item, whatever its Look, is left out while any of those slots shows,
// and stands in where the layout hides every one of them — a low charge shows the
// battery in a slot or in the item, never both. The ladder measures the item in
// wherever a row hides them all, so a battery slot hides only where the looks still
// fit beside the item: an item wider than the slot it replaces frees no room. A
// side's merged alert (OdSideIn.merged) stands in for its own slot the same way: out
// while that slot shows, measured in on every row that hides it. Where the bar without
// its merged alerts shows every slot that merged one, that is the layout: an alert its
// slot merges, drawing nothing, changes nothing. Else only the alerts of the sides
// whose slot that hid stand in, then any whose slot hides with them in, so an alert
// changes nothing wherever the bar without it shows its slot, short of one case: both
// sides merge an alert and the bar without either hides both slots.
void od_layout(int16_t content_w, const OdSlotIn slots[3], const OdSideIn sides[2],
               const int8_t bleed[2], uint8_t battery_slots, OdLayout *out);

// The rain alert takes the place of the slot on its side while it shows (the Rain alert
// dialog's "Replaces the slot", on by default, status_threshold_rain_replaces): a side
// with an active rain alert is laid out as though its own slot were empty, so its items
// start at the bar's edge whatever room the bar has, and the slot is back once the rain
// alert ends. Switched off, every slot is the make-room ladder's above. Only rain takes a
// slot: the metric alerts (gusts, UV, AQI, pollen, wind) and the system items (Battery,
// Bluetooth, Quiet time, Sleep) always sit beside it (the owner's, 2026-11-14; 3.2.0 let
// every weather alert take it). Rain never merges into a slot, but an item its slot merged
// would take nothing: that slot already shows it. Where a side's slot is taken, od_layout()
// stands its merged alert in for it, and the Battery item for a battery slot, as for any
// slot it hides. Nor does rain take a slot that holds a countdown alert: it covers a slot's
// own text, and a countdown is an alert of its own (docs/adr/0010).
static inline bool od_side_replaces(const OdSideIn *side) {
    for (int i = 0; i < side->n; i++) {
        if (side->rank[i] == OD_RAIN && i + 1 != side->merged) { return true; }
    }
    return false;
}

// Empty the own slot (0 left, 2 right) of each side od_side_replaces() names, in
// `slots`, od_layout()'s input, but a slot in `keep` (bit i for slot i): one that holds a
// countdown alert.
static inline void od_replace_slots(OdSlotIn slots[3], const OdSideIn sides[2],
                                    uint8_t keep) {
    for (int d = 0; d < 2; d++) {
        const int own = d ? 2 : 0;
        if (!((keep >> own) & 1u) && od_side_replaces(&sides[d])) {
            slots[own] = (OdSlotIn) { .n = 0 };
        }
    }
}
