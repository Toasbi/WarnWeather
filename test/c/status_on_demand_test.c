// The slots' side of a bar's On demand layout (layers/status_on_demand_slots.h), as
// status_on_demand.c status_on_demand_layout runs it once a side has an item: the short family
// each slot brings to the make-room ladder (status_od_family), the layout the engine makes of
// them (appendix/on_demand.c od_layout), and the member each slot then takes, its text and its
// measure (status_od_take). The text is measured in a fake font, CHAR_W px a code point
// (status_row_text_w below, which the header measures with in place of status_row.c's).
//
// scripts/test-c.sh builds it twice: as the 64 KB watches have On demand, and as emery has it,
// with the countdown alerts (WW_COUNTDOWNS), whose bars fit their countdowns first
// (countdown.h countdown_fit) at the widths status_row.c cd_set_name sets, faked here as
// countdown_test.c fakes them.
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include <pebble.h>
#include "c/layers/status_on_demand_slots.h"

static int s_failures = 0;

static void expect(const char *name, long got, long want) {
    if (got != want) {
        printf("FAIL %s: got %ld want %ld\n", name, got, want);
        s_failures++;
    }
}

static void expect_str(const char *name, const char *got, const char *want) {
    if (strcmp(got, want) != 0) {
        printf("FAIL %s: got \"%s\" want \"%s\"\n", name, got, want);
        s_failures++;
    }
}

// Emery's row: 200 px less the 2 px margins. The engine takes the width as given, so the
// 64 KB build lays the same bars out.
#define ROW_W 196
#define CHAR_W 6
#define ICON_W 14
// The wind arrow's lane (status_row.c measure_slot reserves ARROW_H, 10 px on emery).
#define ARROW_LANE 10

// The fake font: CHAR_W px a code point, whichever of the row's two fonts.
int16_t status_row_text_w(const char *text, GFont font, int16_t content_w, int16_t h) {
    (void)font;
    (void)content_w;
    (void)h;
    int n = 0;
    for (const unsigned char *p = (const unsigned char *)text; *p; p++) {
        if ((*p & 0xC0) != 0x80) { n++; }
    }
    return (int16_t)(n * CHAR_W);
}

static const StatusOnDemandEnv s_env = { .band = { { 0, 0 }, { ROW_W + 4, 24 } }, .bar = 0 };

// Slot `s` showing `text` as a slot of `kind` / `icon`, with nothing else: no short form of its
// own, no wind direction, no merged alert, the regular font, and no countdown.
static void slot(StatusRowSlot *s, uint8_t kind, uint8_t icon, const char *text) {
    memset(s, 0, sizeof(*s));
    s->slot.kind = kind;
    s->slot.icon = icon;
    snprintf(s->text, sizeof(s->text), "%s", text);
    s->dir = -1;
    s->merged_item = -1;
#if defined(WW_COUNTDOWNS)
    s->cd_name = COUNTDOWN_NAME_WHOLE;
#endif
}

// Its full measure as status_row.c measure_slot takes it: its icon `icon_w` px wide, its text in
// the fake font, and the wind arrow's lane where it has a direction.
static StatusSlotMeasure full(const StatusRowSlot *s, int16_t icon_w) {
    StatusSlotMeasure m = { 0 };
    m.icon_w = icon_w;
    m.text_w = status_row_text_w(s->text, NULL, ROW_W, 0);
    m.present = icon_w > 0 || m.text_w > 0;
    m.suffix_w = s->dir >= 0 ? ARROW_LANE : 0;
    return m;
}

// No items on either side.
static void no_items(OdSideIn sides[2]) {
    memset(sides, 0, 2 * sizeof(*sides));
}

// One item `w` px wide on side `d` (0 left, 1 right), at every look, beside what is there.
static void add_item(OdSideIn sides[2], int d, uint8_t rank, int16_t w) {
    OdSideIn *s = &sides[d];
    s->rank[s->n] = rank;
    for (int lane = 0; lane < OD_LANES; lane++) { s->w[lane][s->n] = w; }
    s->n++;
}

