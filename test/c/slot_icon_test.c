#include <stdio.h>
#include <string.h>
#include "c/appendix/status_line.h"
#include "c/appendix/status_threshold.h"
#include "c/appendix/status_row_layout.h"
#include "c/appendix/status_short_text.h"

// An Icon pick (status_line.h STATUS_KIND_DRAWN) changes the drawing a slot draws and nothing
// else. Each reader of a slot, as layers/status_row.c runs it, reads a slot with a pick as it
// reads the same slot without one: its bold kind (resolve_slot: changing a slot's icon never
// changes how its value turns bold at its warn level), its short forms
// (status_on_demand_slots.h), its text cap (walk_slot), its icon's width and the battery's lane
// (measure_slot and the draw) and the sun arrow (the draw). Only the drawing the row loads
// (glyph_wanted, status_slot_drawing) is the pick, and the slot's head the row signs changes with
// it. None, the pick of no drawing, leaves the slot no icon to measure: the row lays its text out
// where the icon stood (none_tests). Built as every watch but aplite walks a line (WW_SLOT_ICONS).

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d want %d\n", name, got, want);
        s_failures++;
    }
}

// The slots that take a pick, as the phone packs them (status-line-catalog.js, the items whose
// dialog has an Icon row): a text slot by its own icon, a live one by its kind. Each with a
// text its kind's short forms change, where it has any.
typedef struct {
    const char *name;
    uint8_t kind;
    uint8_t icon;
    const char *text;
    bool suffix;   // drawn with a wind arrow after its text
} Pickable;

static const Pickable PICKABLE[] = {
    { "temp", SLOT_TEXT, STATUS_ICON_TEMP, "12 | 10\xC2\xB0", false },
    { "high-low", SLOT_TEXT, STATUS_ICON_TEMP, "\x11" "14\xC2\xB0 \x12" "3\xC2\xB0", false },
    { "humidity", SLOT_TEXT, STATUS_ICON_DEWPOINT, "85%", false },
    { "dew", SLOT_TEXT, STATUS_ICON_DEWPOINT, "9\xC2\xB0", false },
    { "wind", SLOT_TEXT, STATUS_ICON_WIND, "12 / 30kph", true },
    { "gust", SLOT_TEXT, STATUS_ICON_GUST, "30kph", true },
    { "pressure", SLOT_TEXT, STATUS_ICON_PRESSURE, "1013hPa", false },
    { "rain-amount", SLOT_TEXT, STATUS_ICON_COND_RAIN, "4mm", false },
    { "uv", SLOT_TEXT, STATUS_ICON_UV, "3 | 7", false },
    { "aqi", SLOT_TEXT, STATUS_ICON_AQI, "42 | 60", false },
    { "pollen", SLOT_TEXT, STATUS_ICON_POLLEN, "3", false },
    { "day-length", SLOT_TEXT, STATUS_ICON_DAY_LENGTH, "11h32", false },
    { "steps", SLOT_LIVE_STEPS, STATUS_ICON_STEPS, "12.3k", false },
    { "distance", SLOT_LIVE_DISTANCE, STATUS_ICON_DISTANCE, "4.2km", false },
    { "distance-mi", SLOT_LIVE_DISTANCE_MI, STATUS_ICON_DISTANCE, "2.6mi", false },
    { "hr", SLOT_LIVE_HR, STATUS_ICON_HR, "72", false },
    { "sleep", SLOT_LIVE_SLEEP, STATUS_ICON_SLEEP, "7h32", false },
};
#define PICKABLE_COUNT ((int)(sizeof(PICKABLE) / sizeof(PICKABLE[0])))

// A line with the slot at `pos` (0 left, 1 middle, 2 right) between empty ones: with `pick` its
// Icon pick as the phone packs one, or with none (-1), and `text` a text slot's value. Its length.
static size_t put_at(uint8_t *b, const Pickable *p, int pick, int pos, const char *text) {
    size_t n = 0;
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        if (i != pos) {
            b[n++] = SLOT_EMPTY;
            b[n++] = STATUS_ICON_NONE;
            b[n++] = 0;
            continue;
        }
        const bool live = p->kind != SLOT_TEXT;
        b[n++] = pick < 0 || live ? p->kind : (uint8_t)(STATUS_KIND_DRAWN | pick);
        b[n++] = pick >= 0 && live ? (uint8_t)pick : p->icon;
        const uint8_t len = live ? 0 : (uint8_t)strlen(text);
        b[n++] = len;
        memcpy(b + n, text, len);
        n += len;
    }
    return n;
}

// The slot in the middle, the most room.
static size_t put_line(uint8_t *b, const Pickable *p, int pick, const char *text) {
    return put_at(b, p, pick, 1, text);
}

