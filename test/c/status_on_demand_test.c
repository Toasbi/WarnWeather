// The slots' side of a bar's On demand layout (layers/status_on_demand_slots.h), as
// status_on_demand.c status_on_demand_layout runs it once a side has an item: the short family
// each slot brings to the make-room ladder (status_od_family), then status_od_lay_out, the
// watch's own: the layout the engine makes of them (appendix/on_demand.c od_layout), and the
// member each slot then takes, its text and its measure (status_od_take). On emery, where that
// layout hides a slot, the countdowns after the slots' texts give their names up and the bar is
// laid out again, kept where that brings a slot back (status_od_nameless, status_od_gains; item J,
// ADR 0010's last amendment). The text is measured in a fake font, CHAR_W px a code point
// (status_row_text_w below, which the header measures with in place of status_row.c's).
//
// scripts/test-c.sh builds it twice: as the 64 KB watches have On demand, and as emery has it,
// with Today's high and low (WW_HIGH_LOW) and the countdown alerts (WW_COUNTDOWNS), whose bars fit
// their countdowns first
// (countdown.h countdown_fit), each measured as status_row.c cd_set_name measures it
// (status_row_slot.h status_row_cd_measure) in the fake font.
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

// No items on either side (and on emery the sides of a bar with none, for a call that only reads
// them).
#if defined(WW_COUNTDOWNS)
static const OdSideIn NO_ITEMS[2] = { { 0 }, { 0 } };
#endif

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
// families into `f`, then the watch's own status_od_lay_out: the engine's layout into `out` (on
// emery once more where the countdowns after the slots' texts give their names up, kept where that
// gains a slot), and each slot that draws a short member takes it, its text and its measure
// written back over `slots` and `m`. No rain alert takes a slot and no Battery item stands in
// here: the engine's own suites hold those.
static void lay_out(StatusRowSlot slots[3], StatusSlotMeasure m[3], const OdSideIn sides[2],
                    bool charging, StatusOdFamilies *f, OdLayout *out) {
    StatusOnDemandPass pass;
    f->charging = charging;
    for (int i = 0; i < 3; i++) { status_od_family(f, i, &slots[i], &m[i], &s_env, ROW_W); }
    memcpy(pass.sides, sides, sizeof(pass.sides));
    const int8_t bleed[2] = { 0, 0 };
    StatusSlotPlace places[3];
    status_od_lay_out(f, &pass, bleed, 0, ROW_W, slots, m, places);
    expect("the places are the layout's", memcmp(places, pass.layout.place, sizeof(places)), 0);
    *out = pass.layout;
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

// countdown.h CountdownSetName, as status_row.c cd_set_name sets slot i: the countdown's text at
// `name` characters measured in the fake font, then the watch's own measure of it
// (status_row_slot.h status_row_cd_measure).
static void cd_set_name(void *ctx, int i, int name, StatusSlotMeasure *m) {
    CdFake *f = ctx;
    status_row_cd_measure(&f->slots[i], m, name, cd_text_w(f, i, name), f->row->chars[i] > 0,
                          CD_ICON_W, ARROW_H);
}

// What the user sees of slot i's countdown after its text at `name` characters, in the fake font:
// its icon and its text.
static int16_t cd_shown_w(const CdFake *f, int i, int name) {
    return status_group_w(CD_ICON_W, cd_text_w(f, i, name), 0);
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

// A roomier bar: Calendar, its whole name 8 characters, after the middle slot's text (`icon`,
// `text`, `dir` its wind direction or -1), and nothing else.
static const CountdownRow CALENDAR = { .held = { 0, 1, 0 }, .slots = { 0, TICKS(2, 0, 0), 0 },
                                       .chars = { 0, 8, 0 } };

// ... its icon drawn `icon_w` px wide: 0 for a slot whose Icon is None, which keeps its own icon
// (its short forms are that icon's) but draws none (status_line.c: the drawn id 0).
static void calendar_bar_drawn(StatusRowSlot slots[3], StatusSlotMeasure m[3], CdFake *fake,
                               uint8_t icon, int16_t icon_w, const char *text, int8_t dir) {
    slot(&slots[0], SLOT_EMPTY, STATUS_ICON_NONE, "");
    slot(&slots[1], SLOT_TEXT, icon, text);
    slots[1].dir = dir;
    slot(&slots[2], SLOT_EMPTY, STATUS_ICON_NONE, "");
    m[0] = full(&slots[0], 0);
    m[1] = full(&slots[1], icon_w);
    m[2] = full(&slots[2], 0);
    *fake = (CdFake) { .row = &CALENDAR, .slots = slots, .rest = { 0, 18, 0 } };
    countdown_fit(&CALENDAR, ROW_W, m, cd_set_name, fake);
}

// ... its icon, where it has one, drawn 16 px wide.
static void calendar_bar(StatusRowSlot slots[3], StatusSlotMeasure m[3], CdFake *fake,
                         uint8_t icon, const char *text, int8_t dir) {
    calendar_bar_drawn(slots, m, fake, icon, icon == STATUS_ICON_NONE ? 0 : 16, text, dir);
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
    calendar_bar(slots, m, &fake, STATUS_ICON_POLLEN, "2-3", -1);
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

// --- a countdown after the text gives up its name before a slot hides (item J) --------------

// The bar as it was laid out before the countdowns gave their names up for it: once, with the
// families status_od_family builds.
static void lay_out_once(StatusRowSlot slots[3], StatusSlotMeasure m[3], const OdSideIn sides[2],
                         StatusOdFamilies *f, OdLayout *out) {
    f->charging = false;
    for (int i = 0; i < 3; i++) { status_od_family(f, i, &slots[i], &m[i], &s_env, ROW_W); }
    const int8_t bleed[2] = { 0, 0 };
    od_layout(ROW_W, f->in, sides, bleed, 0, out);
    for (int i = 0; i < 3; i++) {
        uint8_t v = out->variant[i];
        if (v == 0 || v >= f->in[i].n) { continue; }
        status_od_take(f, i, v, &slots[i], &m[i]);
    }
}

// A slot's countdown after its text took its member without the name: none drawn, the countdown
// at its width without one, where its slot's measure ends (after `lead`, the wind arrow's lane).
static void expect_nameless(const char *name, const StatusRowSlot *s, const StatusSlotMeasure *m,
                            int16_t lead) {
    char label[96];
    snprintf(label, sizeof(label), "%s: the countdown draws no name", name);
    expect(label, s->cd_name, 0);
    snprintf(label, sizeof(label), "%s: at its width without one", name);
    expect(label, s->tail_w, s->tail_floor_w);
    snprintf(label, sizeof(label), "%s: its slot's measure ends with it", name);
    expect(label, m->suffix_w, lead + s->tail_floor_w);
}

static void item_j(void) {
    StatusRowSlot slots[3];
    StatusSlotMeasure m[3];
    CdFake fake;
    OdSideIn sides[2];
    StatusOdFamilies f;
    OdLayout out;

    // An item on the right: laid out once, the ladder hides the middle, its text and Calendar
    // with it.
    item_j_bar(slots, m, &fake);
    no_items(sides);
    add_item(sides, 1, OD_UV, 14);
    lay_out_once(slots, m, sides, &f, &out);
    expect("before: the middle hides", out.place[1].visible, 0);
    // So Calendar gives its name up: the middle's family gets its text again, Calendar with its
    // time alone.
    item_j_bar(slots, m, &fake);
    const int16_t name_w = (int16_t)(slots[1].tail_w - slots[1].tail_floor_w);
    expect("fit: Calendar without its name is its time alone", slots[1].tail_floor_w,
           status_group_w(CD_ICON_W, 18, 0));
    lay_out_once(slots, m, sides, &f, &out);
    item_j_bar(slots, m, &fake);
    expect("the names give way", status_od_nameless(&f, slots, sides, &out), 1);
    expect("the middle's family: one member", f.in[1].n, 2);
    expect("its full form keeps the name", f.in[1].m[0].suffix_w, m[1].suffix_w);
    expect("then the same text", f.in[1].m[1].text_w, m[1].text_w);
    expect("without the name", f.in[1].m[1].suffix_w, m[1].suffix_w - name_w);
    expect("Timer's family as it was", f.in[0].n, 2);

    // Laid out again with it, the middle shows, its own text whole, and Calendar its time.
    item_j_bar(slots, m, &fake);
    lay_out(slots, m, sides, false, &f, &out);
    expect("right item: Timer shows", out.place[0].visible, 1);
    expect("right item: the middle shows", out.place[1].visible, 1);
    expect("right item: as its member without the name", out.variant[1], 1);
    expect_str("right item: its own text", slots[1].text, "2-3");
    expect_nameless("right item", &slots[1], &m[1], 0);

    // An item on the left: laid out once, Timer hides, a countdown too, while Calendar keeps its
    // name. With the name given up, the middle makes room for Timer.
    item_j_bar(slots, m, &fake);
    no_items(sides);
    add_item(sides, 0, OD_QUIET_TIME, 40);
    lay_out_once(slots, m, sides, &f, &out);
    expect("before: Timer hides", out.place[0].visible, 0);
    expect("before: Calendar keeps its name", slots[1].cd_name, 5);
    item_j_bar(slots, m, &fake);
    lay_out(slots, m, sides, false, &f, &out);
    expect("left item: Timer shows", out.place[0].visible, 1);
    expect("left item: the middle shows", out.place[1].visible, 1);
    expect_str("left item: its own text", slots[1].text, "2-3");
    expect_nameless("left item", &slots[1], &m[1], 0);
    // A narrower item leaves Timer room as it is: laid out once, Calendar keeps its name.
    item_j_bar(slots, m, &fake);
    no_items(sides);
    add_item(sides, 0, OD_QUIET_TIME, 30);
    lay_out(slots, m, sides, false, &f, &out);
    expect("narrower left item: Timer shows", out.place[0].visible, 1);
    expect("narrower left item: Calendar keeps its name", slots[1].cd_name, 5);

    // Too wide an item for the middle even so: it hides, Calendar with it.
    item_j_bar(slots, m, &fake);
    no_items(sides);
    add_item(sides, 1, OD_UV, 100);
    lay_out(slots, m, sides, false, &f, &out);
    expect("wide item: Timer shows", out.place[0].visible, 1);
    expect("wide item: the middle hides", out.place[1].visible, 0);

    // Two items, one on each side: laid out once, the middle hides. With Calendar's name given
    // up, it shows, Timer shortened beside it.
    item_j_bar(slots, m, &fake);
    no_items(sides);
    add_item(sides, 0, OD_QUIET_TIME, 20);
    add_item(sides, 1, OD_UV, 14);
    lay_out_once(slots, m, sides, &f, &out);
    expect("two items, before: Timer shows", out.place[0].visible, 1);
    expect("two items, before: the middle hides", out.place[1].visible, 0);
    item_j_bar(slots, m, &fake);
    lay_out(slots, m, sides, false, &f, &out);
    expect("two items: Timer shows", out.place[0].visible, 1);
    expect("two items: the middle shows", out.place[1].visible, 1);
    expect("two items: both items", out.n[0] + out.n[1], 2);
    expect_str("two items: its own text", slots[1].text, "2-3");
    expect_nameless("two items", &slots[1], &m[1], 0);
    // Wider ones: laid out once, Timer hides and the middle shows. Without Calendar's name the
    // bar would show Timer and hide the middle instead, which gains no slot, so it stays as it
    // was, Calendar's name and all.
    item_j_bar(slots, m, &fake);
    no_items(sides);
    add_item(sides, 0, OD_QUIET_TIME, 36);
    add_item(sides, 1, OD_UV, 30);
    lay_out_once(slots, m, sides, &f, &out);
    expect("wider two items, before: Timer hides", out.place[0].visible, 0);
    expect("wider two items, before: the middle shows", out.place[1].visible, 1);
    item_j_bar(slots, m, &fake);
    lay_out_once(slots, m, sides, &f, &out);
    item_j_bar(slots, m, &fake);
    expect("wider two items: the names would give way",
           status_od_nameless(&f, slots, sides, &out), 1);
    OdLayout again;
    const int8_t bleed[2] = { 0, 0 };
    od_layout(ROW_W, f.in, sides, bleed, 0, &again);
    expect("wider two items, again: Timer would show", again.place[0].visible, 1);
    expect("wider two items, again: the middle would hide", again.place[1].visible, 0);
    expect("wider two items: no slot gained", status_od_gains(&out, &again), 0);
    item_j_bar(slots, m, &fake);
    lay_out(slots, m, sides, false, &f, &out);
    expect("wider two items: Timer hides", out.place[0].visible, 0);
    expect("wider two items: the middle shows", out.place[1].visible, 1);
    expect("wider two items: whole", out.variant[1], 0);
    expect("wider two items: Calendar keeps its name", slots[1].cd_name, 5);

    // The control: Calendar fitted without its name has none to give, so the bar is laid out
    // once, as before.
    item_j_bar(slots, m, &fake);
    cd_set_name(&fake, 1, 0, &m[1]);
    no_items(sides);
    add_item(sides, 1, OD_UV, 14);
    lay_out(slots, m, sides, false, &f, &out);
    expect("control right: the middle shows", out.place[1].visible, 1);
    expect("control right: whole", out.variant[1], 0);
    item_j_bar(slots, m, &fake);
    cd_set_name(&fake, 1, 0, &m[1]);
    no_items(sides);
    add_item(sides, 0, OD_QUIET_TIME, 30);
    lay_out(slots, m, sides, false, &f, &out);
    expect("control left: Timer shows", out.place[0].visible, 1);

    // Calendar, its width without its name never measured, keeps the width it was fitted at: the
    // bar is laid out once, and the middle hides rather than show Calendar without its time.
    item_j_bar(slots, m, &fake);
    const int16_t fitted_w = slots[1].tail_w;
    slots[1].tail_floor_w = 0;
    no_items(sides);
    add_item(sides, 1, OD_UV, 14);
    lay_out(slots, m, sides, false, &f, &out);
    expect("no width without the name: the middle hides", out.place[1].visible, 0);
    expect("no width without the name: Calendar as fitted", slots[1].tail_w, fitted_w);
}

// The member without the name, slot by slot: after the slot's own short members (m[] has room
// for one more than any family), but for the city's elastic name, which drops it itself.
static void nameless_members(void) {
    StatusRowSlot slots[3];
    StatusSlotMeasure m[3];
    CdFake fake;
    StatusOdFamilies f;
    OdLayout hidden;   // a layout that hides every slot
    memset(&hidden, 0, sizeof(hidden));
    hidden.plain = 7;   // ... where the plain row shows them all

    // A reading that drops its unit: "12", Calendar named, then "12" without the name.
    calendar_bar(slots, m, &fake, STATUS_ICON_TEMP, "12\xC2\xB0", -1);
    const int16_t named = slots[1].tail_w;
    const int16_t nameless = slots[1].tail_floor_w;
    f.charging = false;
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], &s_env, ROW_W); }
    expect("temp: \"12\" alone", f.in[1].n, 2);
    expect("temp: the names give way",
           status_od_nameless(&f, slots, NO_ITEMS, &hidden), 1);
    expect("temp: then two members", f.in[1].n, 3);
    expect("temp: \"12\" with the name", f.in[1].m[1].suffix_w, named);
    expect("temp: then \"12\" again", f.in[1].m[2].text_w, 12);
    expect("temp: without it", f.in[1].m[2].suffix_w, nameless);
    // The slot that takes it draws "12" and Calendar's time alone.
    status_od_take(&f, 1, 2, &slots[1], &m[1]);
    expect_str("temp: takes \"12\"", slots[1].text, "12");
    expect_nameless("temp", &slots[1], &m[1], 0);

    // The wind pair with its arrow, a full family: "12/30" without the arrow keeps Calendar's
    // name, and "12/30" without either comes after it.
    calendar_bar(slots, m, &fake, STATUS_ICON_WIND, "12 / 30kph", 4);
    const int16_t lead = ARROW_H + STATUS_ROW_ICON_TEXT_GAP;
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], &s_env, ROW_W); }
    expect("wind: three members", f.in[1].n, OD_VARIANTS);
    expect("wind: the names give way",
           status_od_nameless(&f, slots, NO_ITEMS, &hidden), 1);
    expect("wind: then four", f.in[1].n, OD_MEMBERS);
    expect("wind: \"12/30kph\" keeps the arrow and the name", f.in[1].m[1].suffix_w,
           lead + slots[1].tail_w);
    expect("wind: so does \"12/30\"", f.in[1].m[2].suffix_w, lead + slots[1].tail_w);
    expect("wind: \"12/30\" without the arrow keeps the name", f.in[1].m[3].suffix_w,
           slots[1].tail_w);
    expect("wind: the last drops both", f.in[1].m[4].suffix_w, slots[1].tail_floor_w);
    status_od_take(&f, 1, 4, &slots[1], &m[1]);
    expect_str("wind: takes \"12/30\"", slots[1].text, "12/30");
    expect_nameless("wind", &slots[1], &m[1], 0);
    calendar_bar(slots, m, &fake, STATUS_ICON_WIND, "12 / 30kph", 4);
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], &s_env, ROW_W); }
    status_od_nameless(&f, slots, NO_ITEMS, &hidden);
    status_od_take(&f, 1, 3, &slots[1], &m[1]);
    expect_str("wind: \"12/30\" without the arrow", slots[1].text, "12/30");
    expect("wind: keeps the name", slots[1].cd_name, 8);

    // The city's elastic name stays last, and drops the name itself; its floor stays.
    calendar_bar(slots, m, &fake, STATUS_ICON_NONE, "Frankfurt am Main", -1);
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], &s_env, ROW_W); }
    expect("city: the names give way",
           status_od_nameless(&f, slots, NO_ITEMS, &hidden), 1);
    expect("city: three members", f.in[1].n, OD_VARIANTS);
    expect("city: the rungs keep the name", f.in[1].m[2].suffix_w, slots[1].tail_w);
    expect("city: the elastic name drops it", f.in[1].m[3].suffix_w, slots[1].tail_floor_w);
    expect("city: its floor", f.in[1].floor_w, 4 * CHAR_W);
    // Given back where the second layout gains nothing (status_od_name_back): the elastic name has
    // its width with the name again, and the city drawn so keeps Calendar's name.
    status_od_name_back(&f, slots);
    expect("city given back: the elastic name with it", f.in[1].m[3].suffix_w, slots[1].tail_w);
    expect("city given back: no member without it", f.nameless[1], 0);
    status_od_take(&f, 1, 3, &slots[1], &m[1]);
    expect("city given back: Calendar keeps its name", slots[1].cd_name, 8);

    // None where no countdown after a slot's text has a name to give: a stand-in (Timer's), or
    // one fitted without it.
    item_j_bar(slots, m, &fake);
    cd_set_name(&fake, 1, 0, &m[1]);
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], &s_env, ROW_W); }
    expect("no name to give: laid out once",
           status_od_nameless(&f, slots, NO_ITEMS, &hidden), 0);
    expect("no name to give: Timer's family", f.in[0].n, 2);
    expect("no name to give: the middle's", f.in[1].n, 1);

    // Nor where no width without the name was measured (status_row_slot.h status_row_cd_measure
    // takes it at the fit's first measure): giving the name up would give the time up with it.
    calendar_bar(slots, m, &fake, STATUS_ICON_TEMP, "12\xC2\xB0", -1);
    slots[1].tail_floor_w = 0;
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], &s_env, ROW_W); }
    expect("no width without the name: laid out once",
           status_od_nameless(&f, slots, NO_ITEMS, &hidden), 0);
    expect("no width without the name: the family as it was", f.in[1].n, 2);
}