// The bar laid out as status_on_demand_layout lays it out once a side has an item: the slots'
// families into `f`, the engine's layout into `out`, then each slot that draws a short member
// takes it, its text and its measure written back over `slots` and `m`. No rain alert takes a
// slot and no Battery item stands in here: the engine's own suites hold those.
static void lay_out(StatusRowSlot slots[3], StatusSlotMeasure m[3], const OdSideIn sides[2],
                    bool charging, StatusOdFamilies *f, OdLayout *out) {
    f->charging = charging;
    for (int i = 0; i < 3; i++) { status_od_family(f, i, &slots[i], &m[i], &s_env, ROW_W); }
    const int8_t bleed[2] = { 0, 0 };
    od_layout(ROW_W, f->in, sides, bleed, 0, out);
    for (int i = 0; i < 3; i++) {
        uint8_t v = out->variant[i];
        if (v == 0 || v >= f->in[i].n) { continue; }
        status_od_take(f, i, v, &slots[i], &m[i]);
    }
}

// Slot i's family alone, as status_od_family measures it.
static OdSlotIn family_of(const StatusRowSlot *s, const StatusSlotMeasure *m, bool charging) {
    StatusOdFamilies f;
    f.charging = charging;
    status_od_family(&f, 0, s, m, &s_env, ROW_W);
    return f.in[0];
}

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

#if defined(WW_COUNTDOWNS)
// --- countdowns (emery) -----------------------------------------------------------------------

#define CD_ICON_W 14
#define ARROW_H 10   // status_row.c's on emery

// What cd_set_name measures with, faked as countdown_test.c fakes it: a name character CHAR_W
// px, its "…" 4 px, and the countdown's text without its name `rest` px, 3 px beside the name.
typedef struct {
    const CountdownRow *row;
    StatusRowSlot *slots;
    int16_t rest[3];
} CdFake;

static int16_t cd_text_w(const CdFake *f, int i, int name) {
    if (name == 0) { return f->rest[i]; }
    return (int16_t)(f->rest[i] + 3 + CHAR_W * name + (name < f->row->chars[i] ? 4 : 0));
}

// countdown.h CountdownSetName, as status_row.c cd_set_name sets slot i: a stand-in's text and,
// without its name, its floor; or the countdown after the slot's text, at the end of its suffix
// lane, after the wind arrow or an icon with no text beside it.
static void cd_set_name(void *ctx, int i, int name, StatusSlotMeasure *m) {
    CdFake *f = ctx;
    StatusRowSlot *s = &f->slots[i];
    const int16_t w = cd_text_w(f, i, name);
    s->cd_name = (int8_t)name;
    if (s->slot.kind == COUNTDOWN_SLOT_KIND) {
        m->text_w = w;
        m->present = m->icon_w > 0 || w > 0;
        if (name == 0 && f->row->chars[i] > 0) { s->cd_floor_w = w; }
        return;
    }
    const int lead = s->dir >= 0 ? ARROW_H + STATUS_ROW_ICON_TEXT_GAP
        : m->text_w == 0 && m->icon_w > 0 ? STATUS_ROW_ICON_TEXT_GAP : 0;
    s->tail_w = status_group_w(CD_ICON_W, w, 0);
    m->suffix_w = (int16_t)(lead + s->tail_w);
}

// The slot codes of a list ticked in this order: 1 left, 2 middle, 3 right.
#define TICKS(a, b, c) ((uint8_t)((a) | ((b) << 2) | ((c) << 4)))

// Item J's bar: Timer in place of the left slot's text, ticked for the left and then the
// middle, and Calendar after the middle slot's own text ("2-3", which has no short member),
// ticked for the middle and then the left, both fitted as the plain row has room for them.
// The right slot is empty.
static const CountdownRow ITEM_J = { .held = { 1, 2, 0 },
                                     .slots = { TICKS(1, 2, 0), TICKS(2, 1, 0), 0 },
                                     .chars = { 5, 19, 0 } };

static void item_j_bar(StatusRowSlot slots[3], StatusSlotMeasure m[3], CdFake *fake) {
    slot(&slots[0], COUNTDOWN_SLOT_KIND, STATUS_ICON_NONE, "");
    slot(&slots[1], SLOT_TEXT, STATUS_ICON_POLLEN, "2-3");
    slot(&slots[2], SLOT_EMPTY, STATUS_ICON_NONE, "");
    m[0] = full(&slots[0], CD_ICON_W);
    m[1] = full(&slots[1], 16);
    m[2] = full(&slots[2], 0);
    *fake = (CdFake) { .row = &ITEM_J, .slots = slots, .rest = { 24, 18, 0 } };
    countdown_fit(&ITEM_J, ROW_W, m, cd_set_name, fake);
}

