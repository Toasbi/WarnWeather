// The slots' side of a bar's On demand layout (layers/status_on_demand_slots.h), as
// status_on_demand.c status_on_demand_layout runs it once a side has an item: the short family
// each slot brings to the make-room ladder (status_od_family), then status_od_lay_out, the
// watch's own: the layout the engine makes of them (appendix/on_demand.c od_layout), and the
// member each slot then takes, its text and its measure (status_od_take). The text is measured in
// a fake font, CHAR_W px a code point (status_on_demand_fixtures.h). Emery's countdown alerts,
// and the countdowns after the slots' texts that give their names up where that layout hides a
// slot, are status_on_demand_countdown_test.c's.
//
// scripts/test-c.sh builds it twice: as the 64 KB watches have On demand, and as emery has it,
// with Today's high and low (WW_HIGH_LOW) and the countdown alerts (WW_COUNTDOWNS).
#include "status_on_demand_fixtures.h"

// --- the families -----------------------------------------------------------------------------

static void families(void) {
    StatusRowSlot s;
    // No short form: the full form alone. An empty slot brings nothing at all.
    slot(&s, SLOT_TEXT, STATUS_ICON_POLLEN, "2-3");
    StatusSlotMeasure m = full(&s, ICON_W);
    OdSlotIn in = family_of(&s, &m, false);
    expect("pollen: no short member", in.n, 1);
    expect("pollen: its full form", in.m[0].text_w, 18);
    slot(&s, SLOT_EMPTY, STATUS_ICON_NONE, "");
    m = full(&s, 0);
    expect("an empty slot: no family", family_of(&s, &m, false).n, 0);

    // A reading drops its unit: each member measured with its own text.
    slot(&s, SLOT_TEXT, STATUS_ICON_TEMP, "12\xC2\xB0");
    m = full(&s, ICON_W);
    in = family_of(&s, &m, false);
    expect("temp: one member", in.n, 2);
    expect("temp: \"12\"", in.m[1].text_w, 12);
    expect("temp: its icon stays", in.m[1].icon_w, ICON_W);

    // The wind pair with its arrow: three members, the last without the arrow's lane.
    slot(&s, SLOT_TEXT, STATUS_ICON_WIND, "12 / 30kph");
    s.dir = 4;
    m = full(&s, ICON_W);
    in = family_of(&s, &m, false);
    expect("wind: three members", in.n, OD_VARIANTS);
    expect("wind: \"12/30kph\"", in.m[1].text_w, 48);
    expect("wind: \"12/30\"", in.m[2].text_w, 30);
    expect("wind: \"12/30\" keeps the arrow", in.m[2].suffix_w, ARROW_LANE);
    expect("wind: then \"12/30\" without it", in.m[3].text_w, 30);
    expect("wind: no suffix left", in.m[3].suffix_w, 0);

    // The city: its two rungs, then its full name, elastic down to "Fra…".
    slot(&s, SLOT_TEXT, STATUS_ICON_NONE, "Frankfurt am Main");
    m = full(&s, 0);
    in = family_of(&s, &m, false);
    expect("city: two rungs and the elastic name", in.n, OD_VARIANTS);
    expect("city: \"Frankfurt a. Main\"", in.m[1].text_w, 17 * CHAR_W);
    expect("city: \"Frankfurt a. M.\"", in.m[2].text_w, 15 * CHAR_W);
    expect("city: the full name last", in.m[3].text_w, 17 * CHAR_W);
    expect("city: its floor, \"Fra…\"", in.floor_w, 4 * CHAR_W);

    // The Watch battery glyph drops its bolt lane while the watch isn't charging.
    slot(&s, SLOT_LIVE_BATTERY, STATUS_ICON_NONE, "");
    m = full(&s, 20);
    in = family_of(&s, &m, false);
    expect("battery: one member", in.n, 2);
    expect("battery: without its bolt lane", in.m[1].icon_w, 20 - BATTERY_BOLT_LANE_W);
    expect("battery charging: none", family_of(&s, &m, true).n, 1);
}

// --- the member a slot takes ----------------------------------------------------------------

