#pragma once
#include <pebble.h>
#include "../appendix/alert_set.h"
#include "../appendix/on_demand.h"
#include "status_row_slot.h"   // StatusRowSlot: the slots the layout makes room among

// On demand's SDK half: which items of a bar are active, their glyphs, measures and
// paint, and the slots' short forms measured. The layout — how the bar's slots make
// room for them — is the pure appendix/on_demand.c. status_row.c makes three calls:
// status_on_demand_fold() on every refresh, status_on_demand_layout() and
// status_on_demand_paint() on every draw; everything in between happens here. On emery it
// also takes Today's high and low's steps from here (status_on_demand_step).
//
// NOT LINKED ON APLITE: On demand is aplite-absent (WW_ON_DEMAND in wscript) — the .c
// body sits behind the macro and compiles to an empty object there. Its one caller,
// status_row.c, is never compiled on aplite (wscript builds status_row_aplite.c
// instead); these declarations emit nothing.
//
// Which items sit on which side of which bar is the thresholds blob's On demand cells
// (status_threshold_on_demand_side — the compiled defaults until the phone sends
// them). An item draws while it is active:
//  - Battery      the charge is at or below the Battery item's warn level; the
//                 procedural battery (battery_item.c), "8%" beside it with the Look
//                 Icon + value. While a slot of the bar shows the watch battery (the
//                 Watch battery glyph or the Battery %, in any position), it stands
//                 in for that slot only once the layout hides it, whatever its Look
//                 (on_demand.h, battery_slots).
//  - Bluetooth    connected with Show "Connected" on, or disconnected with Show
//                 "Disconnected" on — the rune, or the rune crossed out, in the
//                 Bluetooth colours (PictonBlue / red on a dark colour theme).
//  - Quiet time   quiet_time_is_active(): the muted speaker.
//  - Sleep        the phone's Battery saver hours (IS_SLEEPING): the Z's.
//  - Rain         the watch-resolved rain countdown: the drops of its bucket (drizzle,
//                 rain or downpour), the text per the rain look. On emery, in the Text
//                 look, as a flick left it (STATUS_OD_FLICK_RAIN*).
//  - the metric alerts (gust, UV, AQI, pollen, wind): an ALERT_ENTRIES entry of the
//                 kind, drawn as a mini status slot at its real level. Where the
//                 status slot on its side of the bar shows the same metric, that
//                 slot shows it instead (alert_set_merge): the phone baked both
//                 values into its text, the row draws it at the entry's level, and
//                 the item stands in only where the layout hides the slot.
//  - Moon phase   the moon the phone baked into the levels word for the day
//                 (on_demand.h od_moon_of): tonight's, or the full or new moon its Show
//                 names, tomorrow's with the tomorrow mark on its left ("»" then the
//                 moon). Never boxed, never bold.
// Each metric alert draws as a MINI STATUS SLOT, `[icon][gap][text?]`, styled like a
// highlighted slot of its kind at the entry's level (status_threshold_look) — the
// kind's warn look at WARN (none, outline or fill), filled at DANGER with the glyph
// and text legible over the fill; on B&W the escalation is polarity. A metric value
// follows its kind's bold ladder at the entry's level; the rain text and the Battery's
// value bold by their own bits (status_threshold_rain_bold, _battery_bold). A
// TOMORROW entry carries the alert's mark around its value ("»8", "8*"), which
// outlasts the values-off lane, so a tomorrow alert never reads as today's.
//
// A boxed entry's footprint INCLUDES its box: STATUS_ON_DEMAND_BOX_PAD_X px each side of
// the icon(+text) group, inside the box — the outline's own pixel plus two of air.
// The widths the layout works on are therefore the ink the item paints. Vertically
// the box is exactly the slots' font-derived extent (status_highlight_extent). Next
// to a boxed entry the items keep OD_PADDED_GAP (2) px apart, OD_ITEM_GAP (4)
// otherwise.
#define STATUS_ON_DEMAND_BOX_PAD_X 3

typedef struct StatusOnDemandCache StatusOnDemandCache;

