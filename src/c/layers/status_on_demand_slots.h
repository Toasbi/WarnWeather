#pragma once
// The slots' side of a bar's On demand layout (status_on_demand.c status_on_demand_layout): the
// short family each slot brings to the make-room ladder (appendix/on_demand.h OdSlotIn), measured
// once a side has an item, and the member a slot takes once the layout has picked it, written
// over its text and its measure. Defined here, static as they were in status_on_demand.c, its
// one includer on the watch, so the draw compiles as it did; free of the SDK but for the text
// widths, which they measure through status_row.c status_row_text_w, so
// test/c/status_on_demand_test.c host-builds them, with a font of its own, against the engine
// their families feed.
//
// NOT ON APLITE: the bodies sit behind WW_ON_DEMAND, as status_on_demand.c's do, so aplite
// compiles none of it.
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#include "../appendix/battery_glyph.h"
#include "../appendix/on_demand.h"
#include "../appendix/status_short_text.h"
#include "c/appendix/status_row_layout.h"
#include "status_on_demand.h"
#include "status_row.h"
#include "status_row_slot.h"

#if defined(WW_ON_DEMAND)

// One draw's short forms: the three slots' families as the layout takes them, and the
// one input their members take beside the slot itself, so the member a slot ends up
// drawing can be derived again. On the draw's stack, used only while a side has an
// item.
typedef struct {
    OdSlotIn in[3];
    bool charging;   // the watch is charging: the battery glyph keeps its bolt lane
} StatusOdFamilies;

// Member `v` of slot `slot`'s short family into `buf` (status_short_member: the short form
// it brought, else the ones its text derives). Its flags, 0 for none. `suffix`: the slot's
// full form draws the wind arrow (its suffix lane is wider than the countdown after its text).
static uint8_t status_od_member(const StatusOdFamilies *f, const StatusRowSlot *slot,
                                bool suffix, uint8_t v, char *buf) {
    return status_short_member(slot->slot.kind, slot->slot.icon, slot->text, slot->alt, suffix,
                               f->charging, v, buf, STATUS_SHORT_CAP);
}

// Slot i's short family (status_short_text.h), measured into f->in[i]: member v sits
// at m[v], the full measure with its own text width, without the suffix (the wind
// arrow) or the battery glyph's bolt lane where it drops them, and the elastic city's
// floor ("Fra…") is measured too. m[] holds the full form and OD_VARIANTS - 1
// members, as many as any family has (test/c/status_short_text_test.c holds every
// kind to that). Run only once a side has an item to show, so a quiet bar measures
// nothing extra.
static void status_od_family(StatusOdFamilies *f, int i, const StatusRowSlot *slot,
                             const StatusSlotMeasure *full, const StatusOnDemandEnv *env,
                             int16_t content_w) {
    OdSlotIn *in = &f->in[i];
    memset(in, 0, sizeof(*in));
    in->m[0] = *full;
    if (!full->present) { return; }
#if defined(WW_COUNTDOWNS)
    // A countdown alert that stands in for the slot: its name gives way, down to none, and
    // status_row.c writes it at the width the layout leaves.
    if (slot->cd_floor_w > 0) {
        in->m[1] = *full;
        in->floor_w = slot->cd_floor_w;
        in->n = 2;
        return;
    }
#endif
    const int16_t h = env->band.size.h;
    const GFont font = env->fonts[slot->look.bold];   // the slot's, as the row draws it
    char buf[STATUS_SHORT_CAP];
    uint8_t v = 1;
    while (v < OD_VARIANTS) {
        uint8_t flags = status_od_member(f, slot, full->suffix_w > STATUS_ROW_TAIL_W(slot), v,
                                         buf);
        if (!flags) { break; }
        StatusSlotMeasure m = *full;
        m.text_w = status_row_text_w(buf, font, content_w, h);
        // The wind arrow goes; a countdown after the text stays.
        if (flags & SST_NO_SUFFIX) { m.suffix_w = STATUS_ROW_TAIL_W(slot); }
        if (flags & SST_NO_LANE) { m.icon_w = (int16_t)(m.icon_w - BATTERY_BOLT_LANE_W); }
        if ((flags & SST_ELASTIC) && status_short_floor(slot->text, buf, sizeof(buf))) {
            in->floor_w = status_row_text_w(buf, font, content_w, h);
        }
        in->m[v++] = m;
    }
    in->n = v;
}

// Slot i takes member `v` of its family in `f` (1 <= v < its n), the one the layout picked: its
// measure into `m` (the boxes and the paint read it) and its text, derived again as
// status_od_family() derived it, written over the full one. Always inlined: in a function of its
// own it would cost status_on_demand_layout what a call costs.
static inline __attribute__((always_inline)) void status_od_take(
        const StatusOdFamilies *f, int i, uint8_t v, StatusRowSlot *slot, StatusSlotMeasure *m) {
    char buf[STATUS_SHORT_CAP];
    _Static_assert(sizeof(buf) <= sizeof(slot->text), "a member fits the slot's text");
    if (status_od_member(f, slot, f->in[i].m[0].suffix_w > STATUS_ROW_TAIL_W(slot), v, buf)) {
        strcpy(slot->text, buf);
    }
    *m = f->in[i].m[v];
}

#endif