static void takes(void) {
    // The city on the left and pollen on the right; the middle is empty.
    StatusRowSlot slots[3];
    StatusSlotMeasure m[3];
    slot(&slots[0], SLOT_TEXT, STATUS_ICON_NONE, "Frankfurt am Main");
    slot(&slots[1], SLOT_EMPTY, STATUS_ICON_NONE, "");
    slot(&slots[2], SLOT_TEXT, STATUS_ICON_POLLEN, "2-3");
    m[0] = full(&slots[0], 0);
    m[1] = full(&slots[1], 0);
    m[2] = full(&slots[2], ICON_W);
    OdSideIn sides[2];
    StatusOdFamilies f;
    OdLayout out;

    // A quiet bar is the plain row: every slot whole, its text untouched.
    no_items(sides);
    lay_out(slots, m, sides, false, &f, &out);
    expect("quiet: the city whole", out.variant[0], 0);
    expect("quiet: the city shows", out.place[0].visible, 1);
    expect_str("quiet: its text", slots[0].text, "Frankfurt am Main");

    // An item on the left: the city takes the widest rung that fits beside it, its text and
    // its measure.
    add_item(sides, 0, OD_QUIET_TIME, 50);
    lay_out(slots, m, sides, false, &f, &out);
    expect("item: the city shows", out.place[0].visible, 1);
    expect("item: as its second rung", out.variant[0], 2);
    expect_str("item: its text", slots[0].text, "Frankfurt a. M.");
    expect("item: its measure", m[0].text_w, 15 * CHAR_W);
    expect("item: the right slot shows", out.place[2].visible, 1);
    expect_str("item: the right slot's text", slots[2].text, "2-3");

    // A wider item: no rung fits, so the full name ellipsizes, the place giving its width.
    slot(&slots[0], SLOT_TEXT, STATUS_ICON_NONE, "Frankfurt am Main");
    m[0] = full(&slots[0], 0);
    no_items(sides);
    add_item(sides, 0, OD_QUIET_TIME, 70);
    lay_out(slots, m, sides, false, &f, &out);
    expect("wide item: the city shows", out.place[0].visible, 1);
    expect("wide item: its elastic name", out.variant[0], 3);
    expect_str("wide item: its text", slots[0].text, "Frankfurt am Main");
    expect("wide item: ellipsized to its room", out.place[0].text_w, 79);
}

#if defined(WW_HIGH_LOW)
// --- Today's high and low (emery) -------------------------------------------------------------

#define HI "\x11"
#define LO "\x12"

// Slot `s` holding Today's high and low's `text`, settled as status_row.c resolve_slot settles
// it (status_text_marks.h status_slot_swap_form): its high alone as its short form, and its own
// bit.
static void high_low_slot(StatusRowSlot *s, const char *text) {
    slot(s, SLOT_TEXT, STATUS_ICON_TEMP, text);
    s->own = status_slot_swap_form(s->slot.kind, s->text, s->alt, sizeof(s->alt));
}

// The city on the left, nothing in the middle, Today's high and low ("▲21 | ▼11", spaced) on the
// right, and an item `item_w` px wide on the right side, laid out.
static void high_low_bar(StatusRowSlot slots[3], StatusSlotMeasure m[3], int16_t item_w,
                         StatusOdFamilies *f, OdLayout *out) {
    slot(&slots[0], SLOT_TEXT, STATUS_ICON_NONE, "Frankfurt am Main");
    slot(&slots[1], SLOT_EMPTY, STATUS_ICON_NONE, "");
    high_low_slot(&slots[2], HI "21 | " LO "11");
    for (int i = 0; i < 3; i++) { m[i] = full(&slots[i], i == 2 ? ICON_W : 0); }
    OdSideIn sides[2];
    no_items(sides);
    add_item(sides, 1, OD_QUIET_TIME, item_w);
    lay_out(slots, m, sides, false, f, out);
}

// Its family ends with its high alone, after the temperature's steps, the short form it brought
// never first (status_short_text.h): beside a narrow item the pair drops its spaces and keeps its
// low, and beside one that leaves it the room of its high alone, it takes that, its text and its
// measure, its place as wide as the high alone.
static void high_and_low(void) {
    StatusRowSlot s;
    high_low_slot(&s, HI "21 | " LO "11");
    expect_str("its short form: the high alone", s.alt, HI "21");
    expect("its own bit: it keeps its low wherever its own text fits", s.own, 1);
    StatusSlotMeasure m = full(&s, ICON_W);
    OdSlotIn in = family_of(&s, &m, false);
    expect("high low: two members", in.n, 3);
    expect("high low: its spaces dropped", in.m[1].text_w, 7 * CHAR_W);
    expect("high low: its high alone last", in.m[2].text_w, 3 * CHAR_W);

    StatusRowSlot slots[3];
    StatusSlotMeasure ms[3];
    StatusOdFamilies f;
    OdLayout out;
    high_low_bar(slots, ms, 16, &f, &out);
    expect("a narrow item: the pair keeps its low", out.variant[2], 1);
    expect_str("a narrow item: its text", slots[2].text, HI "21|" LO "11");
    high_low_bar(slots, ms, 30, &f, &out);
    expect("a wider item: the pair shows", out.place[2].visible && out.place[2].text_visible, 1);
    expect("a wider item: as its high alone", out.variant[2], 2);
    expect_str("a wider item: its text", slots[2].text, HI "21");
    expect("a wider item: its measure", ms[2].text_w, 3 * CHAR_W);
    expect("a wider item: its place as wide as the high alone", out.place[2].text_w, 3 * CHAR_W);
}
#endif

int main(void) {
    families();
    takes();
#if defined(WW_HIGH_LOW)
    high_and_low();
#endif
    if (s_failures) {
        printf("status_on_demand_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("status_on_demand_test OK\n");
    return 0;
}
