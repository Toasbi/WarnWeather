// The watch's reading of the countdown entries the phone packs (COUNTDOWN_ENTRIES_UINT8,
// src/pkjs/alerts/domain/countdown-wire.js): scripts/check-countdown-wire-lockstep.js writes one
// tuple a line on stdin, in hex (an empty line for an empty tuple), and this prints a line for
// each as the watch reads it: "bad" where app_message.c would drop the tuple
// (countdown_bytes_ok), else "ok", the number of entries, and each entry as countdown_next reads
// it, "bar:replace:seconds:bold:on:slot,slot,slot:flick:icon:from:until:text", the slots as
// countdown_slot names them (-1 past the last), After a flick as countdown_flick reads it and the
// text in hex.
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include "c/appendix/countdown.h"

// Room for a line twice the cap's hex, so a tuple past it reads, and is refused, whole.
#define LINE_MAX (4 * COUNTDOWN_ENTRIES_MAX_BYTES + 2)

static int hex_digit(char c) {
    if (c >= '0' && c <= '9') { return c - '0'; }
    if (c >= 'a' && c <= 'f') { return c - 'a' + 10; }
    return -1;
}

int main(void) {
    static char line[LINE_MAX + 2];
    static uint8_t blob[2 * COUNTDOWN_ENTRIES_MAX_BYTES];
    while (fgets(line, sizeof(line), stdin)) {
        size_t n = strcspn(line, "\n");
        size_t len = 0;
        bool hex_ok = n % 2 == 0 && n / 2 <= sizeof(blob);
        for (size_t i = 0; hex_ok && i < n; i += 2) {
            const int hi = hex_digit(line[i]);
            const int lo = hex_digit(line[i + 1]);
            hex_ok = hi >= 0 && lo >= 0;
            blob[len++] = (uint8_t)(hi << 4 | lo);
        }
        if (!hex_ok) {
            printf("unreadable\n");
            continue;
        }
        if (!countdown_bytes_ok(blob, len)) {
            printf("bad\n");
            continue;
        }
        int count = 0;
        size_t off = 0;
        CountdownEntry e;
        while (countdown_next(blob, len, &off, &e)) { count++; }
        printf("ok %d", count);
        off = 0;
        while (countdown_next(blob, len, &off, &e)) {
            printf(" %u:%d:%u:%d:%d:%d,%d,%d:%u:%u:%lu:%lu:", countdown_bar(&e),
                   (e.flags & COUNTDOWN_REPLACE) != 0, countdown_seconds(&e),
                   (e.flags & COUNTDOWN_BOLD) != 0, (e.flags & COUNTDOWN_ON) != 0,
                   countdown_slot(e.slots, 0), countdown_slot(e.slots, 1),
                   countdown_slot(e.slots, 2), countdown_flick(&e), e.icon,
                   (unsigned long)e.from, (unsigned long)e.until);
            for (size_t i = 0; i < e.len; i++) { printf("%02x", (uint8_t)e.text[i]); }
        }
        printf("\n");
    }
    return 0;
}