// Calendar with a 2-character name ("Dr"), after the middle slot's text and nothing else.
static const CountdownRow CALENDAR_DR = { .held = { 0, 1, 0 },
                                          .slots = { 0, TICKS(2, 0, 0), 0 },
                                          .chars = { 0, 2, 0 } };

// The middle's member once the names gave way (status_od_nameless), beside an item `w` px wide
// on the right: the widest that fits, and one that keeps Calendar's name before any without it.
static uint8_t nameless_pick(StatusRowSlot slots[3], StatusSlotMeasure m[3], int16_t w) {
    StatusOdFamilies f;
    OdLayout hidden;   // a layout that hides every slot
    memset(&hidden, 0, sizeof(hidden));
    hidden.plain = 7;   // ... where the plain row shows them all
    f.charging = false;
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], &s_env, ROW_W); }
    status_od_nameless(&f, slots, NO_ITEMS, &hidden);
    OdSideIn sides[2];
    no_items(sides);
    add_item(sides, 1, OD_UV, w);
    const int8_t bleed[2] = { 0, 0 };
    OdLayout out;
    od_layout(ROW_W, f.in, sides, bleed, 0, &out);
    const uint8_t v = out.variant[1];
    if (out.place[1].visible && v > 0) { status_od_take(&f, 1, v, &slots[1], &m[1]); }
    return v;
}