// The same line at an edge, its text one byte past an edge's cap: the cap is the slot's own.
static size_t put_edge_line(uint8_t *b, const Pickable *p, int pick) {
    size_t n = 0;
    b[n++] = pick < 0 ? SLOT_TEXT : (uint8_t)(STATUS_KIND_DRAWN | pick);
    b[n++] = p->icon;
    b[n++] = STATUS_TEXT_EDGE_MAX + 1;
    memset(b + n, '1', STATUS_TEXT_EDGE_MAX + 1);
    n += STATUS_TEXT_EDGE_MAX + 1;
    for (int k = 0; k < 2; k++) {
        b[n++] = SLOT_EMPTY;
        b[n++] = STATUS_ICON_NONE;
        b[n++] = 0;
    }
    return n;
}

// Whether two slots' short families are the same, member for member (status_short_member as
// On demand asks for them, widest first).
static bool same_family(const StatusSlotView *a, const StatusSlotView *b, const Pickable *p) {
    for (uint8_t v = 1; v <= 8; v++) {
        char out_a[STATUS_SHORT_CAP];
        char out_b[STATUS_SHORT_CAP];
        uint8_t fa = status_short_member(a->kind, a->icon, p->text, NULL, p->suffix, false, v,
                                         out_a, sizeof(out_a));
        uint8_t fb = status_short_member(b->kind, b->icon, p->text, NULL, p->suffix, false, v,
                                         out_b, sizeof(out_b));
        if (fa != fb) { return false; }
        if (fa == 0) { return true; }
        if (strcmp(out_a, out_b) != 0) { return false; }
    }
    return true;
}

static void read_site_tests(void) {
    int changed_family = 0;   // premise: some kinds' short forms change their text
    for (int k = 0; k < PICKABLE_COUNT; k++) {
        const Pickable *p = &PICKABLE[k];
        uint8_t plain_b[64];
        StatusSlotView plain[STATUS_SLOT_COUNT];
        size_t plain_n = put_line(plain_b, p, -1, p->text);
        char name[64];
        snprintf(name, sizeof(name), "%s.plain", p->name);
        expect(name, status_line_slots(plain_b, plain_n, plain), STATUS_SLOT_COUNT);
        char first[STATUS_SHORT_CAP];
        changed_family += status_short_member(plain[1].kind, plain[1].icon, p->text, NULL,
                                              p->suffix, false, 1, first, sizeof(first)) != 0;
        for (int pick = 0; pick <= STATUS_ICON_MAX; pick++) {
            // The phone offers drawings only (plugin-values.js ICON_FORMS), never the arrows or
            // the battery the watch draws in code.
            if (status_icon_draws_sun_arrow((uint8_t)pick) || pick == STATUS_ICON_DRAWN_BATTERY) {
                continue;
            }
            uint8_t b[64];
            StatusSlotView with[STATUS_SLOT_COUNT];
            size_t n = put_line(b, p, pick, p->text);
            snprintf(name, sizeof(name), "%s.%d.walks", p->name, pick);
            expect(name, status_line_slots(b, n, with), STATUS_SLOT_COUNT);
            const StatusSlotView *w = &with[1];
            const StatusSlotView *o = &plain[1];
            // glyph_wanted: the pick.
            snprintf(name, sizeof(name), "%s.%d.drawing", p->name, pick);
            expect(name, status_slot_drawing(w), pick);
            snprintf(name, sizeof(name), "%s.%d.kind", p->name, pick);
            expect(name, w->kind, o->kind);
            // resolve_slot: the bold kind, so the look at a warn level.
            snprintf(name, sizeof(name), "%s.%d.bold-kind", p->name, pick);
            expect(name, status_threshold_kind_for_slot(w->kind, w->icon),
                   status_threshold_kind_for_slot(o->kind, o->icon));
            // status_on_demand_slots.h: the short forms.
            snprintf(name, sizeof(name), "%s.%d.short-forms", p->name, pick);
            expect(name, same_family(w, o, p), 1);
            // measure_slot and the draw: the icon's width with the same drawing loaded, none,
            // and the battery's lane.
            for (int16_t drawing_w = 0; drawing_w <= 12; drawing_w += 12) {
                snprintf(name, sizeof(name), "%s.%d.icon-w%d", p->name, pick, drawing_w);
                expect(name, status_slot_icon_w(w->kind, w->icon, false, drawing_w, 6),
                       status_slot_icon_w(o->kind, o->icon, false, drawing_w, 6));
            }
            snprintf(name, sizeof(name), "%s.%d.battery-lane", p->name, pick);
            expect(name, status_slot_battery_lane(w->kind, w->icon, 12),
                   status_slot_battery_lane(o->kind, o->icon, 12));
            snprintf(name, sizeof(name), "%s.%d.sun-arrow", p->name, pick);
            expect(name, status_icon_draws_sun_arrow(w->icon), status_icon_draws_sun_arrow(o->icon));
            if (p->kind != SLOT_TEXT) { continue; }
            // A text slot keeps its own icon, which the phone battery's mark (status_row.c
            // is_phone_battery_slot) and every reader above read, and its text.
            snprintf(name, sizeof(name), "%s.%d.own-icon", p->name, pick);
            expect(name, w->icon, p->icon);
            snprintf(name, sizeof(name), "%s.%d.text", p->name, pick);
            expect(name, w->value_len == o->value_len
                             && memcmp(w->value, o->value, o->value_len) == 0, 1);
            // walk_slot: an edge's cap is the slot's own (a weather condition's is wider).
            uint8_t edge_b[64];
            uint8_t edge_plain_b[64];
            size_t edge_n = put_edge_line(edge_b, p, pick);
            size_t edge_plain_n = put_edge_line(edge_plain_b, p, -1);
            snprintf(name, sizeof(name), "%s.%d.edge-cap", p->name, pick);
            expect(name, status_line_validate(edge_b, edge_n),
                   status_line_validate(edge_plain_b, edge_plain_n));
        }
    }
    expect("premise.short-forms-change", changed_family >= 8, 1);
    // Premise: the edge check tells the caps apart (the rain's text slot is a weather
    // condition's, with the wider cap).
    uint8_t b[64];
    expect("premise.edge-cap.temp", status_line_validate(b, put_edge_line(b, &PICKABLE[0], -1)), 0);
    expect("premise.edge-cap.rain", status_line_validate(b, put_edge_line(b, &PICKABLE[7], -1)), 1);
}

