#include "countdown.h"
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
    if (((p[0] >> 4) & 3u) > COUNTDOWN_SECONDS_ALWAYS || p[2] > STATUS_ICON_MAX
            || (p[1] >> COUNTDOWN_FLICK_SHIFT) > COUNTDOWN_FLICK_ICON) {
        return false;
    }
    // The slot list: codes, each slot once, then zeros. Bits 6-7 are After a flick.
    uint8_t seen = 0;
    bool ended = false;
    for (int k = 0; k < 3; k++) {
        const int code = (p[1] >> (2 * k)) & 3;
        if (!code) {
            ended = true;
        } else if (ended || ((seen >> code) & 1u)) {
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

void countdown_place(const uint8_t *blob, size_t len, uint8_t bar, uint32_t now, uint32_t skip,
                     CountdownRow *out) {
    memset(out, 0, sizeof(*out));
    size_t off = 0;
    CountdownEntry e;
    for (int i = 1; countdown_next(blob, len, &off, &e); i++) {
        if (countdown_bar(&e) != bar || !countdown_shows(&e, now)
                || (i <= 32 && ((skip >> (i - 1)) & 1u))) {
            continue;
        }
        for (int k = 0, s; (s = countdown_slot(e.slots, k)) >= 0; k++) {
            if (!out->held[s]) {
                out->held[s] = (uint8_t)i;
                out->slots[s] = e.slots;
                out->chars[s] = (uint8_t)countdown_name_chars(&e);
                break;
            }
        }
    }
}

// Whether slot c's countdown crowds the row: its slot doesn't get its whole width, or another
// slot gets less than `base` (its width beside the countdown at its shortest).
static bool crowds(int16_t content_w, const StatusSlotMeasure m[3], int c,
                   const int16_t base[3]) {
    int16_t w[3];
    status_row_widths(content_w, m, w);
    for (int i = 0; i < 3; i++) {
        const int16_t want = i == c ? status_group_w(m[c].icon_w, m[c].text_w, m[c].suffix_w)
            : base[i];
        if (w[i] < want) { return true; }
    }
    return false;
}

// Slot c's countdown at the most characters of its name below `most` at which it fits: its text
// no wider than `room` where that is 0 or more, else crowding the row no more than `base` lets
// it; without its name where not even one character fits.
static void shorten(int c, int most, int16_t room, const int16_t *base, int16_t content_w,
                    StatusSlotMeasure m[3], CountdownSetName set_name, void *ctx) {
    int best = 0;
    for (int lo = 1, hi = most - 1; lo <= hi;) {
        const int mid = (lo + hi) >> 1;
        set_name(ctx, c, mid, &m[c]);
        if (room >= 0 ? m[c].text_w > room : crowds(content_w, m, c, base)) {
            hi = mid - 1;
        } else {
            best = mid;
            lo = mid + 1;
        }
    }
    set_name(ctx, c, best, &m[c]);
}

uint8_t countdown_fit(const CountdownRow *row, int16_t content_w, StatusSlotMeasure m[3],
                      CountdownSetName set_name, void *ctx) {
    uint8_t took = 0;
    for (int i = 0; i < 3; i++) {
        if (row->held[i]) { set_name(ctx, i, 0, &m[i]); }
    }
    for (uint8_t done = 0;;) {
        int c = -1;
        for (int i = 0; i < 3; i++) {
            if (row->held[i] > done && !((row->shrunk >> i) & 1u)
                    && (c < 0 || row->held[i] < row->held[c])) {
                c = i;
            }
        }
        if (c < 0) { return took; }
        done = row->held[c];
        int16_t base[3];
        status_row_widths(content_w, m, base);
        set_name(ctx, c, row->chars[c], &m[c]);
        for (int k = 0, t; (t = countdown_slot(row->slots[c], k)) >= 0
                 && crowds(content_w, m, c, base); k++) {
            if (!row->held[t]) {
                m[t] = (StatusSlotMeasure) {0};
                base[t] = 0;
                took |= (uint8_t)(1u << t);
            }
        }
        if (crowds(content_w, m, c, base)) {
            shorten(c, row->chars[c], -1, base, content_w, m, set_name, ctx);
        }
    }
}

void countdown_fit_room(int slot, int most, int16_t room, StatusSlotMeasure m[3],
                        CountdownSetName set_name, void *ctx) {
    shorten(slot, most, room, NULL, 0, m, set_name, ctx);
}

bool countdown_ahead(const uint8_t *blob, size_t len, uint8_t bar, uint32_t now) {
    size_t off = 0;
    CountdownEntry e;
    while (countdown_next(blob, len, &off, &e)) {
        if (countdown_bar(&e) == bar && now < e.until) { return true; }
    }
    return false;
}

bool countdown_in_seconds(const CountdownEntry *e, uint32_t now) {
    if (!countdown_shows(e, now)) { return false; }
    const uint32_t left = e->until - now;
    const uint8_t s = countdown_seconds(e);
    return s == COUNTDOWN_SECONDS_ALWAYS ? left < SECONDS_PER_DAY
        : s == COUNTDOWN_SECONDS_LAST_MINUTE && left < 60;
}

// The first second `e` counts in seconds (countdown_in_seconds), its last minute's or its last
// day's, and its `from` where that is later; 0 for Never.
static uint32_t seconds_from(const CountdownEntry *e) {
    const uint8_t s = countdown_seconds(e);
    if (s == COUNTDOWN_SECONDS_NEVER) { return 0; }
    const uint32_t span = s == COUNTDOWN_SECONDS_ALWAYS ? SECONDS_PER_DAY - 1 : 59;
    const uint32_t at = e->until > span ? e->until - span : 0;
    return at > e->from ? at : e->from;
}

uint8_t countdown_wake_in(const uint8_t *blob, size_t len, uint32_t now, bool seconds) {
    const uint32_t tick = now - now % 60 + 60;
    uint32_t next = seconds ? now + 1 : tick;
    size_t off = 0;
    CountdownEntry e;
    while (countdown_next(blob, len, &off, &e)) {
        if (e.from >= e.until) { continue; }   // it never shows
        const uint32_t edges[3] = { e.from, e.until, seconds_from(&e) };
        for (int i = 0; i < 3; i++) {
            if (edges[i] > now && edges[i] < next) { next = edges[i]; }
        }
    }
    return (uint8_t)(next < tick ? next - now : 0);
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
    size_t name_at = 0;   // where the name starts in buf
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
            if (in_name) { name_at = o; }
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
                // A cut that ends on a space drops it: "Design…", never "Design …".
                while (o > name_at && buf[o - 1] == ' ') { o--; }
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