static void nameless_picks(void) {
    StatusRowSlot slots[3];
    StatusSlotMeasure m[3];
    CdFake fake;

    // The wind: "12/30" without the arrow but with Calendar's name where it fits, then without
    // the name.
    calendar_bar(slots, m, &fake, STATUS_ICON_WIND, "12 / 30kph", 4);
    expect("wind beside 20 px: \"12/30\" without the arrow", nameless_pick(slots, m, 20), 3);
    expect("wind beside 20 px: with the name", slots[1].cd_name, 8);
    calendar_bar(slots, m, &fake, STATUS_ICON_WIND, "12 / 30kph", 4);
    expect("wind beside 26 px: the last member", nameless_pick(slots, m, 26), 4);
    expect("wind beside 26 px: without the name", slots[1].cd_name, 0);

    // The city with a short name after it: its rung with "Dr" where it fits, not its full name
    // whole without "Dr", which measures wider; the full name only ellipsized, below the rung.
    slot(&slots[0], SLOT_EMPTY, STATUS_ICON_NONE, "");
    slot(&slots[1], SLOT_TEXT, STATUS_ICON_NONE, "Sankt Peter-Ording");
    slot(&slots[2], SLOT_EMPTY, STATUS_ICON_NONE, "");
    StatusSlotMeasure plain[3] = { full(&slots[0], 0), full(&slots[1], 0), full(&slots[2], 0) };
    fake = (CdFake) { .row = &CALENDAR_DR, .slots = slots, .rest = { 0, 18, 0 } };
    countdown_fit(&CALENDAR_DR, ROW_W, plain, cd_set_name, &fake);
    const StatusRowSlot city[3] = { slots[0], slots[1], slots[2] };
    const StatusSlotMeasure city_m[3] = { plain[0], plain[1], plain[2] };
    expect("city: Calendar fits with \"Dr\"", slots[1].cd_name, 2);
    memcpy(m, city_m, sizeof(city_m));
    expect("city beside 16 px: its rung", nameless_pick(slots, m, 16), 1);
    expect_str("city beside 16 px: \"S. Peter-Ording\"", slots[1].text, "S. Peter-Ording");
    expect("city beside 16 px: with \"Dr\"", slots[1].cd_name, 2);
    memcpy(slots, city, sizeof(city));
    memcpy(m, city_m, sizeof(city_m));
    expect("city beside 24 px: its full name", nameless_pick(slots, m, 24), 2);
    expect("city beside 24 px: without \"Dr\"", slots[1].cd_name, 0);
}