// A roomier bar: Calendar, its whole name 8 characters, after the middle slot's "2-3", and
// nothing else.
static const CountdownRow CALENDAR = { .held = { 0, 1, 0 }, .slots = { 0, TICKS(2, 0, 0), 0 },
                                       .chars = { 0, 8, 0 } };

static void calendar_bar(StatusRowSlot slots[3], StatusSlotMeasure m[3], CdFake *fake) {
    slot(&slots[0], SLOT_EMPTY, STATUS_ICON_NONE, "");
    slot(&slots[1], SLOT_TEXT, STATUS_ICON_POLLEN, "2-3");
    slot(&slots[2], SLOT_EMPTY, STATUS_ICON_NONE, "");
    m[0] = full(&slots[0], 0);
    m[1] = full(&slots[1], 16);
    m[2] = full(&slots[2], 0);
    *fake = (CdFake) { .row = &CALENDAR, .slots = slots, .rest = { 0, 18, 0 } };
    countdown_fit(&CALENDAR, ROW_W, m, cd_set_name, fake);
}

static void countdowns(void) {
    StatusRowSlot slots[3];
    StatusSlotMeasure m[3];
    CdFake fake;
    OdSideIn sides[2];
    StatusOdFamilies f;
    OdLayout out;

    item_j_bar(slots, m, &fake);
    expect("fit: Timer's name whole", slots[0].cd_name, 5);
    expect("fit: Calendar's name shortened beside it", slots[1].cd_name, 5);
    const int16_t calendar_w = slots[1].tail_w;

    // A countdown that stands in for its slot: its full form, then the same form elastic down to
    // its text without the name.
    OdSlotIn in = family_of(&slots[0], &m[0], false);
    expect("stand-in: one member", in.n, 2);
    expect("stand-in: the full form again", in.m[1].text_w, m[0].text_w);
    expect("stand-in: elastic down to its floor", in.floor_w, slots[0].cd_floor_w);
    expect("stand-in: the floor is its text without the name", slots[0].cd_floor_w, 24);

    // A quiet bar: both countdowns as the fit left them.
    no_items(sides);
    lay_out(slots, m, sides, false, &f, &out);
    expect("quiet: Timer shows", out.place[0].visible, 1);
    expect("quiet: the middle shows", out.place[1].visible, 1);
    expect("quiet: Calendar keeps its name", slots[1].cd_name, 5);
    expect("quiet: and its width", slots[1].tail_w, calendar_w);

    // An item that fits beside a countdown after the slot's text: nothing gives way.
    calendar_bar(slots, m, &fake);
    expect("roomy fit: Calendar's name whole", slots[1].cd_name, 8);
    no_items(sides);
    add_item(sides, 1, OD_UV, 14);
    lay_out(slots, m, sides, false, &f, &out);
    expect("roomy: the middle whole", out.variant[1], 0);
    expect("roomy: the middle shows", out.place[1].visible, 1);
    expect("roomy: Calendar keeps its name", slots[1].cd_name, 8);

    // A wider item on the left: Timer's name gives way, down to its text alone, as the
    // stand-in's elastic member (status_row.c then shortens the name to the room it is given).
    item_j_bar(slots, m, &fake);
    no_items(sides);
    add_item(sides, 0, OD_QUIET_TIME, 14);
    lay_out(slots, m, sides, false, &f, &out);
    expect("left item: Timer shows", out.place[0].visible, 1);
    expect("left item: Timer short", out.variant[0], 1);
    expect("left item: its text narrower", out.place[0].text_w < m[0].text_w, 1);
    expect("left item: the middle shows", out.place[1].visible, 1);
}
#endif

int main(void) {
    families();
    takes();
#if defined(WW_COUNTDOWNS)
    countdowns();
#endif
    if (s_failures) {
        printf("status_on_demand_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("status_on_demand_test OK\n");
    return 0;
}
