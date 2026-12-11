#include <stdio.h>
#include <string.h>
#include "c/appendix/status_line.h"
#include "c/layers/status_row_direction.h"

static int s_failures = 0;

static void expect(const char *name, int got, int want) {
    if (got != want) {
        printf("FAIL %s: got %d want %d\n", name, got, want);
        s_failures++;
    }
}

// Append one slot to buf; returns new length.
static size_t put_slot(uint8_t *buf, size_t off, uint8_t kind, uint8_t icon,
                       const char *text) {
    buf[off++] = kind;
    buf[off++] = icon;
    uint8_t len = (uint8_t)(text ? strlen(text) : 0);
    buf[off++] = len;
    if (text) { memcpy(buf + off, text, len); off += len; }
    return off;
}

static void validate_tests(void) {
    uint8_t b[64];
    size_t n;

    // All-empty line: 9 bytes, valid.
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("empty.valid", status_line_validate(b, n), 1);
    expect("empty.len", (int) n, 9);

    // Typical weather line: temp / city / sun.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_TEMP, "-12\xC2\xB0");
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_NONE, "M\xC3\xB6nchengladbach");
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_DRAWN_SUN, "21:04");
    expect("weather.valid", status_line_validate(b, n), 1);

    // LIVE slots carry no bytes.
    n = put_slot(b, 0, SLOT_LIVE_STEPS, STATUS_ICON_STEPS, NULL);
    n = put_slot(b, n, SLOT_LIVE_SLEEP, STATUS_ICON_SLEEP, NULL);
    n = put_slot(b, n, SLOT_LIVE_HR, STATUS_ICON_HR, NULL);
    expect("live.valid", status_line_validate(b, n), 1);

    // Both walked-distance kinds validate (SLOT_LIVE_DISTANCE_MI is append-only).
    n = put_slot(b, 0, SLOT_LIVE_DISTANCE, STATUS_ICON_DISTANCE, NULL);
    n = put_slot(b, n, SLOT_LIVE_DISTANCE_MI, STATUS_ICON_DISTANCE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("distance-kinds.valid", status_line_validate(b, n), 1);

    // Battery packs like any live glyph (kind, icon=NONE, len=0); append-only kind 9.
    n = put_slot(b, 0, SLOT_LIVE_BATTERY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("battery.valid", status_line_validate(b, n), 1);

    // Rejections.
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("two-slots.reject", status_line_validate(b, n), 0);

    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    b[n] = 0; // trailing byte
    expect("trailing.reject", status_line_validate(b, n + 1), 0);

    n = put_slot(b, 0, (uint8_t)(STATUS_SLOT_KIND_MAX + 1), STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("kind.reject", status_line_validate(b, n), 0);

    // Kind 11 was the Alerts slot on the unreleased 1.24 branch, which never shipped (the
    // weather alerts are On demand items, their entries riding ALERT_ENTRIES_UINT8). The
    // Plugin value's own kind took the number, and is the ceiling now.
    expect("kind.max_is_plugin_text", STATUS_SLOT_KIND_MAX, SLOT_PLUGIN_TEXT);
    expect("kind.plugin_text_is_11", SLOT_PLUGIN_TEXT, 11);

    n = put_slot(b, 0, SLOT_EMPTY, (uint8_t)(STATUS_ICON_MAX + 1), NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("icon.reject", status_line_validate(b, n), 0);

    // LIVE with nonzero len.
    n = put_slot(b, 0, SLOT_LIVE_STEPS, STATUS_ICON_STEPS, "12");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("live-len.reject", status_line_validate(b, n), 0);

    // The watch battery's percentage slot is the one live kind that may carry bytes: the
    // days the watch has left ("5d"), which the phone bakes in from another app's estimate
    // and the watch shows in place of its percentage while they can be current
    // (status_slot_kind_has_text). With none it is the percentage alone, as before.
    expect("kind-text.text", status_slot_kind_has_text(SLOT_TEXT), 1);
    expect("kind-text.plugin", status_slot_kind_has_text(SLOT_PLUGIN_TEXT), 1);
    expect("kind-text.battery-pct", status_slot_kind_has_text(SLOT_LIVE_BATTERY_PCT), 1);
    expect("kind-text.battery", status_slot_kind_has_text(SLOT_LIVE_BATTERY), 0);
    expect("kind-text.steps", status_slot_kind_has_text(SLOT_LIVE_STEPS), 0);
    expect("kind-text.empty", status_slot_kind_has_text(SLOT_EMPTY), 0);
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE, NULL);
    expect("battery-pct.bare.valid", status_line_validate(b, n), 1);
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE, "5d");
    expect("battery-days.valid", status_line_validate(b, n), 1);
    {
        StatusSlotView dv[STATUS_SLOT_COUNT];
        const int walked = status_line_slots(b, n, dv);
        expect("battery-days.slots", walked, STATUS_SLOT_COUNT);
        // The views are only filled when the line parsed (status_line.h).
        if (walked == STATUS_SLOT_COUNT) {
            expect("battery-days.kind", dv[2].kind, SLOT_LIVE_BATTERY_PCT);
            expect("battery-days.len", dv[2].value_len, 2);
            expect("battery-days.text", dv[2].value && memcmp(dv[2].value, "5d", 2) == 0, 1);
            expect("battery-days.empty-slot-has-no-value", dv[0].value == NULL, 1);
        }
    }
    // Its text keeps to the slot's cap, and to whole characters, like any text.
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE, "123456789");
    expect("battery-days.over-cap.reject", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE, "5\xC2");
    expect("battery-days.cut-utf8.reject", status_line_validate(b, n), 0);
    // The glyph battery stays without bytes, like every other live kind.
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_LIVE_BATTERY, STATUS_ICON_NONE, "5d");
    expect("battery-glyph.len.reject", status_line_validate(b, n), 0);
    // The Icon + text look: the same kind, with the id of the glyph the watch draws before
    // its text, the days or none.
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_LIVE_BATTERY_PCT, STATUS_ICON_DRAWN_BATTERY, "5d");
    expect("battery-icon-text.valid", status_line_validate(b, n), 1);
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_LIVE_BATTERY_PCT, STATUS_ICON_DRAWN_BATTERY, NULL);
    expect("battery-icon-text.bare.valid", status_line_validate(b, n), 1);
    expect("draws-battery.icon", status_slot_draws_battery(SLOT_LIVE_BATTERY, STATUS_ICON_NONE), 1);
    expect("draws-battery.icon-text",
           status_slot_draws_battery(SLOT_LIVE_BATTERY_PCT, STATUS_ICON_DRAWN_BATTERY), 1);
    expect("draws-battery.text", status_slot_draws_battery(SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE), 0);
    expect("draws-battery.other-kind", status_slot_draws_battery(SLOT_TEXT, STATUS_ICON_DRAWN_BATTERY), 0);
    expect("draws-battery.empty", status_slot_draws_battery(SLOT_EMPTY, STATUS_ICON_DRAWN_BATTERY), 0);
    // A battery percentage slot with the days never reads as a wind arrow's carrier.
    {
        StatusSlotView av[STATUS_SLOT_COUNT];
        n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
        n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
        n = put_slot(b, n, SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE, "5\x03");
        const int walked = status_line_slots(b, n, av);
        expect("battery-days.sentinel.slots", walked, STATUS_SLOT_COUNT);
        if (walked == STATUS_SLOT_COUNT) {
            expect("battery-days.no-direction", status_slot_direction(&av[2]), -1);
        }
    }

    // The percentage and the days together: the phone bakes the days and what stands between
    // the two around STATUS_BATTERY_PCT_MARK, and the watch prints its own charge there.
    {
        const char both[] = { STATUS_BATTERY_PCT_MARK, '|', '5', 'd', '\0' };
        n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
        n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
        n = put_slot(b, n, SLOT_LIVE_BATTERY_PCT, STATUS_ICON_NONE, both);
        expect("battery-both.valid", status_line_validate(b, n), 1);
        StatusSlotView bv[STATUS_SLOT_COUNT];
        const int walked = status_line_slots(b, n, bv);
        expect("battery-both.slots", walked, STATUS_SLOT_COUNT);
        if (walked == STATUS_SLOT_COUNT) {
            // The mark is no wind arrow's byte either (status_row_direction.h: 0x01..0x10).
            expect("battery-both.no-direction", status_slot_direction(&bv[2]), -1);
            char out[20];
            status_battery_text(out, sizeof(out), bv[2].value, bv[2].value_len, 83);
            expect("battery-both.text", strcmp(out, "83%|5d"), 0);
        }
    }
    {
        char out[20];
        const char days_first[] = { '5', 'd', ' ', '(', STATUS_BATTERY_PCT_MARK, ')' };
        status_battery_text(out, sizeof(out), days_first, sizeof(days_first), 83);
        expect("battery-text.days-first", strcmp(out, "5d (83%)"), 0);
        // No mark: the days alone, as the slot carried them before it could show both.
        status_battery_text(out, sizeof(out), "12d", 3, 83);
        expect("battery-text.days-alone", strcmp(out, "12d"), 0);
        const char spaced[] = { STATUS_BATTERY_PCT_MARK, ' ', '\xC2', '\xB7', ' ', '9', '9', 'd' };
        status_battery_text(out, sizeof(out), spaced, sizeof(spaced), 100);
        expect("battery-text.full", strcmp(out, "100% \xC2\xB7 99d"), 0);
        const char bare[] = { STATUS_BATTERY_PCT_MARK };
        status_battery_text(out, sizeof(out), bare, sizeof(bare), 5);
        expect("battery-text.one-digit", strcmp(out, "5%"), 0);
        status_battery_text(out, sizeof(out), bare, sizeof(bare), 0);
        expect("battery-text.zero", strcmp(out, "0%"), 0);
        // A charge outside 0..100 is read into it, never printed as it came.
        status_battery_text(out, sizeof(out), bare, sizeof(bare), 250);
        expect("battery-text.over", strcmp(out, "100%"), 0);
        status_battery_text(out, sizeof(out), bare, sizeof(bare), -3);
        expect("battery-text.under", strcmp(out, "0%"), 0);
        status_battery_text(out, sizeof(out), "", 0, 83);
        expect("battery-text.empty", strcmp(out, ""), 0);
        // Cut to its buffer, the NUL included, wherever the cut falls.
        char small[6];
        memset(small, 'x', sizeof(small));
        const char wide[] = { '9', 'd', '|', STATUS_BATTERY_PCT_MARK };
        status_battery_text(small, 5, wide, sizeof(wide), 100);
        expect("battery-text.cut", strcmp(small, "9d|1"), 0);
        expect("battery-text.cut.no-overrun", small[5], 'x');
        status_battery_text(small, 1, wide, sizeof(wide), 100);
        expect("battery-text.cap-one", small[0], '\0');
    }

    // The days the slot carries are an estimate made at the charge the watch had then. The
    // mark keeps the text the slot carried while the watch was on the charger: those days
    // stay hidden until the slot carries other ones.
    {
        StatusBatteryDaysMark mark;
        memset(&mark, 0, sizeof(mark));
        const char five[] = { '5', 'd' };
        const char seven[] = { '7', 'd' };
        const char both[] = { STATUS_BATTERY_PCT_MARK, '|', '5', 'd' };
        // An empty mark (none on flash yet) is of no carried text.
        expect("days-mark.empty", status_battery_days_same(&mark, five, sizeof(five)), 0);
        // Marked on the charger: the same days again are the old ones and mark nothing new.
        expect("days-mark.mark", status_battery_days_mark(&mark, five, sizeof(five)), 1);
        expect("days-mark.len", mark.len, 2);
        expect("days-mark.same", status_battery_days_same(&mark, five, sizeof(five)), 1);
        expect("days-mark.mark.again", status_battery_days_mark(&mark, five, sizeof(five)), 0);
        // Other days are a new estimate.
        expect("days-mark.other", status_battery_days_same(&mark, seven, sizeof(seven)), 0);
        // Days that arrive while the watch is still on the charger take the mark's place.
        expect("days-mark.mark.other", status_battery_days_mark(&mark, seven, sizeof(seven)), 1);
        expect("days-mark.same.other", status_battery_days_same(&mark, seven, sizeof(seven)), 1);
        expect("days-mark.old", status_battery_days_same(&mark, five, sizeof(five)), 0);
        // The pair's text is a text like any other; a prefix of it is another one.
        expect("days-mark.mark.both", status_battery_days_mark(&mark, both, sizeof(both)), 1);
        expect("days-mark.same.both", status_battery_days_same(&mark, both, sizeof(both)), 1);
        expect("days-mark.prefix", status_battery_days_same(&mark, both, 2), 0);
        // A text longer than an edge slot holds is kept and compared by its first bytes, and
        // never written past the mark.
        struct { StatusBatteryDaysMark mark; char guard; } boxed;
        memset(&boxed, 0, sizeof(boxed));
        boxed.guard = 'x';
        const char wide[] = "0123456789AB";
        expect("days-mark.mark.wide", status_battery_days_mark(&boxed.mark, wide, 12), 1);
        expect("days-mark.wide.len", boxed.mark.len, STATUS_TEXT_EDGE_MAX);
        expect("days-mark.wide.guard", boxed.guard, 'x');
        expect("days-mark.wide.same", status_battery_days_same(&boxed.mark, wide, 12), 1);
        expect("days-mark.wide.again", status_battery_days_mark(&boxed.mark, wide, 12), 0);
    }

    // TEXT with zero len: a glyph alone (the weather condition slot's Icon look), accepted.
    // Rejecting it threw the whole line away, so the watch kept the old icon and text.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_COND_SUN, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("text-empty.accept", status_line_validate(b, n), 1);
    {
        StatusSlotView ev[STATUS_SLOT_COUNT];
        expect("text-empty.slots", status_line_slots(b, n, ev), STATUS_SLOT_COUNT);
        expect("text-empty.icon", ev[0].icon, STATUS_ICON_COND_SUN);
        expect("text-empty.len", ev[0].value_len, 0);
    }

    // The city with the current weather's glyph: a weather glyph's id with the city's bit,
    // on a text slot. Any other id with the bit, or the bit on another kind, is garbage.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_CITY_GLYPH | STATUS_ICON_COND_RAIN, "Berlin");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("city-glyph.accept", status_line_validate(b, n), 1);
    {
        StatusSlotView cv[STATUS_SLOT_COUNT];
        expect("city-glyph.slots", status_line_slots(b, n, cv), STATUS_SLOT_COUNT);
        expect("city-glyph.icon", cv[0].icon, STATUS_ICON_CITY_GLYPH | STATUS_ICON_COND_RAIN);
        expect("city-glyph.is_city", status_icon_is_city(cv[0].icon), 1);
        expect("city-glyph.glyph", status_icon_glyph(cv[0].icon), STATUS_ICON_COND_RAIN);
    }
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_CITY_GLYPH | STATUS_ICON_TEMP, "Berlin");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("city-glyph.not_weather.reject", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_CITY_GLYPH, "Berlin");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("city-glyph.bare_bit.reject", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_LIVE_DATE, STATUS_ICON_CITY_GLYPH | STATUS_ICON_COND_SUN, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("city-glyph.not_text.reject", status_line_validate(b, n), 0);
    expect("city-glyph.plain_city", status_icon_is_city(STATUS_ICON_NONE), 1);
    expect("city-glyph.condition_not_city", status_icon_is_city(STATUS_ICON_COND_RAIN), 0);

    // Edge slot over 8 bytes.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_NONE, "123456789");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("edge-cap.reject", status_line_validate(b, n), 0);

    // Mid slot may hold up to 19 bytes; 20 rejects.
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_NONE, "1234567890123456789");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("mid-19.valid", status_line_validate(b, n), 1);
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_NONE, "12345678901234567890");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("mid-20.reject", status_line_validate(b, n), 0);

    // Truncated UTF-8 tail: lead byte of 2-byte seq with no continuation.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_NONE, "ab\xC3");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("utf8-trunc.reject", status_line_validate(b, n), 0);

    // Non-shortest UTF-8 encodings.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_NONE, "\xC0\x80");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("utf8-overlong-2.reject", status_line_validate(b, n), 0);

    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_NONE, "\xE0\x80\x80");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("utf8-overlong-3.reject", status_line_validate(b, n), 0);

    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_NONE, "\xF0\x80\x80\x80");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("utf8-overlong-4.reject", status_line_validate(b, n), 0);

    // UTF-16 surrogate U+D800 encoded as UTF-8.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_NONE, "\xED\xA0\x80");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("utf8-surrogate.reject", status_line_validate(b, n), 0);

    // U+110000 is above the Unicode maximum U+10FFFF.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_NONE, "\xF4\x90\x80\x80");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("utf8-too-high.reject", status_line_validate(b, n), 0);

    // Value declared longer than blob.
    uint8_t short_blob[] = { SLOT_TEXT, STATUS_ICON_NONE, 5, 'a', 'b' };
    expect("short.reject", status_line_validate(short_blob, sizeof(short_blob)), 0);
}

