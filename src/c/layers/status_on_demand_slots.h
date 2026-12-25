#pragma once
// The slots' side of a bar's On demand layout (status_on_demand.c status_on_demand_layout): the
// short family each slot brings to the make-room ladder (appendix/on_demand.h OdSlotIn), measured
// once a side has an item, on emery the member at which a countdown after a slot's text gives its
// name up where the layout hid a slot, the member a slot takes once the layout has picked it,
// written over its text and its measure, and the layout itself, which runs them
// (status_od_lay_out). Defined here, static as they were in status_on_demand.c, its one includer
// on the watch, so the draw compiles as it did; free of the SDK but for the text widths, which
// they measure through status_row.c status_row_text_w, so test/c/status_on_demand_test.c and
// status_on_demand_countdown_test.c host-build them, with a font of their own
// (status_on_demand_fixtures.h), against the engine their families feed.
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
#if defined(WW_COUNTDOWNS)
    // emery: each slot's member at which the countdown after its text has no name (0: none),
    // and the member whose text that one draws.
    uint8_t nameless[3];
    uint8_t nameless_text[3];
#endif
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
// nothing extra. Always inlined: the text it measures is the deepest call of a bar's draw, and a
// function of its own takes 136 B more of the stack there.
static inline __attribute__((always_inline)) void status_od_family(
        StatusOdFamilies *f, int i, const StatusRowSlot *slot, const StatusSlotMeasure *full,
        const StatusOnDemandEnv *env, int16_t content_w) {
    OdSlotIn *in = &f->in[i];
    memset(in, 0, sizeof(*in));
#if defined(WW_COUNTDOWNS)
    f->nameless[i] = 0;
#endif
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
#if defined(WW_COUNTDOWNS)
        // emery: and a member that drops the text (a condition's glyph alone, the Battery's
        // glyph alone) keeps it a gap after the icon, as status_row.c cd_set_name places a
        // countdown after an icon with no text beside it.
        if (m.text_w == 0 && full->text_w > 0 && STATUS_ROW_TAIL_W(slot) > 0) {
            m.suffix_w = (int16_t)(m.suffix_w + STATUS_ROW_ICON_TEXT_GAP);
        }
#endif
        if (flags & SST_NO_LANE) { m.icon_w = (int16_t)(m.icon_w - BATTERY_BOLT_LANE_W); }
#if defined(WW_COUNTDOWNS)
        // emery: a member that draws neither an icon nor a text (the glyph alone of a slot whose
        // Icon is None) shows nothing, nor a countdown after it (status_row_layout.c fit_group).
        // It is always its family's last, and the family ends before it, so the member without
        // the countdown's name copies one that shows (status_od_nameless). The ladder passes
        // over a member that shows nothing (on_demand.c pass_init): the other watches keep it.
        if (m.icon_w == 0 && m.text_w == 0) { break; }
#endif
        if ((flags & SST_ELASTIC) && status_short_floor(slot->text, buf, sizeof(buf))) {
            in->floor_w = status_row_text_w(buf, font, content_w, h);
        }
        in->m[v++] = m;
    }
    in->n = v;
}

#if defined(WW_COUNTDOWNS)
// emery: whether the countdowns after the slots' texts give their names up for `layout`, which
// the families in `f` made with the items in `sides`, and if so the member each such slot gets
// without it (ADR 0010: the name gives way first). They do where the layout hides a slot the
// plain row shows (OdLayout.plain) while a countdown after a slot's text still shows its name, in
// the middle or in the slot of a side with an item: the ladder shortens no other (on_demand.c
// conf_of keeps the slot of a side with no item whole), so there the bar would lay out the same
// again. A countdown shows its name where it is wider than its width without one, which
// status_row_slot.h status_row_cd_measure took (none taken, it has none to give: a countdown
// never gives up its time). status_od_lay_out then lays the bar out again and keeps that layout
// where it gains a slot (status_od_gains), else gives the names back (status_od_name_back), so a
// bar the names gain nothing for lays out as it did. The member is the slot's narrowest member
// again with the countdown's time alone, after the others (m[] has room for one more than any
// family: on_demand.h OD_MEMBERS), the narrowest of all; for a slot with no short member, its
// full form. Where the family ends in the city's elastic name, which stays last, that member
// drops the name instead, and the ladder takes it only ellipsized, below every rung (on_demand.c
// pick_short). The full form keeps it.
static bool status_od_nameless(StatusOdFamilies *f, const StatusRowSlot slots[3],
                               const OdSideIn sides[2], const OdLayout *layout) {
    _Static_assert(OD_MEMBERS > OD_VARIANTS, "room for the member without the name");
    uint8_t named = 0;   // bit i: slot i's countdown after its text shows its name
    uint8_t shown = 0;   // bit i: the layout shows slot i
    for (int i = 0; i < 3; i++) {
        const bool shortens = i == 1 || sides[i / 2].n > 0;   // the middle, or a side's own slot
        if (f->in[i].n > 0 && shortens && slots[i].tail_floor_w > 0
            && slots[i].tail_w > slots[i].tail_floor_w) {
            named |= (uint8_t)(1u << i);
        }
        shown |= (uint8_t)(layout->place[i].visible << i);
    }
    if (!named || !(layout->plain & ~shown)) { return false; }
    for (int i = 0; i < 3; i++) {
        if (!((named >> i) & 1u)) { continue; }
        OdSlotIn *in = &f->in[i];
        const int16_t name_w = (int16_t)(slots[i].tail_w - slots[i].tail_floor_w);
        uint8_t u = (uint8_t)(in->n - 1);
        f->nameless_text[i] = u;
        if (in->floor_w == 0) {
            in->m[in->n] = in->m[u];
            u = in->n++;
        }
        in->m[u].suffix_w = (int16_t)(in->m[u].suffix_w - name_w);
        f->nameless[i] = u;
    }
    return true;
}