// A condition shortened to its glyph alone keeps Calendar, after it, a gap away, as a glyph
// with no text beside it has it (status_row.c cd_set_name), and so does its member without the
// name; the full form, with its text, keeps Calendar right after the text.
static void glyph_alone(void) {
    StatusRowSlot slots[3];
    StatusSlotMeasure m[3];
    CdFake fake;
    StatusOdFamilies f;
    OdLayout hidden;   // a layout that hides every slot
    memset(&hidden, 0, sizeof(hidden));
    hidden.plain = 7;   // ... where the plain row shows them all
    calendar_bar(slots, m, &fake, STATUS_ICON_COND_RAIN, "Rain", -1);
    f.charging = false;
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], &s_env, ROW_W); }
    const OdSlotIn *in = &f.in[1];
    expect("glyph: its full form, Calendar after the text", in->m[0].suffix_w, slots[1].tail_w);
    expect("glyph: then the glyph alone", in->n, 2);
    expect("glyph alone: no text", in->m[1].text_w, 0);
    expect("glyph alone: Calendar a gap after it", in->m[1].suffix_w,
           STATUS_ROW_ICON_TEXT_GAP + slots[1].tail_w);
    // Where the row draws it: the countdown ends the suffix lane (status_row.c draw_tail).
    const StatusSlotMeasure alone[3] = { { 0 }, in->m[1], { 0 } };
    StatusSlotPlace places[3];
    status_row_layout(ROW_W, alone, places);
    expect("glyph alone: drawn a gap after the glyph",
           places[1].suffix_x + in->m[1].suffix_w - slots[1].tail_w,
           places[1].icon_x + in->m[1].icon_w + STATUS_ROW_ICON_TEXT_GAP);
    expect("glyph alone: the names give way",
           status_od_nameless(&f, slots, NO_ITEMS, &hidden), 1);
    expect("glyph alone without the name: a gap after it too", in->m[2].suffix_w,
           STATUS_ROW_ICON_TEXT_GAP + slots[1].tail_floor_w);
}