static void slot_tests(void) {
    uint8_t b[64];
    size_t n;
    StatusSlotView v[STATUS_SLOT_COUNT];

    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_TEMP, "5\xC2\xB0");
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_NONE, "Berlin");
    n = put_slot(b, n, SLOT_LIVE_STEPS, STATUS_ICON_STEPS, NULL);

    // One walk fills every slot; the count IS the success signal.
    expect("slots.ok", status_line_slots(b, n, v), STATUS_SLOT_COUNT);
    expect("slot0.kind", v[0].kind, SLOT_TEXT);
    expect("slot0.icon", v[0].icon, STATUS_ICON_TEMP);
    expect("slot0.len", v[0].value_len, 3);
    expect("slot0.bytes", memcmp(v[0].value, "5\xC2\xB0", 3), 0);

    expect("slot1.len", v[1].value_len, 6);
    expect("slot1.bytes", memcmp(v[1].value, "Berlin", 6), 0);

    expect("slot2.kind", v[2].kind, SLOT_LIVE_STEPS);
    expect("slot2.len", v[2].value_len, 0);
    expect("slot2.null", v[2].value == NULL, 1);

    // The out array is exactly STATUS_SLOT_COUNT long, so an out-of-range index is
    // no longer expressible — what replaced the old slot3/slot-neg bounds checks is
    // that EVERY slot is filled on success, asserted above. A NULL out is still a
    // caller error and still rejected.
    expect("slots-null-out.reject", status_line_slots(b, n, NULL), 0);

    // Extraction is atomic: an invalid remainder rejects the WHOLE line, so a
    // caller can never act on a half-parsed blob.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_TEMP, "5\xC2\xB0");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, (uint8_t)(STATUS_SLOT_KIND_MAX + 1), STATUS_ICON_NONE, NULL);
    expect("slot-later-invalid.reject", status_line_slots(b, n, v), 0);

    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_TEMP, "5\xC2\xB0");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("slot-two-slots.reject", status_line_slots(b, n, v), 0);

    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_TEMP, "5\xC2\xB0");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    b[n] = 0;
    expect("slot-trailing.reject", status_line_slots(b, n + 1, v), 0);

    memset(b, 0, sizeof(b));
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_TEMP, "5\xC2\xB0");
    expect("slot-max-bytes.reject",
           status_line_slots(b, STATUS_LINE_MAX_BYTES + 1, v), 0);
}