// A status row's On demand state, embedded in the row.
typedef struct {
    // The glyph cache (Quiet time, one Bluetooth variant, rain, the five metric
    // glyphs and the moon): created by the first draw with an item to show, freed by
    // status_on_demand_release() — when a refresh finds nothing assigned to the bar,
    // and with the row. Its glyphs come and go with their items, so an idle bar keeps
    // only the cache struct.
    StatusOnDemandCache *cache;
    bool assigned;   // an item sits on a side of this bar, as of the last refresh
    bool ticks;      // one of them is refreshed on the minute tick (on_demand.h
                     // od_item_ticks: every item but the Moon phase)
#if defined(WW_ALERT_FLICK)
    uint8_t flick_rain;   // the rain alert as a big alert, as of the last refresh
                          // (STATUS_OD_FLICK_RAIN*)
#endif
} StatusOnDemandRow;

#if defined(WW_ALERT_FLICK)
// emery: what a flick left of the rain alert, while it is a big alert (its Text look;
// appendix/alert_flick.h): it shows, in full or as its icon alone; in full with its After a flick
// Icon, so a flick shrinks it; and shrunk, which gives its side's slot back. Dismissed, the item
// is not active.
#define STATUS_OD_FLICK_RAIN 1
#define STATUS_OD_FLICK_RAIN_SHRINKS 2
#define STATUS_OD_FLICK_RAIN_SHRUNK 4
#endif

// Free the glyph cache and every glyph it holds; a row without one is left as is.
void status_on_demand_release(StatusOnDemandRow *row);

// Refresh-time: read which items sit on `bar` (a ThreshBar) from `blob` (the
// thresholds settings blob, normalized: status_threshold_normalize), set
// row->assigned and row->ticks, and fold the items' inputs into the row's signature.
// The row signs the blob; this signs the rest the items paint from: the stored entries
// tuple and their live state. `levels` is the pass's levels word
// (persist_get_status_levels), the Moon phase's moon in its top bits. The rain alert is
// re-derived from the radar cache on every call (O(1), flash-free), which is why a bar
// with items is refreshed on the minute tick.
uint16_t status_on_demand_fold(StatusOnDemandRow *row, uint16_t sig, int bar,
                               const uint8_t blob[THRESH_SCRATCH_BYTES], int levels);

// What the row hands the layout and the paint, in absolute coordinates in the row's
// layer.
typedef struct {
    GFont fonts[2];         // the row's regular font [0] and its bold companion [1]
    const uint8_t *blob;    // thresholds settings blob, normalized (THRESH_SCRATCH_BYTES)
    GRect band;             // the row's band — the highlight boxes clamp to it
    int16_t x;              // left edge of the row's content (the slots' origin)
    int16_t glyph_cy;       // the digits' cap centre (status_glyph_center_y)
    int16_t text_y;         // top of the text frame (the row's seated text y)
    int16_t content_h;      // the row font's content height (box sizing)
    int16_t icon_h;         // the row's icon tier: the slot glyphs' target height
    int8_t bar;             // the row's ThreshBar (-1: none)
    int8_t bleed_left;      // px the left run may reach into the row margin
    bool top_strip;         // the strip's box floor
} StatusOnDemandEnv;

// The entries and item states one pass resolves.
typedef struct {
    uint8_t bytes[ALERT_ENTRIES_MAX_BYTES];    // the stored ALERT_ENTRIES tuple
    AlertSet set;                              // the metric entries, by item
    RainCountdown rain;                        // the rain alert, while Rain is active
    int rain_display;                          // ThreshRainDisplay, from the blob
    uint8_t side[OD_ITEM_COUNT];               // OdSide of each item on this bar
    bool active[OD_ITEM_COUNT];
    uint8_t key[OD_ITEM_COUNT];                // each active item's glyph (0: none,
                                               // and the drawn Battery and Sleep)
    uint8_t charge;                            // the watch's charge in %
    bool charging;                             // charging or plugged in
    bool battery_value;                        // Look Icon + value
    bool rain_replaces;                        // the rain alert takes its side's slot
                                               // while it shows (on_demand.h)
    uint8_t moon_day;                          // the Moon phase's day code, while it
                                               // shows (on_demand.h od_moon_of)
    bool ticks;                                // an item that ticks sits on this bar
                                               // (StatusOnDemandRow.ticks)
#if defined(WW_ALERT_FLICK)
    uint8_t rain_flick;                        // the rain alert as a flick left it
                                               // (STATUS_OD_FLICK_RAIN*)
#endif
} StatusOnDemandState;