// On Icon None the Precipitation amount draws no glyph, so its glyph alone, its one short member,
// shows nothing, and nor would Calendar after it (status_row_layout.c fit_group). Its member
// without the name copies the full form instead, "4mm" with Calendar's time alone, which brings
// the slot back beside an item that hid it with the name.
static void glyph_none(void) {
    StatusRowSlot slots[3];
    StatusSlotMeasure m[3];
    CdFake fake;
    StatusOdFamilies f;
    OdLayout hidden;   // a layout that hides every slot
    memset(&hidden, 0, sizeof(hidden));
    hidden.plain = 7;   // ... where the plain row shows them all
    calendar_bar_drawn(slots, m, &fake, STATUS_ICON_COND_RAIN, 0, "4mm", -1);
    f.charging = false;
    for (int i = 0; i < 3; i++) { status_od_family(&f, i, &slots[i], &m[i], &s_env, ROW_W); }
    const OdSlotIn *in = &f.in[1];
    StatusSlotPlace scratch;
    expect("none: then the glyph alone", in->n, 2);
    expect("none: which shows nothing", status_slot_place_at(&in->m[1], 0, ROW_W, &scratch), 0);
    expect("none: the names give way", status_od_nameless(&f, slots, NO_ITEMS, &hidden), 1);
    expect("none: a member more", in->n, 3);
    expect("none: the full form's text", in->m[2].text_w, 3 * CHAR_W);
    expect("none: without the name", in->m[2].suffix_w, slots[1].tail_floor_w);
    expect("none: which shows", status_slot_place_at(&in->m[2], 0, ROW_W, &scratch) > 0, 1);
    status_od_take(&f, 1, 2, &slots[1], &m[1]);
    expect_str("none: takes \"4mm\"", slots[1].text, "4mm");
    expect_nameless("none", &slots[1], &m[1], 0);

    // The first item on the right that hides the slot with Calendar's name leaves it room without.
    int shown = 0;
    for (int16_t w = 1; w < ROW_W && !shown; w++) {
        OdSideIn sides[2];
        OdLayout once, out;
        calendar_bar_drawn(slots, m, &fake, STATUS_ICON_COND_RAIN, 0, "4mm", -1);
        no_items(sides);
        add_item(sides, 1, OD_UV, w);
        lay_out_once(slots, m, sides, &f, &once);
        if (once.place[1].visible) { continue; }
        calendar_bar_drawn(slots, m, &fake, STATUS_ICON_COND_RAIN, 0, "4mm", -1);
        lay_out(slots, m, sides, false, &f, &out);
        shown = 1;
        expect("none beside an item: the slot shows", out.place[1].visible, 1);
        expect("none beside an item: as its member without the name", out.variant[1], 2);
        expect_str("none beside an item: \"4mm\"", slots[1].text, "4mm");
        expect_nameless("none beside an item", &slots[1], &m[1], 0);
    }
    expect("none: an item hides it with the name", shown, 1);
}