// --- wind-direction sentinel -------------------------------------------------
//
// The arrow on a wind/gust slot rides as ONE trailing byte inside the slot's
// already-paid-for text bytes (0x01 + sector, 16 compass points of 22.5 deg;
// src/pkjs/status-bars/domain/status-lines.js bakes it, src/c/layers/status_row.c strips and draws
// it). These pin the two halves the phone and the watch have to agree on: that
// the byte is wire-legal with NO validator change, and that the watch reads back
// exactly the sector the phone encoded.

// Lay `text` plus one trailing sentinel byte into `buf` and describe it as a
// SLOT_TEXT view. The byte is written numerically, not as a "\xNN" escape, so a
// following digit can never be swallowed into the escape.
static void put_dir(char *buf, const char *text, unsigned sentinel,
                    StatusSlotView *v) {
    size_t len = strlen(text);
    memcpy(buf, text, len);
    buf[len] = (char)(unsigned char) sentinel;
    v->kind = SLOT_TEXT;
    v->icon = STATUS_ICON_WIND;
    v->value_len = (uint8_t)(len + 1);
    v->value = buf;
}

static void direction_tests(void) {
    uint8_t b[64];
    char t[32];
    size_t n;
    StatusSlotView v;

    // Wire-legality: every sentinel is below 0x80, so status_line_validate takes a
    // slot carrying one exactly as it takes plain ASCII. This is the whole reason
    // the arrow costs the AppMessage zero extra bytes.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_WIND, "12kph\x01");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("dir.blob.valid", status_line_validate(b, n), 1);
    StatusSlotView vv[STATUS_SLOT_COUNT];
    expect("dir.blob.slot", status_line_slots(b, n, vv), STATUS_SLOT_COUNT);
    expect("dir.blob.sector", status_slot_direction(&vv[0]), 0);
    expect("dir.blob.len-with-sentinel", vv[0].value_len, 6);

    // Both ends of the range, and one step past each.
    put_dir(t, "12kph", 0x01, &v);
    expect("dir.min", status_slot_direction(&v), 0);
    put_dir(t, "12kph", 0x10, &v);
    expect("dir.max", status_slot_direction(&v), 15);
    put_dir(t, "12kph", 0x00, &v);
    expect("dir.below-min", status_slot_direction(&v), -1);
    put_dir(t, "12kph", 0x11, &v);
    expect("dir.above-max", status_slot_direction(&v), -1);

    // Ordinary text is never mistaken for a sentinel -- including text whose last
    // byte is a UTF-8 CONTINUATION byte, the case that would break a naive
    // "is the tail small?" test: "-12" + U+00B0 ends in 0xB0.
    v.kind = SLOT_TEXT; v.icon = STATUS_ICON_WIND;
    v.value = "12kph"; v.value_len = 5;
    expect("dir.plain-text", status_slot_direction(&v), -1);
    v.value = "-12\xC2\xB0"; v.value_len = 5;
    expect("dir.utf8-tail", status_slot_direction(&v), -1);

    // Non-TEXT kinds carry no bytes at all: the watch formats them itself, so
    // there is nothing to strip and nothing to mistake for a sentinel.
    v.kind = SLOT_LIVE_STEPS; v.icon = STATUS_ICON_STEPS;
    v.value = NULL; v.value_len = 0;
    expect("dir.live-kind", status_slot_direction(&v), -1);
    v.kind = SLOT_EMPTY; v.icon = STATUS_ICON_NONE;
    expect("dir.empty-kind", status_slot_direction(&v), -1);
    // A SLOT_TEXT that somehow declares zero bytes must not read buf[-1].
    v.kind = SLOT_TEXT; v.value = "12kph"; v.value_len = 0;
    expect("dir.zero-len", status_slot_direction(&v), -1);

    // Degenerate but well-defined: a value that is ONLY a sentinel decodes, and
    // strips to empty text. The phone never bakes this (no number, no arrow), so
    // this pins the watch's behaviour rather than a shipped case.
    put_dir(t, "", 0x05, &v);
    expect("dir.sentinel-only", status_slot_direction(&v), 4);

    // Sector -> rotation. ARROW_PATH_INFO's head sits at +y and +y is screen-DOWN,
    // so the unrotated arrow points down = compass south = sector 8; the turn is
    // therefore (sector - 8), i.e. (sector + 8) & 15 in unsigned sector units.
    // North and south are PROVEN by shipped code: the sunrise/sunset arrow turns by
    // TRIG_MAX_ANGLE/2 (= 8/16) to point up and by 0 to point down. The 14 sectors
    // in between depend on which way a positive gpath angle turns, which the SDK
    // does not document. Measured instead: a westerly (blowing east, sector 4)
    // rendered on a basalt emulator draws a RIGHT-pointing arrow, so positive turns
    // clockwise. If that ever reverses, this block and the one-line formula in
    // status_row_direction.h change together (to (8 - sector) & 15, which leaves the
    // two vertical rows alone).
    expect("dir.turn.north", status_dir_turn_sixteenths(0), 8);
    expect("dir.turn.south", status_dir_turn_sixteenths(8), 0);
    expect("dir.turn.east", status_dir_turn_sixteenths(4), 12);
    expect("dir.turn.west", status_dir_turn_sixteenths(12), 4);
    expect("dir.turn.nnw", status_dir_turn_sixteenths(15), 7);
}

