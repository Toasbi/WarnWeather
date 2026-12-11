#pragma once

#include <stdbool.h>
#include <stdint.h>
#include "battery_glyph.h"
#include "status_line.h"

#define STATUS_ROW_ICON_TEXT_GAP 3
// The least air between two slots of a row: between the middle and each edge slot, and
// between the two edge slots where they share the row. Twice the icon-to-text gap, so
// every slot reads as its own group (at 4 px, one more than that gap, a crowded row ran
// its slots together). The settings page's copy is preview-watch.js GROUP_GAP. Only the
// On demand host suites set it, to the 4 px their fixtures were laid out at
// (scripts/test-c.sh); the watch build never does.
#ifndef STATUS_ROW_GROUP_GAP
#define STATUS_ROW_GROUP_GAP 6
#endif
// The air the middle slot keeps from each neighbour wherever the row has the room: twice
// the least air. A centred middle beside a wider edge slot used to sit hard against it,
// STATUS_ROW_GROUP_GAP away, with three times that on its other side (the Pebble Time 2's
// Radar bar: 36 px and 6). It only moves the middle; it never cuts a text, which still gives
// way only at STATUS_ROW_GROUP_GAP (status_row_layout). The settings page's copy is
// preview-watch.js MIDDLE_GAP. The On demand host suites set it with the least air, which
// lays a row out as before it (scripts/test-c.sh).
#ifndef STATUS_ROW_MIDDLE_GAP
#define STATUS_ROW_MIDDLE_GAP 12
#endif

typedef struct {
    bool present;
    int16_t icon_w;
    int16_t text_w;
    // Trailing glyph drawn AFTER the text (the wind-direction arrow); 0 = none. It
    // gets its own lane — icon | gap | text | gap | suffix — reserved off the budget
    // BEFORE the text is shrunk, so a squeezed slot ellipsizes its number and keeps
    // the glyph (an ellipsized reading still reads; a dropped arrow loses the point).
    int16_t suffix_w;
} StatusSlotMeasure;

typedef struct {
    bool visible;
    bool text_visible;
    int16_t icon_x;
    int16_t text_x;
    int16_t text_w;
    // Left edge of the suffix glyph. 0 when the slot has no suffix (never "the spot an
    // arrow would take"), so a caller can tell absent from placed without a second
    // lookup — a highlight box that reaches to the suffix must not widen plain slots.
    int16_t suffix_x;
} StatusSlotPlace;

// The width a slot's icon takes in the row (status_row.c measure_slot): the Watch battery's
// glyph where the slot draws it (status_line.h status_slot_draws_battery), else the drawing
// the slot loaded (`drawing_w`, 0 for none), else the sunrise/sunset arrow (`sun_w`) where the
// slot draws it, else none. The glyph is BATTERY_GLYPH_W wide with its bolt lane, which holds
// the bolt alone and is empty while the watch is not `charging`. In the Icon + text look
// (SLOT_LIVE_BATTERY_PCT) the slot then reserves the glyph without it, so its text sits by the
// body and the row keeps those columns for its other slots; status_row.c draws the glyph that
// much further left, as it draws On demand's short battery. The Icon look keeps its lane: On
// demand drops it where the row is short of room (status_short_text.h).
static inline int16_t status_slot_icon_w(uint8_t kind, uint8_t icon, bool charging,
                                         int16_t drawing_w, int16_t sun_w) {
    if (status_slot_draws_battery(kind, icon)) {
        return kind == SLOT_LIVE_BATTERY_PCT && !charging
            ? (int16_t)(BATTERY_GLYPH_W - BATTERY_BOLT_LANE_W) : (int16_t)BATTERY_GLYPH_W;
    }
    if (drawing_w > 0) { return drawing_w; }
    return kind != SLOT_EMPTY && status_icon_draws_sun_arrow(icon) ? sun_w : 0;
}

// Where a slot draws the Watch battery's glyph (status_row.c): how far left of the slot's icon
// x the glyph's own left edge lies, the bolt lane its measure `icon_w` left out (the Icon +
// text look while the watch is not charging, status_slot_icon_w; On demand's short battery),
// so the body lands where the slot was placed. -1 for a slot that draws no battery.
static inline int16_t status_slot_battery_lane(uint8_t kind, uint8_t icon, int16_t icon_w) {
    if (!status_slot_draws_battery(kind, icon)) { return -1; }
    return (int16_t)(BATTERY_GLYPH_W - icon_w);
}

void status_row_layout(int16_t content_w, const StatusSlotMeasure m[3],
                       StatusSlotPlace out[3]);

// A slot that brought its own short form (the weather condition: "Partly cloudy" with
// "P.cldy") draws that form wherever the plain row would cut or hide a text. An edge slot's
// whole name claims its width before the middle's (status_row_layout), so it gives way
// whenever any text is cut: it shows beside an empty or a short middle and never squeezes
// the middle's. A slot in `own` (bit i for slot i: the date, whose short form is one of its
// formats, status_row.c) gives way only where its own text is cut, as the row's rule has it
// anyway: an edge keeps its width, and its date takes the short form only where the edges
// cannot both show theirs. The edges swap first, the wider name first, then the middle where
// its own text is cut, each swap laid out again. `alt_w[i]` is the text width of slot i's
// short form, negative when it brought none; a slot that swaps takes it as its text width in
// `m`. `plain` holds the last layout, and is left as it was when no slot brought a form.
// Returns the slots that swapped, bit i for slot i. status_row.c draws with it, and the
// settings page's copy (preview-watch.js swapShortForms) is held to it by
// scripts/check-row-swap-lockstep.js.
#if defined(WW_HIGH_LOW)
// emery: a slot may also bring steps before its short form, Today's high and low's family
// (status_short_text.h status_short_step: the pair without its spaces, then without its last
// unit too), their text widths in `steps_w[i]`, widest first, -1 past the last. At its turn it
// takes the first its room holds, the row laid out again for each, and its short form only where
// none does, so it shows the widest member of its family its room holds, its high alone last.
// `took[i]` is the step slot i took (1 its first), 0 for none; a slot that took one isn't in the
// returned bits, and keeps its short form.
#define STATUS_ROW_STEPS 2
uint8_t status_row_swap_short_forms(int16_t content_w, StatusSlotMeasure m[3],
                                    const int16_t alt_w[3], uint8_t own,
                                    StatusSlotPlace plain[3],
                                    const int16_t steps_w[3][STATUS_ROW_STEPS], uint8_t took[3]);