// Calendar after the right slot's text ("12°"), a date on the left and "Sunny" in the middle.
static const CountdownRow CALENDAR_RIGHT = { .held = { 0, 0, 1 },
                                             .slots = { 0, 0, TICKS(3, 0, 0) },
                                             .chars = { 0, 0, 8 } };

static void calendar_right_bar(StatusRowSlot slots[3], StatusSlotMeasure m[3], CdFake *fake) {
    slot(&slots[0], SLOT_TEXT, STATUS_ICON_NONE, "Mon 5 Dec");
    slot(&slots[1], SLOT_TEXT, STATUS_ICON_NONE, "Sunny");
    slot(&slots[2], SLOT_TEXT, STATUS_ICON_TEMP, "12\xC2\xB0");
    m[0] = full(&slots[0], 0);
    m[1] = full(&slots[1], 0);
    m[2] = full(&slots[2], 16);
    *fake = (CdFake) { .row = &CALENDAR_RIGHT, .slots = slots, .rest = { 0, 0, 18 } };
    countdown_fit(&CALENDAR_RIGHT, ROW_W, m, cd_set_name, fake);
}

// The slot of a side with no item stays whole whatever its family (on_demand.c conf_of), so its
// countdown's name gives way for nothing: no second layout.
static void side_without_items(void) {
    StatusRowSlot slots[3];
    StatusSlotMeasure m[3];
    CdFake fake;
    OdSideIn sides[2];
    StatusOdFamilies f;
    OdLayout once, out;

    // An item on the left hides the date; Calendar, on the right, has no item beside it.
    calendar_right_bar(slots, m, &fake);
    no_items(sides);
    add_item(sides, 0, OD_QUIET_TIME, 30);
    lay_out_once(slots, m, sides, &f, &once);
    expect("left item: the date hides", once.place[0].visible, 0);
    expect("left item: Calendar keeps its name", slots[2].cd_name, 3);
    calendar_right_bar(slots, m, &fake);
    lay_out_once(slots, m, sides, &f, &once);
    calendar_right_bar(slots, m, &fake);
    expect("left item: laid out once",
           status_od_nameless(&f, slots, sides, &once), 0);
    expect("left item: Calendar's family as it was", f.in[2].n, 2);
    calendar_right_bar(slots, m, &fake);
    lay_out(slots, m, sides, false, &f, &out);
    expect("left item: the layout as it was", memcmp(&once, &out, sizeof(out)), 0);
    // With an item on its side too, its slot can shorten, so the names give way.
    calendar_right_bar(slots, m, &fake);
    add_item(sides, 1, OD_UV, 14);
    lay_out_once(slots, m, sides, &f, &once);
    calendar_right_bar(slots, m, &fake);
    expect("an item on each side: the names give way",
           status_od_nameless(&f, slots, sides, &once), 1);
}

// --- the sweep ---------------------------------------------------------------------------------

// Item J's bar and the bars around it, under one item or two of every width, laid out as the watch
// lays them out (lay_out) and as they were laid out once (lay_out_once), and held to what the user
// sees:
//  - a bar that hides no slot the plain row shows lays out as it did;
//  - no countdown loses its time: one after a slot's text that shows is drawn at the width its
//    name and time take in the fake font (cd_shown_w), its time at least, inside its slot's suffix
//    lane, and a stand-in that shows keeps room for its time;
//  - nothing the bar showed is lost: every slot and item still shows, each side's look as long, and
//    a bar that lays out otherwise shows a slot more;
//  - no slot shows a shorter form than it had, nor its countdown without its name, while a form of
//    it with the name fits: the form it had, or a member of its family (fits_in).
typedef void (*Bar)(StatusRowSlot slots[3], StatusSlotMeasure m[3], CdFake *fake);

static void bar_j(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f) { item_j_bar(s, m, f); }
static void bar_temp(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f) {
    calendar_bar(s, m, f, STATUS_ICON_TEMP, "12\xC2\xB0", -1);
}
static void bar_wind(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f) {
    calendar_bar(s, m, f, STATUS_ICON_WIND, "12 / 30kph", 4);
}
static void bar_city(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f) {
    calendar_bar(s, m, f, STATUS_ICON_NONE, "Frankfurt am Main", -1);
}
static void bar_glyph(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f) {
    calendar_bar(s, m, f, STATUS_ICON_COND_RAIN, "Rain", -1);
}
static void bar_right(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f) {
    calendar_right_bar(s, m, f);
}
// The city with Calendar after it and "12°" on the right: an item on the right hides "12°" while
// the city ellipsizes, and the second layout, which gains nothing there, gives the name back.
static void bar_city_right(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f) {
    slot(&s[0], SLOT_EMPTY, STATUS_ICON_NONE, "");
    slot(&s[1], SLOT_TEXT, STATUS_ICON_NONE, "Frankfurt am Main");
    slot(&s[2], SLOT_TEXT, STATUS_ICON_TEMP, "12\xC2\xB0");
    m[0] = full(&s[0], 0);
    m[1] = full(&s[1], 0);
    m[2] = full(&s[2], 16);
    *f = (CdFake) { .row = &CALENDAR, .slots = s, .rest = { 0, 18, 0 } };
    countdown_fit(&CALENDAR, ROW_W, m, cd_set_name, f);
}

// Two countdowns after the slots' texts: Calendar, its name "Dr", after the city or the wind in
// the middle, and one with a 6-character name after "12°" on the right.
static const CountdownRow TWO = { .held = { 0, 1, 2 },
                                  .slots = { 0, TICKS(2, 0, 0), TICKS(3, 0, 0) },
                                  .chars = { 0, 2, 6 } };