// iso_week(year, yday(0-based), wday(0=Sun..6=Sat)) -> ISO-8601 week (1..53).
static void iso_week_tests(void) {
    expect("isoweek.2024-01-01(Mon)", iso_week(2024, 0, 1), 1);    // -> W1
    expect("isoweek.2023-01-01(Sun)", iso_week(2023, 0, 0), 52);   // -> W52 of 2022
    expect("isoweek.2021-01-01(Fri)", iso_week(2021, 0, 5), 53);   // -> W53 of 2020
    expect("isoweek.2026-01-01(Thu)", iso_week(2026, 0, 4), 1);    // -> W1
    expect("isoweek.2026-07-16(Thu)", iso_week(2026, 196, 4), 29); // -> W29
    expect("isoweek.2020-12-31(Thu)", iso_week(2020, 365, 4), 53); // leap, 53-week year
}

// The weather condition slot: a SLOT_TEXT value may carry its short form after
// STATUS_TEXT_ALT_SEP ("Partly cloudy" SEP "P.cldy"), which the line validates as plain
// text, and status_text_full_len() splits off.
static void alt_tests(void) {
    const char both[] = "Partly cloudy\x1fP.cldy";
    expect("alt.split", (int)status_text_full_len(both, strlen(both)), 13);
    expect("alt.none", (int)status_text_full_len("Cloudy", 6), 6);
    expect("alt.empty", (int)status_text_full_len("", 0), 0);
    expect("alt.first-sep", (int)status_text_full_len("a\x1f" "b\x1f" "c", 5), 1);
    expect("alt.sep-last", (int)status_text_full_len("Sunny\x1f", 6), 5);
    // Only the bytes it is given: a separator past `len` is not looked at.
    expect("alt.bounded", (int)status_text_full_len(both, 4), 4);

    uint8_t b[64];
    size_t n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_COND_TEXT, "--");
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_COND_SUN_CLOUD, both);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_COND_WIND, "Wndy");
    expect("alt.line-valid", status_line_validate(b, n), 1);
    StatusSlotView v[STATUS_SLOT_COUNT];
    expect("alt.line-slots", status_line_slots(b, n, v), STATUS_SLOT_COUNT);
    expect("alt.mid-len", v[1].value_len, (int)strlen(both));
    // The short form ends in a letter, never in a wind sentinel.
    expect("alt.no-dir", status_slot_direction(&v[1]), -1);
    expect("alt.max-icon", STATUS_ICON_MAX, STATUS_ICON_DRAWN_SUNSET);
    n = put_slot(b, 0, SLOT_TEXT, (uint8_t)(STATUS_ICON_MAX + 1), "x");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    expect("alt.past-max-invalid", status_line_validate(b, n), 0);

    // The longest short form, 6 bytes (condition.js: P.cldy, M.cldy, Frz rn), which a slot's
    // room for one holds whole (status_row.c checks status_row_slot.h STATUS_ROW_ALT_MAX).
    expect("alt.max", STATUS_TEXT_ALT_MAX, (int)strlen("P.cldy"));
    // A weather condition takes its own room in any slot (STATUS_TEXT_COND_MAX): its longest
    // name with its short form, 20 bytes, a byte more than the middle's 19. An edge slot's
    // takes it while the line holds it; any other text keeps the slot's own room.
    expect("cond.max", STATUS_TEXT_COND_MAX, (int)strlen("Partly cloudy\x1fP.cldy"));
    n = put_slot(b, 0, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_COND_SUN_CLOUD, "Mostly cloudy\x1fM.cldy");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    expect("cond.mid-20-valid", status_line_validate(b, n), 1);
    n = put_slot(b, 0, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_COND_TEXT, "Freezing rain\x1f" "Frz rn");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    expect("cond.mid-text-look-valid", status_line_validate(b, n), 1);
    n = put_slot(b, 0, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_COND_SUN_CLOUD, "Partly cloudy\x1fP.cldyX");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    expect("cond.mid-past-cap-invalid", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_NONE, "Partly cloudy\x1fP.cldy");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    expect("cond.mid-city-19", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_PLUGIN_TEXT, STATUS_ICON_COND_SUN_CLOUD, "Partly cloudy\x1fP.cldy");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    expect("cond.mid-plugin-19", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_COND_SUN_CLOUD, "Partly cloudy\x1fP.cldy");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_COND_TEXT, "Thunderstorm\x1fStorm");
    expect("edge-cond.both-edges-valid", status_line_validate(b, n), 1);
    expect("edge-cond.slots", status_line_slots(b, n, v), STATUS_SLOT_COUNT);
    expect("edge-cond.left-len", v[0].value_len, 20);
    expect("edge-cond.right-full", (int)status_text_full_len(v[2].value, v[2].value_len), 12);
    // Two of the longest beside an empty middle are a byte past the line's 48: the phone widens
    // the left one alone (status-line-catalog.js widenEdges).
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_COND_SUN_CLOUD, "Partly cloudy\x1fP.cldy");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_COND_SUN_CLOUD, "Partly cloudy\x1fP.cldy");
    expect("edge-cond.two-longest", (int)n, STATUS_LINE_MAX_BYTES + 1);
    expect("edge-cond.two-longest-invalid", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_COND_SUN, "Partly cloudy\x1fP.cldyX");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    expect("edge-cond.past-cap-invalid", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_NONE, "Bad Soden");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    expect("edge-city.nine-invalid", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_TEXT, (uint8_t)(STATUS_ICON_CITY_GLYPH | STATUS_ICON_COND_SUN), "Partly cloudy");
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    n = put_slot(b, n, SLOT_EMPTY, 0, NULL);
    expect("edge-city-glyph.long-invalid", status_line_validate(b, n), 0);
    // The line's own cap still holds: both edges at 20 beside a 12-byte middle pass its 48 bytes.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_COND_SUN_CLOUD, "Partly cloudy\x1fP.cldy");
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_NONE, "Mannheim-Ost");
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_COND_SUN_CLOUD, "Partly cloudy\x1fP.cldy");
    expect("edge-cond.line-cap", (int)n > STATUS_LINE_MAX_BYTES, 1);
    expect("edge-cond.past-line-invalid", status_line_validate(b, n), 0);
}