// emery: whether `again`, the bar laid out again with the names given up, gains a slot on
// `before` and loses nothing: every slot and item `before` shows still shows, each side's look is
// as long (lane 0 the fullest: on_demand.h od_lane_look), and a slot more shows. Two items can
// make a bar laid out again show another slot in place of one it showed: that bar keeps `before`.
static bool status_od_gains(const OdLayout *before, const OdLayout *again) {
    uint8_t b = 0;   // bit i: slot i shows in `before`
    uint8_t a = 0;   // ... and in `again`
    for (int i = 0; i < 3; i++) {
        b |= (uint8_t)(before->place[i].visible << i);
        a |= (uint8_t)(again->place[i].visible << i);
    }
    if ((b & ~a) || a == b) { return false; }
    for (int d = 0; d < 2; d++) {
        if (again->n[d] < before->n[d]) { return false; }
        if (before->n[d] > 0 && again->lane[d] > before->lane[d]) { return false; }
    }
    return true;
}

// emery: the names back for a bar that keeps the layout before them (status_od_gains): the city's
// elastic member, which gave its name up in place, has its width back, and no member draws a
// countdown without its name. A member added for it stays past the members that layout picks from.
static void status_od_name_back(StatusOdFamilies *f, const StatusRowSlot slots[3]) {
    for (int i = 0; i < 3; i++) {
        const uint8_t u = f->nameless[i];
        if (u != 0 && u == f->nameless_text[i]) {
            OdSlotIn *in = &f->in[i];
            in->m[u].suffix_w = (int16_t)(in->m[u].suffix_w + slots[i].tail_w
                                          - slots[i].tail_floor_w);
        }
        f->nameless[i] = 0;
    }
}
#endif

// Slot i takes member `v` of its family in `f` (1 <= v < its n), the one the layout picked: its
// measure into `m` (the boxes and the paint read it) and its text, derived again as
// status_od_family() derived it, written over the full one. Always inlined: in a function of its
// own it would cost status_on_demand_layout what a call costs.
static inline __attribute__((always_inline)) void status_od_take(
        const StatusOdFamilies *f, int i, uint8_t v, StatusRowSlot *slot, StatusSlotMeasure *m) {
    uint8_t t = v;   // the member whose text it draws
#if defined(WW_COUNTDOWNS)
    // emery: the member at which the countdown after the text has no name draws the text of the
    // member it copies.
    const bool nameless = v == f->nameless[i];
    if (nameless) { t = f->nameless_text[i]; }
#endif
    char buf[STATUS_SHORT_CAP];
    _Static_assert(sizeof(buf) <= sizeof(slot->text), "a member fits the slot's text");
    if (status_od_member(f, slot, f->in[i].m[0].suffix_w > STATUS_ROW_TAIL_W(slot), t, buf)) {
        strcpy(slot->text, buf);
    }
    *m = f->in[i].m[v];
#if defined(WW_COUNTDOWNS)
    // And the countdown draws without its name (status_row.c draw_tail).
    if (nameless) {
        slot->cd_name = 0;
        slot->tail_w = slot->tail_floor_w;
    }
#endif
}

// The bar laid out from the families in `f` and the items in pass->sides (appendix/on_demand.c
// od_layout, with `bleed` and `battery_slots` as on_demand.h says) into pass->layout, on emery
// again where the countdowns after the slots' texts give their names up for a slot it hid
// (status_od_nameless), kept where that gains a slot; the second layout is the pass's too, in the
// paint scratch, as the draw's stack is at its deepest here. Then each slot's place into `places`,
// and each slot that draws a member past its full form takes it (status_od_take). status_on_demand.c
// status_on_demand_layout lays a bar out through it, and so do the host tests
// (test/c/status_on_demand_fixtures.h lay_out). Always inlined, as status_od_take is.
static inline __attribute__((always_inline)) void status_od_lay_out(
        StatusOdFamilies *f, StatusOnDemandPass *pass, const int8_t bleed[2],
        uint8_t battery_slots, int16_t content_w, StatusRowSlot slots[3], StatusSlotMeasure m[3],
        StatusSlotPlace places[3]) {
    od_layout(content_w, f->in, pass->sides, bleed, battery_slots, &pass->layout);
#if defined(WW_COUNTDOWNS)
    if (status_od_nameless(f, slots, pass->sides, &pass->layout)) {
        od_layout(content_w, f->in, pass->sides, bleed, battery_slots, &pass->again);
        if (status_od_gains(&pass->layout, &pass->again)) {
            pass->layout = pass->again;
        } else {
            status_od_name_back(f, slots);
        }
    }
#endif
    for (int i = 0; i < 3; i++) {
        places[i] = pass->layout.place[i];
        uint8_t v = pass->layout.variant[i];
        if (v == 0 || v >= f->in[i].n) { continue; }
        status_od_take(f, i, v, &slots[i], &m[i]);
    }
}

#endif