// The row's signature (layers/status_row.c status_row_refresh) folds each slot's head whole, from its
// kind through the drawing it draws (status_line.h's _Static_assert: the first four bytes, no
// padding), so a line that changes only a slot's pick is a new signature and the row repaints. The
// head differs from the line without a pick exactly when the drawing does: picking the slot's own
// drawing is no change.
static void signed_head_tests(void) {
    const size_t head = offsetof(StatusSlotView, drawn) + 1;   // as status_row.c folds it
    for (int k = 0; k < PICKABLE_COUNT; k++) {
        const Pickable *p = &PICKABLE[k];
        uint8_t plain_b[64];
        StatusSlotView plain[STATUS_SLOT_COUNT];
        char name[64];
        snprintf(name, sizeof(name), "%s.plain-walks", p->name);
        expect(name, status_line_slots(plain_b, put_line(plain_b, p, -1, p->text), plain), STATUS_SLOT_COUNT);
        for (int pick = 0; pick <= STATUS_ICON_MAX; pick++) {
            if (status_icon_draws_sun_arrow((uint8_t)pick) || pick == STATUS_ICON_DRAWN_BATTERY) {
                continue;
            }
            uint8_t b[64];
            StatusSlotView with[STATUS_SLOT_COUNT];
            snprintf(name, sizeof(name), "%s.%d.picked-walks", p->name, pick);
            expect(name, status_line_slots(b, put_line(b, p, pick, p->text), with), STATUS_SLOT_COUNT);
            snprintf(name, sizeof(name), "%s.%d.signed-head", p->name, pick);
            expect(name, memcmp(&with[1].kind, &plain[1].kind, head) != 0, pick != status_slot_drawing(&plain[1]));
        }
    }
}