// The Plugin value slot (STATUS_ICON_PLUGIN_TEXT): a text slot like any other, the phone's
// text held to the slot's cap, an edge's 8 bytes and the middle's 19; id 35 is a wire value,
// appended after the drawn battery.
static void plugin_text_tests(void) {
    expect("plugin.id", STATUS_ICON_PLUGIN_TEXT, 35);
    uint8_t b[64];
    size_t n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_PLUGIN_TEXT, "87%");
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_PLUGIN_TEXT, "Days remaining 12");
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_PLUGIN_TEXT, "--");
    expect("plugin.valid", status_line_validate(b, n), 1);
    StatusSlotView v[STATUS_SLOT_COUNT];
    expect("plugin.slots", status_line_slots(b, n, v), STATUS_SLOT_COUNT);
    expect("plugin.kind", v[0].kind, SLOT_TEXT);
    expect("plugin.icon", v[0].icon, STATUS_ICON_PLUGIN_TEXT);
    expect("plugin.left-len", v[0].value_len, 3);
    expect("plugin.left-text", memcmp(v[0].value, "87%", 3), 0);
    expect("plugin.mid-len", v[1].value_len, 17);
    expect("plugin.right-len", v[2].value_len, 2);
    // An edge keeps the edge's cap: a weather condition alone may take the middle's room.
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_PLUGIN_TEXT, "123456789");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("plugin.edge-past-cap", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_TEXT, STATUS_ICON_PLUGIN_TEXT, "12345678901234567890");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("plugin.mid-past-cap", status_line_validate(b, n), 0);
    // It is neither the city nor the weather condition, and draws no battery.
    expect("plugin.not-city", status_icon_is_city(STATUS_ICON_PLUGIN_TEXT), 0);
    expect("plugin.not-condition", status_icon_is_condition(STATUS_ICON_PLUGIN_TEXT), 0);
    expect("plugin.no-battery", status_slot_draws_battery(SLOT_TEXT, STATUS_ICON_PLUGIN_TEXT), 0);
}