#else
uint8_t status_row_swap_short_forms(int16_t content_w, StatusSlotMeasure m[3],
                                    const int16_t alt_w[3], uint8_t own,
                                    StatusSlotPlace plain[3]);
#endif

// Each slot's width in status_row_layout() of `m` (status_slot_placed_w), into `out`: 0 for a
// slot it doesn't show. The countdown alerts fit by it (countdown.h countdown_fit).
void status_row_widths(int16_t content_w, const StatusSlotMeasure m[3], int16_t out[3]);

// Place ONE slot's group with its left edge at content x `x`, inside a budget of
// `max_w` px: the same fit (the text shrinks first, the suffix and the icon stay)
// and the same placement status_row_layout() gives each of its three slots, so a
// slot placed here is byte-compatible with one the row layout placed. Handing it a
// slot's width from status_row_layout() reproduces that slot's place exactly, at any
// x. The measure is non-negative (the row layout clamps its own; the On demand
// layout's are). Returns the group's width;
// 0 when the slot does not show, and `out` is then all zero. The On demand layout
// (appendix/on_demand.c) places its slots through this.
int16_t status_slot_place_at(const StatusSlotMeasure *m, int16_t x, int16_t max_w,
                             StatusSlotPlace *out);

// A group's width for a normalized (non-negative) icon, text and suffix: the icon,
// the gap + text while there is text (no gap without an icon), then the suffix lane
// (the suffix plus its gap while there is text).
int16_t status_group_w(int16_t icon_w, int16_t text_w, int16_t suffix_w);

// A placed slot's group width, the width its fit gave it: the icon, the gap + text
// while the text shows, then the suffix lane (whose gap goes with the text). 0 for a
// hidden slot. `m` is the non-negative measure the slot was laid out with. The same
// sum the row layout sizes its slots by, so status_slot_place_at()
// handed this width reproduces the slot. The On demand layout reads each slot's full
// width back through it.
int16_t status_slot_placed_w(const StatusSlotPlace *place, const StatusSlotMeasure *m);

// A placed slot's ink extent [lo, hi), content-relative like the place itself: from
// the group's left edge to its last ink — the suffix while the text shows (the arrow
// draws only with its reading), else the text's end, else the icon's. `m` is the
// measure the slot was laid out with. Meaningful for a visible slot only. The extent
// the threshold-highlight box is cut from.
void status_slot_ink(const StatusSlotPlace *place, const StatusSlotMeasure *m,
                     int16_t *lo, int16_t *hi);

// A countdown alert a flick shrank to its icon (alert_flick.h) where it would stand in for its
// slot leads the slot's own content (status_row.c, emery): the width it adds to the slot's icon,
// its icon `cd_icon_w`, and the gap to the slot's own icon (`own_icon_w`) where it has one. Without
// one, the group's own gap parts the lead from the text (status_group_w). 0 without an icon.
static inline int16_t status_slot_lead_w(int16_t cd_icon_w, int16_t own_icon_w) {
    if (cd_icon_w <= 0) { return 0; }
    return (int16_t)(cd_icon_w + (own_icon_w > 0 ? STATUS_ROW_ICON_TEXT_GAP : 0));
}

// A placed slot whose icon a shrunk countdown's leads (`lead_w` of `m`'s icon,
// status_slot_lead_w) as it is without the lead, into `own_place` and `own_m`: where its own
// content starts, its own icon or else its text, and its own measure. The slot's highlight box
// holds only that, so status_slot_ink of them cuts it. False where the slot shows nothing of its
// own.
static inline bool status_slot_own_part(const StatusSlotPlace *place, const StatusSlotMeasure *m,
                                        int16_t lead_w, StatusSlotPlace *own_place,
                                        StatusSlotMeasure *own_m) {
    *own_place = *place;
    *own_m = *m;
    if (lead_w <= 0) { return true; }
    own_m->icon_w = (int16_t)(m->icon_w - lead_w);
    if (own_m->icon_w > 0) {
        own_place->icon_x = (int16_t)(place->icon_x + lead_w);
        return true;
    }
    own_place->icon_x = place->text_x;
    return place->text_visible;
}

// Vertical extent (top edge + height) of a slot's threshold-highlight box.
typedef struct {
    int16_t y;
    int16_t h;
} StatusHighlightExtent;

StatusHighlightExtent status_highlight_extent(int16_t band_top, int16_t band_h,
                                              int16_t cap_cy, int16_t content_h,
                                              bool top_strip, bool has_tail);

// True when the rendered slot text contains a descender glyph (g j p q y) — drives
// the box's conditional descender reserve.
bool status_text_has_descender(const char *text);
