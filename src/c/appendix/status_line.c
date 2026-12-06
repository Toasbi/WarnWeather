#include "status_line.h"

// Number of ISO-8601 weeks in a year: 53 iff its dominical value is 4, or the
// previous year's is 3 (the standard integer identity); else 52.
static int iso_weeks_in_year(int y) {
    int p = (y + y / 4 - y / 100 + y / 400) % 7;
    int q = ((y - 1) + (y - 1) / 4 - (y - 1) / 100 + (y - 1) / 400) % 7;
    return (p == 4 || q == 3) ? 53 : 52;
}

int iso_week(int year, int yday, int wday) {
    int iso_dow = (wday == 0) ? 7 : wday;   // Mon=1 .. Sun=7
    int ordinal = yday + 1;                  // 1-based day of year
    int week = (ordinal - iso_dow + 10) / 7;
    if (week < 1) { return iso_weeks_in_year(year - 1); }
    if (week > iso_weeks_in_year(year)) { return 1; }
    return week;
}

bool status_text_utf8_ok(const uint8_t *s, size_t len) {
    size_t i = 0;
    while (i < len) {
        uint8_t b = s[i];
        size_t need;
        if (b < 0x80) { need = 0; }
        else if (b >= 0xC2 && b <= 0xDF) { need = 1; }
        else if ((b & 0xF0) == 0xE0) { need = 2; }
        else if (b >= 0xF0 && b <= 0xF4) { need = 3; }
        else { return false; }
        if (i + 1 + need > len) { return false; }
        for (size_t k = 1; k <= need; k++) {
            if ((s[i + k] & 0xC0) != 0x80) { return false; }
        }
        if ((b == 0xE0 && s[i + 1] < 0xA0) ||
            (b == 0xED && s[i + 1] > 0x9F) ||
            (b == 0xF0 && s[i + 1] < 0x90) ||
            (b == 0xF4 && s[i + 1] > 0x8F)) {
            return false;
        }
        i += 1 + need;
    }
    return true;
}

// A slot's text cap: the middle's, or an edge's, which a weather condition may exceed up to
// STATUS_TEXT_EDGE_COND_MAX (the line's own cap still holds the whole). A Plugin value that
// draws a weather glyph is no condition: its kind says whose slot it is.
static size_t slot_text_cap(int slot_index, uint8_t kind, uint8_t icon) {
    if (slot_index == 1) { return STATUS_TEXT_MID_MAX; }
    return kind == SLOT_TEXT && status_icon_is_condition(icon) ? STATUS_TEXT_EDGE_COND_MAX
                                                               : STATUS_TEXT_EDGE_MAX;
}

// Advance *off past the slot at slot_index; optionally fill out.
static bool walk_slot(const uint8_t *blob, size_t len, int slot_index,
                      size_t *off, StatusSlotView *out) {
    if (*off + 3 > len) { return false; }
    uint8_t kind = blob[*off];
    uint8_t icon = blob[*off + 1];
    uint8_t value_len = blob[*off + 2];
    *off += 3;
#if defined(WW_SLOT_ICONS)
    // A text slot's Icon pick rides its kind byte (status_line.h STATUS_KIND_DRAWN).
    uint8_t drawn = icon;
    if (kind & STATUS_KIND_DRAWN) {
        drawn = (uint8_t)(kind & ~STATUS_KIND_DRAWN);
        kind = SLOT_TEXT;
        if (drawn > STATUS_ICON_MAX) { return false; }
    }
#endif
    if (kind > STATUS_SLOT_KIND_MAX) { return false; }
    if (icon & STATUS_ICON_CITY_GLYPH) {
        // The city with the current weather's glyph: a text slot, and a weather glyph.
        if (kind != SLOT_TEXT || !status_icon_is_weather_glyph(status_icon_glyph(icon))) {
            return false;
        }
    } else if (icon > STATUS_ICON_MAX) {
        return false;
    }
    const bool has_text = status_slot_kind_has_text(kind);
    if (has_text) {
        // Zero bytes is a glyph alone: the weather condition slot's Icon look bakes no text.
        if (value_len > slot_text_cap(slot_index, kind, icon)) { return false; }
        if (*off + value_len > len) { return false; }
        if (!status_text_utf8_ok(blob + *off, value_len)) { return false; }
    } else if (value_len != 0) {
        return false;
    }
    if (out) {
        out->kind = kind;
        out->icon = icon;
#if defined(WW_SLOT_ICONS)
        out->drawn = drawn;
#endif
        out->value_len = has_text ? value_len : 0;
        out->value = has_text ? (const char *) (blob + *off) : NULL;
    }
    if (has_text) { *off += value_len; }
    return true;
}

int status_line_slots(const uint8_t *blob, size_t len,
                      StatusSlotView out[STATUS_SLOT_COUNT]) {
    if (!blob || !out || len < 3u * STATUS_SLOT_COUNT || len > STATUS_LINE_MAX_BYTES) {
        return 0;
    }
    size_t off = 0;
    for (int i = 0; i < STATUS_SLOT_COUNT; i++) {
        // On failure `out` is left PARTIALLY FILLED — see the header: the
        // contents are indeterminate unless STATUS_SLOT_COUNT is returned.
        if (!walk_slot(blob, len, i, &off, &out[i])) { return 0; }
    }
    // Trailing bytes are a malformed line: the check stays AFTER the walk so a
    // blob whose slots parse but whose length does not add up is still rejected.
    return (off == len) ? STATUS_SLOT_COUNT : 0;
}

bool status_line_validate(const uint8_t *blob, size_t len) {
    // The wire check: app_message.c judges a tuple it is not going to read, so it
    // pays a throwaway array rather than the walk being duplicated here.
    StatusSlotView scratch[STATUS_SLOT_COUNT];
    return status_line_slots(blob, len, scratch) == STATUS_SLOT_COUNT;
}

// How much of a carried text the mark keeps and compares.
static size_t days_len(size_t len) {
    return len > STATUS_TEXT_EDGE_MAX ? STATUS_TEXT_EDGE_MAX : len;
}

bool status_battery_days_same(const StatusBatteryDaysMark *mark, const char *value, size_t len) {
    len = days_len(len);
    return mark->len == len && memcmp(mark->text, value, len) == 0;
}

bool status_battery_days_mark(StatusBatteryDaysMark *mark, const char *value, size_t len) {
    if (status_battery_days_same(mark, value, len)) { return false; }
    mark->len = (uint8_t)days_len(len);
    memcpy(mark->text, value, mark->len);
    return true;
}