// The Plugin value's own slot kind (SLOT_PLUGIN_TEXT): any drawing for its icon, its text the
// caps any slot has, time marks in it (time_until.h).
static void plugin_kind_tests(void) {
    uint8_t b[64];
    StatusSlotView v[STATUS_SLOT_COUNT];
    // A weather drawing, the Text look (no drawing), and the Icon look (no text).
    const char tide[] = { 'T', 'i', 'd', 'e', ' ', 0x1D, '!', '"', '#', '$', '\0' };
    size_t n = put_slot(b, 0, SLOT_PLUGIN_TEXT, STATUS_ICON_COND_RAIN, "4mm");
    n = put_slot(b, n, SLOT_PLUGIN_TEXT, STATUS_ICON_NONE, tide);
    n = put_slot(b, n, SLOT_PLUGIN_TEXT, STATUS_ICON_PV_PLUG, NULL);
    expect("plugin-kind.valid", status_line_validate(b, n), 1);
    expect("plugin-kind.slots", status_line_slots(b, n, v), STATUS_SLOT_COUNT);
    expect("plugin-kind.kind", v[1].kind, SLOT_PLUGIN_TEXT);
    expect("plugin-kind.weather-icon", v[0].icon, STATUS_ICON_COND_RAIN);
    expect("plugin-kind.mark-len", v[1].value_len, 10);
    expect("plugin-kind.mark-bytes", memcmp(v[1].value, tide, 10), 0);
    expect("plugin-kind.icon-look", v[2].value_len, 0);
    // A weather drawing makes no condition of it: an edge keeps the edge's cap.
    n = put_slot(b, 0, SLOT_PLUGIN_TEXT, STATUS_ICON_COND_RAIN, "123456789");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("plugin-kind.edge-past-cap", status_line_validate(b, n), 0);
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_COND_RAIN, "123456789");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("plugin-kind.condition-wider", status_line_validate(b, n), 1);
    // Nor a city: the city's glyph bit is a text slot's only.
    n = put_slot(b, 0, SLOT_PLUGIN_TEXT, STATUS_ICON_COND_RAIN | STATUS_ICON_CITY_GLYPH, "4mm");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("plugin-kind.no-city-bit", status_line_validate(b, n), 0);
    // A last byte in the wind arrow's range is no heading on it.
    n = put_slot(b, 0, SLOT_PLUGIN_TEXT, STATUS_ICON_WIND, "5\x03");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("plugin-kind.slots-dir", status_line_slots(b, n, v), STATUS_SLOT_COUNT);
    expect("plugin-kind.no-direction", status_slot_direction(&v[0]), -1);
}

