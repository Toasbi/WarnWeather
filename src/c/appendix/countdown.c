#include "countdown.h"
#include "status_line.h"
#include "time_until.h"

// Only the body is guarded, the includes stay above it: waf's dependency scanner does not
// evaluate -D macros (alert_set.c). basalt and aplite lack WW_COUNTDOWNS and compile this file to
// an empty object.
#if defined(WW_COUNTDOWNS)

// "…", which a shortened name ends in.
#define ELLIPSIS "\xE2\x80\xA6"
#define ELLIPSIS_BYTES 3
#define SECONDS_PER_DAY 86400u

static uint32_t le32(const uint8_t *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16)
        | ((uint32_t)p[3] << 24);
}

bool countdown_next(const uint8_t *blob, size_t len, size_t *off, CountdownEntry *out) {
    const size_t at = *off;
    if (!blob || at + COUNTDOWN_HEAD_BYTES > len) { return false; }
    const uint8_t *p = blob + at;
    const uint8_t n = p[11];
    if (n > COUNTDOWN_TEXT_MAX || at + COUNTDOWN_HEAD_BYTES + n > len) { return false; }
    if ((p[0] & 0x80u) || ((p[0] >> 4) & 3u) > COUNTDOWN_SECONDS_ALWAYS
            || p[2] > STATUS_ICON_MAX) {
        return false;
    }
    // The slot list: codes, each slot once, then zeros. Bits 6-7 would be a fourth slot.
    uint8_t seen = 0;
    bool ended = false;
    for (int k = 0; k < 4; k++) {
        const int code = (p[1] >> (2 * k)) & 3;
        if (!code) {
            ended = true;
        } else if (ended || k == 3 || ((seen >> code) & 1u)) {
            return false;
        } else {
            seen |= (uint8_t)(1u << code);
        }
    }
    if (!status_text_utf8_ok(p + COUNTDOWN_HEAD_BYTES, n)) { return false; }
    out->flags = p[0];
    out->slots = p[1];
    out->icon = p[2];
    out->len = n;
    out->from = le32(p + 3);
    out->until = le32(p + 7);
    out->text = (const char *)(p + COUNTDOWN_HEAD_BYTES);
    *off = at + COUNTDOWN_HEAD_BYTES + n;
    return true;
}

bool countdown_bytes_ok(const uint8_t *blob, size_t len) {
    if (len > COUNTDOWN_ENTRIES_MAX_BYTES) { return false; }
    size_t off = 0;
    CountdownEntry e;
    while (off < len) {
        if (!countdown_next(blob, len, &off, &e)) { return false; }
    }
    return true;
}

bool countdown_at(const uint8_t *blob, size_t len, int index, CountdownEntry *out) {
    size_t off = 0;
    for (int i = 0; countdown_next(blob, len, &off, out); i++) {
        if (i == index) { return true; }
    }
    return false;
}

void countdown_place(const uint8_t *blob, size_t len, uint8_t bar, uint32_t now,
                     uint8_t held[3]) {
    held[0] = held[1] = held[2] = 0;
    size_t off = 0;
    CountdownEntry e;
    for (int i = 1; countdown_next(blob, len, &off, &e); i++) {
        if (countdown_bar(&e) != bar || !countdown_shows(&e, now)) { continue; }
        for (int k = 0, s; (s = countdown_slot(&e, k)) >= 0; k++) {
            if (!held[s]) {
                held[s] = (uint8_t)i;
                break;
            }
        }
    }
}

bool countdown_in_seconds(const CountdownEntry *e, uint32_t now) {
    if (!countdown_shows(e, now)) { return false; }
    const uint32_t left = e->until - now;
    const uint8_t s = countdown_seconds(e);
    return s == COUNTDOWN_SECONDS_ALWAYS ? left < SECONDS_PER_DAY
        : s == COUNTDOWN_SECONDS_LAST_MINUTE && left < 60;
}

// One snprintf for the three forms: each prints the numbers it names, from the first, and the
// rest are ignored.
void countdown_seconds_text(char *out, uint32_t secs) {
    const int h = (int)(secs / 3600);
    const int m = (int)(secs / 60 % 60);
    const int s = (int)(secs % 60);
    snprintf(out, COUNTDOWN_SECONDS_TEXT_MAX + 1, h ? "%dh%02d'%02ds" : m ? "%d'%02ds" : "%ds",
             h ? h : m ? m : s, h ? m : s, s);
}

// A character as countdown_text steps over it: a mark with its digits, else a UTF-8 character.
static size_t char_len(uint8_t b) {
    const size_t mark = time_until_mark_len(b);
    return mark ? mark : time_until_char_len(b);
}

int countdown_name_chars(const CountdownEntry *e) {
    int chars = 0;
    bool in_name = false;
    for (size_t i = 0; i < e->len; i += char_len((uint8_t)e->text[i])) {
        if ((uint8_t)e->text[i] == COUNTDOWN_ELASTIC) {
            in_name = !in_name;
        } else if (in_name) {
            chars++;
        }
    }
    return chars;
}

void countdown_text(char *buf, size_t cap, const CountdownEntry *e, uint32_t now, int32_t today,
                    int name) {
    if (cap == 0) { return; }
    char text[COUNTDOWN_SECONDS_TEXT_MAX + 1];
    const bool in_seconds = countdown_in_seconds(e, now);
    const int32_t now_min = (int32_t)(now / 60);
    const int32_t own_min = (int32_t)(e->until / 60);
    size_t o = 0;
    size_t i = 0;
    bool in_name = false;
    int keep = name;   // the name's characters still to copy
    while (i < e->len) {
        const uint8_t b = (uint8_t)e->text[i];
        if (b == COUNTDOWN_ELASTIC) {
            i++;
            // A name left out takes a space beside it along: the one after it, else the one
            // before, so "25'" stands alone where the text had "Dentist 25'".
            if (in_name && name == 0) {
                if (i < e->len && e->text[i] == ' ') {
                    i++;
                } else if (o > 0 && buf[o - 1] == ' ') {
                    o--;
                }
            }
            in_name = !in_name;
            continue;
        }
        bool mark = time_until_mark_len(b) > 0;
        const char *from = e->text + i;
        size_t n = char_len(b);
        if (i + n > e->len) { break; }
        i += n;
        if (in_name && name >= 0) {
            if (keep > 0) {
                keep--;
            } else if (keep < 0 || name == 0) {
                continue;   // past what is kept, and its "…" written
            } else {
                from = ELLIPSIS;
                n = ELLIPSIS_BYTES;
                mark = false;
                keep = -1;
            }
        }
        if (mark) {
            if (in_seconds && b == TIME_UNTIL_MARK
                    && time_until_digits(from + 1, TIME_UNTIL_DIGITS) == own_min) {
                countdown_seconds_text(text, e->until - now);
            } else {
                time_until_mark_text(text, from, n, now_min, today);
            }
            from = text;
            n = strlen(text);
        }
        if (o + n > cap - 1) { break; }
        memcpy(buf + o, from, n);
        o += n;
    }
    buf[o] = '\0';
}

#endif  // WW_COUNTDOWNS