// One draw's On demand pass, filled by status_on_demand_layout() and read by
// status_on_demand_paint(). Only status_on_demand.c reads the fields. It is too big
// for the app stack beside the rest of a row draw, so it lives in the shared paint
// scratch (paint_scratch.h StatusRowPass), filled at the start of each row draw
// (draws are serialized).
typedef struct {
    StatusOnDemandState state;
    OdSideIn sides[2];
    OdLayout layout;
#if defined(WW_COUNTDOWNS)
    OdLayout again;                            // emery: the bar laid out again with the
                                               // countdowns' names given up
                                               // (status_on_demand_slots.h)
#endif
    bool any;                                  // items were laid out
} StatusOnDemandPass;

// Draw-time, first: which items of `bar` (a ThreshBar; -1 none) are active and what
// they show, into the pass, read from `blob` and `levels` as status_on_demand_fold()
// reads them. A row with no item assigned collects nothing, so none of its slots merges
// an alert.
void status_on_demand_collect(const StatusOnDemandRow *row, StatusOnDemandPass *pass,
                              int bar, const uint8_t blob[THRESH_SCRATCH_BYTES], int levels);

// After status_on_demand_collect(), for slot `i` (0 left, 1 middle, 2 right) of the
// draw, `kind` its ThreshKind: the level the slot is drawn at for the weather alert it
// merged (alert_set_merge) — the alert's, whatever the slot's own Alert highlighting
// says — and 0 for a slot that merged none. The row records the item that merged in
// the slot (StatusRowSlot.merged_item), which status_on_demand_layout() reads.
static inline uint8_t status_on_demand_merge(const StatusOnDemandPass *pass, int i,
                                             int kind) {
    return alert_set_merge(&pass->state.set, pass->state.side, i, kind);
}

// Draw-time, after status_on_demand_collect() and before any paint: lay the bar's three
// slots out into `places`. With an active item, through od_layout() — the slots make
// room as the ladder says, a merged alert stands in only where its slot hides, and a
// slot that takes a short form gets that member's measure in `m` (the wind arrow or
// the battery's bolt lane dropped) and its text over `slots[i].text`. On emery, a slot
// whose countdown after its text gives its name up for the layout (status_on_demand_slots.h
// status_od_nameless) also gets `slots[i].cd_name` 0 and `slots[i].tail_w` the
// countdown's width without the name, which status_row.c draws it at. Without an active
// item, exactly status_row_layout(content_w, m, places) with `m` and the slots untouched,
// so a quiet bar lays out as it would without the feature, and measures no short
// form. Keeps the glyph cache holding exactly the glyphs the active items need.
void status_on_demand_layout(StatusOnDemandRow *row, StatusOnDemandPass *pass,
                             const StatusOnDemandEnv *env, StatusRowSlot slots[3],
                             StatusSlotMeasure m[3], StatusSlotPlace places[3],
                             int16_t content_w);

// Paint the items status_on_demand_layout() kept. Call it after the slots' highlight
// boxes and before their content, so the z-order is boxes, items, content.
// Paint-only: no allocation.
void status_on_demand_paint(GContext *ctx, const StatusOnDemandRow *row,
                            const StatusOnDemandPass *pass, const StatusOnDemandEnv *env);

#if defined(WW_HIGH_LOW)
// emery: the next step of slot `slot`'s short family (status_short_text.h status_short_step) on
// `text`, in place, from step `*t`, which it moves past that step; false where none is left. The
// plain row measures and takes Today's high and low's steps with it before its high alone, where a
// bar would cut the pair (status_row.c swap_in_short_forms): the members On demand takes first,
// from the one copy of the steps the image holds.
bool status_on_demand_step(const StatusRowSlot *slot, char *text, int *t);
#endif