// The Plugin value slot's icons (status_line.h STATUS_ICON_PV_*): wire values appended after
// the slot's text-only id, each a text slot's id like any other, drawn before the value's text.
static void plugin_icon_tests(void) {
    expect("pv.switch", STATUS_ICON_PV_SWITCH, 36);
    expect("pv.switch-off", STATUS_ICON_PV_SWITCH_OFF, 37);
    expect("pv.wifi", STATUS_ICON_PV_WIFI, 38);
    expect("pv.wifi-off", STATUS_ICON_PV_WIFI_OFF, 39);
    expect("pv.bt", STATUS_ICON_PV_BT, 40);
    expect("pv.bt-off", STATUS_ICON_PV_BT_OFF, 41);
    expect("pv.plug", STATUS_ICON_PV_PLUG, 42);
    expect("pv.phone", STATUS_ICON_PV_PHONE, 43);
    expect("pv.calendar", STATUS_ICON_PV_CALENDAR, 44);
    expect("pv.tide", STATUS_ICON_PV_TIDE, 45);
    expect("pv.timer", STATUS_ICON_PV_TIMER, 46);
    expect("pv.timer-paused", STATUS_ICON_PV_TIMER_PAUSED, 47);
    expect("pv.pomodoro", STATUS_ICON_PV_POMODORO, 48);
    expect("pv.flag", STATUS_ICON_PV_FLAG, 49);
    expect("pv.plane", STATUS_ICON_PV_PLANE, 50);
    expect("pv.train", STATUS_ICON_PV_TRAIN, 51);
    expect("pv.ball", STATUS_ICON_PV_BALL, 52);
    expect("pv.parcel", STATUS_ICON_PV_PARCEL, 53);
    uint8_t b[64];
    StatusSlotView v[STATUS_SLOT_COUNT];
    for (int id = STATUS_ICON_PV_SWITCH; id <= STATUS_ICON_PV_PARCEL; id++) {
        char name[32];
        size_t n = put_slot(b, 0, SLOT_TEXT, (uint8_t)id, "Lamp");
        n = put_slot(b, n, SLOT_TEXT, (uint8_t)id, "Off");
        n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
        snprintf(name, sizeof(name), "pv.valid.id%d", id);
        expect(name, status_line_validate(b, n), 1);
        snprintf(name, sizeof(name), "pv.icon.id%d", id);
        expect(name, status_line_slots(b, n, v) == STATUS_SLOT_COUNT && v[0].icon == id, 1);
        snprintf(name, sizeof(name), "pv.plain.id%d", id);
        expect(name, status_icon_is_city((uint8_t)id) + status_icon_is_condition((uint8_t)id)
                         + status_slot_draws_battery(SLOT_LIVE_BATTERY_PCT, (uint8_t)id), 0);
    }
}

// The sun and moon slots' ids (status_line.h): wire values from 64, past the Plugin value's
// room, each a text slot's id like any other. Only they are the sky's.
static void sky_icon_tests(void) {
    expect("sky.moon-new", STATUS_ICON_MOON_NEW, 64);
    expect("sky.moon-wax-cres", STATUS_ICON_MOON_WAX_CRES, 65);
    expect("sky.moon-first-qtr", STATUS_ICON_MOON_FIRST_QTR, 66);
    expect("sky.moon-wax-gib", STATUS_ICON_MOON_WAX_GIB, 67);
    expect("sky.moon-full", STATUS_ICON_MOON_FULL, 68);
    expect("sky.moon-wan-gib", STATUS_ICON_MOON_WAN_GIB, 69);
    expect("sky.moon-last-qtr", STATUS_ICON_MOON_LAST_QTR, 70);
    expect("sky.moon-wan-cres", STATUS_ICON_MOON_WAN_CRES, 71);
    expect("sky.moon-text", STATUS_ICON_MOON_TEXT, 72);
    expect("sky.dawn", STATUS_ICON_DAWN, 73);
    expect("sky.dusk", STATUS_ICON_DUSK, 74);
    expect("sky.day-length", STATUS_ICON_DAY_LENGTH, 75);
    expect("sky.sunrise", STATUS_ICON_DRAWN_SUNRISE, 76);
    expect("sky.sunset", STATUS_ICON_DRAWN_SUNSET, 77);
    uint8_t b[64];
    StatusSlotView v[STATUS_SLOT_COUNT];
    for (int id = 0; id <= (int)STATUS_ICON_CITY_GLYPH; id++) {
        char name[32];
        bool sky = id >= STATUS_ICON_MOON_NEW && id <= STATUS_ICON_DRAWN_SUNSET;
        snprintf(name, sizeof(name), "sky.only.id%d", id);
        expect(name, status_icon_is_sky((uint8_t)id), sky);
        if (!sky) { continue; }
        size_t n = put_slot(b, 0, SLOT_TEXT, (uint8_t)id, "18:52");
        n = put_slot(b, n, SLOT_TEXT, (uint8_t)id, "Waning gibbous");
        n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
        snprintf(name, sizeof(name), "sky.valid.id%d", id);
        expect(name, status_line_validate(b, n), 1);
        snprintf(name, sizeof(name), "sky.icon.id%d", id);
        expect(name, status_line_slots(b, n, v) == STATUS_SLOT_COUNT && v[0].icon == id, 1);
        snprintf(name, sizeof(name), "sky.plain.id%d", id);
        expect(name, status_icon_is_city((uint8_t)id) + status_icon_is_condition((uint8_t)id)
                         + status_icon_is_plugin_value((uint8_t)id)
                         + status_slot_draws_battery(SLOT_LIVE_BATTERY_PCT, (uint8_t)id), 0);
    }
}

// The sunrise/sunset arrow: DRAWN_SUN points the way the forecast's next sun event does, the
// two the phone sends while the Sunrise/sunset slot shows Both the way they name; every other id
// draws no arrow.
static void sun_arrow_tests(void) {
    expect("arrow.sun", status_icon_draws_sun_arrow(STATUS_ICON_DRAWN_SUN), 1);
    expect("arrow.sunrise", status_icon_draws_sun_arrow(STATUS_ICON_DRAWN_SUNRISE), 1);
    expect("arrow.sunset", status_icon_draws_sun_arrow(STATUS_ICON_DRAWN_SUNSET), 1);
    int arrows = 0;
    for (int id = 0; id < 256; id++) { arrows += status_icon_draws_sun_arrow((uint8_t)id); }
    expect("arrow.only-three", arrows, 3);
    expect("arrow.sun-sunrise-next", status_sun_arrow_up(STATUS_ICON_DRAWN_SUN, 0), 1);
    expect("arrow.sun-sunset-next", status_sun_arrow_up(STATUS_ICON_DRAWN_SUN, 1), 0);
    // The phone's arrows point their own way, whatever the forecast's next event is.
    expect("arrow.sunrise-up", status_sun_arrow_up(STATUS_ICON_DRAWN_SUNRISE, 1), 1);
    expect("arrow.sunrise-up-too", status_sun_arrow_up(STATUS_ICON_DRAWN_SUNRISE, 0), 1);
    expect("arrow.sunset-down", status_sun_arrow_up(STATUS_ICON_DRAWN_SUNSET, 0), 0);
    expect("arrow.sunset-down-too", status_sun_arrow_up(STATUS_ICON_DRAWN_SUNSET, 1), 0);
}