static void two_bar(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f, bool wind) {
    slot(&s[0], SLOT_EMPTY, STATUS_ICON_NONE, "");
    if (wind) {
        slot(&s[1], SLOT_TEXT, STATUS_ICON_WIND, "12 / 30kph");
        s[1].dir = 4;
    } else {
        slot(&s[1], SLOT_TEXT, STATUS_ICON_NONE, "Sankt Peter-Ording");
    }
    slot(&s[2], SLOT_TEXT, STATUS_ICON_TEMP, "12\xC2\xB0");
    m[0] = full(&s[0], 0);
    m[1] = full(&s[1], wind ? ICON_W : 0);
    m[2] = full(&s[2], 16);
    *f = (CdFake) { .row = &TWO, .slots = s, .rest = { 0, 18, 18 } };
    countdown_fit(&TWO, ROW_W, m, cd_set_name, f);
}
static void bar_two_city(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f) {
    two_bar(s, m, f, false);
}
static void bar_two_wind(StatusRowSlot s[3], StatusSlotMeasure m[3], CdFake *f) {
    two_bar(s, m, f, true);
}

// Slot i as `layout` draws it, as a measure: its member's, its text at the width its place gives it
// (an elastic one ellipsized; none where the place shows none).
static StatusSlotMeasure drawn_as(const OdLayout *layout, const StatusSlotMeasure m[3], int i) {
    StatusSlotMeasure d = m[i];
    d.text_w = layout->place[i].text_visible ? layout->place[i].text_w : 0;
    return d;
}

static int16_t whole_w(const StatusSlotMeasure *m) {
    return status_group_w(m->icon_w, m->text_w, m->suffix_w);
}

static int s_fits_checked = 0;   // the forms fits_in judged

static bool same_w(const StatusSlotMeasure *a, const StatusSlotMeasure *b) {
    return a->icon_w == b->icon_w && a->text_w == b->text_w && a->suffix_w == b->suffix_w;
}

// Whether slot i could draw `c` in the bar `out`, laid out with the items in `sides`, everything
// else at least as it draws there (`drawn`). The engine is the judge: each slot brings its full
// form (`full`, where the plain row places it) and, where it differs, only the form it is asked
// for, `c` for slot i and its drawn form for each other it shows. Laid out so, the bar shows each
// slot `out` shows at that form's width or wider, and every item, each side's look as long.
static bool fits_in(const OdLayout *out, const StatusSlotMeasure full[3],
                    const StatusSlotMeasure drawn[3], const OdSideIn sides[2], int i,
                    const StatusSlotMeasure *c) {
    s_fits_checked++;
    OdSlotIn in[3];
    memset(in, 0, sizeof(in));
    for (int j = 0; j < 3; j++) {
        in[j].m[0] = full[j];
        if (!full[j].present) { continue; }
        in[j].n = 1;
        const StatusSlotMeasure *want = j == i ? c : &drawn[j];
        if ((j == i || out->place[j].visible) && !same_w(want, &full[j])) {
            in[j].m[1] = *want;
            in[j].n = 2;
        }
    }
    const int8_t bleed[2] = { 0, 0 };
    OdLayout alt;
    od_layout(ROW_W, in, sides, bleed, 0, &alt);
    for (int j = 0; j < 3; j++) {
        if (j != i && !out->place[j].visible) { continue; }
        const StatusSlotMeasure *want = j == i ? c : &drawn[j];
        if (!alt.place[j].visible
            || status_slot_placed_w(&alt.place[j], &in[j].m[alt.variant[j]]) < whole_w(want)) {
            return false;
        }
    }
    for (int d = 0; d < 2; d++) {
        if (alt.n[d] < out->n[d] || (out->n[d] > 0 && alt.lane[d] > out->lane[d])) { return false; }
    }
    return true;
}