// None, the Icon row's choice after Default (slot-icons.js NONE): the phone packs STATUS_ICON_NONE
// as the pick, a text slot's in its kind byte (the drawn bit alone), a live slot's as its icon
// byte. The slot loads no drawing, as NONE has none at any box (status_icon_drawings_test.c), so it
// measures no icon (measure_slot), and the row lays its text out where the icon stood with no gap
// before it, in the left, the middle and the right slot alike; the wind arrow keeps its lane after
// the text. Whose slot it is stays as it was: a text slot keeps its own id, and a live slot's kind
// says whose it is, so its bold kind, and the warn level that goes with it, stay its own, never
// the City's that a text slot with no id of its own takes.
static void none_tests(void) {
    enum { CONTENT_W = 140, TEXT_W = 30, DRAWING_W = 12, SUN_W = 6, SUFFIX_W = 8 };
    for (int k = 0; k < PICKABLE_COUNT; k++) {
        const Pickable *p = &PICKABLE[k];
        for (int pos = 0; pos < STATUS_SLOT_COUNT; pos++) {
            char name[64];
            uint8_t b[64];
            uint8_t plain_b[64];
            uint8_t drawn_b[64];
            StatusSlotView none[STATUS_SLOT_COUNT];
            StatusSlotView plain[STATUS_SLOT_COUNT];
            StatusSlotView drawn[STATUS_SLOT_COUNT];
            // A text every slot's cap holds.
            snprintf(name, sizeof(name), "none.%s.%d.walks", p->name, pos);
            expect(name, status_line_slots(b, put_at(b, p, STATUS_ICON_NONE, pos, "12"), none),
                   STATUS_SLOT_COUNT);
            expect(name, status_line_slots(plain_b, put_at(plain_b, p, -1, pos, "12"), plain),
                   STATUS_SLOT_COUNT);
            expect(name, status_line_slots(drawn_b, put_at(drawn_b, p, STATUS_ICON_PV_PLUG, pos, "12"),
                                           drawn), STATUS_SLOT_COUNT);
            const StatusSlotView *w = &none[pos];
            snprintf(name, sizeof(name), "none.%s.%d.drawing", p->name, pos);
            expect(name, status_slot_drawing(w), STATUS_ICON_NONE);
            snprintf(name, sizeof(name), "none.%s.%d.kind", p->name, pos);
            expect(name, w->kind, p->kind);
            snprintf(name, sizeof(name), "none.%s.%d.icon-byte", p->name, pos);
            expect(name, w->icon, p->kind == SLOT_TEXT ? p->icon : STATUS_ICON_NONE);
            snprintf(name, sizeof(name), "none.%s.%d.bold-kind", p->name, pos);
            const int bold_kind = status_threshold_kind_for_slot(w->kind, w->icon);
            expect(name, bold_kind, status_threshold_kind_for_slot(plain[pos].kind, plain[pos].icon));
            snprintf(name, sizeof(name), "none.%s.%d.not-city", p->name, pos);
            expect(name, bold_kind != THRESH_CITY, 1);
            // No drawing loaded, so no icon, charging or not, and no sun arrow in its place.
            for (int charging = 0; charging < 2; charging++) {
                snprintf(name, sizeof(name), "none.%s.%d.icon-w.%d", p->name, pos, charging);
                expect(name, status_slot_icon_w(w->kind, w->icon, charging, 0, SUN_W), 0);
            }
            // The row: the text where the icon stood, the group as wide as the text and its arrow.
            const int16_t suffix = p->suffix ? SUFFIX_W : 0;
            StatusSlotMeasure m[STATUS_SLOT_COUNT] = { { false, 0, 0, 0 }, { false, 0, 0, 0 },
                                                       { false, 0, 0, 0 } };
            m[pos] = (StatusSlotMeasure) { true, status_slot_icon_w(w->kind, w->icon, false, 0, SUN_W),
                                           TEXT_W, suffix };
            StatusSlotPlace at[STATUS_SLOT_COUNT];
            status_row_layout(CONTENT_W, m, at);
            snprintf(name, sizeof(name), "none.%s.%d.shows", p->name, pos);
            expect(name, at[pos].visible && at[pos].text_visible && at[pos].text_w == TEXT_W, 1);
            snprintf(name, sizeof(name), "none.%s.%d.text-x", p->name, pos);
            expect(name, at[pos].text_x, at[pos].icon_x);
            const int16_t group_w = status_slot_placed_w(&at[pos], &m[pos]);
            snprintf(name, sizeof(name), "none.%s.%d.no-gap", p->name, pos);
            expect(name, group_w, TEXT_W + (suffix ? suffix + STATUS_ROW_ICON_TEXT_GAP : 0));
            snprintf(name, sizeof(name), "none.%s.%d.x", p->name, pos);
            expect(name, at[pos].icon_x,
                   pos == 0 ? 0 : pos == 2 ? CONTENT_W - group_w : (CONTENT_W - group_w) >> 1);
            // Premise: a pick that draws keeps its drawing's width and the gap before the text.
            snprintf(name, sizeof(name), "none.%s.%d.premise-drawn", p->name, pos);
            expect(name, status_slot_drawing(&drawn[pos]), STATUS_ICON_PV_PLUG);
            m[pos].icon_w = status_slot_icon_w(drawn[pos].kind, drawn[pos].icon, false, DRAWING_W, SUN_W);
            status_row_layout(CONTENT_W, m, at);
            expect(name, at[pos].text_x, at[pos].icon_x + DRAWING_W + STATUS_ROW_ICON_TEXT_GAP);
        }
    }
}

int main(void) {
    read_site_tests();
    signed_head_tests();
    none_tests();
    if (s_failures) { printf("%d slot_icon failure(s)\n", s_failures); return 1; }
    printf("slot_icon OK\n");
    return 0;
}