// The status slots' Icon picks (status_line.h STATUS_KIND_DRAWN): a text slot's rides its kind
// byte, the drawn bit with the drawing's id, and the slot stays SLOT_TEXT with its own icon; a
// live slot's rides its icon byte. scripts/test-c.sh builds this file twice: as every watch but
// aplite walks a line (WW_SLOT_ICONS), and as aplite's walk, which refuses the bit as a kind past
// the last.
static void slot_icon_tests(void) {
    uint8_t b[64];
    StatusSlotView v[STATUS_SLOT_COUNT];
    expect("pick.bit", STATUS_KIND_DRAWN, 0x80);
    // Temperature that draws the rain's drawing, Steps that draw the plug's, an empty slot.
    size_t n = put_slot(b, 0, STATUS_KIND_DRAWN | STATUS_ICON_COND_RAIN, STATUS_ICON_TEMP,
                        "12\xC2\xB0");
    n = put_slot(b, n, SLOT_LIVE_STEPS, STATUS_ICON_PV_PLUG, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
#if defined(WW_SLOT_ICONS)
    expect("pick.slots", status_line_slots(b, n, v), STATUS_SLOT_COUNT);
    expect("pick.text-kind", v[0].kind, SLOT_TEXT);
    expect("pick.text-own-icon", v[0].icon, STATUS_ICON_TEMP);
    expect("pick.text-drawn", v[0].drawn, STATUS_ICON_COND_RAIN);
    expect("pick.text-drawing", status_slot_drawing(&v[0]), STATUS_ICON_COND_RAIN);
    expect("pick.text-value", v[0].value_len == 4 && memcmp(v[0].value, "12\xC2\xB0", 4) == 0, 1);
    expect("pick.live-kind", v[1].kind, SLOT_LIVE_STEPS);
    expect("pick.live-drawing", status_slot_drawing(&v[1]), STATUS_ICON_PV_PLUG);
    expect("pick.live-no-value", v[1].value == NULL && v[1].value_len == 0, 1);
    expect("pick.empty-draws-none", status_slot_drawing(&v[2]), STATUS_ICON_NONE);
    // Every id may be a pick: the slot loads it, and stays the text slot it was.
    for (int id = 0; id <= STATUS_ICON_MAX; id++) {
        char name[40];
        n = put_slot(b, 0, (uint8_t)(STATUS_KIND_DRAWN | id), STATUS_ICON_DEWPOINT, "9\xC2\xB0");
        n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
        n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
        snprintf(name, sizeof(name), "pick.any.id%d", id);
        expect(name, status_line_slots(b, n, v) == STATUS_SLOT_COUNT && v[0].kind == SLOT_TEXT
                         && v[0].icon == STATUS_ICON_DEWPOINT && status_slot_drawing(&v[0]) == id, 1);
    }
    // No pick: a slot draws its own icon, the city's glyph bit and all.
    for (int id = 0; id <= STATUS_ICON_MAX; id++) {
        char name[40];
        n = put_slot(b, 0, SLOT_TEXT, (uint8_t)id, "Lamp");
        n = put_slot(b, n, SLOT_LIVE_HR, (uint8_t)id, NULL);
        n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
        snprintf(name, sizeof(name), "pick.none.id%d", id);
        expect(name, status_line_slots(b, n, v) == STATUS_SLOT_COUNT
                         && status_slot_drawing(&v[0]) == id && status_slot_drawing(&v[1]) == id, 1);
    }
    n = put_slot(b, 0, SLOT_TEXT, STATUS_ICON_CITY_GLYPH | STATUS_ICON_COND_SNOW, "Oslo");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("pick.none.city", status_line_slots(b, n, v) == STATUS_SLOT_COUNT
                                 && status_slot_drawing(&v[0])
                                        == (STATUS_ICON_CITY_GLYPH | STATUS_ICON_COND_SNOW), 1);
    // A pick past the last id is refused, as an icon past it is.
    n = put_slot(b, 0, (uint8_t)(STATUS_KIND_DRAWN | (STATUS_ICON_MAX + 1)), STATUS_ICON_TEMP, "5");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("pick.past-max.reject", status_line_validate(b, n), 0);
    b[0] = 0xFF;
    expect("pick.ff.reject", status_line_validate(b, n), 0);
    // The cap is the slot's own: Temperature drawing the rain's drawing keeps an edge's 8 bytes,
    // where the weather condition, whose icon that drawing is, has more.
    n = put_slot(b, 0, STATUS_KIND_DRAWN | STATUS_ICON_COND_RAIN, STATUS_ICON_TEMP, "123456789");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("pick.own-cap.reject", status_line_validate(b, n), 0);
    n = put_slot(b, 0, STATUS_KIND_DRAWN | STATUS_ICON_TEMP, STATUS_ICON_COND_RAIN, "123456789");
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    n = put_slot(b, n, SLOT_EMPTY, STATUS_ICON_NONE, NULL);
    expect("pick.own-cap.condition", status_line_validate(b, n), 1);
#else
    // aplite: the bit is a kind past the last, and the whole line is refused.
    expect("pick.aplite.reject", status_line_validate(b, n), 0);
    expect("pick.aplite.slots", status_line_slots(b, n, v), 0);
#endif
}

int main(void) {
    validate_tests();
    sun_arrow_tests();
    slot_tests();
    direction_tests();
    iso_week_tests();
    alt_tests();
    plugin_text_tests();
    plugin_kind_tests();
    plugin_icon_tests();
    sky_icon_tests();
    slot_icon_tests();
    if (s_failures) { printf("%d status_line failure(s)\n", s_failures); return 1; }
    printf("status_line OK\n");
    return 0;
}