// One bar of the sweep, its items on the sides in `sides_mask` (bit 0 left, bit 1 right), each
// `w` px wide: 0 where it lays out as laid out once, 1 where the names gave way for a slot that
// laid out once hid, 2 where the bar laid out once hid one and still lays out the same.
static int sweep_one(Bar bar, const char *name, int sides_mask, int16_t w) {
    StatusRowSlot once_slots[3], slots[3];
    StatusSlotMeasure once_m[3], m[3];
    CdFake fake;
    OdSideIn sides[2];
    StatusOdFamilies f_once, f;
    OdLayout once, out;
    StatusSlotPlace plain[3];
    no_items(sides);
    if (sides_mask & 1) { add_item(sides, 0, OD_QUIET_TIME, w); }
    if (sides_mask & 2) { add_item(sides, 1, OD_UV, w); }
    bar(once_slots, once_m, &fake);
    status_row_layout(ROW_W, once_m, plain);
    lay_out_once(once_slots, once_m, sides, &f_once, &once);
    bar(slots, m, &fake);
    lay_out(slots, m, sides, false, &f, &out);
    char label[128];
    bool hid = false;
    uint8_t plain_shown = 0;
    for (int i = 0; i < 3; i++) {
        hid = hid || (plain[i].visible && !once.place[i].visible);
        plain_shown |= (uint8_t)(plain[i].visible << i);
    }
    // The engine reports the plain row as the row lays it out (OdLayout.plain).
    snprintf(label, sizeof(label), "%s, items %d of %d px: the plain row", name, sides_mask, w);
    expect(label, once.plain, plain_shown);
    const bool same = memcmp(&once, &out, sizeof(out)) == 0
        && memcmp(once_slots, slots, sizeof(slots)) == 0 && memcmp(once_m, m, sizeof(m)) == 0;
    if (!hid) {
        snprintf(label, sizeof(label), "%s, items %d of %d px: laid out as it was", name,
                 sides_mask, w);
        expect(label, same, 1);
    }

    // No countdown loses its time.
    for (int i = 0; i < 3; i++) {
        if (!out.place[i].visible) { continue; }
        if (slots[i].slot.kind == COUNTDOWN_SLOT_KIND) {
            snprintf(label, sizeof(label), "%s, items %d of %d px: the stand-in %d keeps its time",
                     name, sides_mask, w, i);
            expect(label, out.place[i].text_visible && out.place[i].text_w >= fake.rest[i], 1);
        }
        if (once_slots[i].tail_w == 0) { continue; }
        snprintf(label, sizeof(label), "%s, items %d of %d px: slot %d's countdown drawn as measured",
                 name, sides_mask, w, i);
        expect(label, slots[i].tail_w, cd_shown_w(&fake, i, slots[i].cd_name));
        snprintf(label, sizeof(label), "%s, items %d of %d px: slot %d's countdown keeps its time",
                 name, sides_mask, w, i);
        expect(label, slots[i].tail_w >= cd_shown_w(&fake, i, 0), 1);
        snprintf(label, sizeof(label), "%s, items %d of %d px: slot %d's lane holds it", name,
                 sides_mask, w, i);
        expect(label, m[i].suffix_w >= slots[i].tail_w, 1);
    }

    // Nothing it showed is lost, and a bar laid out otherwise shows a slot more.
    snprintf(label, sizeof(label), "%s, items %d of %d px: nothing lost", name, sides_mask, w);
    int gained = 0;
    for (int i = 0; i < 3; i++) {
        if (once.place[i].visible) { expect(label, out.place[i].visible, 1); }
        gained += out.place[i].visible && !once.place[i].visible;
    }
    for (int d = 0; d < 2; d++) {
        expect(label, out.n[d] >= once.n[d], 1);
        expect(label, once.n[d] == 0 || out.lane[d] <= once.lane[d], 1);
    }
    snprintf(label, sizeof(label), "%s, items %d of %d px: a slot more", name, sides_mask, w);
    expect(label, same || gained > 0, 1);

    if (same) { return hid ? 2 : 0; }

    // No slot shorter than it was, nor without its countdown's name, while a form with it fits:
    // only a bar laid out otherwise has one, and the judge takes that bar as it draws it.
    StatusSlotMeasure full[3], drawn[3];
    for (int i = 0; i < 3; i++) {
        full[i] = f_once.in[i].m[0];
        drawn[i] = drawn_as(&out, m, i);
    }
    for (int i = 0; i < 3; i++) {
        if (!out.place[i].visible) { continue; }
        snprintf(label, sizeof(label), "%s, items %d of %d px: slot %d as drawn fits", name,
                 sides_mask, w, i);
        expect(label, fits_in(&out, full, drawn, sides, i, &drawn[i]), 1);
        const bool nameless = once_slots[i].tail_w > 0 && once_slots[i].cd_name > 0
            && slots[i].cd_name == 0;
        const int16_t now_w = whole_w(&drawn[i]);
        bool shorter = false;
        if (once.place[i].visible) {
            const StatusSlotMeasure before = drawn_as(&once, once_m, i);
            shorter = whole_w(&before) > now_w;
            if (nameless || shorter) {
                snprintf(label, sizeof(label), "%s, items %d of %d px: slot %d as it was fits",
                         name, sides_mask, w, i);
                expect(label, fits_in(&out, full, drawn, sides, i, &before), 0);
            }
        }
        for (int v = 0; v < f_once.in[i].n && (nameless || shorter); v++) {
            const StatusSlotMeasure *c = &f_once.in[i].m[v];
            if (!nameless && whole_w(c) <= now_w) { continue; }
            snprintf(label, sizeof(label), "%s, items %d of %d px: slot %d's member %d fits",
                     name, sides_mask, w, i, v);
            expect(label, fits_in(&out, full, drawn, sides, i, c), 0);
        }
    }
    return 1;
}

static void sweep(void) {
    static const Bar BARS[] = { bar_j, bar_temp, bar_wind, bar_city, bar_glyph, bar_right,
                                bar_city_right, bar_two_city, bar_two_wind };
    static const char *const NAMES[] = { "item J", "temp", "wind", "city", "glyph", "right",
                                         "city, right", "two, city", "two, wind" };
    int outcomes[3] = { 0, 0, 0 };
    for (int b = 0; b < (int)(sizeof(BARS) / sizeof(BARS[0])); b++) {
        for (int sides_mask = 1; sides_mask <= 3; sides_mask++) {
            for (int16_t w = 2; w <= 140; w += 2) {
                outcomes[sweep_one(BARS[b], NAMES[b], sides_mask, w)]++;
            }
        }
    }
    expect("the sweep: the names give way for some bars", outcomes[1] > 0, 1);
    expect("the sweep: and gain nothing for others", outcomes[2] > 0, 1);
    expect("the sweep: forms judged", s_fits_checked > 0, 1);
    printf("status_on_demand_test sweep: %d laid out as before, %d with a slot more, %d hiding one "
           "as before, %d forms judged\n", outcomes[0], outcomes[1], outcomes[2], s_fits_checked);
}
#endif

int main(void) {
    families();
    takes();
#if defined(WW_HIGH_LOW)
    high_and_low();
#endif
#if defined(WW_COUNTDOWNS)
    countdowns();
    item_j();
    nameless_members();
    nameless_picks();
    side_without_items();
    glyph_alone();
    glyph_none();
    sweep();
#endif
    if (s_failures) {
        printf("status_on_demand_test: %d failure(s)\n", s_failures);
        return 1;
    }
    printf("status_on_demand_test OK\n");
    return 0;
}
